// =========================================================================
// 🔢 SEQUENCIAMENTO FIFO — sugere em que ordem tocar as OPs de um local,
// priorizando quem está parado há mais dias (Dias Local, já lido da Planilha
// A). Quando uma OP mais pra frente na fila é da MESMA matéria-prima de uma
// que já entrou antes, ela pula pra logo atrás da parceira — mesmo que não
// seja a vizinha imediata. Estrela manual sempre acima de tudo.
// =========================================================================
let ultimoSequenciamentoFifoGerado = [];
let ultimoAgrupamentoReferenciaGerado = [];

function abrirModalSequenciamentoFifo() {
    const opcoesEtapa = nomesEtapas.map((nome, i) => `<option value="${i}">${nome}</option>`).join('');
    $('modalSequenciamentoFifo').innerHTML = `
        <div class="modal-card" style="width:640px; max-width:92vw; border-top:5px solid var(--cor-sugestao); max-height:88vh;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; border-bottom:2px solid var(--borda-cor); padding-bottom:10px;">
                <h2 style="margin:0; color:var(--texto-cor); display:flex; align-items:center; gap:10px; font-size:16px;">
                    <i class="fas fa-sort-numeric-down" style="color:var(--cor-sugestao);"></i> SEQUENCIAMENTO FIFO
                </h2>
                <button onclick="fecharModais()" class="modal-fechar-btn"><i class="fas fa-times"></i></button>
            </div>
            <div style="display:flex; align-items:center; gap:var(--espaco-sm); margin-bottom:12px; flex-wrap:wrap;">
                <label style="font-size:11px; font-weight:700; color:var(--texto-secundario); text-transform:uppercase;">Local / Etapa</label>
                <select id="filtroEtapaSequenciamento" style="flex:1; min-width:180px;" onchange="gerarSequenciamentoFifo()">${opcoesEtapa}</select>
                <label style="font-size:11px; font-weight:700; color:var(--texto-secundario); text-transform:uppercase;">Ordenar por</label>
                <select id="modoOrdenacaoSequenciamento" style="min-width:150px;" onchange="gerarSequenciamentoFifo()">
                    <option value="diasParado"${modoOrdenacaoSequenciamentoFifo === 'diasParado' ? ' selected' : ''}>Dias parado</option>
                    <option value="dataCorte"${modoOrdenacaoSequenciamentoFifo === 'dataCorte' ? ' selected' : ''}>Data de corte</option>
                </select>
                <button id="btnGerarSequenciamentoFifo" class="btn btn-sugestao" onclick="gerarSequenciamentoFifo()"><i class="fas fa-play"></i> GERAR SEQUÊNCIA</button>
            </div>
            <div id="resultadoSequenciamentoFifo" style="overflow-y:auto; flex:1;">
                <div style="text-align:center; padding:30px; color:var(--texto-secundario); font-size:12px;">Escolha o local e clique em "Gerar sequência".</div>
            </div>
        </div>
    `;
    $('modalSequenciamentoFifo').style.display = 'flex';
    gerarSequenciamentoFifo(); // já mostra de cara, sem precisar clicar
}

// Ordena por dias parado (mais tempo primeiro) e depois agrupa em blocos por
// matéria-prima, preservando a ordem em que cada matéria-prima apareceu pela
// primeira vez — é isso que faz a "OP5" pular pra logo atrás da "OP1" quando
// as duas são da mesma matéria-prima, mesmo com OPs de outra MP no meio.
function ordenarPorFifoComAgrupamentoMP(lista) {
    const porDiasParado = [...lista].sort((a, b) => (b.diasLocal || 0) - (a.diasLocal || 0));
    const blocos = [];
    porDiasParado.forEach(op => {
        const mp = op.codigoMP || 'SEM-MP';
        let blocoAlvo = blocos.find(b => b.mp === mp);
        if (blocoAlvo) blocoAlvo.itens.push(op);
        else blocos.push({ mp, itens: [op] });
    });
    return blocos.flatMap(b => b.itens);
}

// Mesma ideia, só que ordenando por data de corte (mais cedo primeiro) em vez
// de dias parado. OP sem data (null, ou aquele "CT/CT/CT" que a planilha usa
// como vazio) conta como "sem data nenhuma": só entra na sequência cedo se
// bater a matéria-prima de alguma OP que TEM data — senão vai pro final.
function ordenarPorDataCorteComAgrupamentoMP(lista) {
    const valorData = op => { const d = op.dataCorte ? new Date(op.dataCorte).getTime() : NaN; return isNaN(d) ? Infinity : d; };
    const porData = [...lista].sort((a, b) => valorData(a) - valorData(b));
    const blocos = [];
    porData.forEach(op => {
        const mp = op.codigoMP || 'SEM-MP';
        let blocoAlvo = blocos.find(b => b.mp === mp);
        if (blocoAlvo) blocoAlvo.itens.push(op);
        else blocos.push({ mp, itens: [op] });
    });
    return blocos.flatMap(b => b.itens);
}

let modoOrdenacaoSequenciamentoFifo = 'diasParado'; // fica lembrado enquanto o sistema está aberto

function gerarSequenciamentoFifo() {
    const etapa = parseInt($('filtroEtapaSequenciamento').value);
    modoOrdenacaoSequenciamentoFifo = $('modoOrdenacaoSequenciamento') ? $('modoOrdenacaoSequenciamento').value : modoOrdenacaoSequenciamentoFifo;
    const ordenar = modoOrdenacaoSequenciamentoFifo === 'dataCorte' ? ordenarPorDataCorteComAgrupamentoMP : ordenarPorFifoComAgrupamentoMP;
    const candidatas = bancoDadosOPs.filter(op => op.etapa === etapa);

    const estrelas = ordenar(candidatas.filter(op => op.prioridade));
    const normais = ordenar(candidatas.filter(op => !op.prioridade));
    const sequencia = [...estrelas, ...normais];
    ultimoSequenciamentoFifoGerado = sequencia;

    const linhas = sequencia.map((op, i) => `
        <tr>
            <td style="font-weight:900; color:var(--cor-sugestao);">${i + 1}º</td>
            <td>${op.prioridade ? '<i class="fas fa-star" style="color:var(--cor-selecao);"></i>' : ''}</td>
            <td><strong>${op.id}</strong></td>
            <td>${op.ciclo}</td>
            <td><span style="background:var(--bg-painel); padding:2px 6px; border-radius:4px; font-size:0.85em; font-weight:bold;">${op.codigoMP || 'SEM-MP'}</span></td>
            <td style="text-align:right;">${op.qtd}</td>
            ${modoOrdenacaoSequenciamentoFifo === 'dataCorte'
                ? `<td>${formatarDataBR(op.dataCorte) || '<span style="color:var(--texto-secundario);">sem data</span>'}</td>`
                : `<td style="text-align:right; color:${(op.diasLocal || 0) >= 3 ? 'var(--cor-alerta)' : 'var(--texto-cor)'}; font-weight:bold;">${op.diasLocal || 0}</td>`}
        </tr>
    `).join('');

    const rotuloColuna = modoOrdenacaoSequenciamentoFifo === 'dataCorte' ? 'DT. CORTE' : 'DIAS PARADO';
    const explicacaoModo = modoOrdenacaoSequenciamentoFifo === 'dataCorte'
        ? 'ordenadas por data de corte, com matéria-prima repetida já agrupada (mesmo quando a data delas é mais pra frente).'
        : 'ordenadas por dias parado, com matéria-prima repetida já agrupada.';

    $('resultadoSequenciamentoFifo').innerHTML = sequencia.length === 0
        ? `<div class="tabela-vazia">Nenhuma OP encontrada em <strong>${nomesEtapas[etapa]}</strong>.</div>`
        : `
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:10px;">
            <span class="pill" style="background:var(--cor-sugestao); font-size:11px;">${nomesEtapas[etapa]}</span>
            <span style="font-size:11px; color:var(--texto-secundario);">${sequencia.length} OP(s) — ${explicacaoModo}</span>
        </div>
        <table class="tabela-dados">
            <thead><tr><th>ORDEM</th><th></th><th>OP</th><th>CICLO</th><th>MATÉRIA-PRIMA</th><th style="text-align:right;">PEÇAS</th><th>${rotuloColuna}</th></tr></thead>
            <tbody>${linhas}</tbody>
        </table>
        <button onclick="copiarSequenciamentoFifo()" class="btn btn-acao" style="margin-top:12px; width:100%;"><i class="fas fa-copy"></i> COPIAR LISTA</button>
        `;
}

function copiarSequenciamentoFifo() {
    if (!ultimoSequenciamentoFifoGerado || !ultimoSequenciamentoFifoGerado.length) return;
    const texto = ultimoSequenciamentoFifoGerado.map((op, i) => {
        const infoOrdenacao = modoOrdenacaoSequenciamentoFifo === 'dataCorte'
            ? `corte ${formatarDataBR(op.dataCorte) || 'sem data'}`
            : `${op.diasLocal || 0} dias parado`;
        return `${i + 1}º - OP ${op.id} | Ciclo ${op.ciclo} | MP ${op.codigoMP || 'SEM-MP'} | ${op.qtd} pçs | ${infoOrdenacao}${op.prioridade ? ' | ⭐ PRIORIDADE' : ''}`;
    }).join('\n');
    navigator.clipboard.writeText(texto).then(() => showToast("<i class='fas fa-check'></i> Sequência copiada!"));
}

// =========================================================================
// ❓ GUIA DO SISTEMA — resumo do que cada parte faz
// =========================================================================
function abrirGuiaSistema() {
    const secoes = [
        {
            titulo: 'MENU ANÁLISE (cabeçalho)', cor: 'var(--cor-alerta)', icone: 'fa-magnifying-glass-chart',
            itens: [
                '<strong>Gargalo</strong> — ranking dos setores mais travados (peso = volume + dias parado + urgência de pedido vinculado).',
                '<strong>Sequenciamento FIFO</strong> — ordena as OPs de um setor por quem está parado há mais tempo, agrupando matéria-prima repetida.',
                '<strong>Agrupar por Referência</strong> — mostra referências com 2+ OPs entre Programação e Análise de Medidas, pra facilitar separar matéria-prima de uma vez.',
            ]
        },
        {
            titulo: 'FILA GERAL', cor: 'var(--cor-fila)', icone: 'fa-table-list',
            itens: [
                '<strong>Painel de Visão Geral</strong> (5 cartões no topo) — clicáveis, levam direto pra aba/análise correspondente; acendem um brilho quando têm algo urgente.',
                'Tabela com todas as OPs, coloridas por status: atraso, prazo, FIFO, ou vinculada a pedido.',
            ]
        },
        {
            titulo: 'PEDIDOS PENDENTES', cor: '#A83A42', icone: 'fa-clipboard-list',
            itens: [
                '<strong>Buscar Pedido Específico</strong> (topo da aba) — mostra cada tamanho que falta, quais OPs já existem cobrindo, e (se a Grade foi importada) o local exato de cada uma e se o tamanho bate de verdade.',
                'Coluna CHEGADA é clicável — ordena por data.',
            ]
        },
        {
            titulo: 'FILA DE CORTE', cor: 'var(--cor-sugestao)', icone: 'fa-scissors',
            itens: [
                '"Dias Fila" = peças paradas ÷ média diária cortada; "Dias Fila Corte" soma só Enfesto + Corte.',
                'Botão de baixar imagem — tira um print do painel inteiro.',
            ]
        },
        {
            titulo: 'CABEÇALHO E SISTEMA', cor: 'var(--cor-primaria)', icone: 'fa-gear',
            itens: [
                '<strong>Busca Global</strong> (lupa, ou Ctrl+K) — por número de OP, ciclo, ou referência (traz todas as OPs daquela referência).',
                '<strong>SINCRONIZAR</strong> — depois de importar, abre sozinho um "Balanço da Sincronização" mostrando quem mudou de setor, quem é novo, quem saiu da planilha.',
                '<strong>Menu IMPORTAR</strong> — Grade (tamanho/local por OP) e Pedidos (o que falta produzir).',
                '<strong>Menu SISTEMA</strong> — Modo TV, Prioridade de Clientes, Backup (automático toda sexta também), Limpar Dados.',
                'Indicadores de <strong>"última atualização"</strong> — em cada fonte de dado, avisam quando foi a última vez que ela foi importada (fica vermelho depois de alguns dias).',
                '<strong>Console de depuração</strong> — alcinha na borda direita da tela; mostra erros e avisos técnicos, com botão de copiar.',
            ]
        },
    ];

    const secoesHtml = secoes.map(s => `
        <div style="margin-bottom:18px;">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px; padding-bottom:6px; border-bottom:2px solid ${s.cor};">
                <i class="fas ${s.icone}" style="color:${s.cor};"></i>
                <strong style="font-size:13px; letter-spacing:0.3px;">${s.titulo}</strong>
            </div>
            <ul style="margin:0; padding-left:20px; font-size:12px; line-height:1.9; color:var(--texto-cor);">
                ${s.itens.map(i => `<li>${i}</li>`).join('')}
            </ul>
        </div>
    `).join('');

    $('modalGuiaSistema').innerHTML = `
        <div class="modal-card" style="width:680px; max-width:92vw; border-top:5px solid var(--cor-sugestao); max-height:88vh;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; border-bottom:2px solid var(--borda-cor); padding-bottom:10px; flex-shrink:0;">
                <h2 style="margin:0; color:var(--texto-cor); display:flex; align-items:center; gap:10px; font-size:16px;">
                    <i class="fas fa-circle-question" style="color:var(--cor-sugestao);"></i> GUIA DO SISTEMA
                </h2>
                <button onclick="fecharModais()" class="modal-fechar-btn"><i class="fas fa-times"></i></button>
            </div>
            <div style="overflow-y:auto; flex:1; padding-right:4px;">
                ${secoesHtml}
            </div>
        </div>
    `;
    $('modalGuiaSistema').style.display = 'flex';
}

