// =========================================================================
// 📦 ANÁLISE DE PEDIDOS — TELA (aba "ANÁLISE PEDIDOS")
// Visões = abas da planilha: PAINEL ATRASOS, ALOCAÇÃO, FALTAS SEM OP, OPs A PROGRAMAR, CONSULTA PEDIDO e
// CONFIGURAÇÃO (os campos amarelos). O cálculo é do motor.js; aqui só desenha, filtra e exporta.
// Tabelas grandes mostram as primeiras linhas (LIMITE_LINHAS_AP) — a busca filtra tudo e o BAIXAR EXCEL leva tudo.
// =========================================================================
const LIMITE_LINHAS_AP = 400;
const estadoAP = { carregado: false, pedidos: null, ocupacao: null, saldo: null, saldoRef: null, estados: null, modo: null, simulacao: null, pedidosEfetivos: null, meta: {}, configNuvem: null, nuvem: '', resultado: null, visao: 'painel', busca: {}, posDe: 0, posAte: 19, consulta: { pedido: '', filtro: 'todas' } };

// ---------- formatação ----------
const fmtNAP = (v, dec = 0) => (v === '' || v === null || v === undefined || !isFinite(v)) ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const fmtDataAP = s => { if (!s || typeof s !== 'number') return s ? escHtml(s) : ''; const d = MotorAnalisePedidos.dataDeSerial(s); return d ? d.toLocaleDateString('pt-BR') : ''; };
const fmtPctAP = v => (v === '' || v === null || v === undefined) ? '' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
const fmtRSAP = v => (v === '' || v === null || v === undefined) ? '' : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const COR_STATUS_AP = { 'Coberto': 'var(--cor-despacho)', 'Coberto por OP': 'var(--cor-despacho)', 'Fecha': 'var(--cor-despacho)', 'Parcial': '#B8862A', 'OP insuficiente': '#B8862A', 'Sem OP': 'var(--cor-alerta)', 'Sem nenhuma OP': 'var(--cor-alerta)', 'Bloqueado (fora)': 'var(--texto-secundario)' };
const pillAP = s => s ? `<span class="pill" style="background:${COR_STATUS_AP[s] || 'var(--cor-historico)'}; color:white;">${escHtml(s)}</span>` : '';
const linkPedidoAP = p => `<a href="#" class="ap-link-pedido" data-pedido="${escHtml(p)}" title="Consultar este pedido">${escHtml(p)}</a>`;
const hojeSerialAP = () => MotorAnalisePedidos.serialDeData(new Date());
const ehAdminAP = () => papelUsuarioAtual === 'admin';
// Configuração usada no cálculo: o admin usa a dele (é quem decide); quem só vê usa a que o admin publicou.
function configAP() { return (!ehAdminAP() && estadoAP.configNuvem) ? obterConfigAnalisePedidos(estadoAP.configNuvem) : obterConfigAnalisePedidos(); }

// Colunas: { t: título, v: linha => valor bruto (vai pro Excel), h?: linha => html, f?: 'n'|'n1'|'data'|'pct'|'rs', num?: alinhar à direita }
function celulaAP(c, r) {
    if (c.h) return c.h(r);
    const v = c.v(r);
    switch (c.f) {
        case 'n': return fmtNAP(v); case 'n1': return fmtNAP(v, 1); case 'data': return fmtDataAP(v);
        case 'pct': return fmtPctAP(v); case 'rs': return fmtRSAP(v); default: return escHtml(v);
    }
}
function textoBuscaAP(cols, r) { return cols.map(c => { const v = c.v(r); return c.f === 'data' ? fmtDataAP(v) : String(v === null || v === undefined ? '' : v); }).join(' ').toUpperCase(); }
function filtrarAP(id, cols, linhas) {
    const termo = (estadoAP.busca[id] || '').trim().toUpperCase();
    if (!termo) return linhas;
    const partes = termo.split(/\s+/);
    return linhas.filter(r => { const t = textoBuscaAP(cols, r); return partes.every(p => t.includes(p)); });
}
// Bloco de tabela com busca, contador e BAIXAR EXCEL
function blocoTabelaAP(id, titulo, cols, linhas, cor, extra) {
    return `<div class="secao ap-secao">
        <div class="secao-header${cor === 'var(--cor-alerta)' ? ' tom-alerta' : (cor === 'var(--cor-despacho)' ? ' tom-ok' : '')}"><span>${titulo}</span><span id="apCont-${id}"></span></div>
        <div class="ap-ferramentas">
            <input type="search" class="ap-busca" data-tabela="${id}" placeholder="Buscar (pedido, referência, cliente, OP...)" value="${escHtml(estadoAP.busca[id] || '')}">
            <button class="btn ap-excel" data-tabela="${id}"><i class="fas fa-file-excel"></i> BAIXAR EXCEL</button>${extra || ''}
        </div>
        <div class="secao-corpo ap-tabela-wrap" id="apTab-${id}"></div>
    </div>`;
}
// Soma das colunas marcadas com `soma` (true, ou uma função que devolve a chave pra somar UMA vez por chave — ex.: R$
// do pedido numa tabela com uma linha por item). Mostrada no cabeçalho e acompanha a busca.
function htmlSomasAP(cols, linhas) {
    const partes = cols.filter(c => c.soma).map(c => {
        const vistos = new Set(); let total = 0;
        for (const r of linhas) {
            if (typeof c.soma === 'function') { const k = String(c.soma(r)); if (vistos.has(k)) continue; vistos.add(k); }
            const v = Number(c.v(r)); if (isFinite(v)) total += v;
        }
        return `<span class="ap-soma">${escHtml(c.tTela || c.t)}: <strong>${c.f === 'rs' ? fmtRSAP(total) : fmtNAP(total, c.f === 'n1' ? 1 : 0)}</strong></span>`;
    });
    return partes.length ? `<span class="ap-somas">${partes.join('')}</span>` : '';
}
const tabelasAP = {};   // id → { cols, linhas, nome }
function registrarTabelaAP(id, cols, linhas, nome) { tabelasAP[id] = { cols, linhas, nome }; }
function desenharTabelaAP(id) {
    const t = tabelasAP[id], el = $('apTab-' + id); if (!t || !el) return;
    const f = filtrarAP(id, t.cols, t.linhas), mostra = f.slice(0, LIMITE_LINHAS_AP);
    const vis = t.cols.filter(c => !c.soExcel), cl = c => { const k = [c.num ? 'num' : '', c.cls || ''].filter(Boolean).join(' '); return k ? ` class="${k}"` : ''; };
    el.innerHTML = `<table class="tabela-dados ap-tabela"><thead><tr>${vis.map(c => `<th${cl(c)}>${escHtml(c.tTela || c.t)}</th>`).join('')}</tr></thead>
        <tbody>${mostra.length ? mostra.map(r => `<tr>${vis.map(c => `<td${cl(c)}>${celulaAP(c, r)}</td>`).join('')}</tr>`).join('')
            : `<tr><td colspan="${vis.length}" class="tabela-vazia">Nada encontrado.</td></tr>`}</tbody></table>
        ${f.length > mostra.length ? `<div class="ap-aviso-limite">Mostrando ${fmtNAP(mostra.length)} de ${fmtNAP(f.length)} linhas — use a busca para achar o que precisa, ou BAIXAR EXCEL para ver todas.</div>` : ''}`;
    const cont = $('apCont-' + id);
    if (cont) cont.innerHTML = htmlSomasAP(t.cols, f) + `<span class="ap-cont-linhas">${f.length === t.linhas.length ? fmtNAP(f.length) : `${fmtNAP(f.length)} de ${fmtNAP(t.linhas.length)}`} linhas</span>`;
}
function baixarExcelTabelaAP(id) {
    const t = tabelasAP[id]; if (!t || !exigirBibliotecaExcel()) return;
    const f = filtrarAP(id, t.cols, t.linhas);
    const aoa = [t.cols.map(c => c.t), ...f.map(r => t.cols.map(c => { const v = c.v(r); return c.f === 'data' && typeof v === 'number' ? MotorAnalisePedidos.dataDeSerial(v) : (v === null || v === undefined ? '' : v); }))];
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true }); ws['!cols'] = t.cols.map(c => ({ wch: Math.min(60, Math.max(8, c.t.length + 2)) }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, t.nome.slice(0, 31));
    XLSX.writeFile(wb, `analise-pedidos-${t.nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
function diasNoLocalAP(rot, local) {
    const m = estadoAP.mapaDias; if (!m) return '';
    const d = m.get(String(rot).toUpperCase() + '|' + String(local).toUpperCase()); return d === undefined ? '' : d;
}
// OPs usadas numa linha de pedido: uma OP por linha — número, peças, local e etapa alinhados.
// opsUsadas = "111-3415-3, 111-4489-5"; locaisOps = "111-3415: SLV ACABAMENTO [E18] | 111-4489: SLV AGUARD ... [E16]"
function htmlListaOPsAP(opsUsadas, locaisOps) {
    if (!opsUsadas) return '<span class="ap-op-vazio">—</span>';
    const locais = new Map();
    String(locaisOps || '').split(' | ').forEach(s => {
        const m = s.match(/^(.+?): (.*) \[E(\d+)\]$/);
        if (m) { if (!locais.has(m[1])) locais.set(m[1], []); locais.get(m[1]).push({ local: m[2], et: m[3] }); }
    });
    return '<div class="ap-ops">' + String(opsUsadas).split(', ').map(parte => {
        const m = parte.match(/^(.*)-(\d+(?:\.\d+)?)$/), rot = m ? m[1] : parte, q = m ? Number(m[2]) : '';
        return (locais.get(rot) || [{ local: '', et: '' }]).map((l, i) => { const d = diasNoLocalAP(rot, l.local); return `<div class="ap-op-linha">
            <span class="ap-op-num">${i ? '' : escHtml(rot)}</span><span class="ap-op-qtd">${i || q === '' ? '' : fmtNAP(q) + ' pç'}</span>
            <span class="ap-op-local">${escHtml(l.local)}</span><span class="ap-op-dias" title="Dias que a OP está neste local">${d === '' ? '' : fmtNAP(d) + ' d'}</span>${l.et !== '' ? `<span class="ap-op-etapa" title="Etapa ${l.et}: ${escHtml(MotorAnalisePedidos.NOMES_POSICAO[l.et] || '')}">E${l.et}</span>` : '<span></span>'}</div>`; }).join('');
    }).join('') + '</div>';
}
const cartaoAP = (rotulo, numero, detalhe, cor) => `<div class="card-resumo" style="border-top:4px solid ${cor}; cursor:default;"><div class="cr-rotulo">${rotulo}</div><div class="cr-numero">${numero}</div><div class="cr-detalhe">${detalhe || ''}</div></div>`;

// ---------- ciclo de vida ----------
async function abrirAbaAnalisePedidos() {
    if (!estadoAP.carregado) {
        $('apConteudo').innerHTML = '<div class="ap-vazio"><i class="fas fa-spinner fa-spin"></i> Carregando as bases salvas…</div>';
        const [p, o, m, cn, sd, sr] = await Promise.all([lerBaseAnalisePedidos('pedidos'), lerBaseAnalisePedidos('ocupacao'), lerBaseAnalisePedidos('meta'), lerBaseAnalisePedidos('configNuvem'), lerBaseAnalisePedidos('saldo'), lerBaseAnalisePedidos('saldoRef')]);
        estadoAP.pedidos = p; estadoAP.ocupacao = o; estadoAP.meta = m || {}; estadoAP.configNuvem = cn; estadoAP.saldo = sd; estadoAP.saldoRef = sr; estadoAP.carregado = true;
        estadoAP.estados = await lerBaseAnalisePedidos('estados');
    }
    recalcularAnalisePedidos();
    renderizarAnalisePedidos();
    await atualizarAnalisePedidosDaNuvem();
}
// Confere se tem versão mais nova publicada. Quem só vê sempre segue a nuvem; o admin só baixa se não tiver as bases aqui
// (ex.: abriu de outro computador) — senão a versão dele é a que vale.
async function atualizarAnalisePedidosDaNuvem() {
    if (ehAdminAP() && estadoAP.pedidos && estadoAP.ocupacao) return;
    estadoAP.nuvem = 'verificando'; $('apStatusImport').innerHTML = infoBasesAP();
    const m = estadoAP.meta || {};
    const r = await carregarAnalisePedidosDaNuvem({ publicadoEm: m.publicadoEm, basesEm: m.basesEm, temBases: !!(estadoAP.pedidos && estadoAP.ocupacao) });
    estadoAP.nuvem = r ? (r.vazio ? 'vazia' : 'ok') : 'erro';
    if (r && r.atualizou) {
        if (r.pedidos) { estadoAP.pedidos = r.pedidos; estadoAP.ocupacao = r.ocupacao; estadoAP.saldo = r.saldo || null; estadoAP.saldoRef = r.saldoRef || null; estadoAP.estados = r.estados || null; }
        estadoAP.meta = r.meta; estadoAP.configNuvem = r.config || null;
        await salvarBaseAnalisePedidos('meta', estadoAP.meta); await salvarBaseAnalisePedidos('configNuvem', estadoAP.configNuvem);
        if (ehAdminAP() && r.config && !localStorage.getItem('configAnalisePedidos')) salvarConfigAnalisePedidos(r.config);
        recalcularAnalisePedidos();
    } else if (r && r.config && !estadoAP.configNuvem) { estadoAP.configNuvem = r.config; recalcularAnalisePedidos(); }
    renderizarAnalisePedidos();
}
async function publicarAnalisePedidosAP(oQue) {
    if (!ehAdminAP()) return;
    estadoAP.nuvem = 'publicando'; $('apStatusImport').innerHTML = infoBasesAP();
    const cfg = obterConfigAnalisePedidos();
    const r = await publicarAnalisePedidosNuvem(oQue, estadoAP.meta, estadoAP.pedidos, estadoAP.ocupacao, cfg, estadoAP.saldo, estadoAP.saldoRef, estadoAP.estados);
    if (r.ok) { estadoAP.meta = r.meta; estadoAP.configNuvem = cfg; estadoAP.nuvem = 'ok'; await salvarBaseAnalisePedidos('meta', estadoAP.meta); await salvarBaseAnalisePedidos('configNuvem', cfg); }
    else { estadoAP.nuvem = 'falhou'; showToast('<i class="fas fa-triangle-exclamation"></i> Salvo neste computador, mas a publicação na nuvem falhou — clique em PUBLICAR NA NUVEM para tentar de novo.', true, 7000); }
    $('apStatusImport').innerHTML = infoBasesAP();
}
// Modo 'simulacao' (saldo físico redistribuído pela Necessidade Fat.) só existe com o saldo importado; senão 'erp'.
const modoEfetivoAP = () => (estadoAP.saldo && estadoAP.saldo.length && estadoAP.modo !== 'erp') ? 'simulacao' : 'erp';
// ---------- FILTRO GLOBAL (cliente + "Nec. Fat. até o mês") — vale para todas as visões que listam pedidos ----------
// O filtro só limita o que aparece; a alocação do estoque e das OPs continua sendo feita com TODOS os pedidos.
const NOMES_MES_AP = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMesAP = m => { const [a, n] = String(m).split('-'); return (NOMES_MES_AP[Number(n) - 1] || n) + '/' + a; };
const VISOES_COM_FILTRO_AP = ['painel', 'alocacao', 'faltas', 'ops', 'fechados', 'quase', 'ordem', 'gargalo', 'abastecer', 'atrasados', 'comparacao', 'estados'];
function invalidarEscopoAP() { estadoAP.escopoCache = null; estadoAP.resultadoEsc = null; estadoAP.atrasados = null; }
function escopoAP() {
    const f = estadoAP.filtroGlobal || {}; if (!clientesFiltroAP().length && !mesesFiltroAP().length && !f.semBloqueados && !f.estado) return null;
    if (!estadoAP.escopoCache) estadoAP.escopoCache = MotorAnalisePedidos.escopoPedidos(estadoAP.pedidosEfetivos || estadoAP.pedidos || [], f);
    return estadoAP.escopoCache;
}
const filtraEscopoAP = lista => { const e = escopoAP(); return e ? lista.filter(x => e.has(String(x.pedido).toUpperCase())) : lista; };
const mesesFiltroAP = () => ((estadoAP.filtroGlobal || {}).meses || []);
// clientes escolhidos (vários); filtroGlobal.cliente (um só) continua valendo para quem já usava
const clientesFiltroAP = () => { const f = estadoAP.filtroGlobal || {}; return [...new Set([...(f.clientes || []), f.cliente].filter(Boolean))]; };
const tituloEscopoAP = () => { const f = estadoAP.filtroGlobal || {}, ms = mesesFiltroAP(); const cs = clientesFiltroAP(); return (cs.length ? ' — ' + (cs.length > 2 ? cs.length + ' CLIENTES' : cs.join(' + ')) : '') + (ms.length ? ' — NEC. FAT. ' + ms.map(nomeMesAP).join(', ').toUpperCase() : '') + (f.semBloqueados ? ' — SEM BLOQUEADOS' : '') + (f.estado ? ' — ' + f.estado : ''); };
// Resultado da alocação restrito ao escopo (Painel, Alocação, Faltas sem OP, OPs a programar): mesma alocação, só os pedidos do filtro
function resultadoDaVisaoAP(R) {
    const e = escopoAP(); if (!e) return R;
    if (!estadoAP.resultadoEsc) estadoAP.resultadoEsc = MotorAnalisePedidos.calcular(estadoAP.pedidosEfetivos || estadoAP.pedidos, estadoAP.ocupacao, estadoAP.cfgCalc, hojeSerialAP(), e);
    return estadoAP.resultadoEsc;
}
function htmlFiltroGlobalAP() {
    if (!VISOES_COM_FILTRO_AP.includes(estadoAP.visao)) return '';
    const base = estadoAP.pedidosEfetivos || estadoAP.pedidos || [], f = estadoAP.filtroGlobal || {};
    const pend = new Map();   // pedido → { cliente, prev }
    for (const l of base) { if (!(Number(l.pendente) > 0) || (f.semBloqueados && /^bloqueado$/i.test(String(l.situacao || '').trim()))) continue; const k = String(l.pedido).toUpperCase(); if (!pend.has(k)) pend.set(k, { cliente: l.coligador || '', prev: MotorAnalisePedidos.mesDoSerial(MotorAnalisePedidos.dataDoPedido(l)) }); }
    const contaCli = new Map(), meses = new Set(); pend.forEach(v => { if (v.cliente) contaCli.set(v.cliente, (contaCli.get(v.cliente) || 0) + 1); if (v.prev) meses.add(v.prev); });
    const clientes = [...contaCli.keys()].sort((a, b) => contaCli.get(b) - contaCli.get(a) || a.localeCompare(b, 'pt-BR')), listaMeses = [...meses].sort();
    const cliSel = clientesFiltroAP().filter(c => clientes.includes(c)), cli = cliSel.length, mesesSel = mesesFiltroAP().filter(m => listaMeses.includes(m));
    const e = escopoAP(), ativo = !!(cli || mesesSel.length || f.semBloqueados || f.estado);
    const contaEst = new Map(); if ((estadoAP.estados || []).length) { const vis = new Set(); for (const l of base) { const k = String(l.pedido).toUpperCase(); if (vis.has(k) || !(Number(l.pendente) > 0)) continue; vis.add(k); const uf = l.estado || '(sem estado)'; contaEst.set(uf, (contaEst.get(uf) || 0) + 1); } }
    const listaEst = [...contaEst.keys()].sort((a, b) => contaEst.get(b) - contaEst.get(a) || a.localeCompare(b, 'pt-BR'));
    const rotuloMeses = mesesSel.length ? mesesSel.map(nomeMesAP).join(', ') : 'todos os meses';
    return `<div class="ap-filtro-global${ativo ? ' ativo' : ''}"><i class="fas fa-filter"></i>
        <span class="ap-filtro-rotulo" title="Marque um ou mais clientes">Cliente
            <details class="ap-filtro-meses ap-filtro-clientes" id="apFiltroClientes"${estadoAP.filtroClientesAberto ? ' open' : ''}><summary>${!cliSel.length ? 'todos os clientes' : (cliSel.length === 1 ? escHtml(cliSel[0]) : cliSel.length + ' clientes')}</summary>
                <div class="ap-filtro-meses-lista"><input type="search" id="apFiltroCliBusca" placeholder="buscar cliente…" autocomplete="off">
                ${cliSel.length ? '<button class="btn" id="apFiltroCliTodos" style="padding:2px 8px; font-size:12px; margin:4px 6px;">todos os clientes</button>' : ''}
                ${clientes.map(c => `<label data-nome="${escHtml(c.toUpperCase())}"><input type="checkbox" class="ap-filtro-cli" value="${escHtml(c)}"${cliSel.includes(c) ? ' checked' : ''}> ${escHtml(c.length > 44 ? c.slice(0, 43) + '…' : c)} <small>(${fmtNAP(contaCli.get(c))})</small></label>`).join('')}</div>
            </details></span>
        <span class="ap-filtro-rotulo" title="Marque um ou mais meses: só aparecem os pedidos com Necessidade Fat. (ou Prev. Fat.) nesses meses">Nec. Fat.
            <details class="ap-filtro-meses" id="apFiltroMeses"${estadoAP.filtroMesesAberto ? ' open' : ''}><summary>${rotuloMeses}</summary>
                <div class="ap-filtro-meses-lista">${listaMeses.map(m => `<label><input type="checkbox" class="ap-filtro-mes" value="${m}"${mesesSel.includes(m) ? ' checked' : ''}> ${nomeMesAP(m)}</label>`).join('')}</div>
            </details></span>
        ${listaEst.length ? `<label>Estado <select id="apFiltroEstado"><option value="">todos os estados</option>${listaEst.filter(x => x !== '(sem estado)').map(x => `<option value="${escHtml(x)}"${x === f.estado ? ' selected' : ''}>${escHtml(x)} (${fmtNAP(contaEst.get(x))})</option>`).join('')}</select></label>` : ''}
        <label class="ap-filtro-bloq${f.semBloqueados ? ' ativo' : ''}" title="Esconde de todas as visões os pedidos com situação Bloqueado. Só muda o que aparece: a alocação do estoque e das OPs segue a CONFIGURAÇÃO (incluir bloqueados ou não)."><input type="checkbox" id="apFiltroSemBloq"${f.semBloqueados ? ' checked' : ''}> Esconder bloqueados</label>
        ${ativo ? `<span class="ap-filtro-info"><strong>${fmtNAP(e ? e.size : 0)}</strong> pedidos no filtro</span><button class="btn" id="apFiltroLimpar" style="padding:3px 10px; font-size:12px;"><i class="fas fa-xmark"></i> LIMPAR</button>` : '<span class="ap-filtro-info">vale para todas as visões abaixo</span>'}
    </div>`;
}
// Estado (UF) de cada pedido, da base ESTADOS (relatório PEDIDOS DE VENDA A FATURAR): vai em cada linha da BASE PEDIDOS
// antes do cálculo (só na memória), para a prioridade por estado, o filtro e a visão ESTADOS.
function aplicarEstadosAP() {
    const mapa = new Map((estadoAP.estados || []).map(e => [String(e.pedido).trim().toUpperCase(), e.estado || '']));
    for (const l of estadoAP.pedidos || []) l.estado = mapa.get(String(l.pedido || '').trim().toUpperCase()) || '';
}
function recalcularAnalisePedidos() {
    estadoAP.baseEstadosSemPrioridade = null;
    estadoAP.resultado = null; estadoAP.simulacao = null; estadoAP.necAbast = null; estadoAP.atrasados = null; estadoAP.resultadoEsc = null; estadoAP.escopoCache = null; estadoAP.pedidosEfetivos = estadoAP.pedidos;
    if (!estadoAP.pedidos || !estadoAP.ocupacao) return;
    aplicarEstadosAP();
    estadoAP.mapaDias = MotorAnalisePedidos.diasNoLocal(estadoAP.ocupacao);   // "Dias Local" de cada OP em cada local
    const cfg = { ...configAP(), posicaoDe: estadoAP.posDe, posicaoAte: estadoAP.posAte };
    estadoAP.cfgCalc = modoEfetivoAP() === 'simulacao' ? { ...cfg, desempateERP: true } : cfg;
    const t0 = performance.now();
    if (modoEfetivoAP() === 'simulacao') {
        estadoAP.simulacao = MotorAnalisePedidos.simularEstoque(estadoAP.pedidos, estadoAP.saldo, cfg);
        estadoAP.pedidosEfetivos = estadoAP.simulacao.pedidos;
        estadoAP.resultado = MotorAnalisePedidos.calcular(estadoAP.pedidosEfetivos, estadoAP.ocupacao, { ...cfg, desempateERP: true }, hojeSerialAP());
    } else estadoAP.resultado = MotorAnalisePedidos.calcular(estadoAP.pedidos, estadoAP.ocupacao, cfg, hojeSerialAP());
    registrarLogDebug('log', [`Análise de pedidos (${modoEfetivoAP()}) recalculada em ${Math.round(performance.now() - t0)} ms`]);
    atualizarAtrasoPorOPDaAnalise();   // dias de atraso por OP → Sequência do ENFESTO
}
async function importarAnalisePedidos(input) {
    if (!exigirAdmin('importar as bases da análise de pedidos')) { input.value = ''; return; }
    if (!exigirBibliotecaExcel()) { input.value = ''; return; }
    const arquivos = [...input.files]; if (!arquivos.length) return;
    $('apStatusImport').innerHTML = '<i class="fas fa-spinner fa-spin"></i> Lendo…';
    const msgs = [], agora = new Date().toISOString();
    try {
        for (const arq of arquivos) {
            const r = await lerArquivoAnalisePedidosAP(arq);
            if (r.pedidos) { estadoAP.pedidos = r.pedidos; estadoAP.meta.pedidos = { arquivo: arq.name, aba: r.abaPedidos, linhas: r.pedidos.length, em: agora }; await salvarBaseAnalisePedidos('pedidos', r.pedidos); msgs.push(`BASE PEDIDOS: ${fmtNAP(r.pedidos.length)} linhas`); }
            if (r.ocupacao) { estadoAP.ocupacao = r.ocupacao; estadoAP.meta.ocupacao = { arquivo: arq.name, aba: r.abaOcupacao, linhas: r.ocupacao.length, em: agora }; await salvarBaseAnalisePedidos('ocupacao', r.ocupacao); msgs.push(`BASE OCUPAÇÃO: ${fmtNAP(r.ocupacao.length)} linhas`); }
            if (r.saldo) { estadoAP.saldo = r.saldo; estadoAP.meta.saldo = { arquivo: arq.name, aba: r.abaSaldo, linhas: r.saldo.length, em: agora }; await salvarBaseAnalisePedidos('saldo', r.saldo); msgs.push(`SALDO FÍSICO: ${fmtNAP(r.saldo.length)} linhas`); estadoAP.modo = null; }
            if (r.saldoRef) { estadoAP.saldoRef = r.saldoRef; estadoAP.meta.saldoRef = { arquivo: arq.name, aba: r.abaSaldoRef, linhas: r.saldoRef.length, em: agora }; await salvarBaseAnalisePedidos('saldoRef', r.saldoRef); msgs.push(`SALDO POR REFERÊNCIA: ${fmtNAP(r.saldoRef.length)} linhas`); }
            if (r.estados) { estadoAP.estados = r.estados; estadoAP.meta.estados = { arquivo: arq.name, aba: r.abaEstados, linhas: r.estados.length, em: agora }; await salvarBaseAnalisePedidos('estados', r.estados); msgs.push(`ESTADOS: ${fmtNAP(r.estados.length)} linhas`); }
            if (!r.pedidos && !r.ocupacao && !r.saldo && !r.saldoRef && !r.estados) {
                const falt = [...(r.erroPedidos || []), ...(r.erroOcupacao || [])].map(c => NOMES_CAMPOS_AP[c] || c);
                msgs.push(`"${arq.name}": não reconheci nenhuma das bases${falt.length ? ' — faltou a coluna ' + falt.join(', ') : ''}.`);
            }
        }
        const importouAlgo = msgs.some(m => /linhas$/.test(m));
        if (importouAlgo) estadoAP.meta.basesEm = agora;
        await salvarBaseAnalisePedidos('meta', estadoAP.meta);
        estadoAP.carregado = true;
        recalcularAnalisePedidos(); renderizarAnalisePedidos();
        showToast('<i class="fas fa-check"></i> ' + escHtml(msgs.join(' · ')), !importouAlgo, 6000);
        if (importouAlgo && estadoAP.pedidos && estadoAP.ocupacao) publicarAnalisePedidosAP('tudo');
    } catch (e) {
        registrarLogDebug('error', ['Falha ao importar base da análise de pedidos: ' + e.message]);
        showToast('<i class="fas fa-triangle-exclamation"></i> Não consegui ler o arquivo: ' + escHtml(e.message), true, 6000);
    } finally { input.value = ''; }
}

// ---------- desenho ----------
function infoBasesAP() {
    const m = estadoAP.meta || {};
    const quando = x => new Date(x).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const nuvem = { verificando: '<i class="fas fa-spinner fa-spin"></i> conferindo a nuvem…', publicando: '<i class="fas fa-spinner fa-spin"></i> publicando…',
        erro: '<span style="color:var(--cor-alerta);">sem conexão com a nuvem — mostrando a última cópia deste computador</span>',
        falhou: '<span style="color:var(--cor-alerta);">publicação falhou</span>', vazia: 'nada publicado ainda' }[estadoAP.nuvem]
        || (m.publicadoEm ? `publicado ${quando(m.publicadoEm)}${m.publicadoPor ? ' por ' + escHtml(m.publicadoPor) : ''}` : 'não publicado');
    // Só o horário da publicação na tela (pedido do usuário); o detalhe das bases fica no "passar o mouse".
    // O botão PUBLICAR NA NUVEM só aparece quando precisa (a importação já publica sozinha): falhou ou ainda não publicado.
    const precisaPublicar = ['falhou', 'vazia'].includes(estadoAP.nuvem) || (!m.publicadoEm && estadoAP.nuvem !== 'verificando' && estadoAP.nuvem !== 'publicando');
    const botaoPublicar = ehAdminAP() && estadoAP.pedidos && estadoAP.ocupacao && precisaPublicar ? ' <button class="btn" id="apBtnPublicar" style="padding:3px 9px; font-size:12px;"><i class="fas fa-cloud-arrow-up"></i> PUBLICAR NA NUVEM</button>' : '';
    const txtF = x => x ? `${x.arquivo} · ${fmtNAP(x.linhas)} linhas · ${quando(x.em)}` : 'não importada';
    const detalhe = `BASE PEDIDOS: ${txtF(m.pedidos)}\nBASE OCUPAÇÃO: ${txtF(m.ocupacao)}\nSALDO FÍSICO: ${m.saldo ? txtF(m.saldo) : 'não importado'}\nSALDO POR REFERÊNCIA: ${m.saldoRef ? txtF(m.saldoRef) : 'não importado'}\nESTADOS: ${m.estados ? txtF(m.estados) : 'não importado'}`;
    return `<div class="ap-bases" title="${escHtml(detalhe)}"><span><strong>ATUALIZADO:</strong> ${nuvem}${botaoPublicar}</span></div>`;
}
function renderizarAnalisePedidos() {
    const el = $('apConteudo'); if (!el) return;
    if (papelUsuarioAtual === 'remessa') estadoAP.visao = 'remessas';   // esse papel só enxerga a lista de remessas
    const modo = modoEfetivoAP(), temSaldo = !!(estadoAP.saldo && estadoAP.saldo.length);
    if (estadoAP.visao === 'comparacao' && modo !== 'simulacao') estadoAP.visao = 'painel';
    // menu em 2 níveis: o grupo da visão aberta fica marcado e mostra só as visões dele
    $$('.ap-nav button[data-visao]').forEach(b => b.classList.toggle('ativo', b.dataset.visao === estadoAP.visao));
    const subAtiva = document.querySelector(`.ap-nav-sub [data-visao="${estadoAP.visao}"]`), grupoAtivo = subAtiva ? subAtiva.closest('.ap-nav-sub').dataset.sub : '';
    if (grupoAtivo) (estadoAP.ultimaDoGrupo = estadoAP.ultimaDoGrupo || {})[grupoAtivo] = estadoAP.visao;
    $$('.ap-nav button[data-grupo]').forEach(b => b.classList.toggle('ativo', b.dataset.grupo === grupoAtivo));
    $$('.ap-nav-sub').forEach(d => d.classList.toggle('aberta', d.dataset.sub === grupoAtivo));
    if ($('apNavComparacao')) $('apNavComparacao').style.display = modo === 'simulacao' ? '' : 'none';
    $('apStatusImport').innerHTML = infoBasesAP();
    if ($('apModo')) $('apModo').innerHTML = `<span class="ap-modo-rotulo">BASE DO CÁLCULO:</span>
        <button data-modo="simulacao" class="${modo === 'simulacao' ? 'ativo' : ''}"${temSaldo ? '' : ' disabled title="Importe o saldo físico (relatório POR_REFERENCIA_PRODUTO) para habilitar"'}><i class="fas fa-flask"></i> SIMULAÇÃO: saldo físico por Necessidade Fat.</button>
        <button data-modo="erp" class="${modo === 'erp' ? 'ativo' : ''}"><i class="fas fa-building"></i> ERP: falta de estoque do ERP (planilha original)</button>`;
    if (estadoAP.visao === 'config') { el.innerHTML = htmlConfigAP(); return; }
    const R = estadoAP.resultado;
    if (!R) {
        el.innerHTML = ehAdminAP()
            ? `<div class="ap-vazio"><i class="fas fa-file-import" style="font-size:28px; color:var(--cor-roxo);"></i>
                <p><strong>Importe as duas bases para começar.</strong></p>
                <p>Pode ser a própria <strong>PLANILHA_ANALISE_PEDIDOS.xlsx</strong> (o sistema pega as abas BASE PEDIDOS e BASE OCUPAÇÃO) ou os dois relatórios separados — selecione os dois arquivos de uma vez. Junto pode ir o <strong>saldo físico</strong> (relatório POR_REFERENCIA_PRODUTO), que habilita a simulação por Necessidade de Faturamento. Ao importar, a análise é publicada na nuvem para quem tem acesso.</p>
                <p style="color:var(--texto-secundario); font-size:12px;">BASE PEDIDOS precisa das colunas Pedido, Situação, Referência, Cor, Tam, Pendente e Falta Estoque. BASE OCUPAÇÃO precisa de Ciclo, OP, Referência, Cor, Tam, Qt OP Local e Descrição Local. SALDO precisa de Produto e Estoque Físico (exporte com "in_matprima é F ou T" para vir a revenda).</p></div>`
            : `<div class="ap-vazio"><i class="fas fa-cloud" style="font-size:28px; color:var(--cor-roxo);"></i>
                <p><strong>${estadoAP.nuvem === 'verificando' ? 'Buscando a análise publicada…' : (estadoAP.nuvem === 'erro' ? 'Não consegui buscar a análise na nuvem.' : 'O admin ainda não publicou a análise de pedidos.')}</strong></p>
                <p style="color:var(--texto-secundario);">${estadoAP.nuvem === 'erro' ? 'Confira a internet e abra a aba de novo.' : 'Assim que ele importar as bases, ela aparece aqui.'}</p></div>`;
        return;
    }
    const aviso = R.locaisSemEtapa.length && ehAdminAP() ? `<div class="ap-alerta"><i class="fas fa-triangle-exclamation"></i> ${R.locaisSemEtapa.length} local(is) da BASE OCUPAÇÃO sem etapa cadastrada (contam como posição 0, gastos por último): ${escHtml(R.locaisSemEtapa.slice(0, 6).join(', '))}${R.locaisSemEtapa.length > 6 ? '…' : ''} — ajuste em <a href="#" data-ir-visao="config">CONFIGURAÇÃO</a>.</div>` : '';
    const Rv = resultadoDaVisaoAP(R);
    const html = { painel: () => htmlPainelAP(Rv), alocacao: () => htmlAlocacaoAP(Rv), faltas: () => htmlFaltasAP(Rv), ops: () => htmlOPsAP(Rv), consulta: htmlConsultaAP, comparacao: htmlComparacaoAP, estados: () => htmlEstadosAP(Rv), fechados: htmlFechadosAP, quase: htmlQuaseAP, ordem: htmlOrdemAP, gargalo: htmlGargaloLocalAP, abastecer: htmlAbastecerAP, atrasados: htmlAtrasadosAP, remessas: htmlRemessasAP }[estadoAP.visao] || htmlPainelAP;
    el.innerHTML = aviso + htmlFiltroGlobalAP() + html(R);   // a nota da Simulação/ERP saiu da tela (pedido do usuário)
    Object.keys(tabelasAP).forEach(id => { if ($('apTab-' + id)) desenharTabelaAP(id); });
}

function htmlPainelAP(R) {
    const i = R.indicadoresPainel;
    registrarTabelaAP('painel', [
        { t: 'Pedido', v: r => r.pedido, h: r => linkPedidoAP(r.pedido) }, { t: 'Cliente (Coligador)', v: r => r.cliente }, { t: 'Situação', v: r => r.situacao },
        { t: 'Prior', v: r => r.prior, num: 1 }, { t: 'Chegada', v: r => r.chegada, f: 'data' }, { t: 'Nec. Fat. (ou Prev.)', v: r => r.prev, f: 'data' },
        { t: 'Dias atraso', v: r => r.dias, f: 'n', num: 1 }, { t: 'Faixa', v: r => r.faixa }, { t: 'Peças pendentes', v: r => r.pendentes, f: 'n', num: 1 },
        { t: 'Fecha físico', v: r => r.fechaFisico, f: 'n', num: 1 }, { t: '% atendido', v: r => r.pctAtendido, f: 'pct', num: 1 }, { t: 'Peças em falta', v: r => r.falta, f: 'n', num: 1, soma: 1 },
        { t: 'R$ total do pedido', v: r => r.rsTotal, f: 'rs', num: 1, soma: 1 }, { t: 'Restrição faturamento', v: r => r.restricao, cls: 'ap-col-texto' }, { t: 'Peças cobertas por OP', v: r => r.cobertoOP, f: 'n', num: 1 },
        { t: '% fecha c/ OPs', v: r => r.pctComOPs, f: 'pct', num: 1 }, { t: 'Status OPs', v: r => r.statusOPs, h: r => pillAP(r.statusOPs) }, { t: 'R$ em falta', v: r => r.rsFalta, f: 'rs', num: 1, soma: 1 }
    ], R.painel, 'Pedidos atrasados');
    return `<div class="ap-cartoes">
            ${cartaoAP('PEDIDOS NÃO 100% ATENDIDOS', fmtNAP(i.naoAtendidos), 'pendente maior que fecha físico', 'var(--cor-fila)')}
            ${cartaoAP('PEDIDOS ATRASADOS', fmtNAP(i.atrasados), fmtPctAP(i.pctAtrasados) + ' dos não atendidos', 'var(--cor-alerta)')}
            ${cartaoAP('R$ EM FALTA (ATRASADOS)', fmtRSAP(i.rsFaltaAtrasado), 'valor das peças que faltam', 'var(--cor-roxo)')}
            ${cartaoAP('PEÇAS EM FALTA (ATRASADOS)', fmtNAP(i.pecasFaltaAtrasadas), 'data base: ' + fmtDataAP(hojeSerialAP()), '#B8862A')}
        </div>
        <div class="ap-duas-colunas">
            <div class="secao ap-secao"><div class="secao-header tom-alerta"><span>FAIXA DE ATRASO</span></div><div class="secao-corpo">
                <table class="tabela-dados"><thead><tr><th>Faixa</th><th class="num">Nº pedidos</th><th class="num">R$ em falta</th><th class="num">Peças em falta</th><th class="num">R$ total pedidos</th></tr></thead>
                <tbody>${R.faixas.map(f => `<tr><td>${escHtml(f.faixa)}</td><td class="num">${fmtNAP(f.pedidos)}</td><td class="num">${fmtRSAP(f.rsFalta)}</td><td class="num">${fmtNAP(f.pecasFalta)}</td><td class="num">${fmtRSAP(f.rsTotal)}</td></tr>`).join('')}</tbody></table></div></div>
            <div class="secao ap-secao"><div class="secao-header"><span>TOP 10 CLIENTES (R$ EM FALTA ATRASADO)</span></div><div class="secao-corpo">
                <table class="tabela-dados"><thead><tr><th>Cliente</th><th class="num">Nº pedidos</th><th class="num">R$ em falta</th><th class="num">Maior atraso</th></tr></thead>
                <tbody>${R.top10.map(c => `<tr><td>${escHtml(c.cliente)}</td><td class="num">${fmtNAP(c.pedidos)}</td><td class="num">${fmtRSAP(c.rsFalta)}</td><td class="num">${fmtNAP(c.maiorAtraso)} d</td></tr>`).join('') || '<tr><td colspan="4" class="tabela-vazia">Nenhum pedido atrasado.</td></tr>'}</tbody></table></div></div>
        </div>
        ${blocoTabelaAP('painel', 'PEDIDOS ATRASADOS (do mais atrasado para o menos)', tabelasAP.painel.cols, R.painel, 'var(--cor-fila)')}
        <p class="ap-nota">Atrasado = Necessidade Fat. (ou Prev. Fat.) vencida há ${fmtNAP(configAP().atrasoMinimo)}+ dia(s) e Fecha Físico menor que o Pendente. "Peças cobertas por OP" usa a alocação (sem contar a mesma peça duas vezes).</p>`;
}

function htmlAlocacaoAP(R) {
    const i = R.indicadores, cfg = configAP();
    registrarTabelaAP('alocacao', [
        { t: 'Pedido', v: r => r.pedido, h: r => linkPedidoAP(r.pedido) }, { t: 'Cliente (Coligador)', v: r => r.cliente }, { t: 'Situação', v: r => r.situacao },
        { t: 'Nec. Fat. (ou Prev.)', v: r => r.prev, f: 'data' }, { t: 'Dias atraso', v: r => r.diasAtraso, f: 'n', num: 1 }, { t: 'Referência', v: r => r.ref },
        { t: 'Descrição do produto', v: r => r.desc }, { t: 'Cor', v: r => r.cor }, { t: 'Tam', v: r => r.tam }, { t: 'Falta', v: r => r.falta, f: 'n', num: 1, soma: 1 },
        { t: 'Alocado OP', v: r => r.alocado, f: 'n', num: 1, soma: 1 }, { t: 'Descoberto', v: r => r.descoberto, f: 'n', num: 1, soma: 1 }, { t: 'Status', v: r => r.status, h: r => pillAP(r.status) },
        { t: 'OPs usadas (ciclo-OP-peças)', tTela: 'OPs usadas — peças · local · etapa', v: r => r.opsUsadas, h: r => htmlListaOPsAP(r.opsUsadas, r.locaisOps), cls: 'ap-col-ops' },
        { t: 'Local das OPs [etapa]', v: r => r.locaisOps, soExcel: true }
    ], R.alocacao, 'Alocação por linha');
    registrarTabelaAP('resumoOP', [
        { t: 'Ciclo', v: r => r.ciclo }, { t: 'OP', v: r => r.op }, { t: 'Situação OP', v: r => r.situacao }, { t: 'Peças na OP', v: r => r.qtd, f: 'n', num: 1, soma: 1 },
        { t: 'Alocadas', v: r => r.alocado, f: 'n', num: 1, soma: 1 }, { t: 'Sobra', v: r => r.sobra, f: 'n', num: 1, soma: 1 }, { t: 'Linhas atendidas', v: r => r.linhas, f: 'n', num: 1 }, { t: 'Local', v: r => r.locais, cls: 'ap-col-texto' }
    ], R.resumoOP, 'Resumo por OP');
    return `<div class="ap-cartoes">
            ${cartaoAP('LINHAS DE PEDIDO EM FALTA', fmtNAP(i.linhasEmFalta), fmtNAP(i.pecasEmFalta) + ' peças em falta', 'var(--cor-fila)')}
            ${cartaoAP('PEÇAS COBERTAS POR OP', fmtNAP(i.pecasCobertas), fmtPctAP(i.coberturaReal) + ' de cobertura real', 'var(--cor-despacho)')}
            ${cartaoAP('PEÇAS DESCOBERTAS', fmtNAP(i.pecasDescobertas), 'precisam de OP nova', 'var(--cor-alerta)')}
            ${cartaoAP('PEÇAS DE OP SOBRANDO', fmtNAP(i.pecasOPSobrando), 'nas OPs que atendem estes itens', 'var(--cor-roxo)')}
        </div>
        ${blocoTabelaAP('alocacao', 'ALOCAÇÃO POR LINHA DE PEDIDO (ordem de prioridade)', tabelasAP.alocacao.cols, R.alocacao, 'var(--cor-fila)')}
        ${blocoTabelaAP('resumoOP', 'RESUMO POR OP', tabelasAP.resumoOP.cols, R.resumoOP, 'var(--cor-historico)')}
        ${(() => {
            const rm = { ...MotorAnalisePedidos.CONFIG_PADRAO.remessa, ...(cfg.remessa || {}) };
            if (!rm.ativo) return '<p class="ap-nota">Desconto de OPs de remessa: <strong>desligado</strong> (Configuração).</p>';
            registrarTabelaAP('remessa', colsRemessaAP(), R.paresRemessa || [], 'Remessas descontadas');
            return `<p class="ap-nota"><strong>Remessa entre empresas:</strong> OP do ciclo ${escHtml(rm.cicloRemessa)} que é espelho de uma OP ${escHtml(rm.ciclosOriginais)} que ainda existe <strong>não conta</strong> na parte que repete a original; o que ela tem <strong>a mais</strong> (peças que já saíram da original) conta. Quando só sobra a ${escHtml(rm.cicloRemessa)}, ela conta normalmente. A ligação é pela mesma referência/cor e grade — confira a lista abaixo.</p>`
                + blocoTabelaAP('remessa', 'OPs DE REMESSA DESCONTADAS (espelho de uma OP original que ainda existe)', tabelasAP.remessa.cols, R.paresRemessa || [], 'var(--texto-secundario)');
        })()}`;
}

function htmlFaltasAP(R) {
    const i = R.indicadoresFaltas;
    registrarTabelaAP('faltas', [
        { t: 'Referência', v: r => r.ref, h: r => `<a href="#" class="ap-link-ref" data-ref="${escHtml(r.ref)}" title="Ver o abastecimento desta referência">${escHtml(r.ref)}</a>` }, { t: 'Descrição', v: r => r.desc }, { t: 'Cor', v: r => r.cor }, { t: 'Tam', v: r => r.tam },
        { t: 'Falta total', v: r => r.faltaTotal, f: 'n', num: 1, soma: 1 }, { t: 'Peças em OP', v: r => r.pecasOP, f: 'n', num: 1 }, { t: 'Alocado', v: r => r.alocado, f: 'n', num: 1 },
        { t: 'Falta descoberta', v: r => r.descoberto, f: 'n', num: 1, soma: 1 }, { t: 'Nº pedidos', v: r => r.pedidos, f: 'n', num: 1 }, { t: 'Maior atraso (dias)', v: r => r.maiorAtraso, f: 'n', num: 1 },
        { t: 'Situação', v: r => r.situacao, h: r => pillAP(r.situacao) }
    ], R.faltasSemOP, 'Faltas sem OP');
    return `<div class="ap-cartoes">
            ${cartaoAP('ITENS COM FALTA DESCOBERTA', fmtNAP(i.itens), 'referência + tamanho', 'var(--cor-alerta)')}
            ${cartaoAP('PEÇAS DESCOBERTAS', fmtNAP(i.pecasDescobertas), 'necessidade de produção nova', '#B8862A')}
            ${cartaoAP('ITENS SEM NENHUMA OP', fmtNAP(i.semNenhumaOP), 'nem uma OP aberta pra eles', 'var(--cor-roxo)')}
        </div>
        ${blocoTabelaAP('faltas', 'FALTAS SEM OP — NECESSIDADE DE PRODUÇÃO (maior falta primeiro)', tabelasAP.faltas.cols, R.faltasSemOP, 'var(--cor-alerta)')}`;
}

function htmlOPsAP(R) {
    const nomes = MotorAnalisePedidos.NOMES_POSICAO, opt = sel => nomes.map((n, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${i} — ${escHtml(n)}</option>`).join('');
    registrarTabelaAP('ops', [
        { t: 'Prior.', v: r => r.prioridade, num: 1 }, { t: 'Ciclo', v: r => r.ciclo }, { t: 'OP', v: r => r.op }, { t: 'Situação OP', v: r => r.situacao },
        { t: 'Local', v: r => r.local }, { t: 'Posição', v: r => r.posicao, num: 1 }, { t: 'Ref', v: r => r.ref }, { t: 'Descrição', v: r => r.desc }, { t: 'Cor', v: r => r.cor }, { t: 'Tam', v: r => r.tam },
        { t: 'Qtd OP', v: r => r.qtd, f: 'n', num: 1, soma: 1 }, { t: 'Alocado p/ pedidos', v: r => r.alocado, f: 'n', num: 1, soma: 1 }, { t: 'Sobra', v: r => r.sobra, f: 'n', num: 1 },
        { t: 'Linhas atendidas', v: r => r.linhas, f: 'n', num: 1 }, { t: 'Pedidos atendidos', v: r => r.pedidos, cls: 'ap-col-texto' }, { t: 'Prev. Fat. mais antiga', v: r => r.prevMaisAntiga, f: 'data' },
        { t: 'Dias atraso', v: r => r.diasAtraso, f: 'n', num: 1 }
    ], R.opsAProgramar, 'OPs a programar');
    return `<div class="ap-filtros">
            <label>POSIÇÃO DE <select id="apPosDe">${opt(estadoAP.posDe)}</select></label>
            <label>ATÉ <select id="apPosAte">${opt(estadoAP.posAte)}</select></label>
            <span class="ap-nota" style="margin:0;">Uma linha por OP × Ref/Cor/Tam que atende pedidos em falta, ordenada pela Prev. Fat. mais antiga dos pedidos atendidos. Ex.: 0 a 7 = OPs que ainda não chegaram no almoxarifado de tecidos.</span>
        </div>
        ${blocoTabelaAP('ops', 'OPs A PROGRAMAR', tabelasAP.ops.cols, R.opsAProgramar, 'var(--cor-sugestao)')}`;
}

// CONSULTA PEDIDO: usa a mesma conta da visão ALOCAÇÃO (estadoAP.resultado) — o que vem do estoque, o que vem de cada OP reservada
// para o pedido e o que falta de verdade. As outras OPs da mesma grade (de outros pedidos, sobrando ou que não contam) ficam recolhidas.
const COR_GRADE_CONSULTA_AP = { 'No estoque': 'var(--cor-despacho)', 'Estoque + OP': 'var(--cor-sugestao)', 'Vem de OP': 'var(--cor-sugestao)', 'Falta parte': '#B8862A', 'Falta tudo': 'var(--cor-alerta)' };
function htmlConsultaAP() {
    const c = estadoAP.consulta, cfg = configAP(), busca = `<div class="ap-filtros">
            <label>PEDIDO <input type="text" id="apConsultaPedido" value="${escHtml(c.pedido)}" placeholder="nº do pedido" style="width:130px;"></label>
            <button class="btn btn-acao" id="apBtnConsultar"><i class="fas fa-magnifying-glass"></i> CONSULTAR</button>
        </div>`;
    if (!c.pedido) return busca;
    const pedidos = estadoAP.pedidosEfetivos || estadoAP.pedidos, r = MotorAnalisePedidos.consultaPelaAlocacao(pedidos, estadoAP.resultado, c.pedido, cfg);
    if (!r) return busca + `<div class="ap-vazio">Pedido <strong>${escHtml(c.pedido)}</strong> não encontrado na BASE PEDIDOS.</div>`;
    if (!r.grade.length) return busca + `<div class="ap-vazio">O pedido <strong>${escHtml(r.pedido)}</strong> (${escHtml(r.cliente)}) não tem peça pendente.</div>`;
    // ---- resposta em uma frase
    const pior = r.ops[0], nomeEt = o => `${escHtml(o.local)} (etapa ${o.et} — ${escHtml(MotorAnalisePedidos.NOMES_POSICAO[o.et] || '')})`;
    const semOP = r.grade.filter(g => g.falta > 0).length, segura = pior ? ` A OP mais longe de terminar é a <strong>${escHtml(pior.rotulo)}</strong>, em ${nomeEt(pior)}.` : '';
    const [cor, icone, titulo, texto] = r.falta > 0
        ? ['var(--cor-alerta)', 'fa-triangle-exclamation', `NÃO FECHA — FALTAM ${fmtNAP(r.falta)} PEÇAS SEM OP`, r.foraDoCalculo
            ? 'Este pedido está <strong>fora do cálculo</strong> na CONFIGURAÇÃO (bloqueado ou estado excluído), por isso nenhuma OP é reservada para ele.'
            : `${fmtNAP(semOP)} grade(s) sem peça suficiente em estoque nem em OP livre.${segura}`]
        : r.dasOPs > 0 ? ['var(--cor-sugestao)', 'fa-industry', 'FECHA 100% COM ESTOQUE + OPs', `${fmtNAP(r.doEstoque)} peças já estão no estoque e ${fmtNAP(r.dasOPs)} vêm de ${fmtNAP(r.nOPs)} OP(s) reservada(s) para ele.${segura}`]
        : ['var(--cor-despacho)', 'fa-circle-check', 'FECHA 100% COM O ESTOQUE', `As ${fmtNAP(r.pendente)} peças pendentes já estão no estoque.`];
    const dias = r.prev > 0 ? hojeSerialAP() - r.prev : null, pct = v => r.pendente ? v / r.pendente : 0;
    const info = [escHtml(r.situacao), r.prev > 0 ? `Nec. Fat. ${fmtDataAP(r.prev)}${dias > 0 ? ` (<strong style="color:var(--cor-alerta);">${fmtNAP(dias)} dias de atraso</strong>)` : ''}` : '', r.estado ? escHtml(r.estado) : '', r.restricao ? 'Restrição: ' + escHtml(r.restricao) : ''].filter(Boolean).join(' · ');
    // ---- grade (falta → vem de OP → no estoque) com filtro
    const grupos = { todas: ['Todas', () => true], falta: ['Falta', g => g.falta > 0], op: ['Vem de OP', g => g.dasOPs > 0], estoque: ['No estoque', g => g.falta <= 0 && g.dasOPs <= 0] };
    const f = grupos[c.filtro] ? c.filtro : 'todas', peso = g => g.falta > 0 ? 0 : (g.dasOPs > 0 ? 1 : 2), ordenada = [...r.grade].sort((a, b) => peso(a) - peso(b)), mostrar = ordenada.filter(grupos[f][1]);
    registrarTabelaAP('cGrade', [
        { t: 'Referência', v: g => g.ref }, { t: 'Descrição', v: g => g.desc }, { t: 'Cor', v: g => g.cor }, { t: 'Tam', v: g => g.tam },
        { t: 'Pendente', v: g => g.pendente, f: 'n', num: 1, soma: 1 }, { t: 'Do estoque', v: g => g.doEstoque, f: 'n', num: 1, soma: 1 }, { t: 'Das OPs', v: g => g.dasOPs, f: 'n', num: 1, soma: 1 },
        { t: 'Falta', v: g => g.falta, h: g => g.falta > 0 ? `<strong style="color:var(--cor-alerta);">${fmtNAP(g.falta)}</strong>` : '0', f: 'n', num: 1, soma: 1 },
        { t: 'Status', v: g => g.status, h: g => `<span class="pill" style="background:${COR_GRADE_CONSULTA_AP[g.status]}; color:white;">${escHtml(g.status)}</span>` },
        { t: 'OPs (ciclo-OP-peças)', tTela: 'De qual OP vem — peças · local · dias · etapa', v: g => g.opsUsadas, cls: 'ap-col-ops',
            h: g => (g.opsUsadas ? htmlListaOPsAP(g.opsUsadas, g.locaisOps) : (g.falta > 0 ? '' : '<span class="ap-op-vazio">—</span>'))
                + (g.falta > 0 && !r.foraDoCalculo ? `<span class="ap-op-vazio">${g.emOPsDeOutros > 0 ? `faltam ${fmtNAP(g.falta)}: as outras ${fmtNAP(g.emOPsDeOutros)} peças em OP são de pedidos na frente deste` : `faltam ${fmtNAP(g.falta)}: precisa de OP nova`}</span>` : '') },
        { t: 'Local das OPs [etapa]', v: g => g.locaisOps, soExcel: true }, { t: 'Produto', v: g => g.produto, soExcel: true }, { t: 'R$ pendente', v: g => g.rsPendente, f: 'rs', num: 1, soma: 1 }
    ], mostrar, 'Grade ' + r.pedido);
    const botoes = `<span class="ap-consulta-filtro">${Object.entries(grupos).map(([k, [n, fn]]) => { const q = r.grade.filter(fn).length; return `<button class="btn${k === f ? ' ativo' : ''}" data-cfiltro="${k}"${q ? '' : ' disabled'}>${n} (${fmtNAP(q)})</button>`; }).join('')}</span>`;
    // ---- OPs reservadas para o pedido
    registrarTabelaAP('cOps', [
        { t: 'OP', v: o => o.rotulo, h: o => `<strong>${escHtml(o.rotulo)}</strong>${o === pior && r.ops.length > 1 ? ' <span class="pill" style="background:#B8862A; color:white;" title="É a OP mais longe de terminar">segura o pedido</span>' : ''}` },
        { t: 'Peças para este pedido', v: o => o.pecas, f: 'n', num: 1, soma: 1 }, { t: 'Grades', v: o => o.grades, f: 'n', num: 1 }, { t: 'Referências', v: o => o.refs.join(', ') },
        { t: 'Local', v: o => o.local }, { t: 'Etapa', v: o => o.et, h: o => `${o.et} — ${escHtml(MotorAnalisePedidos.NOMES_POSICAO[o.et] || '')}` },
        { t: 'Dias no local', v: o => diasNoLocalAP(o.rotulo, o.local), f: 'n', num: 1 }, { t: 'Situação OP', v: o => o.situacao }
    ], r.ops, 'OPs do pedido ' + r.pedido);
    // ---- demais OPs com a mesma grade
    const usadas = new Set(r.ops.map(o => (o.rotulo + '|' + o.local).toUpperCase()));
    const outras = MotorAnalisePedidos.consultarPedido(pedidos, estadoAP.ocupacao, c.pedido, cfg.ciclosPreferenciais, cfg).ops.filter(o => !usadas.has(`${String(o.ciclo ?? '').trim()}-${String(o.op ?? '').trim()}|${String(o.local ?? '').trim()}`.toUpperCase()));
    registrarTabelaAP('cOutras', [
        { t: 'Referência', v: o => o.ref }, { t: 'Cor', v: o => o.cor }, { t: 'Tam', v: o => o.tam }, { t: 'OP', v: o => `${o.ciclo}-${o.op}` }, { t: 'Peças na OP', v: o => o.qtd, f: 'n', num: 1 },
        { t: 'Local', v: o => o.local }, { t: 'Dias no local', v: o => o.diasLocal, f: 'n', num: 1 }, { t: 'Situação OP', v: o => o.situacao },
        { t: 'Por que não entra', v: o => o.naoConta ? 'Não conta: ' + o.naoConta : 'Reservada para outro pedido ou sobrando' }
    ], outras, 'Outras OPs ' + r.pedido);
    return busca + `<div class="ap-consulta-resposta" style="border-left-color:${cor};">
            <div class="ap-consulta-cab"><strong>PEDIDO ${escHtml(r.pedido)}</strong> — ${escHtml(r.cliente)}<div>${info}</div></div>
            <div class="ap-consulta-titulo" style="color:${cor};"><i class="fas ${icone}"></i> ${titulo}</div><div>${texto}</div>
            <div class="ap-consulta-barra" title="Verde: estoque · Azul: OPs · Vermelho: falta"><i style="width:${pct(r.doEstoque) * 100}%; background:var(--cor-despacho);"></i><i style="width:${pct(r.dasOPs) * 100}%; background:var(--cor-sugestao);"></i><i style="width:${pct(r.falta) * 100}%; background:var(--cor-alerta);"></i></div>
        </div>
        <div class="ap-cartoes">
            ${cartaoAP('PEÇAS PENDENTES', fmtNAP(r.pendente), fmtRSAP(r.rsPendente), 'var(--cor-fila)')}
            ${cartaoAP('JÁ NO ESTOQUE', fmtNAP(r.doEstoque), fmtPctAP(pct(r.doEstoque)) + ' do pedido', 'var(--cor-despacho)')}
            ${cartaoAP('VÊM DE OPs', fmtNAP(r.dasOPs), r.nOPs ? `${fmtNAP(r.nOPs)} OP(s) · ${fmtPctAP(pct(r.dasOPs))}` : 'nenhuma OP', 'var(--cor-sugestao)')}
            ${cartaoAP('FALTAM', fmtNAP(r.falta), r.falta > 0 ? 'sem estoque e sem OP' : 'nada falta', r.falta > 0 ? 'var(--cor-alerta)' : 'var(--cor-despacho)')}
        </div>
        ${blocoTabelaAP('cGrade', 'GRADE DO PEDIDO', tabelasAP.cGrade.cols, mostrar, 'var(--cor-primaria)', botoes)}
        ${r.ops.length ? blocoTabelaAP('cOps', 'OPs RESERVADAS PARA ESTE PEDIDO', tabelasAP.cOps.cols, r.ops, 'var(--cor-sugestao)') : ''}
        ${outras.length ? `<details class="ap-consulta-outras"><summary>Outras OPs com a mesma grade, que não são deste pedido (${fmtNAP(outras.length)} linhas)</summary>${blocoTabelaAP('cOutras', 'OUTRAS OPs COM A MESMA GRADE', tabelasAP.cOutras.cols, outras, 'var(--cor-historico)')}</details>` : ''}`;
}

// ---------- PEDIDOS 100% ----------
function htmlFechadosAP(R) {
    const sim = modoEfetivoAP() === 'simulacao';
    const todos = filtraEscopoAP(MotorAnalisePedidos.situacaoPedidos(estadoAP.pedidosEfetivos || estadoAP.pedidos, R));
    const filtro = estadoAP.filtroFechados || 'todos';
    const fechados = todos.filter(p => p.status === 'Fecha com estoque' || p.status === 'Fecha com estoque + OPs').sort((a, b) => ((a.prev || 99999) - (b.prev || 99999)) || ((a.chegada || 99999) - (b.chegada || 99999)));
    const mostrar = filtro === 'estoque' ? fechados.filter(p => p.status === 'Fecha com estoque') : (filtro === 'ops' ? fechados.filter(p => p.status === 'Fecha com estoque + OPs') : fechados);
    const soma = (ls, f) => ls.reduce((s, p) => s + p[f], 0);
    const est = fechados.filter(p => p.status === 'Fecha com estoque'), comOP = fechados.filter(p => p.status === 'Fecha com estoque + OPs');
    const corSt = { 'Fecha com estoque': 'var(--cor-despacho)', 'Fecha com estoque + OPs': 'var(--cor-sugestao)' };
    const cols = [
        { t: 'Como fecha', v: p => p.status, h: p => `<span class="pill" style="background:${corSt[p.status]}; color:white;">${escHtml(p.status)}</span>` },
        { t: 'Pedido', v: p => p.pedido, h: p => linkPedidoAP(p.pedido) }, { t: 'Cliente (Coligador)', v: p => p.cliente }, ...((estadoAP.estados || []).length ? [{ t: 'Estado', v: p => p.estado }] : []), { t: 'Situação', v: p => p.situacao },
        { t: 'Nec. Fat. (ou Prev.)', v: p => p.prev, f: 'data' }, { t: 'Chegada', v: p => p.chegada, f: 'data' }, { t: 'Prior', v: p => p.prior, num: 1 },
        { t: 'Peças pendentes', v: p => p.pendente, f: 'n', num: 1, soma: 1 }, { t: 'Do estoque', v: p => p.doEstoque, f: 'n', num: 1, soma: 1 }, { t: 'Das OPs', v: p => p.dasOPs, f: 'n', num: 1, soma: 1 },
        { t: 'R$ pendente', v: p => p.rsPendente, f: 'rs', num: 1, soma: 1 }
    ];
    if (sim) cols.push({ t: 'Fecha no ERP?', v: p => p.fechaNoERP ? 'Sim' : 'Não', h: p => p.fechaNoERP ? 'Sim' : '<strong style="color:var(--cor-despacho);">Não — só na simulação</strong>' });
    cols.push({ t: 'OPs que completam (ciclo-OP)', v: p => p.ops, cls: 'ap-col-texto' });
    registrarTabelaAP('fechados', cols, mostrar, 'Pedidos 100%');
    const chip = (v, t) => `<button class="ap-chip${filtro === v ? ' ativo' : ''}" data-filtro-fechados="${v}">${t}</button>`;
    return `<div class="ap-cartoes">
            ${cartaoAP('FECHAM COM ESTOQUE', fmtNAP(est.length), `${fmtNAP(soma(est, 'pendente'))} peças · ${fmtRSAP(soma(est, 'rsPendente'))}`, 'var(--cor-despacho)')}
            ${cartaoAP('FECHAM COM ESTOQUE + OPs', fmtNAP(comOP.length), `${fmtNAP(soma(comOP, 'dasOPs'))} peças vêm das OPs`, 'var(--cor-sugestao)')}
            ${cartaoAP('PEDIDOS PENDENTES', fmtNAP(todos.length), `${fmtPctAP(todos.length ? fechados.length / todos.length : 0)} fecham 100% (estoque ou estoque + OPs)`, 'var(--cor-fila)')}
            ${sim ? cartaoAP('FECHAM SÓ NA SIMULAÇÃO', fmtNAP(est.filter(p => !p.fechaNoERP).length), 'com estoque, mas não fecham no ERP hoje', 'var(--cor-roxo)') : ''}
        </div>
        <div class="ap-filtros" style="align-items:center;">${chip('todos', `Todos (${fmtNAP(fechados.length)})`)}${chip('estoque', `Só com estoque (${fmtNAP(est.length)})`)}${chip('ops', `Precisam de OP (${fmtNAP(comOP.length)})`)}
            <span class="ap-nota" style="margin:0;">${sim ? 'Estoque da simulação (saldo físico pela Necessidade Fat.).' : 'Estoque calculado pelo ERP (Fecha Físico).'} "Precisam de OP" fecham quando as OPs da última coluna ficarem prontas. Ordenado pela Necessidade Fat.</span></div>
        ${blocoTabelaAP('fechados', 'PEDIDOS QUE FECHAM 100%' + tituloEscopoAP(), tabelasAP.fechados.cols, mostrar, 'var(--cor-despacho)')}`;
}

// ---------- QUASE FECHANDO ----------
// Pedidos a que faltam até N peças (só com o estoque) e ONDE está cada peça que falta (OP, local e etapa).
function htmlQuaseAP(R) {
    const sim = modoEfetivoAP() === 'simulacao', max = estadoAP.maxFaltaQuase || 1;
    const linhas = filtraEscopoAP(MotorAnalisePedidos.quaseFechados(estadoAP.pedidosEfetivos || estadoAP.pedidos, R, max, estadoAP.ocupacao));
    const peds = new Map(); linhas.forEach(x => { if (!peds.has(x.pedido)) peds.set(x.pedido, x); });
    const ps = [...peds.values()], comOP = new Set(linhas.filter(x => x.onde === 'Em OP').map(x => x.pedido));
    const todosEmOP = ps.filter(p => linhas.filter(x => x.pedido === p.pedido).every(x => x.onde === 'Em OP'));
    const dataNec = v => typeof v === 'number' ? fmtDataAP(v) : escHtml(v || '');
    const corOnde = { 'Em OP': 'var(--cor-despacho)', 'Parte em OP': '#B8862A', 'Sem OP': 'var(--cor-alerta)' };
    const cols = [
        { t: 'Faltam no pedido', v: x => x.faltaPedido, f: 'n', num: 1 },
        { t: 'Pedido', v: x => x.pedido, h: x => linkPedidoAP(x.pedido) }, { t: 'Cliente (Coligador)', v: x => x.cliente }, { t: 'Situação', v: x => x.situacao },
        { t: 'Nec. Fat.', v: x => x.necFat, h: x => dataNec(x.necFat) }, { t: 'Prev. Fat.', v: x => x.prevFat, f: 'data' }, { t: 'Chegada', v: x => x.chegada, f: 'data' },
        { t: 'Peças pendentes', v: x => x.pendentePedido, f: 'n', num: 1 }, { t: 'Do estoque', v: x => x.doEstoquePedido, f: 'n', num: 1 },
        { t: 'Item que falta (ref)', v: x => x.ref }, { t: 'Descrição', v: x => x.desc }, { t: 'Cor', v: x => x.cor }, { t: 'Tam', v: x => x.tam }, { t: 'Falta no item', v: x => x.faltaItem, f: 'n', num: 1, soma: 1 },
        { t: 'Situação da peça', v: x => x.onde, h: x => `<span class="pill" style="background:${corOnde[x.onde]}; color:white;">${escHtml(x.onde)}</span>` },
        { t: 'Dias no local', v: x => x.diasLocal, f: 'n', num: 1 },
        { t: 'OPs (ciclo-OP-peças)', tTela: 'Onde está a peça — OP · peças · local · etapa', v: x => x.opsUsadas, h: x => x.opsUsadas ? htmlListaOPsAP(x.opsUsadas, x.locaisOps) : '<span class="ap-op-vazio">nenhuma OP cobre — precisa de OP nova ou reposição</span>', cls: 'ap-col-ops' },
        { t: 'Local das OPs [etapa]', v: x => x.locaisOps, soExcel: true }
    ];
    if (sim) cols.push({ t: 'Fecha no ERP?', v: x => x.fechaNoERP ? 'Sim' : 'Não' });
    cols.push({ t: 'R$ pendente', v: x => x.rsPendente, f: 'rs', num: 1, soma: x => x.pedido });   // uma vez por pedido (a tabela tem uma linha por item)
    registrarTabelaAP('quase', cols, linhas, 'Quase fechando');
    const opt = [1, 2, 3, 5, 10].map(n => `<option value="${n}"${n === max ? ' selected' : ''}>${n === 1 ? '1 peça' : 'até ' + n + ' peças'}</option>`).join('');
    return `<div class="ap-filtros" style="align-items:center;">
            <label>FALTAM <select id="apMaxFaltaQuase">${opt}</select></label>
            <span class="ap-nota" style="margin:0;">Pedidos a que faltam ${max === 1 ? '1 peça' : 'até ' + max + ' peças'} para fechar 100% só com o ${sim ? 'estoque da simulação (saldo físico pela Necessidade Fat.)' : 'estoque do ERP'}. Uma linha por item que falta, com a OP que vai trazer a peça e onde ela está agora.</span>
        </div>
        <div class="ap-cartoes">
            ${cartaoAP('PEDIDOS QUASE FECHANDO', fmtNAP(ps.length), `${fmtNAP(ps.reduce((s, p) => s + p.faltaPedido, 0))} peça(s) faltando · ${fmtRSAP(ps.reduce((s, p) => s + p.rsPendente, 0))}`, 'var(--cor-fila)')}
            ${cartaoAP('A PEÇA JÁ ESTÁ EM OP', fmtNAP(todosEmOP.length), 'fecham quando a OP chegar', 'var(--cor-despacho)')}
            ${cartaoAP('SEM OP PARA A PEÇA', fmtNAP(ps.length - todosEmOP.length), 'precisam de OP nova ou reposição', 'var(--cor-alerta)')}
        </div>
        ${blocoTabelaAP('quase', `PEDIDOS QUE FECHAM COM ${max === 1 ? '1 PEÇA' : 'ATÉ ' + max + ' PEÇAS'}`, tabelasAP.quase.cols, linhas, 'var(--cor-fila)')}`;
}

// ---------- ORDEM DE FECHAMENTO ----------
// Ranking dos pedidos pelo quão perto estão de fechar: o que manda é a OP mais atrasada (gargalo) alocada ao pedido.
function htmlOrdemAP(R) {
    const sim = modoEfetivoAP() === 'simulacao';
    const todos = filtraEscopoAP(MotorAnalisePedidos.ordemFechamento(estadoAP.pedidosEfetivos || estadoAP.pedidos, R, estadoAP.ocupacao));
    const f = estadoAP.filtroOrdem || 'todos', nomes = MotorAnalisePedidos.NOMES_POSICAO;
    const mostrar = f === 'prontos' ? todos.filter(x => x.etapaGargalo === 20) : (f === 'op' ? todos.filter(x => x.etapaGargalo < 20) : (f === 'costura' ? todos.filter(x => x.etapaGargalo >= 16 && x.etapaGargalo < 20) : todos));
    const prontos = todos.filter(x => x.etapaGargalo === 20), costura = todos.filter(x => x.etapaGargalo >= 16 && x.etapaGargalo < 20), antesCorte = todos.filter(x => x.etapaGargalo <= 10);
    const dataNec = v => typeof v === 'number' ? fmtDataAP(v) : escHtml(v || '');
    const cols = [
        { t: 'Posição', v: x => x.posicao, num: 1 },
        { t: 'Pedido', v: x => x.pedido, h: x => linkPedidoAP(x.pedido) }, { t: 'Cliente (Coligador)', v: x => x.cliente }, { t: 'Situação', v: x => x.situacao },
        { t: 'Nec. Fat.', v: x => x.necFat, h: x => dataNec(x.necFat) }, { t: 'Prev. Fat.', v: x => x.prevFat, f: 'data' },
        { t: 'Peças pendentes', v: x => x.pendente, f: 'n', num: 1, soma: 1 }, { t: 'Do estoque', v: x => x.doEstoque, f: 'n', num: 1, soma: 1 }, { t: 'Das OPs', v: x => x.dasOPs, f: 'n', num: 1, soma: 1 },
        { t: 'Nº OPs', v: x => x.nOPs, num: 1 },
        { t: 'OP que falta chegar (gargalo)', v: x => x.etapaGargalo === 20 ? 'PRONTO (só estoque)' : `${x.opGargalo} · ${x.localGargalo} · E${x.etapaGargalo}`,
          h: x => x.etapaGargalo === 20 ? '<span class="pill" style="background:var(--cor-despacho); color:white;">PRONTO — só estoque</span>'
            : `<div class="ap-op-linha" style="grid-template-columns:74px 1fr auto;"><span class="ap-op-num">${escHtml(x.opGargalo)}</span><span class="ap-op-local">${escHtml(x.localGargalo)}</span><span class="ap-op-etapa" title="Etapa ${x.etapaGargalo}: ${escHtml(nomes[x.etapaGargalo] || '')}">E${x.etapaGargalo}</span></div>`, cls: 'ap-col-texto' },
        { t: 'Dias no local', v: x => x.diasGargalo, f: 'n', num: 1 },
        { t: 'Etapa do gargalo', v: x => x.etapaGargalo === 20 ? '' : nomes[x.etapaGargalo] || '' },
        { t: 'OPs do pedido (ciclo-OP-peças)', tTela: 'Todas as OPs do pedido — peças · local · etapa', v: x => x.opsUsadas, h: x => x.opsUsadas ? htmlListaOPsAP(x.opsUsadas, x.locaisOps) : '<span class="ap-op-vazio">—</span>', cls: 'ap-col-ops' },
        { t: 'Local das OPs [etapa]', v: x => x.locaisOps, soExcel: true }
    ];
    if (sim) cols.push({ t: 'Fecha no ERP?', v: x => x.fechaNoERP ? 'Sim' : 'Não' });
    cols.push({ t: 'R$ pendente', v: x => x.rsPendente, f: 'rs', num: 1, soma: 1 });
    registrarTabelaAP('ordem', cols, mostrar, 'Ordem de fechamento');
    const chip = (v, t) => `<button class="ap-chip${f === v ? ' ativo' : ''}" data-filtro-ordem="${v}">${t}</button>`;
    return `<div class="ap-cartoes">
            ${cartaoAP('PRONTOS', fmtNAP(prontos.length), 'fecham só com o estoque', 'var(--cor-despacho)')}
            ${cartaoAP('GARGALO DA COSTURA EM DIANTE', fmtNAP(costura.length), 'a última OP já está na costura, acabamento ou finalização (E16–E19)', 'var(--cor-sugestao)')}
            ${cartaoAP('GARGALO ATÉ O CORTE', fmtNAP(antesCorte.length), 'a última OP ainda não passou do corte (E0–E10)', '#B8862A')}
            ${cartaoAP('PEDIDOS QUE FECHAM 100%', fmtNAP(todos.length), 'com estoque ou estoque + OPs', 'var(--cor-fila)')}
        </div>
        <div class="ap-filtros" style="align-items:center;">${chip('todos', `Todos (${fmtNAP(todos.length)})`)}${chip('prontos', `Prontos (${fmtNAP(prontos.length)})`)}${chip('costura', `Gargalo na costura em diante (${fmtNAP(costura.length)})`)}${chip('op', `Dependem de OP (${fmtNAP(todos.length - prontos.length)})`)}
            <span class="ap-nota" style="margin:0;">O pedido fecha quando a OP mais atrasada chegar. Ordem: prontos → etapa do gargalo mais avançada → menos OPs → Nec. Fat. mais antiga. A distância é pela etapa (0–19), não em dias.</span></div>
        ${blocoTabelaAP('ordem', 'ORDEM DE FECHAMENTO (mais perto primeiro)', tabelasAP.ordem.cols, mostrar, 'var(--cor-sugestao)')}`;
}

// ---------- REMESSAS ----------
function htmlRemessasAP(R) {
    const cfg = configAP(), rm = { ...MotorAnalisePedidos.CONFIG_PADRAO.remessa, ...(cfg.remessa || {}) }, P = R.paresRemessa || [];
    if (!rm.ativo) return '<div class="ap-vazio">O desconto de OPs de remessa está <strong>desligado</strong> na Configuração.</div>';
    registrarTabelaAP('remessa', colsRemessaAP(), P, 'Remessas descontadas');
    return `<div class="ap-cartoes">
            ${cartaoAP('OPs DE REMESSA DESCONTADAS', fmtNAP(P.length), `ciclo ${escHtml(rm.cicloRemessa)} com a OP original (${escHtml(rm.ciclosOriginais)}) ainda aberta`, 'var(--texto-secundario)')}
            ${cartaoAP('PEÇAS DE REMESSA', fmtNAP(P.reduce((s, p) => s + p.pecasRemessa - (p.pecasAMais || 0), 0)), 'não contam — são as mesmas peças da OP original', 'var(--cor-fila)')}
            ${cartaoAP('PEÇAS A MAIS NA REMESSA', fmtNAP(P.reduce((s, p) => s + (p.pecasAMais || 0), 0)), 'contam — já saíram da original e só existem na remessa', 'var(--cor-sugestao)')}
            ${cartaoAP('PEÇAS NAS OPs ORIGINAIS', fmtNAP(P.reduce((s, p) => s + p.pecasOriginal, 0)), 'estas contam', 'var(--cor-despacho)')}
        </div>
        <p class="ap-nota"><strong>Como ler:</strong> cada linha é uma OP de remessa entre empresas (ciclo ${escHtml(rm.cicloRemessa)}) ligada à OP original (ciclo ${escHtml(rm.ciclosOriginais)}) que ainda existe. Enquanto a original existir, a parte da remessa que repete a original não conta (as peças são as mesmas); o que a remessa tem a mais, tamanho por tamanho, conta (já saiu da original — ex.: um tamanho que a original nem tem mais). Quando só sobrar a remessa, a original já foi finalizada e a remessa passa a contar — e some desta lista.
        A ligação é automática: mesma referência/cor, grade da original dentro da remessa, número da original menor.</p>
        ${blocoTabelaAP('remessa', 'OPs DE REMESSA DESCONTADAS (espelho de uma OP original que ainda existe)', tabelasAP.remessa.cols, P, 'var(--texto-secundario)')}`;
}
function colsRemessaAP() {
    return [
        { t: 'OP de remessa', v: p => p.remessa }, { t: 'Peças remessa', v: p => p.pecasRemessa, f: 'n', num: 1, soma: 1 }, { t: 'Peças a mais (contam)', v: p => p.pecasAMais || 0, f: 'n', num: 1, soma: 1 }, { t: 'Local da remessa', v: p => p.locaisRemessa, cls: 'ap-col-texto' },
        { t: 'OP original (conta)', v: p => p.original }, { t: 'Peças original', v: p => p.pecasOriginal, f: 'n', num: 1, soma: 1 }, { t: 'Local da original', v: p => p.locaisOriginal, cls: 'ap-col-texto' }, { t: 'Referência', v: p => p.referencia }
    ];
}

// ---------- GARGALO POR LOCAL ----------
// De todos os pedidos que dependem de OP, a parte presa em cada local (o local da OP que falta chegar para o pedido fechar).
function htmlGargaloLocalAP(R) {
    const nomes = MotorAnalisePedidos.NOMES_POSICAO;
    const todos = filtraEscopoAP(MotorAnalisePedidos.ordemFechamento(estadoAP.pedidosEfetivos || estadoAP.pedidos, R, estadoAP.ocupacao));
    const gl = MotorAnalisePedidos.gargaloPorLocal(todos), depTotal = todos.filter(x => x.etapaGargalo < 20).length;
    registrarTabelaAP('gargaloLocal', [
        { t: 'Local onde falta chegar a OP', v: x => x.local, h: x => `<strong>${escHtml(x.local)}</strong>`, cls: 'ap-col-texto' },
        { t: 'Etapa', v: x => `E${x.etapa} · ${nomes[x.etapa] || ''}` },
        { t: 'Pedidos presos aqui', v: x => x.pedidos, f: 'n', num: 1, soma: 1 },
        { t: '% do gargalo da fábrica', v: x => x.pct, f: 'pct', h: x => `<div class="ap-barra-pct" title="${fmtNAP(x.pedidos)} de ${fmtNAP(depTotal)} pedidos que dependem de OP"><span style="width:${(x.pct * 100).toFixed(1)}%"></span><b>${fmtPctAP(x.pct)}</b></div>` },
        { t: '% acumulado', v: x => x.pctAcum, f: 'pct', num: 1 },
        { t: 'OPs gargalo', v: x => x.opsGargalo, f: 'n', num: 1 },
        { t: 'Peças pendentes dos pedidos', v: x => x.pecas, f: 'n', num: 1, soma: 1 },
        { t: 'R$ pendente', v: x => x.rs, f: 'rs', num: 1, soma: 1 },
        { t: '% do R$', v: x => x.pctRs, f: 'pct', num: 1 },
        { t: 'Dias médios no local', v: x => x.diasMedios, f: 'n1', num: 1 }
    ], gl, 'Gargalo por local');
    const top = gl[0], metade = gl.findIndex(x => x.pctAcum >= 0.5) + 1;
    return `<div class="ap-cartoes">
            ${cartaoAP('PEDIDOS QUE DEPENDEM DE OP', fmtNAP(depTotal), 'os prontos só com estoque ficam de fora', 'var(--cor-fila)')}
            ${cartaoAP('LOCAIS COM PEDIDO PRESO', fmtNAP(gl.length), top ? `${fmtNAP(metade)} locais seguram metade dos pedidos` : '', '#B8862A')}
            ${cartaoAP('MAIOR GARGALO', top ? fmtPctAP(top.pct) : '—', top ? escHtml(top.local) : '', 'var(--cor-alerta)')}
        </div>
        ${blocoTabelaAP('gargaloLocal', 'GARGALO POR LOCAL — % dos pedidos que dependem de OP presos em cada local', tabelasAP.gargaloLocal.cols, gl, '#B8862A')}
        <p class="ap-nota">Cada pedido entra uma vez só, no local da OP que falta chegar para ele fechar. "Dias médios" = há quantos dias essa OP está no local. A porcentagem mostra <strong>onde</strong> os pedidos ficam presos, não por que estão parados.</p>`;
}

// ---------- ABASTECIMENTO ----------
// O que mais precisa entrar no estoque, pela demanda (pedidos pendentes + estoque mínimo + cobertura em dias de venda),
// já descontando as OPs abertas. Não é fila de corte. Liga com o resto da análise: as OPs em andamento de cada linha
// (com local, dias e etapa) e os números dos pedidos (levam à Consulta Pedido).
function htmlOPsAbastAP(x) {
    if (!x.opsUsadas) return '<span class="ap-op-vazio">nenhuma OP aberta</span>';
    const ops = x.opsUsadas.split(', '), N = 10, mostrar = ops.slice(0, N);
    const rot = new Set(mostrar.map(s => s.replace(/-\d+(\.\d+)?$/, '')));
    const locs = x.locaisOps.split(' | ').filter(s => rot.has(s.split(': ')[0])).join(' | ');
    return htmlListaOPsAP(mostrar.join(', '), locs) + (ops.length > N ? `<div class="ap-op-mais">+ ${ops.length - N} OPs (todas no BAIXAR EXCEL)</div>` : '');
}
function htmlPedidosAbastAP(x) {
    if (!x.pedidos.length) return '<span class="ap-op-vazio">—</span>';
    const N = 6; return x.pedidos.slice(0, N).map(p => linkPedidoAP(p)).join(', ') + (x.pedidos.length > N ? ` <span class="ap-op-vazio">+${x.pedidos.length - N}</span>` : '');
}
// ---------- PEDIDOS ATRASADOS × OPs ----------
// As referências dos pedidos mais atrasados e as OPs que existem pra elas — pra decidir quais OPs puxar primeiro.
function htmlAtrasadosAP() {
    if (!estadoAP.atrasados) estadoAP.atrasados = MotorAnalisePedidos.atrasadosComOPs(filtraEscopoAP(estadoAP.pedidosEfetivos || estadoAP.pedidos), estadoAP.ocupacao, configAP(), hojeSerialAP());
    const A = estadoAP.atrasados, rs = A.resumo, nivel = estadoAP.nivelAtr || 'ref', minDias = Number(estadoAP.diasAtr || 0), fs = estadoAP.statusAtr || 'todos';
    const corSt = { 'Sem OP': 'var(--cor-alerta)', 'OP não cobre tudo': '#B8862A', 'OP cobre': 'var(--cor-despacho)', 'Estoque cobre': 'var(--texto-secundario)' };
    const pill = x => `<span class="pill" style="background:${corSt[x.status]}; color:white;">${escHtml(x.status)}</span>`;
    const base = (nivel === 'op' ? A.ops : A.refs).filter(x => x.atrasoMax >= minDias && (fs === 'todos' || x.status === fs));
    const cols = [{ t: 'Prior.', v: x => x.posicao_rank, num: 1 }, { t: 'Situação', v: x => x.status, h: pill }];
    if (nivel === 'op') cols.push({ t: 'OP (ciclo-OP)', v: x => x.op }, { t: 'Referência', v: x => x.ref, h: x => `<a href="#" class="ap-link-ref" data-ref="${escHtml(x.ref)}" title="Ver o abastecimento desta referência">${escHtml(x.ref)}</a>` }, { t: 'Descrição', v: x => x.desc },
        { t: 'Peças da OP', v: x => x.q, f: 'n', num: 1, soma: 1 }, { t: 'Local', v: x => x.local }, { t: 'Dias no local', v: x => x.dias, f: 'n', num: 1 }, { t: 'Etapa', v: x => x.et, num: 1 },
        { t: 'Maior atraso da referência (dias)', v: x => x.atrasoMax, f: 'n', num: 1 }, { t: 'Pedidos atrasados', v: x => x.nPedidosAtr, f: 'n', num: 1 }, { t: 'Peças atrasadas', v: x => x.pecasAtr, f: 'n', num: 1 },
        { t: 'Falta de estoque (ref.)', v: x => x.faltaTotal, f: 'n', num: 1 }, { t: 'OPs na referência', v: x => x.nOPsRef, f: 'n', num: 1 });
    else cols.push({ t: 'Referência', v: x => x.ref, h: x => `<a href="#" class="ap-link-ref" data-ref="${escHtml(x.ref)}" title="Ver o abastecimento desta referência">${escHtml(x.ref)}</a>` }, { t: 'Descrição', v: x => x.desc },
        { t: 'Maior atraso (dias)', v: x => x.atrasoMax, f: 'n', num: 1 }, { t: 'Pedidos atrasados', v: x => x.nPedidosAtr, f: 'n', num: 1 }, { t: 'Peças atrasadas', v: x => x.pecasAtr, f: 'n', num: 1, soma: 1 },
        { t: 'Falta de estoque (peças atrasadas)', v: x => x.faltaAtr, f: 'n', num: 1, soma: 1 }, { t: 'Falta de estoque (todos os pedidos)', v: x => x.faltaTotal, f: 'n', num: 1 },
        { t: 'OPs em andamento (peças)', v: x => x.ops, f: 'n', num: 1, soma: 1 }, { t: 'Nº OPs', v: x => x.nOPs, f: 'n', num: 1 }, { t: 'Clientes', v: x => x.clientes, cls: 'ap-col-texto' },
        { t: 'OPs abertas (ciclo-OP-peças)', tTela: 'OPs em andamento — peças · local · dias · etapa', v: x => x.opsUsadas, h: htmlOPsAbastAP, cls: 'ap-col-ops' },
        { t: 'Local das OPs [etapa]', v: x => x.locaisOps, soExcel: true },
        { t: 'Pedidos atrasados (nº, do mais atrasado)', tTela: 'Pedidos (do mais atrasado)', v: x => x.pedidos.join(', '), h: htmlPedidosAbastAP, cls: 'ap-col-texto' });
    registrarTabelaAP('atras', cols, base, nivel === 'op' ? 'Pedidos atrasados - por OP' : 'Pedidos atrasados - por referencia');
    const nv = (v, t) => `<button class="ap-chip${nivel === v ? ' ativo' : ''}" data-nivel-atr="${v}">${t}</button>`;
    const dc = (v, t) => `<button class="ap-chip${minDias === v ? ' ativo' : ''}" data-dias-atr="${v}">${t}</button>`;
    const sc = (v, t) => `<button class="ap-chip${fs === v ? ' ativo' : ''}" data-status-atr="${v}">${t}</button>`;
    return `<div class="ap-cartoes">
            ${cartaoAP('REFERÊNCIAS COM PEDIDO ATRASADO', fmtNAP(rs.refs), `${fmtNAP(rs.pedidos)} pedidos · ${fmtNAP(rs.pecasAtr)} peças atrasadas`, 'var(--cor-alerta)')}
            ${cartaoAP('SEM OP ABERTA', fmtNAP(rs.semOP), 'falta estoque e não existe OP', 'var(--cor-alerta)')}
            ${cartaoAP('OP NÃO COBRE TUDO', fmtNAP(rs.parcial), 'tem OP, mas faltam peças', '#B8862A')}
            ${cartaoAP('OP COBRE', fmtNAP(rs.cobre), `${fmtNAP(rs.nOPs)} OPs a priorizar · estoque já cobre em ${fmtNAP(rs.estoqueCobre)}`, 'var(--cor-despacho)')}
        </div>
        <div class="ap-filtros" style="align-items:center;">${nv('ref', 'Por referência')}${nv('op', 'Por OP')}<span style="width:14px;"></span>
            ${dc(0, 'Qualquer atraso')}${dc(30, '+ de 30 dias')}${dc(60, '+ de 60 dias')}${dc(90, '+ de 90 dias')}</div>
        <div class="ap-filtros" style="align-items:center;">${sc('todos', 'Todas')}${['Sem OP', 'OP não cobre tudo', 'OP cobre', 'Estoque cobre'].map(t => sc(t, t)).join('')}</div>
        <p class="ap-nota"><strong>Como ler:</strong> pedido atrasado = Necessidade Fat. (ou Prev. Fat.) já vencida, com peças pendentes. As referências vêm ordenadas pelo pedido mais atrasado. <em>Falta de estoque</em> = o que o estoque ${estadoAP.simulacao && modoEfetivoAP() === 'simulacao' ? '(simulação)' : '(ERP)'} não cobre.
        <strong>Sem OP</strong> e <strong>OP não cobre tudo</strong> pedem corte/abastecimento (veja no ABASTECIMENTO); <strong>OP cobre</strong> é caso de puxar as OPs listadas (as mais adiantadas e com mais dias no local primeiro);
        <strong>Estoque cobre</strong> = o atraso não é falta de peça (bloqueio, comercial, expedição). As OPs são as mesmas da Consulta (sem remessa duplicada nem ciclos excluídos).</p>
        ${blocoTabelaAP('atras', nivel === 'op' ? 'OPs DAS REFERÊNCIAS COM PEDIDO ATRASADO (do pedido mais atrasado ao menos)' : 'REFERÊNCIAS DOS PEDIDOS MAIS ATRASADOS', tabelasAP.atras.cols, base, 'var(--cor-alerta)')}`;
}
function htmlAbastecerAP(R) {
    const saldo = estadoAP.saldo, saldoRef = estadoAP.saldoRef, temRef = !!(saldoRef && saldoRef.length);
    if ((!saldo || !saldo.length) && !temRef) return `<div class="ap-vazio"><i class="fas fa-boxes-packing" style="font-size:28px; color:var(--cor-roxo);"></i>
        <p><strong>Esta visão precisa do relatório de saldo físico.</strong></p>
        <p>${ehAdminAP() ? 'Importe o SALDO_ESTOQUE_POR_REFERENCIA em IMPORTAR BASES (ele traz estoque, estoque mínimo e média de vendas).' : 'O admin ainda não publicou o saldo físico.'}</p></div>`;
    if (!estadoAP.necAbast) estadoAP.necAbast = MotorAnalisePedidos.necessidadeAbastecimento(estadoAP.pedidos, saldo || [], estadoAP.ocupacao, configAP(), hojeSerialAP(), saldoRef);
    const N = estadoAP.necAbast, nivel = (!saldo || !saldo.length) ? 'ref' : (estadoAP.nivelAbast || 'ref'), fil = estadoAP.filtroAbast || 'todos';
    const rs = nivel === 'ref' && N.resumoRef ? { ...N.resumo, ...N.resumoRef, saldoTemMinimoMedia: true } : N.resumo;
    const escA = escopoAP(), temPed = x => (x.pedidos || []).some(p => escA.has(String(p).toUpperCase()));
    const base = (nivel === 'sku' ? N.skus : N.refs).filter(x => !escA || temPed(x)), rotulos = { 1: 'Pedido sem cobertura', 2: 'Pedido com OP parcial', 3: 'Abaixo do mínimo', 4: 'Cobertura curta' };
    const cont = t => base.filter(x => x.tier === t).length;
    const linhas = fil === 'todos' ? base : base.filter(x => x.tier === Number(fil));
    const cor = { 1: 'var(--cor-alerta)', 2: '#B8862A', 3: 'var(--cor-sugestao)', 4: 'var(--texto-secundario)' };
    const pill = x => `<span class="pill" style="background:${cor[x.tier]}; color:white;">${escHtml(x.status)}</span>`;
    const cols = [{ t: 'Prior.', v: x => x.posicao_rank, num: 1 }, { t: 'Situação', v: x => x.status, h: pill }];
    if (nivel === 'sku') cols.push({ t: 'Produto (SKU)', v: x => x.produto }, { t: 'Referência', v: x => x.ref }, { t: 'Cor', v: x => x.cor }, { t: 'Tam', v: x => x.tam });
    else cols.push({ t: 'Referência', v: x => x.ref, h: x => `<a href="#" class="ap-link-ref" data-ref="${escHtml(x.ref)}" title="Abrir os tamanhos/cores desta referência">${escHtml(x.ref)}</a>` }, { t: 'SKUs', v: x => x.nSkus, f: 'n', num: 1 });
    cols.push(
        { t: 'Descrição', v: x => x.desc }, { t: 'Estoque', v: x => x.estoque, f: 'n', num: 1, soma: 1 }, { t: 'Mínimo', v: x => x.minimo, f: 'n', num: 1 },
        { t: 'Média mensal', v: x => x.media, f: 'n', num: 1 }, { t: 'Cobertura (dias de venda)', v: x => x.cobDias, f: 'n', num: 1 },
        { t: 'Pedidos pendentes (peças)', v: x => x.demanda, f: 'n', num: 1, soma: 1 }, { t: 'Nº pedidos', v: x => x.nPedidos, f: 'n', num: 1 }, { t: 'Maior atraso (dias)', v: x => x.atraso, f: 'n', num: 1 },
        { t: 'OPs em andamento (peças)', v: x => x.ops, f: 'n', num: 1, soma: 1 },
        { t: 'Falta p/ pedidos', v: x => x.faltaPedidos, f: 'n', num: 1, soma: 1 }, { t: 'Falta p/ mínimo', v: x => x.paraMinimo, f: 'n', num: 1, soma: 1 },
        { t: 'SUGESTÃO A ABASTECER', v: x => x.sugestao, f: 'n', num: 1, soma: 1, h: x => `<strong>${fmtNAP(x.sugestao)}</strong>` },
        { t: 'OPs abertas (ciclo-OP-peças)', tTela: 'OPs em andamento — peças · local · dias · etapa', v: x => x.opsUsadas, h: htmlOPsAbastAP, cls: 'ap-col-ops' },
        { t: 'Local das OPs [etapa]', v: x => x.locaisOps, soExcel: true },
        { t: 'Pedidos pendentes (nº, do mais atrasado)', tTela: 'Pedidos (do mais atrasado)', v: x => x.pedidos.join(', '), h: htmlPedidosAbastAP, cls: 'ap-col-texto' });
    registrarTabelaAP('abast', cols, linhas, nivel === 'sku' ? 'Abastecimento por produto' : 'Abastecimento por referência');
    const chip = (v, t) => `<button class="ap-chip${fil === String(v) ? ' ativo' : ''}" data-filtro-abast="${v}">${t}</button>`;
    const nv = (v, t) => `<button class="ap-chip${nivel === v ? ' ativo' : ''}" data-nivel-abast="${v}">${t}</button>`;
    const aviso = rs.saldoTemMinimoMedia || temRef ? '' : `<div class="ap-alerta"><i class="fas fa-triangle-exclamation"></i> O saldo publicado ainda não traz <strong>Estoque Mínimo</strong> e <strong>Média de Vendas</strong>${ehAdminAP() ? ' — importe de novo o relatório POR_REFERENCIA_PRODUTO (as colunas já vêm nele)' : ' — o admin precisa importar de novo o relatório de saldo'}. Por enquanto a lista usa só pedidos pendentes e OPs.</div>`;
    return `${aviso}<div class="ap-cartoes">
            ${cartaoAP('PEDIDO SEM COBERTURA', fmtNAP(rs.sem), 'produtos com pedido e nenhuma OP aberta', 'var(--cor-alerta)')}
            ${cartaoAP('PEDIDO COM OP PARCIAL', fmtNAP(rs.parcial), 'a OP aberta não cobre tudo', '#B8862A')}
            ${cartaoAP('ABAIXO DO MÍNIMO', fmtNAP(rs.minimo), `+ ${fmtNAP(rs.curta)} com cobertura curta`, 'var(--cor-sugestao)')}
            ${cartaoAP('PEÇAS A ABASTECER', fmtNAP(rs.sugestao), `${fmtNAP(rs.faltaPedidos)} p/ pedidos · ${fmtNAP(rs.opsACaminho)} já em OPs`, 'var(--cor-fila)')}
        </div>
        <div class="ap-filtros" style="align-items:center;">${nv('ref', 'Por referência')}${saldo && saldo.length ? nv('sku', 'Por produto (cor/tamanho)') : ''}<span style="width:14px;"></span>
            ${chip('todos', `Todos (${fmtNAP(base.length)})`)}${[1, 2, 3, 4].map(t => chip(t, `${rotulos[t]} (${fmtNAP(cont(t))})`)).join('')}</div>
        <p class="ap-nota"><strong>Como ler:</strong> sugestão = o que falta para cobrir os pedidos pendentes <em>e</em> chegar ao estoque mínimo, já descontando o estoque e as OPs abertas
        (posição = estoque + OPs − pedidos). Cobertura = quantos dias o estoque aguenta pela média de vendas (média mensal ÷ 30). Prioridade: pedido sem cobertura → pedido com OP parcial → abaixo do mínimo → cobertura curta
        (menos de ${fmtNAP(configAP().abastecimento.coberturaCurtaDias)} dias). Nos dois primeiros, o mais atrasado vem antes; nos outros, a menor cobertura. Os pedidos pendentes são os do ERP (independe do modo simulação/ERP).
        ${rs.estimados ? ` ${fmtNAP(rs.estimados)} produto(s) fora do relatório de saldo usaram o Fecha Físico do ERP como estoque.` : ''}</p>
        ${blocoTabelaAP('abast', nivel === 'sku' ? 'ABASTECIMENTO POR PRODUTO (do mais ao menos urgente)' : 'ABASTECIMENTO POR REFERÊNCIA (do mais ao menos urgente)', tabelasAP.abast.cols, linhas, 'var(--cor-fila)')}`;
}

// ---------- SIMULAÇÃO × ERP ----------
function htmlComparacaoAP() {
    const s = estadoAP.simulacao; if (!s) return '';
    const r = escopoAP() ? { passamAFechar: 0, deixamDeFechar: 0, ganhamPecas: 0, perdemPecas: 0, pecasRedistribuidas: 0, fechaSim: s.resumo.fechaSim, fechaERP: s.resumo.fechaERP } : s.resumo;
    const lista = filtraEscopoAP(s.comparacao).filter(c => c.mudanca !== 'Igual');
    const ordemMud = { 'Passa a fechar': 0, 'Deixa de fechar': 1, 'Ganha peças': 2, 'Perde peças': 3 };
    const ord = [...lista].sort((a, b) => (ordemMud[a.mudanca] - ordemMud[b.mudanca]) || ((a.prev || 99999) - (b.prev || 99999)));
    if (escopoAP()) lista.forEach(c => { if (c.mudanca === 'Passa a fechar') r.passamAFechar++; else if (c.mudanca === 'Deixa de fechar') r.deixamDeFechar++; else if (c.mudanca === 'Ganha peças') r.ganhamPecas++; else if (c.mudanca === 'Perde peças') r.perdemPecas++; r.pecasRedistribuidas += Math.abs(Number(c.diferenca) || 0); });
    const corMud = { 'Passa a fechar': 'var(--cor-despacho)', 'Ganha peças': '#4C8A6A', 'Deixa de fechar': 'var(--cor-alerta)', 'Perde peças': '#B8862A' };
    registrarTabelaAP('comparacao', [
        { t: 'Mudança', v: c => c.mudanca, h: c => `<span class="pill" style="background:${corMud[c.mudanca]}; color:white;">${escHtml(c.mudanca)}</span>` },
        { t: 'Pedido', v: c => c.pedido, h: c => linkPedidoAP(c.pedido) }, { t: 'Cliente (Coligador)', v: c => c.cliente }, { t: 'Situação', v: c => c.situacao },
        { t: 'Nec. Fat. (ou Prev.)', v: c => c.prev, f: 'data' }, { t: 'Chegada', v: c => c.chegada, f: 'data' }, { t: 'Prior', v: c => c.prior, num: 1 },
        { t: 'Peças pendentes', v: c => c.pendente, f: 'n', num: 1, soma: 1 }, { t: 'Fecha no ERP', v: c => c.erpFecha, f: 'n', num: 1 }, { t: 'Fecha na simulação', v: c => c.simFecha, f: 'n', num: 1 },
        { t: '% ERP', v: c => c.erpPct, f: 'pct', num: 1 }, { t: '% simulação', v: c => c.simPct, f: 'pct', num: 1 }, { t: 'Diferença (peças)', v: c => c.diferenca, f: 'n', num: 1 },
        { t: 'Itens que mudam', v: c => c.itensMudam, num: 1 }, { t: 'R$ pendente', v: c => c.rsPendente, f: 'rs', num: 1, soma: 1 }
    ], ord, 'Simulação x ERP');
    return `<div class="ap-cartoes">
            ${cartaoAP('PASSAM A FECHAR 100%', fmtNAP(r.passamAFechar), 'pedidos mais urgentes que o ERP não fecha hoje', 'var(--cor-despacho)')}
            ${cartaoAP('DEIXAM DE FECHAR', fmtNAP(r.deixamDeFechar), 'cedem peças para pedidos mais urgentes', 'var(--cor-alerta)')}
            ${cartaoAP('GANHAM / PERDEM PEÇAS', `${fmtNAP(r.ganhamPecas)} / ${fmtNAP(r.perdemPecas)}`, 'pedidos parciais que mudam de quantidade', '#B8862A')}
            ${cartaoAP('PEÇAS QUE MUDAM DE PEDIDO', fmtNAP(r.pecasRedistribuidas), `estoque usado: ${fmtNAP(r.fechaSim)} (ERP: ${fmtNAP(r.fechaERP)})`, 'var(--cor-roxo)')}
        </div>
        <p class="ap-nota">Esta lista é o que o ERP precisaria fazer diferente para atender pela urgência: os pedidos "Passa a fechar" deveriam receber o estoque que hoje o ERP reserva para pedidos que chegaram antes, mas têm necessidade de faturamento mais distante.
        A soma usada pode passar um pouco do ERP porque aqui o estoque das empresas é somado (dá pra transferir), e o ERP reserva por empresa.</p>
        ${blocoTabelaAP('comparacao', 'PEDIDOS QUE MUDAM — SIMULAÇÃO × ERP', tabelasAP.comparacao.cols, ord, 'var(--cor-roxo)')}`;
}

// ---------- ESTADOS: como fica cada estado (fecha 100% com estoque / com estoque + OPs), com a prioridade por estado da
// CONFIGURAÇÃO comparada com o cálculo SEM prioridade (para ver quem ganha e quem perde peças no teste).
function resultadoSemPrioridadeEstadosAP() {
    if (estadoAP.baseEstadosSemPrioridade) return estadoAP.baseEstadosSemPrioridade;
    const cfg = { ...estadoAP.cfgCalc, prioridadeEstados: [], estadosForaDoCalculo: [] };
    let pedidos = estadoAP.pedidos;
    if (modoEfetivoAP() === 'simulacao') pedidos = MotorAnalisePedidos.simularEstoque(estadoAP.pedidos, estadoAP.saldo, cfg).pedidos;
    const R = MotorAnalisePedidos.calcular(pedidos, estadoAP.ocupacao, cfg, hojeSerialAP());
    estadoAP.baseEstadosSemPrioridade = { pedidos, R };
    return estadoAP.baseEstadosSemPrioridade;
}
function resumoPorEstadoAP(lista) {
    const m = new Map();
    for (const p of lista) {
        const uf = p.estado || '(sem estado)', a = m.get(uf) || { uf, pedidos: 0, pecas: 0, rs: 0, fEst: 0, rsEst: 0, fOP: 0, rsOP: 0, doEstoque: 0, falta: 0 };
        a.pedidos++; a.pecas += p.pendente; a.rs += p.rsPendente; a.doEstoque += p.doEstoque; a.falta += p.falta;
        if (p.status === 'Fecha com estoque') { a.fEst++; a.rsEst += p.rsPendente; }
        if (p.status === 'Fecha com estoque' || p.status === 'Fecha com estoque + OPs') { a.fOP++; a.rsOP += p.rsPendente; }
        m.set(uf, a);
    }
    return m;
}
function htmlEstadosAP(R) {
    if (!(estadoAP.estados || []).length) return '<div class="ap-vazio"><i class="fas fa-map-location-dot" style="font-size:28px; opacity:.6;"></i><p><strong>Importe o relatório PEDIDOS DE VENDA A FATURAR</strong> (com a coluna Estado) em IMPORTAR BASES.</p><p style="font-size:12px; color:var(--texto-secundario);">Ele liga cada pedido ao estado dele. Depois dá para filtrar por estado e, na CONFIGURAÇÃO, dar prioridade a estados no estoque e nas OPs.</p></div>';
    const cfg = configAP(), pri = (cfg.prioridadeEstados || []).map(x => String(x).toUpperCase()), fora = (cfg.estadosForaDoCalculo || []).map(x => String(x).toUpperCase()), ativo = pri.length > 0 || fora.length > 0;
    const com = resumoPorEstadoAP(filtraEscopoAP(MotorAnalisePedidos.situacaoPedidos(estadoAP.pedidosEfetivos || estadoAP.pedidos, R)));
    let sem = null;
    if (ativo) { const b = resultadoSemPrioridadeEstadosAP(); sem = resumoPorEstadoAP(filtraEscopoAP(MotorAnalisePedidos.situacaoPedidos(b.pedidos, b.R))); }
    const linhas = [...com.values()].map(a => { const s = sem ? sem.get(a.uf) : null; return { ...a, prioridade: fora.includes(a.uf) ? 'fora' : (pri.includes(a.uf) ? pri.indexOf(a.uf) + 1 : ''), difFEst: s ? a.fEst - s.fEst : null, difRsOP: s ? a.rsOP - s.rsOP : null, difEstoque: s ? a.doEstoque - s.doEstoque : null }; })
        .sort((x, y) => (((x.prioridade === 'fora' ? 0 : x.prioridade) || 999) - ((y.prioridade === 'fora' ? 0 : y.prioridade) || 999)) || (y.pecas - x.pecas));
    const dif = v => v === null || v === undefined ? '—' : (Math.abs(v) < 0.5 ? '<span style="color:var(--texto-secundario);">=</span>' : `<strong style="color:${v > 0 ? 'var(--cor-despacho)' : 'var(--cor-alerta)'};">${v > 0 ? '+' : ''}${fmtNAP(v)}</strong>`);
    const difRS = v => v === null || v === undefined ? '—' : (Math.abs(v) < 0.5 ? '<span style="color:var(--texto-secundario);">=</span>' : `<strong style="color:${v > 0 ? 'var(--cor-despacho)' : 'var(--cor-alerta)'};">${v > 0 ? '+' : '−'}${fmtRSAP(Math.abs(v))}</strong>`);
    registrarTabelaAP('estados', [
        { t: 'Prioridade', v: a => a.prioridade, h: a => a.prioridade === 'fora' ? '<span class="pill" style="background:var(--cor-alerta); color:white;">FORA DO CÁLCULO</span>' : escHtml(String(a.prioridade)), num: 1 }, { t: 'Estado', v: a => a.uf },
        { t: 'Pedidos pendentes', v: a => a.pedidos, f: 'n', num: 1, soma: 1 }, { t: 'Peças pendentes', v: a => a.pecas, f: 'n', num: 1, soma: 1 }, { t: 'R$ pendente', v: a => a.rs, f: 'rs', num: 1, soma: 1 },
        { t: 'Peças do estoque', v: a => a.doEstoque, f: 'n', num: 1, soma: 1 },
        { t: 'Fecham c/ estoque', v: a => a.fEst, f: 'n', num: 1, soma: 1 }, { t: 'R$ fecham c/ estoque', v: a => a.rsEst, f: 'rs', num: 1, soma: 1 },
        { t: 'Fecham c/ estoque + OPs', v: a => a.fOP, f: 'n', num: 1, soma: 1 }, { t: 'R$ fecham c/ estoque + OPs', v: a => a.rsOP, f: 'rs', num: 1, soma: 1 },
        ...(ativo ? [{ t: 'Peças do estoque × cálculo normal', v: a => a.difEstoque, h: a => dif(a.difEstoque), num: 1, soma: 1 }, { t: 'Fecham c/ estoque × cálculo normal', v: a => a.difFEst, h: a => dif(a.difFEst), num: 1, soma: 1 }, { t: 'R$ fecham (est.+OPs) × cálculo normal', v: a => a.difRsOP, h: a => difRS(a.difRsOP), num: 1, soma: 1 }] : [])
    ], linhas, 'Estados');
    const tot = k => linhas.reduce((t, a) => t + a[k], 0);
    const ganham = linhas.filter(a => (a.difEstoque || 0) > 0.5), perdem = linhas.filter(a => (a.difEstoque || 0) < -0.5);
    return `<div class="ap-cartoes">
            ${cartaoAP('ESTADOS COM PEDIDO PENDENTE', fmtNAP(linhas.filter(a => a.uf !== '(sem estado)').length), `${fmtNAP(tot('pedidos'))} pedidos · ${fmtRSAP(tot('rs'))}`, 'var(--cor-primaria)')}
            ${cartaoAP('FECHAM COM ESTOQUE', fmtNAP(tot('fEst')), fmtRSAP(tot('rsEst')), 'var(--cor-despacho)')}
            ${cartaoAP('FECHAM COM ESTOQUE + OPs', fmtNAP(tot('fOP')), fmtRSAP(tot('rsOP')), 'var(--cor-sugestao)')}
            ${cartaoAP('PRIORIDADE / FORA DO CÁLCULO', ativo ? [...pri.map((u, i) => `${i + 1}º ${escHtml(u)}`), ...fora.map(u => `sem ${escHtml(u)}`)].join(' · ') : 'desligada', ativo ? `${ganham.length} estado(s) ganham peças do estoque, ${perdem.length} perdem` : 'ligue na CONFIGURAÇÃO para testar', 'var(--cor-roxo)')}
        </div>
        ${ativo && modoEfetivoAP() !== 'simulacao' ? '<div class="ap-alerta"><i class="fas fa-circle-info"></i> No modo <strong>ERP</strong> o estoque fica como o ERP reservou: a prioridade por estado só muda as <strong>OPs</strong>. Para os estados prioritários pegarem também o <strong>estoque</strong> dos outros, use o modo <strong>SIMULAÇÃO</strong>.</div>' : ''}
        ${blocoTabelaAP('estados', 'COMO FICA CADA ESTADO' + (ativo ? ' — TESTE × CÁLCULO NORMAL' : ''), tabelasAP.estados.cols, linhas, 'var(--cor-roxo)')}`;
}

// ---------- configuração ----------
function htmlConfigAP() {
    const c = obterConfigAnalisePedidos(), semEtapa = estadoAP.resultado ? estadoAP.resultado.locaisSemEtapa : [];
    const linhaEtapa = ([loc, pos], i) => `<tr><td><input type="text" class="ap-et-local" value="${escHtml(loc)}" style="width:100%;"></td>
        <td><select class="ap-et-pos">${MotorAnalisePedidos.NOMES_POSICAO.map((n, p) => `<option value="${p}"${Number(pos) === p ? ' selected' : ''}>${p} — ${escHtml(n)}</option>`).join('')}</select></td>
        <td><button class="btn ap-et-remover" title="Remover"><i class="fas fa-trash"></i></button></td></tr>`;
    return `<div class="ap-config">
        <div class="ap-config-grade">
            <fieldset><legend>Alocação</legend>
                <label>Ciclos preferenciais <input type="text" id="apCfgCiclosPref" value="${escHtml(c.ciclosPreferenciais)}"><small>separados por espaço — o primeiro tem prioridade</small></label>
                <label class="ap-check"><input type="checkbox" id="apCfgBloq"${c.incluirBloqueados ? ' checked' : ''}><span>Incluir pedidos <strong>Bloqueados</strong> na fila</span></label>
                <label class="ap-check"><input type="checkbox" id="apCfgCor"${c.considerarCor ? ' checked' : ''}><span>Considerar a <strong>COR</strong> <small>(desligado = casa só Referência + Tamanho)</small></span></label>
                <label>Ciclos EXCLUÍDOS (qualquer empresa) <input type="text" id="apCfgCiclosExc" value="${escHtml(c.ciclosExcluidos)}"></label>
            </fieldset>
            <fieldset><legend>OPs não alocáveis (ciclo + local)</legend>
                <label>Ciclos <input type="text" id="apCfgNACiclos" value="${escHtml(c.naoAlocaveisCicloLocal.ciclos)}"></label>
                <label>Locais <textarea id="apCfgNALocais" rows="5">${escHtml((c.naoAlocaveisCicloLocal.locais || []).filter(Boolean).join('\n'))}</textarea><small>um por linha — as duas condições juntas</small></label>
            </fieldset>
            <fieldset><legend>OPs não alocáveis (empresa + ciclo)</legend>
                <label>Empresa <input type="text" id="apCfgNEEmpresa" value="${escHtml(c.naoAlocaveisEmpresaCiclo.empresa)}"></label>
                <label>Ciclos <input type="text" id="apCfgNECiclos" value="${escHtml(c.naoAlocaveisEmpresaCiclo.ciclos)}"></label>
            </fieldset>
            <fieldset><legend>Locais prioritários</legend>
                <label>Valem para os ciclos <input type="text" id="apCfgLPCiclos" value="${escHtml(c.locaisPrioritarios.ciclos)}"></label>
                <label>Locais <textarea id="apCfgLPLocais" rows="8">${escHtml((c.locaisPrioritarios.locais || []).filter(Boolean).join('\n'))}</textarea><small>um por linha — o de cima é usado primeiro</small></label>
            </fieldset>
            <fieldset><legend>Remessa entre empresas</legend>
                <label class="ap-check"><input type="checkbox" id="apCfgRemAtivo"${(c.remessa || {}).ativo !== false ? ' checked' : ''}><span>Descontar a OP de <strong>remessa</strong> enquanto a OP original ainda existir <small>(as peças são as mesmas; quando só sobrar a remessa, ela conta)</small></span></label>
                <label>Ciclo da remessa <input type="text" id="apCfgRemCiclo" value="${escHtml((c.remessa || {}).cicloRemessa ?? '611')}"></label>
                <label>Ciclo(s) da OP original <input type="text" id="apCfgRemOrig" value="${escHtml((c.remessa || {}).ciclosOriginais ?? '211')}"><small>separados por espaço</small></label>
            </fieldset>
            <fieldset><legend>Abastecimento</legend>
                <label>Cobertura curta: abaixo de (dias de venda) <input type="number" id="apCfgCobCurta" min="0" value="${escHtml((c.abastecimento || {}).coberturaCurtaDias ?? 15)}"><small>produto sem pedido e acima do mínimo, mas com estoque para menos dias que isso, entra na lista como "cobertura curta" (0 = não usar)</small></label>
            </fieldset>
            <fieldset class="ap-cfg-estados"><legend>Prioridade por estado (teste)</legend>
                ${(() => {
                    const est = new Map(), vis = new Set();
                    for (const l of estadoAP.pedidos || []) { if (!(Number(l.pendente) > 0)) continue; const uf = l.estado || ''; if (!uf) continue; const a = est.get(uf) || { ped: new Set(), pecas: 0, rs: 0 }; a.ped.add(String(l.pedido)); a.pecas += Number(l.pendente) || 0; a.rs += Number(l.rsPendente) || 0; est.set(uf, a); }
                    if (!est.size) return '<small>Importe o relatório <strong>PEDIDOS DE VENDA A FATURAR</strong> (com a coluna Estado) em IMPORTAR BASES para liberar.</small>';
                    const pri = (c.prioridadeEstados || []).map(x => String(x).toUpperCase()), fora = (c.estadosForaDoCalculo || []).map(x => String(x).toUpperCase());
                    const linhas = [...est.entries()].sort((a, b) => (fora.includes(b[0]) - fora.includes(a[0])) || (pri.indexOf(a[0]) + 1 || 999) - (pri.indexOf(b[0]) + 1 || 999) || b[1].pecas - a[1].pecas);
                    return `<small>Dê um número aos estados que devem ser atendidos primeiro (1 = o primeiro). Os pedidos deles passam na frente na fila do <strong>estoque</strong> (no modo SIMULAÇÃO) e das <strong>OPs</strong>, pegando as peças dos outros estados. Em branco = ordem normal (Nec. Fat.). Marque <strong>Fora do cálculo</strong> para tirar um estado inteiro (ex.: SÃO PAULO): os pedidos dele não pegam estoque nem OP e as peças ficam para os outros. Veja o resultado na visão <strong>ESTADOS</strong>.</small>
                    <div class="ap-cfg-estados-lista"><table class="tabela-dados"><thead><tr><th>Estado</th><th class="num">Pedidos</th><th class="num">Peças pendentes</th><th class="num">R$ pendente</th><th>Prioridade</th><th>Fora do cálculo</th></tr></thead><tbody>
                    ${linhas.map(([uf, a]) => `<tr><td>${escHtml(uf)}</td><td class="num">${fmtNAP(a.ped.size)}</td><td class="num">${fmtNAP(a.pecas)}</td><td class="num">${fmtRSAP(a.rs)}</td><td><input type="number" min="1" step="1" class="ap-est-pri" data-estado="${escHtml(uf)}" value="${pri.includes(uf) ? pri.indexOf(uf) + 1 : ''}" style="width:64px;"></td><td style="text-align:center;"><input type="checkbox" class="ap-est-fora" data-estado="${escHtml(uf)}"${fora.includes(uf) ? ' checked' : ''} title="Tirar ${escHtml(uf)} do cálculo"></td></tr>`).join('')}
                    </tbody></table></div>`;
                })()}
            </fieldset>
            <fieldset><legend>Painel de atrasos</legend>
                <label>Atraso mínimo (dias) <input type="number" id="apCfgAtrasoMin" min="0" value="${escHtml(c.atrasoMinimo)}"></label>
                ${c.faixas.map((f, i) => `<label class="ap-faixa"><input type="text" class="ap-faixa-nome" value="${escHtml(f[0])}" aria-label="Nome da faixa ${i + 1}"><span>a partir de</span><input type="number" class="ap-faixa-de" value="${escHtml(f[1])}" min="0" aria-label="Dias da faixa ${i + 1}"><span>dias</span></label>`).join('')}
            </fieldset>
        </div>
        <fieldset><legend>Etapas do processo por local (0–19: quanto maior, mais perto de finalizar → a OP é gasta primeiro)</legend>
            ${semEtapa.length ? `<div class="ap-alerta">Locais da BASE OCUPAÇÃO sem etapa: ${semEtapa.map(l => `<button class="btn ap-et-add" data-local="${escHtml(l)}"><i class="fas fa-plus"></i> ${escHtml(l)}</button>`).join(' ')}</div>` : ''}
            <table class="tabela-dados" id="apTabEtapas"><thead><tr><th>Local (Descrição)</th><th>Posição</th><th></th></tr></thead><tbody>${c.etapas.map(linhaEtapa).join('')}</tbody></table>
            <button class="btn" id="apEtNova" style="margin-top:8px;"><i class="fas fa-plus"></i> NOVO LOCAL</button>
        </fieldset>
        <div class="ap-config-acoes">
            <button class="btn" id="apCfgPadrao"><i class="fas fa-rotate-left"></i> VOLTAR AO PADRÃO DA PLANILHA</button>
            <button class="btn btn-acao" id="apCfgSalvar"><i class="fas fa-floppy-disk"></i> SALVAR E RECALCULAR</button>
        </div></div>`;
}
function lerFormConfigAP() {
    const linhas = id => $(id).value.split('\n').map(s => s.trim()).filter(Boolean);
    const etapas = [...document.querySelectorAll('#apTabEtapas tbody tr')].map(tr => [tr.querySelector('.ap-et-local').value.trim(), Number(tr.querySelector('.ap-et-pos').value)]).filter(e => e[0]);
    const nomes = [...document.querySelectorAll('.ap-faixa-nome')].map(x => x.value.trim()), des = [...document.querySelectorAll('.ap-faixa-de')].map(x => Number(x.value) || 0);
    return {
        ciclosPreferenciais: $('apCfgCiclosPref').value.trim(), incluirBloqueados: $('apCfgBloq').checked, considerarCor: $('apCfgCor').checked,
        ciclosExcluidos: $('apCfgCiclosExc').value.trim(),
        naoAlocaveisCicloLocal: { ciclos: $('apCfgNACiclos').value.trim(), locais: linhas('apCfgNALocais') },
        naoAlocaveisEmpresaCiclo: { empresa: $('apCfgNEEmpresa').value.trim(), ciclos: $('apCfgNECiclos').value.trim() },
        locaisPrioritarios: { ciclos: $('apCfgLPCiclos').value.trim(), locais: linhas('apCfgLPLocais') },
        abastecimento: { coberturaCurtaDias: Number($('apCfgCobCurta').value) || 0 },
        remessa: { ativo: $('apCfgRemAtivo').checked, cicloRemessa: $('apCfgRemCiclo').value.trim(), ciclosOriginais: $('apCfgRemOrig').value.trim() },
        atrasoMinimo: Number($('apCfgAtrasoMin').value) || 0, faixas: nomes.map((n, i) => [n || `Faixa ${i + 1}`, des[i]]), etapas,
        prioridadeEstados: [...document.querySelectorAll('.ap-est-pri')].map(i => [i.dataset.estado, parseInt(i.value)]).filter(([, n]) => n > 0).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([uf]) => uf),
        estadosForaDoCalculo: [...document.querySelectorAll('.ap-est-fora:checked')].map(i => i.dataset.estado)
    };
}

// ---------- eventos (delegados: a tela é redesenhada a cada mudança) ----------
function ligarEventosAnalisePedidos() {
    const raiz = $('aba-analise-pedidos'); if (!raiz) return;
    $('inputAnalisePedidos').addEventListener('change', e => importarAnalisePedidos(e.target));
    raiz.addEventListener('click', e => {
        const grp = e.target.closest('.ap-nav button[data-grupo]');
        if (grp) {   // abre a última visão usada do grupo (ou a primeira)
            const sub = document.querySelector(`.ap-nav-sub[data-sub="${grp.dataset.grupo}"]`), ult = (estadoAP.ultimaDoGrupo || {})[grp.dataset.grupo];
            estadoAP.visao = ult && !(ult === 'comparacao' && modoEfetivoAP() !== 'simulacao') ? ult : sub.querySelector('[data-visao]').dataset.visao; renderizarAnalisePedidos(); return;
        }
        const nav = e.target.closest('.ap-nav button[data-visao]');
        if (nav) { estadoAP.visao = nav.dataset.visao; renderizarAnalisePedidos(); return; }
        const fo = e.target.closest('[data-filtro-ordem]'); if (fo) { estadoAP.filtroOrdem = fo.dataset.filtroOrdem; renderizarAnalisePedidos(); return; }
        const nvT = e.target.closest('[data-nivel-atr]'); if (nvT) { estadoAP.nivelAtr = nvT.dataset.nivelAtr; renderizarAnalisePedidos(); return; }
        const dcT = e.target.closest('[data-dias-atr]'); if (dcT) { estadoAP.diasAtr = Number(dcT.dataset.diasAtr); renderizarAnalisePedidos(); return; }
        const scT = e.target.closest('[data-status-atr]'); if (scT) { estadoAP.statusAtr = scT.dataset.statusAtr; renderizarAnalisePedidos(); return; }
        const nvA = e.target.closest('[data-nivel-abast]'); if (nvA) { estadoAP.nivelAbast = nvA.dataset.nivelAbast; renderizarAnalisePedidos(); return; }
        const fiA = e.target.closest('[data-filtro-abast]'); if (fiA) { estadoAP.filtroAbast = fiA.dataset.filtroAbast; renderizarAnalisePedidos(); return; }
        const lr = e.target.closest('.ap-link-ref');
        if (lr) { e.preventDefault(); estadoAP.visao = 'abastecer'; estadoAP.nivelAbast = 'sku'; estadoAP.filtroAbast = 'todos'; estadoAP.busca.abast = lr.dataset.ref; renderizarAnalisePedidos(); window.scrollTo({ top: 0 }); return; }
        const meses = $('apFiltroMeses'); if (meses && meses.open && !e.target.closest('#apFiltroMeses')) { meses.open = false; estadoAP.filtroMesesAberto = false; }
        if (e.target.closest('#apFiltroCliTodos')) { estadoAP.filtroGlobal = { ...(estadoAP.filtroGlobal || {}), cliente: '', clientes: [] }; estadoAP.filtroClientesAberto = false; invalidarEscopoAP(); renderizarAnalisePedidos(); return; }
        if (e.target.closest('#apFiltroLimpar')) { estadoAP.filtroGlobal = { cliente: '', clientes: [], meses: [], semBloqueados: false, estado: '' }; estadoAP.filtroMesesAberto = false; estadoAP.filtroClientesAberto = false; invalidarEscopoAP(); renderizarAnalisePedidos(); return; }
        const ff = e.target.closest('[data-filtro-fechados]'); if (ff) { estadoAP.filtroFechados = ff.dataset.filtroFechados; renderizarAnalisePedidos(); return; }
        const md = e.target.closest('#apModo button[data-modo]');
        if (md && !md.disabled) { estadoAP.modo = md.dataset.modo; recalcularAnalisePedidos(); renderizarAnalisePedidos(); return; }
        const ir = e.target.closest('[data-ir-visao]'); if (ir) { e.preventDefault(); estadoAP.visao = ir.dataset.irVisao; renderizarAnalisePedidos(); return; }
        const lp = e.target.closest('.ap-link-pedido');
        if (lp) { e.preventDefault(); estadoAP.consulta.pedido = lp.dataset.pedido; estadoAP.consulta.filtro = 'todas'; estadoAP.visao = 'consulta'; renderizarAnalisePedidos(); window.scrollTo({ top: 0 }); return; }
        const xl = e.target.closest('.ap-excel'); if (xl) { baixarExcelTabelaAP(xl.dataset.tabela); return; }
        if (e.target.closest('#apBtnPublicar')) { if (exigirAdmin('publicar a análise de pedidos')) publicarAnalisePedidosAP('tudo'); return; }
        if (e.target.closest('#apBtnConsultar')) { estadoAP.consulta.pedido = $('apConsultaPedido').value.trim(); estadoAP.consulta.filtro = 'todas'; renderizarAnalisePedidos(); return; }
        const cf = e.target.closest('[data-cfiltro]'); if (cf) { estadoAP.consulta.filtro = cf.dataset.cfiltro; renderizarAnalisePedidos(); return; }
        const rem = e.target.closest('.ap-et-remover'); if (rem) { rem.closest('tr').remove(); return; }
        const add = e.target.closest('.ap-et-add');
        if (add || e.target.closest('#apEtNova')) {
            const tb = document.querySelector('#apTabEtapas tbody'); const tmp = document.createElement('tbody');
            tmp.innerHTML = `<tr><td><input type="text" class="ap-et-local" value="${escHtml(add ? add.dataset.local : '')}" style="width:100%;"></td><td><select class="ap-et-pos">${MotorAnalisePedidos.NOMES_POSICAO.map((n, p) => `<option value="${p}">${p} — ${escHtml(n)}</option>`).join('')}</select></td><td><button class="btn ap-et-remover"><i class="fas fa-trash"></i></button></td></tr>`;
            tb.prepend(tmp.firstElementChild); if (add) add.remove(); tb.querySelector('.ap-et-pos').focus(); return;
        }
        if (e.target.closest('#apCfgSalvar')) {
            if (!exigirAdmin('mudar a configuração da análise de pedidos')) return;
            salvarConfigAnalisePedidos(lerFormConfigAP()); recalcularAnalisePedidos(); renderizarAnalisePedidos();
            showToast('<i class="fas fa-check"></i> Configuração salva — análise recalculada.');
            if (estadoAP.pedidos && estadoAP.ocupacao) publicarAnalisePedidosAP(estadoAP.meta.publicadoEm ? 'config' : 'tudo');
            return;
        }
        if (e.target.closest('#apCfgPadrao')) {
            if (!exigirAdmin('mudar a configuração da análise de pedidos')) return;
            if (!confirm('Voltar toda a configuração ao padrão da planilha?')) return;
            localStorage.removeItem('configAnalisePedidos'); recalcularAnalisePedidos(); renderizarAnalisePedidos();
            if (estadoAP.pedidos && estadoAP.ocupacao) publicarAnalisePedidosAP(estadoAP.meta.publicadoEm ? 'config' : 'tudo');
            return;
        }
    });
    const redesenhar = debounce(id => desenharTabelaAP(id), 200);
    raiz.addEventListener('input', e => {
        if (e.target.id === 'apFiltroCliBusca') { const q = e.target.value.trim().toUpperCase(); raiz.querySelectorAll('#apFiltroClientes label[data-nome]').forEach(l => { l.style.display = !q || l.dataset.nome.includes(q) ? '' : 'none'; }); return; }
        if (e.target.classList.contains('ap-busca')) { estadoAP.busca[e.target.dataset.tabela] = e.target.value; redesenhar(e.target.dataset.tabela); } });
    raiz.addEventListener('change', e => {
        if (e.target.classList.contains('ap-filtro-cli') || e.target.id === 'apFiltroSemBloq' || e.target.id === 'apFiltroEstado' || e.target.classList.contains('ap-filtro-mes')) {
            const meses = [...raiz.querySelectorAll('.ap-filtro-mes:checked')].map(c => c.value);
            estadoAP.filtroMesesAberto = e.target.classList.contains('ap-filtro-mes');   // continua aberto enquanto marca os meses
            estadoAP.filtroClientesAberto = e.target.classList.contains('ap-filtro-cli');
            const clientes = [...raiz.querySelectorAll('.ap-filtro-cli:checked')].map(c => c.value);
            estadoAP.filtroGlobal = { cliente: '', clientes, meses, semBloqueados: !!($('apFiltroSemBloq') && $('apFiltroSemBloq').checked), estado: $('apFiltroEstado') ? $('apFiltroEstado').value : '' };
            invalidarEscopoAP(); renderizarAnalisePedidos(); return;
        }
        if (e.target.id === 'apMaxFaltaQuase') { estadoAP.maxFaltaQuase = Number(e.target.value) || 1; renderizarAnalisePedidos(); return; }
        if (e.target.id === 'apPosDe' || e.target.id === 'apPosAte') {
            estadoAP.posDe = Number($('apPosDe').value); estadoAP.posAte = Number($('apPosAte').value);
            recalcularAnalisePedidos(); renderizarAnalisePedidos();
        }
    });
    raiz.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'apConsultaPedido') $('apBtnConsultar').click(); });
}

// ---------- DIAS DE ATRASO POR OP (usado na Sequência do ENFESTO) ----------
// Igual à coluna "Dias atraso" da planilha (aba OPs A PROGRAMAR → coluna AB): para cada OP, o MAIOR atraso entre as linhas dela
// em "OPs a programar" = hoje − data do pedido mais antigo que ela atende (Nec. Fat., ou Prev. Fat. sem Nec.). Negativo = ainda no prazo.
// Guardado no navegador e publicado pelo admin na nuvem (tabela atraso_por_op: só ciclo-OP → dias, sem dado de pedido),
// pra quem não vê a Análise de Pedidos (papel sequência) também enxergar.
function mapaAtrasoDoResultadoAP(R) {
    const mapa = {};
    ((R && R.opsAProgramar) || []).forEach(o => {
        if (o.diasAtraso === '' || o.diasAtraso === null || o.diasAtraso === undefined || !isFinite(o.diasAtraso)) return;
        const k = montarChaveOP(o.ciclo, o.op);
        if (!(k in mapa) || o.diasAtraso > mapa[k]) mapa[k] = o.diasAtraso;
    });
    return mapa;
}
// Pedidos que cada OP atende (para o duplo clique na Sequência/Preparação): chave ciclo-OP → [{ pedido, cliente, nec, dias, pecas }],
// o mais atrasado primeiro. nec = 'AAAA-MM-DD' (Nec. Fat., ou Prev. Fat. sem Nec.); dias = hoje − nec.
function pedidosPorOPDoResultadoAP(R, hoje) {
    const porOP = new Map();
    ((R && R.opsAProgramar) || []).forEach(o => {
        const k = montarChaveOP(o.ciclo, o.op), m = porOP.get(k) || new Map();
        (o.pedidosDetalhe || []).forEach(d => {
            const kp = String(d.pedido).toUpperCase(), a = m.get(kp) || { pedido: d.pedido, cliente: d.cliente || '', prev: d.prev || 0, pecas: 0 };
            a.pecas += d.pecas || 0; if (d.prev > 0 && (!a.prev || d.prev < a.prev)) a.prev = d.prev; m.set(kp, a);
        });
        porOP.set(k, m);
    });
    const saida = {};
    porOP.forEach((m, k) => {
        const lista = [...m.values()].map(a => {
            const dt = a.prev ? MotorAnalisePedidos.dataDeSerial(a.prev) : null;
            const nec = dt ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` : '';
            return { pedido: a.pedido, cliente: a.cliente, nec, dias: a.prev ? hoje - a.prev : null, pecas: Math.round(a.pecas) };
        }).sort((x, y) => (y.dias ?? -Infinity) - (x.dias ?? -Infinity));
        if (lista.length) saida[k] = lista;
    });
    return saida;
}
function obterAtrasoPorOPGuardado() { try { return JSON.parse(localStorage.getItem('atrasoPorOP') || 'null') || { mapa: {}, em: '' }; } catch (e) { return { mapa: {}, em: '' }; } }
function obterAtrasoPorOP() { return obterAtrasoPorOPGuardado().mapa || {}; }
// A lista de pedidos por OP é grande (~300 KB) e não precisa ficar no navegador (o espaço do localStorage é pouco):
// fica só na memória da página, e a janela do duplo clique busca na nuvem quando a página ainda não tem.
let _pedidosPorOPMemoria = null;
try { localStorage.removeItem('atrasoPorOPPedidos'); } catch (e) { /* ignora */ }   // cópia antiga, de quando ia para o navegador
function obterPedidosPorOPGuardado() { return _pedidosPorOPMemoria; }
// O que vem para a COSTURA INTERNA (PNP): OPs nos locais PNP da etapa 9 (enfesto) à 16 (aguard. definição costura), da
// ocupação da Análise de Pedidos — uma linha por OP + local (somando a grade). Fica na memória e vai para a nuvem junto
// com os dias de atraso (coluna entrada_costura), para a Sequência de quem não vê a Análise.
let _entradaCosturaMemoria = null;
function entradaCosturaDaOcupacaoAP(ocupacao, cfg) {
    const etapa = new Map(((cfg && cfg.etapas) || MotorAnalisePedidos.CONFIG_PADRAO.etapas).map(([l, p]) => [String(l).trim().toUpperCase(), Number(p)]));
    const m = new Map();
    for (const o of ocupacao || []) {
        const local = String(o.local || '').trim().toUpperCase(), et = etapa.get(local);
        if (et === undefined || et < 9 || et > 16 || !local.startsWith('PNP') || String(o.ciclo) === '611') continue;
        const k = `${o.ciclo}-${o.op}|${local}`;
        const a = m.get(k) || { op: String(o.op), ciclo: String(o.ciclo || ''), emp: String(o.empresa || ''), ref: o.ref || '', desc: o.descRef || '', cor: o.cor || '', local, et, qtd: 0, dias: null };
        a.qtd += Number(o.qtd) || 0; if (o.diasLocal != null && (a.dias === null || o.diasLocal > a.dias)) a.dias = Number(o.diasLocal);
        m.set(k, a);
    }
    return [...m.values()];
}
function obterEntradaCostura() { return _entradaCosturaMemoria; }
async function carregarEntradaCosturaDaNuvem() {
    if (_entradaCosturaMemoria || !supabaseClient || !sessaoAdminAtual) return _entradaCosturaMemoria;
    try {
        const { data, error } = await supabaseClient.from('atraso_por_op').select('entrada_costura, gerado_em').eq('id', 'atual').maybeSingle();
        if (error) throw error;
        if (data && Array.isArray(data.entrada_costura)) _entradaCosturaMemoria = data.entrada_costura;
    } catch (e) { registrarLogDebug('error', ['[NUVEM] Falha ao buscar o que vem para a costura: ' + e.message]); }
    return _entradaCosturaMemoria;
}
function obterPedidosDaOPAtraso(chave) { const p = obterPedidosPorOPGuardado(); return p ? (p[chave] || []) : null; }   // null = ainda não tem o detalhe
function guardarAtrasoPorOP(mapa, em, pedidos) {
    try { localStorage.setItem('atrasoPorOP', JSON.stringify({ mapa, em })); } catch (e) { /* sem espaço: segue sem */ }
    if (pedidos) _pedidosPorOPMemoria = pedidos;
}
// Busca só a lista de pedidos na nuvem (para a janela do duplo clique, quando ainda não tem aqui).
async function carregarPedidosPorOPDaNuvem() {
    if (!supabaseClient || !sessaoAdminAtual) return null;
    try {
        const { data, error } = await supabaseClient.from('atraso_por_op').select('pedidos').eq('id', 'atual').maybeSingle();
        if (error) throw error;
        if (data && data.pedidos) _pedidosPorOPMemoria = data.pedidos;
    } catch (e) { registrarLogDebug('error', ['[NUVEM] Falha ao buscar os pedidos por OP: ' + e.message]); }
    return _pedidosPorOPMemoria;
}
let _publicacaoAtrasoAP = null;
function atualizarAtrasoPorOPDaAnalise() {
    if (!estadoAP.resultado) return;
    // todas as posições (0 a 99), independente do filtro DE/ATÉ da tela — a Preparação e a Costura ficam depois do corte
    // A prioridade por estado é um TESTE: os dias de atraso que vão para a Sequência/Preparação seguem o cálculo sem ela.
    const comPrioridadeEstado = ((estadoAP.cfgCalc && estadoAP.cfgCalc.prioridadeEstados) || []).length > 0 || ((estadoAP.cfgCalc && estadoAP.cfgCalc.estadosForaDoCalculo) || []).length > 0;
    let R = estadoAP.resultado;
    if (comPrioridadeEstado) {
        const cfgSem = { ...estadoAP.cfgCalc, posicaoDe: 0, posicaoAte: 99, prioridadeEstados: [], estadosForaDoCalculo: [] };
        const pedSem = modoEfetivoAP() === 'simulacao' ? MotorAnalisePedidos.simularEstoque(estadoAP.pedidos, estadoAP.saldo, cfgSem).pedidos : estadoAP.pedidos;
        R = MotorAnalisePedidos.calcular(pedSem, estadoAP.ocupacao, cfgSem, hojeSerialAP());
    } else if (!(Number(estadoAP.posDe) <= 0 && Number(estadoAP.posAte) >= 99))
        R = MotorAnalisePedidos.calcular(estadoAP.pedidosEfetivos || estadoAP.pedidos, estadoAP.ocupacao, { ...estadoAP.cfgCalc, posicaoDe: 0, posicaoAte: 99 }, hojeSerialAP());
    const mapa = mapaAtrasoDoResultadoAP(R), pedidos = pedidosPorOPDoResultadoAP(R, hojeSerialAP());
    const entrada = entradaCosturaDaOcupacaoAP(estadoAP.ocupacao, estadoAP.cfgCalc);
    if (!Object.keys(mapa).length) return;
    const entradaMudou = JSON.stringify(_entradaCosturaMemoria) !== JSON.stringify(entrada); _entradaCosturaMemoria = entrada;
    const antes = obterAtrasoPorOPGuardado(), mudou = entradaMudou || JSON.stringify(antes.mapa || {}) !== JSON.stringify(mapa) || JSON.stringify(obterPedidosPorOPGuardado()) !== JSON.stringify(pedidos);
    if (!mudou && antes.em) return;
    const em = new Date().toISOString();
    guardarAtrasoPorOP(mapa, em, pedidos);
    if (ehAdminAP() && supabaseClient && sessaoAdminAtual) {
        clearTimeout(_publicacaoAtrasoAP);
        _publicacaoAtrasoAP = setTimeout(async () => {
            try {
                const por = String((sessaoAdminAtual.user && sessaoAdminAtual.user.email) || '').split('@')[0].toUpperCase();
                let { error } = await supabaseClient.from('atraso_por_op').upsert({ id: 'atual', mapa, pedidos, entrada_costura: entrada, gerado_em: em, atualizado_por: por }, { onConflict: 'id' });
                if (error && /entrada_costura/i.test(error.message || '')) ({ error } = await supabaseClient.from('atraso_por_op').upsert({ id: 'atual', mapa, pedidos, gerado_em: em, atualizado_por: por }, { onConflict: 'id' }));   // banco sem a coluna ainda
                if (error && /pedidos/i.test(error.message || '')) ({ error } = await supabaseClient.from('atraso_por_op').upsert({ id: 'atual', mapa, gerado_em: em, atualizado_por: por }, { onConflict: 'id' }));   // banco sem a coluna ainda
                if (error) throw error;
            } catch (e) { registrarLogDebug('error', ['[NUVEM] Falha ao publicar os dias de atraso por OP: ' + e.message]); }
        }, 1500);
    }
    if (typeof renderizarSequenciamentoCostura === 'function' && $('aba-seq-costura') && $('aba-seq-costura').classList.contains('ativa')) executarSeguro('redesenhar Sequência', renderizarSequenciamentoCostura);
}
// Quem não calcula aqui (ou calculou antes) pega da nuvem — vale o mais recente.
async function carregarAtrasoPorOPDaNuvem() {
    if (!supabaseClient || !sessaoAdminAtual) return;
    try {
        const { data, error } = await supabaseClient.from('atraso_por_op').select('*').eq('id', 'atual').maybeSingle();
        if (error) throw error;
        if (!data || !data.mapa) return;
        const local = obterAtrasoPorOPGuardado();
        if (String(data.gerado_em || '') > String(local.em || '')) {
            guardarAtrasoPorOP(data.mapa, data.gerado_em || '', data.pedidos || null);
            if (typeof renderizarSequenciamentoCostura === 'function') executarSeguro('redesenhar Sequência', renderizarSequenciamentoCostura);
        }
    } catch (e) { registrarLogDebug('error', ['[NUVEM] Falha ao carregar os dias de atraso por OP: ' + e.message]); }
}
