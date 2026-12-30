// =========================================================================
// 🧵 O QUE VEM PARA A COSTURA INTERNA (PNP) — seção da aba SEQUÊNCIA
// Mostra as OPs que ainda NÃO chegaram em "PNP AGUARD DEFINICAO COST SUP/INF", da distribuição para trás
// (enfesto → corte → etiquetação → preparação/bordado/silk → separar peças → aguard. distribuição → distribuição INT),
// por grupo da costura (Calça, Camisa, Malha, Jaqueta/Gandola/Parka, Paletó) e por etapa. Os locais e etapas vêm da
// ocupação da Análise de Pedidos (entradaCosturaDaOcupacaoAP, em analise-pedidos/tela.js; quem não vê a Análise
// recebe pela nuvem). O destino de cada OP vem do "local de produção" da Fila de Corte (INT = costura interna;
// nome de oficina = externa; MS = Selvíria); "PNP DISTRIBUICAO EXT" é sempre externa.
// =========================================================================
const ETAPAS_ENTRADA_COSTURA = [
    [9, 'Enfesto'], [10, 'Corte'], [11, 'Etiquetação'], [12, 'Preparação / bordado / silk'], [13, 'Separar peças'],
    [14, 'Agrup / aguard. distribuição'], [15, 'Distribuição'],
];
const GRUPOS_ENTRADA_COSTURA = ['Calça', 'Camisa', 'Malha', 'Jaqueta/Gandola/Parka', 'Paletó/Blazer'];
const filtroEntradaCostura = { ciclos: 'todos', destino: 'interna' };   // ciclos: todos | pedido (211/811) | estoque (111)

// Grupo da costura pela descrição (mesma lógica dos grupos da Sequência: calça é inferior; malha/moletom, jaqueta/gandola/parka
// e o resto (camisa) são superiores). Paletó/blazer à parte (vai para a célula de paletó).
function grupoEntradaCostura(desc) {
    const d = String(desc || '').toUpperCase();
    if (/CALCA|BERMUDA|SAIA|SHORT/.test(d)) return 'Calça';
    if (/PALETO|BLAZER|SOBRETUDO/.test(d)) return 'Paletó/Blazer';
    if (/JAQUETA|GANDOLA|PARKA/.test(d)) return 'Jaqueta/Gandola/Parka';
    if (/MALHA|MOLETOM/.test(d)) return 'Malha';
    return 'Camisa';
}
// Destino da OP: 'interna' | 'externa' | 'ms' | 'sem' (não informado).
function destinoEntradaCostura(o, localProd) {
    if (o.local === 'PNP DISTRIBUICAO EXT') return { tipo: 'externa', txt: 'Distribuição externa' };
    if (o.local === 'PNP DISTRIBUICAO INT') return { tipo: 'interna', txt: 'Distribuição interna' };
    const p = String(localProd || '').trim().toUpperCase();
    if (!p) return { tipo: 'sem', txt: '' };
    if (/^INT/.test(p)) return { tipo: 'interna', txt: p };
    if (/(^|[^A-Z0-9])MS($|[^A-Z0-9])/.test(p)) return { tipo: 'ms', txt: p };
    return { tipo: 'externa', txt: p };
}
// Parte pura (testável): lista da ocupação → OPs filtradas + quadro grupo × etapa.
function montarEntradaCostura(lista, localProdPorOP, filtro) {
    const f = { ...filtroEntradaCostura, ...(filtro || {}) };
    const ciclosPedido = c => c === '211' || c === '811';
    const ops = (lista || []).filter(o => o.et >= 9 && o.et <= 15).map(o => {
        const dest = destinoEntradaCostura(o, localProdPorOP && localProdPorOP.get(String(o.op)));
        return { ...o, grupo: grupoEntradaCostura(o.desc), destino: dest };
    }).filter(o => (f.ciclos === 'todos' || (f.ciclos === 'pedido' ? ciclosPedido(o.ciclo) : o.ciclo === '111'))
        && (f.destino === 'todos' || o.destino.tipo === 'interna' || o.destino.tipo === 'sem'));
    const quadro = {};
    GRUPOS_ENTRADA_COSTURA.forEach(g => { quadro[g] = { total: { ops: 0, pecas: 0 } }; ETAPAS_ENTRADA_COSTURA.forEach(([e]) => { quadro[g][e] = { ops: 0, pecas: 0 }; }); });
    ops.forEach(o => { const c = quadro[o.grupo][o.et]; c.ops++; c.pecas += o.qtd; quadro[o.grupo].total.ops++; quadro[o.grupo].total.pecas += o.qtd; });
    // já na fila da costura (etapa 16: aguardando definição), para comparar
    const jaNaFila = {}; GRUPOS_ENTRADA_COSTURA.forEach(g => { jaNaFila[g] = 0; });
    (lista || []).filter(o => o.et === 16 && (f.ciclos === 'todos' || (f.ciclos === 'pedido' ? ciclosPedido(o.ciclo) : o.ciclo === '111'))).forEach(o => { jaNaFila[grupoEntradaCostura(o.desc)] += o.qtd; });
    const foraDoFiltro = (lista || []).filter(o => o.et >= 9 && o.et <= 15).length - ops.length;
    return { ops, quadro, jaNaFila, foraDoFiltro };
}

function renderizarEntradaCostura() {
    const raiz = document.getElementById('entradaCosturaConteudo'); if (!raiz) return;
    const lista = typeof obterEntradaCostura === 'function' ? obterEntradaCostura() : null;
    if (!lista) {
        raiz.innerHTML = '<div style="padding:14px; font-size:12px; color:var(--texto-secundario);">Ainda não tenho os locais das OPs. Eles vêm da <strong>Análise de Pedidos</strong> (base POR OP &amp; GRADE): aparecem aqui depois que o admin abrir a Análise com as bases atualizadas.</div>';
        if (typeof carregarEntradaCosturaDaNuvem === 'function' && !renderizarEntradaCostura._buscou) { renderizarEntradaCostura._buscou = true; carregarEntradaCosturaDaNuvem().then(l => { if (l) { if (typeof renderizarSequenciamentoCostura === 'function') renderizarSequenciamentoCostura(); else renderizarEntradaCostura(); } }); }
        return;
    }
    const localProd = typeof obterLocalProducaoPorOP === 'function' ? obterLocalProducaoPorOP() : new Map();
    const r = montarEntradaCostura(lista, localProd, filtroEntradaCostura);
    const fmt = v => Math.round(v || 0).toLocaleString('pt-BR'), esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const celula = c => c.pecas ? `<strong>${fmt(c.pecas)}</strong><br><span style="font-size:11.5px; color:var(--texto-secundario);">${c.ops} OP${c.ops === 1 ? '' : 's'}</span>` : '<span style="color:var(--texto-secundario);">—</span>';
    const totEtapa = e => GRUPOS_ENTRADA_COSTURA.reduce((t, g) => t + r.quadro[g][e].pecas, 0);
    const linhas = GRUPOS_ENTRADA_COSTURA.map(g => `<tr><td><strong>${g}</strong></td>${ETAPAS_ENTRADA_COSTURA.map(([e]) => `<td class="num">${celula(r.quadro[g][e])}</td>`).join('')}
        <td class="num" style="background:var(--bg-painel);">${celula(r.quadro[g].total)}</td><td class="num" style="color:var(--texto-secundario);">${r.jaNaFila[g] ? fmt(r.jaNaFila[g]) : '—'}</td></tr>`).join('');
    const totalGeral = GRUPOS_ENTRADA_COSTURA.reduce((t, g) => t + r.quadro[g].total.pecas, 0);
    const corDest = { interna: 'var(--cor-despacho)', sem: 'var(--borda-cor)', externa: 'var(--cor-sugestao)', ms: 'var(--cor-alerta)' };
    const atraso = o => typeof diasAtrasoDaOP === 'function' ? diasAtrasoDaOP(o.op, o.ciclo) : null;
    const detalhes = GRUPOS_ENTRADA_COSTURA.filter(g => r.quadro[g].total.ops).map(g => {
        const ops = r.ops.filter(o => o.grupo === g).sort((a, b) => (b.et - a.et) || ((atraso(b) ?? -1e9) - (atraso(a) ?? -1e9)));
        return `<details style="border-top:1px solid var(--borda-cor); padding:8px 14px;"><summary style="cursor:pointer; font-size:13px;"><strong>${g}</strong> <span style="font-size:12px; color:var(--texto-secundario);">— ${fmt(r.quadro[g].total.pecas)} peças em ${r.quadro[g].total.ops} OP(s), da mais perto da costura para a mais longe</span></summary>
            <div style="overflow:auto; max-height:360px; margin-top:6px;"><table class="tabela-dados" style="width:100%;"><thead><tr><th>OP</th><th>ONDE ESTÁ</th><th class="num">ETAPA</th><th>DESCRIÇÃO</th><th>COR</th><th class="num">PEÇAS</th><th class="num">DIAS NO LOCAL</th><th class="num">DIAS ATRASO</th><th>DESTINO</th></tr></thead><tbody>
            ${ops.map(o => `<tr><td><strong>${esc(o.op)}</strong> <span style="font-size:12px; color:var(--texto-secundario);">ciclo ${esc(o.ciclo)}</span></td><td style="font-size:12px;">${esc(o.local)}</td><td class="num">${o.et}</td>
                <td style="font-size:12px;">${esc(String(o.desc).slice(0, 55))}</td><td style="font-size:12px;">${esc(o.cor) || '—'}</td><td class="num">${fmt(o.qtd)}</td>
                <td class="num" style="${(o.dias || 0) >= 3 ? 'color:var(--cor-alerta); font-weight:700;' : ''}">${o.dias != null ? o.dias : '—'}</td><td class="num">${typeof htmlDiasAtrasoOP === 'function' ? htmlDiasAtrasoOP(atraso(o)) : '—'}</td>
                <td>${o.destino.tipo === 'sem' ? '<span style="font-size:12px; color:var(--texto-secundario);">não informado</span>' : `<span class="pill" style="background:${corDest[o.destino.tipo]}; color:white;">${esc(o.destino.txt)}</span>`}</td></tr>`).join('')}
            </tbody></table></div></details>`;
    }).join('');
    raiz.innerHTML = `<div style="display:flex; gap:16px; flex-wrap:wrap; align-items:center; padding:10px 14px; background:var(--bg-painel); font-size:12px;">
            <label>CICLOS <select id="entradaCosturaCiclos"><option value="todos"${filtroEntradaCostura.ciclos === 'todos' ? ' selected' : ''}>Todos</option><option value="pedido"${filtroEntradaCostura.ciclos === 'pedido' ? ' selected' : ''}>Só pedido (211 / 811)</option><option value="estoque"${filtroEntradaCostura.ciclos === 'estoque' ? ' selected' : ''}>Só estoque (111)</option></select></label>
            <label>DESTINO <select id="entradaCosturaDestino"><option value="interna"${filtroEntradaCostura.destino === 'interna' ? ' selected' : ''}>Costura interna (INT ou não informado)</option><option value="todos"${filtroEntradaCostura.destino === 'todos' ? ' selected' : ''}>Todos (inclui externas e MS)</option></select></label>
            <span style="margin-left:auto;"><strong>${fmt(totalGeral)}</strong> peças vindo${r.foraDoFiltro ? ` · ${r.foraDoFiltro} linha(s) fora do filtro` : ''}</span></div>
        <div style="overflow:auto;"><table class="tabela-dados" style="width:100%;"><thead><tr><th>GRUPO</th>${ETAPAS_ENTRADA_COSTURA.map(([e, n]) => `<th class="num" title="Etapa ${e}">${n.toUpperCase()}<br><span style="font-weight:400; font-size:11.5px;">etapa ${e}</span></th>`).join('')}
            <th class="num" style="background:var(--cor-primaria);">TOTAL QUE VEM</th><th class="num" title="Já em PNP AGUARD DEFINICAO COST SUP/INF (etapa 16), para comparar">JÁ AGUARDANDO<br><span style="font-weight:400; font-size:11.5px;">definição (16)</span></th></tr></thead>
            <tbody>${linhas}</tbody><tfoot><tr><td><strong>TOTAL</strong></td>${ETAPAS_ENTRADA_COSTURA.map(([e]) => `<td class="num"><strong>${fmt(totEtapa(e))}</strong></td>`).join('')}<td class="num"><strong>${fmt(totalGeral)}</strong></td><td></td></tr></tfoot></table></div>
        <div style="padding:6px 14px; font-size:12px; color:var(--texto-secundario);">Locais e etapas da Análise de Pedidos (POR OP &amp; GRADE), só locais PNP; remessas 611 ficam de fora. Destino = "local de produção" da Fila de Corte (INT = interna). "Distribuição externa" e OPs com destino de oficina ou MS só aparecem com DESTINO = Todos. Abra um grupo para ver as OPs.</div>
        ${detalhes}`;
    const sel = (id, campo) => { const e = document.getElementById(id); if (e) e.onchange = () => { filtroEntradaCostura[campo] = e.value; if (typeof renderizarSequenciamentoCostura === 'function') renderizarSequenciamentoCostura(); else renderizarEntradaCostura(); }; };
    sel('entradaCosturaCiclos', 'ciclos'); sel('entradaCosturaDestino', 'destino');
}

// ---- "VEM AÍ" na tabela da Sequência: embaixo das OPs que já estão em aguardando definição / em costura do grupo,
// uma linha separadora e as OPs do mesmo grupo que ainda vêm (as do quadro acima, com os mesmos filtros).
const GRUPO_SEQ_PARA_ENTRADA = { CALCA: 'Calça', CAMISA: 'Camisa', MALHA: 'Malha', JAQUETA_GANDOLA_PARKA: 'Jaqueta/Gandola/Parka' };
function opsVemAiSequencia(chaveGrupo) {
    const g = GRUPO_SEQ_PARA_ENTRADA[chaveGrupo]; if (!g) return null;
    const lista = typeof obterEntradaCostura === 'function' ? obterEntradaCostura() : null; if (!lista) return null;
    const localProd = typeof obterLocalProducaoPorOP === 'function' ? obterLocalProducaoPorOP() : new Map();
    const atraso = o => typeof diasAtrasoDaOP === 'function' ? diasAtrasoDaOP(o.op, o.ciclo) : null;
    return montarEntradaCostura(lista, localProd, filtroEntradaCostura).ops.filter(o => o.grupo === g)
        .map(o => ({ ...o, diasAtraso: atraso(o) }))
        .sort((a, b) => (b.et - a.et) || ((b.diasAtraso ?? -1e9) - (a.diasAtraso ?? -1e9)));   // mais perto da costura primeiro
}
function htmlLinhasVemAiSequencia(chaveGrupo, marcadas, planosAnteriores) {
    const ops = opsVemAiSequencia(chaveGrupo); if (!ops || !ops.length) return '';
    const fmt = v => Math.round(v || 0).toLocaleString('pt-BR'), esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const nomeEtapa = e => (ETAPAS_ENTRADA_COSTURA.find(([n]) => n === e) || [e, ''])[1];
    const pecas = ops.reduce((t, o) => t + o.qtd, 0);
    const sep = `<tr class="seq-vem-ai-sep"><td colspan="14"><i class="fas fa-truck-ramp-box"></i> VEM AÍ — ainda antes de "aguardando definição": <strong>${ops.length} OP(s) · ${fmt(pecas)} peças</strong>
        <span style="font-weight:400;">(filtros do quadro "O que vem para a costura interna", abaixo; não entram na previsão — marque para salvar no plano)</span></td></tr>`;
    return sep + ops.map(o => `<tr class="seq-vem-ai" data-seq-chave="${esc(o.op)}|${esc(o.ciclo)}" title="Clique 2 vezes para ver os pedidos que esta OP atende">
        <td><input type="checkbox" class="check-imprimir-seq" data-id="${esc(o.op)}|${esc(o.ciclo)}"${marcadas && marcadas.has(`${o.op}|${o.ciclo}`) ? ' checked' : ''} title="Marcar para salvar no plano"></td>
        <td><strong>${esc(o.op)}</strong>${(() => { const pl = planosAnteriores && planosAnteriores.get(`${o.ciclo}-${o.op}`); return pl ? ` <button type="button" class="alerta-plano-seq" data-plano-op="${esc(o.op)}|${esc(o.ciclo)}" title="Estava no plano de ${pl[0].dia.split('-').reverse().join('/')} e ainda não chegou na costura — clique para ver">!</button>` : ''; })()}</td>
        <td><span style="font-size:12px; font-weight:700; color:var(--cor-historico);">Vem: ${esc(nomeEtapa(o.et))}</span><br><span style="font-size:11.5px; color:var(--texto-secundario);">${esc(o.local)}</span></td>
        <td>—</td><td>—</td>
        <td class="num">${typeof htmlDiasAtrasoOP === 'function' ? htmlDiasAtrasoOP(o.diasAtraso) : '—'}</td>
        <td class="num" style="color:${(o.dias || 0) >= 3 ? 'var(--cor-alerta)' : 'var(--texto-cor)'};">${o.dias ?? '—'}</td>
        <td>${esc(String(o.desc).replace(/^CORTE\s+/i, ''))}</td><td style="white-space:nowrap;">${esc(o.cor) || '—'}</td>
        <td class="num">${fmt(o.qtd)}</td><td class="num">—</td><td class="num">—</td><td style="text-align:center;">—</td><td></td></tr>`).join('');
}
