// ⏱️ SEQUÊNCIA ATRASO (aba que tomou o lugar de PRIORIDADES) — igual à aba "Sequência Atraso" da planilha de programação:
// as OPs que ainda NÃO foram cortadas (etapas PROGRAMAÇÃO → ENFESTO; as que já estão no CORTE ficam fora) em ordem de
// DIAS ATRASO (o maior primeiro; depois a Data Finalização mais próxima e a OP maior) e distribuídas em dias de corte
// pela capacidade em peças por dia. Dias de atraso e pedidos de cada OP = os da Análise de Pedidos (diasAtrasoDaOP).
// As OPs do LASER não ocupam a capacidade (como na planilha). OP com dia fixo entra no dia dela e ocupa a capacidade.
// A configuração fica neste navegador.
const CHAVE_CFG_SEQ_ATRASO = 'seqAtrasoCfg';
function hojeISOSeqAtraso() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function obterCfgSeqAtraso() {
    const p = { inicio: '', capacidade: 3200, tolerancia: 100, laserNaCapacidade: false, soComPedido: true, diasEtapa: [11, 9, 7, 5, 2, 1, 0], fixos: '', locaisFora: [] };   // prazos padrão = os da aba Sequência Atraso da planilha (dias de corte até poder cortar)
    const s = lerJSONLocal(CHAVE_CFG_SEQ_ATRASO, {});
    const c = { ...p, ...s, diasEtapa: p.diasEtapa.map((v, i) => { const x = (s.diasEtapa || [])[i]; return x === undefined || x === null || x === '' ? v : (Number(x) || 0); }) };
    if (!c.inicio || c.inicio < hojeISOSeqAtraso()) c.inicio = hojeISOSeqAtraso();   // nunca começa no passado
    return c;
}
function salvarCfgSeqAtraso(c) { localStorage.setItem(CHAVE_CFG_SEQ_ATRASO, JSON.stringify(c)); }

const dataDeISOSeqAtraso = iso => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(a, m - 1, d); };
const isoDeDataSeqAtraso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Feriados nacionais de data fixa (além dos cadastrados no calendário da produção)
const FERIADOS_FIXOS_SEQ_ATRASO = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
function ehDiaDeCorteSeqAtraso(d, feriados, extras) {
    const iso = isoDeDataSeqAtraso(d);
    if (extras.has(iso)) return true;
    return d.getDay() !== 0 && d.getDay() !== 6 && !feriados.has(iso) && !FERIADOS_FIXOS_SEQ_ATRASO.includes(iso.slice(5));
}
// "211-6388 05/01" (ou 05/01/2027, ou 2027-01-05) por linha → Map chave → ISO
function lerFixosSeqAtraso(texto, inicioISO) {
    const m = new Map(), anoIni = Number(String(inicioISO).slice(0, 4));
    String(texto || '').split('\n').forEach(l => {
        const p = l.trim().split(/[\s;,]+/); if (p.length < 2) return;
        const chave = p[0].trim(), dt = p[1].trim(); let iso = '';
        let x = dt.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (x) iso = dt;
        x = dt.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
        if (x) {
            let ano = x[3] ? Number(x[3].length === 2 ? '20' + x[3] : x[3]) : anoIni;
            iso = `${ano}-${x[2].padStart(2, '0')}-${x[1].padStart(2, '0')}`;
            if (!x[3] && iso < inicioISO) iso = `${ano + 1}-${x[2].padStart(2, '0')}-${x[1].padStart(2, '0')}`;   // 05/01 digitado em dezembro = janeiro do ano que vem
        }
        if (chave && iso) m.set(chave.toUpperCase(), iso);
    });
    return m;
}

// Monta a fila e os dias. ops: lista no formato de bancoDadosOPs. Funções de apoio entram por parâmetro (testável).
function montarSequenciaAtraso(ops, cfg, apoio) {
    const feriados = new Set(apoio.feriados || []), extras = new Set(apoio.extras || []);
    const atrasoDe = o => { const v = apoio.diasAtraso(o); return v === null || v === undefined || v === '' || !isFinite(v) ? null : Number(v); };
    const fixos = lerFixosSeqAtraso(cfg.fixos, cfg.inicio);
    const aguardaMP = o => /AGUARD/.test(String(o.localExcel || '').toUpperCase()) && /PRIMA/.test(String(o.localExcel || '').toUpperCase());   // esperando matéria-prima: ainda não dá pra programar
    const lista = ops.filter(o => o.etapa >= 0 && o.etapa <= 6 && (Number(o.qtd) || 0) > 0 && !aguardaMP(o))   // etapa 7 = CORTE (já enfestada)
        .map(o => { const chave = montarChaveOP(o.ciclo, o.id); return { op: o, chave, atraso: atrasoDe(o), fim: o.dataFinalizacao ? new Date(o.dataFinalizacao).getTime() : Infinity, fixo: fixos.get(chave.toUpperCase()) || fixos.get(String(o.id).toUpperCase()) || '' }; })
        .filter(x => !cfg.soComPedido || x.atraso !== null || x.fixo);
    // Filtro por LOCAL DE PRODUÇÃO: os locais desmarcados não entram na fila (OP com dia fixo entra sempre).
    const chaveLocal = o => String((apoio.localProducao && apoio.localProducao(o)) || '').trim().toUpperCase() || '(SEM LOCAL)';
    const fora = new Set((cfg.locaisFora || []).map(v => String(v).trim().toUpperCase())), locais = new Map(), excluidas = { n: 0, pecas: 0 };
    for (let i = lista.length - 1; i >= 0; i--) {
        const x = lista[i], k = chaveLocal(x.op), q = Number(x.op.qtd) || 0, a = locais.get(k) || { n: 0, pecas: 0 };
        a.n++; a.pecas += q; locais.set(k, a); x.localProducao = k === '(SEM LOCAL)' ? '' : k;
        if (fora.has(k) && !x.fixo) { excluidas.n++; excluidas.pecas += q; lista.splice(i, 1); }
    }
    lista.sort((a, b) => ((b.atraso ?? -1e9) - (a.atraso ?? -1e9)) || (a.fim - b.fim) || ((Number(b.op.id) || 0) - (Number(a.op.id) || 0)));
    // dias de corte a partir do início
    const dias = [], idxDia = new Map();
    const dia = i => {
        while (dias.length <= i) {
            const d = dias.length ? new Date(dias[dias.length - 1].data) : dataDeISOSeqAtraso(cfg.inicio);
            if (dias.length) d.setDate(d.getDate() + 1);
            while (!ehDiaDeCorteSeqAtraso(d, feriados, extras)) d.setDate(d.getDate() + 1);
            const iso = isoDeDataSeqAtraso(d);
            dias.push({ data: d, iso, pecas: 0, pecasCap: 0, pecasAtrasadas: 0, laser: 0, ops: [] }); idxDia.set(iso, dias.length - 1);
        }
        return dias[i];
    };
    const indiceDoISO = iso => { let i = 0; while (dia(i).iso < iso && i < 400) i++; return i; };
    const cap = (Number(cfg.capacidade) || 0) + (Number(cfg.tolerancia) || 0);
    const contaCap = x => !x.op.laser || cfg.laserNaCapacidade;
    const coloca = (x, i) => {
        const d = dia(i), q = Number(x.op.qtd) || 0;
        d.ops.push(x); d.pecas += q; if (contaCap(x)) d.pecasCap += q; else d.laser += q; if (x.atraso > 0) d.pecasAtrasadas += q;
        x.dia = d;
    };
    // 1º as OPs com dia fixo (ocupam a capacidade do dia), depois a fila
    lista.filter(x => x.fixo).forEach(x => coloca(x, indiceDoISO(x.fixo < cfg.inicio ? cfg.inicio : x.fixo)));
    let ponteiro = 0;
    for (const x of lista) {
        if (x.fixo) continue;
        const minDia = Math.max(ponteiro, Number(cfg.diasEtapa[x.op.etapa]) || 0);   // só corta depois de cumprir as etapas que faltam
        const q = Number(x.op.qtd) || 0;
        let i = minDia;
        if (contaCap(x)) while (i < 400 && dia(i).pecasCap > 0 && dia(i).pecasCap + q > cap) i++;   // OP maior que o dia vai sozinha num dia vazio
        coloca(x, i);
        if (minDia === ponteiro) ponteiro = i;   // a fila não volta para trás (OP presa por etapa não segura as outras)
    }
    dias.forEach(d => d.ops.sort((a, b) => ((b.atraso ?? -1e9) - (a.atraso ?? -1e9)) || (a.fim - b.fim) || ((Number(b.op.id) || 0) - (Number(a.op.id) || 0))));
    const usados = dias.filter(d => d.ops.length);
    return { locais, excluidas, dias: usados, total: lista.length, pecas: lista.reduce((s, x) => s + (Number(x.op.qtd) || 0), 0), atrasadas: lista.filter(x => x.atraso > 0).length };
}

const DIA_SEMANA_SEQ_ATRASO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
function renderizarSequenciaAtraso() {
    const el = $('seqAtrasoConteudo'); if (!el) return;
    const cfg = obterCfgSeqAtraso();
    const temAtraso = typeof obterAtrasoPorOP === 'function' && Object.keys(obterAtrasoPorOP() || {}).length > 0;
    const localProd = typeof obterLocalProducaoPorOP === 'function' ? obterLocalProducaoPorOP() : new Map();
    const R = montarSequenciaAtraso(bancoDadosOPs || [], cfg, {
        diasAtraso: o => typeof diasAtrasoDaOP === 'function' ? diasAtrasoDaOP(o.id, o.ciclo) : (o.diasAtraso ?? null),
        feriados: typeof obterFeriados === 'function' ? obterFeriados() : [], extras: typeof obterDiasExtras === 'function' ? obterDiasExtras() : [],
        localProducao: o => localProd.get(o.id) || ''
    });
    const pedidosDe = x => typeof obterPedidosDaOPAtraso === 'function' ? obterPedidosDaOPAtraso(x.chave) : null;
    const fmtN = v => Number(v || 0).toLocaleString('pt-BR');
    const fmtD = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const capDia = Number(cfg.capacidade) || 0;
    const atrasoHtml = v => v === null ? '<span style="color:var(--texto-secundario);">—</span>' : (v > 0 ? `<strong style="color:var(--cor-alerta);">${v}</strong>` : `<span style="color:var(--texto-secundario);">${v}</span>`);
    // Um quadrinho por dia de corte: clicar leva até o dia na lista
    const resumo = R.dias.map(d => {
        const pct = capDia ? Math.min(100, Math.round(d.pecasCap / capDia * 100)) : 0, passou = d.pecasCap > capDia + (Number(cfg.tolerancia) || 0);
        return `<button type="button" class="seq-atraso-quadro" data-dia="${d.iso}" title="${fmtN(d.pecasCap)} de ${fmtN(capDia)} peças${d.laser ? ` · ${fmtN(d.laser)} no laser` : ''}. Clique para ir até este dia">
            <strong>${DIA_SEMANA_SEQ_ATRASO[d.data.getDay()]} ${fmtD(d.data)}</strong><span>${fmtN(d.pecasCap)} pç · ${d.ops.length} OPs</span>
            <span class="seq-atraso-barra"><i style="width:${pct}%;${passou ? ' background:var(--cor-alerta);' : ''}"></i></span>
            <small>${d.pecasAtrasadas ? `<b>${fmtN(d.pecasAtrasadas)} atrasadas</b>` : 'sem atraso'}</small></button>`;
    }).join('');
    const nFora = (cfg.locaisFora || []).length, ajAberto = ajustesAbertos('seqAtrasoAjustes');
    const resumoCfg = [`início ${fmtD(dataDeISOSeqAtraso(cfg.inicio))}`, `${fmtN(cfg.capacidade)} pç/dia (+${fmtN(cfg.tolerancia)})`, cfg.laserNaCapacidade ? 'laser conta' : '', cfg.soComPedido ? '' : 'inclui OPs sem pedido'].filter(Boolean).join(' · ');
    let seq = 0;
    const linhas = R.dias.map(d => {
        let acum = 0;
        const cab = `<tr class="seq-atraso-dia" id="seqAtrasoDia-${d.iso}"><td colspan="12"><i class="fas fa-calendar-day"></i> ${DIA_SEMANA_SEQ_ATRASO[d.data.getDay()].toUpperCase()} ${fmtD(d.data)} — ${d.ops.length} OPs · ${fmtN(d.pecasCap)} peças na capacidade${d.laser ? ` · ${fmtN(d.laser)} no laser` : ''}</td></tr>`;
        return cab + d.ops.map((x, i) => {
            const o = x.op, q = Number(o.qtd) || 0; seq++; if (!o.laser || cfg.laserNaCapacidade) acum += q;
            const peds = pedidosDe(x), lp = x.localProducao || '';
            const pedTxt = peds === null ? '' : peds.map(p => p.pedido).join(', ');
            return `<tr data-chave="${escHtml(x.chave)}" class="${x.atraso > 0 ? 'seq-atraso-atrasada' : ''}${x.chave === buscaSeqAtraso.chave ? ' seq-atraso-achada' : ''}">
                <td class="num">${seq}</td><td class="num">${i + 1}</td><td style="white-space:nowrap;"><strong>${escHtml(x.chave)}</strong>${x.fixo ? ' <span class="pill" style="background:var(--cor-roxo); color:white;" title="Dia fixo">fixo</span>' : ''}</td>
                <td style="font-size:12px;">${escHtml(o.desc || '')}</td><td style="font-size:12px;">${escHtml(o.localExcel || nomesEtapas[o.etapa] || '')}</td>
                <td style="font-size:12px;">${escHtml(lp)}${o.laser ? ' <span class="pill" style="background:var(--cor-historico); color:white;">laser</span>' : ''}</td>
                <td class="num">${fmtN(q)}</td><td class="num">${o.laser && !cfg.laserNaCapacidade ? '' : fmtN(acum)}</td>
                <td>${o.dataFinalizacao ? formatarDataBR(o.dataFinalizacao) : ''}</td><td class="num">${atrasoHtml(x.atraso)}</td>
                <td style="font-size:12px; max-width:260px;" title="${escHtml(pedTxt)}">${escHtml(pedTxt.length > 70 ? pedTxt.slice(0, 69) + '…' : pedTxt)}</td>
                <td class="num">${o.minEnfesto ? fmtN(Math.round(o.minEnfesto)) : ''}</td></tr>`;
        }).join('');
    }).join('');
    el.innerHTML = `
        <div class="barra-tela seq-atraso-linha">
            <span class="seq-atraso-num"><strong>${fmtN(R.total)}</strong> OPs</span><span class="seq-atraso-num"><strong>${fmtN(R.pecas)}</strong> peças</span>
            <span class="seq-atraso-num" style="color:var(--cor-alerta);"><strong>${fmtN(R.atrasadas)}</strong> atrasadas</span>
            <span class="seq-atraso-num"><strong>${fmtN(R.dias.length)}</strong> dias${R.dias.length ? `, até ${fmtD(R.dias[R.dias.length - 1].data)}` : ''}</span>
            ${nFora ? `<span class="seq-atraso-num" title="Locais de produção desmarcados nos ajustes"><strong>${nFora}</strong> local(is) fora: ${fmtN(R.excluidas.n)} OPs</span>` : ''}
            <span class="seq-atraso-busca"><i class="fas fa-magnifying-glass"></i><input type="search" id="seqAtrasoBusca" placeholder="Buscar OP e apertar Enter…" autocomplete="off" value="${escHtml(buscaSeqAtraso.termo)}"><button type="button" class="btn btn-acao" id="seqAtrasoBuscar">IR</button><span id="seqAtrasoBuscaMsg" role="status"></span></span>
            <span class="barra-tela-fim"><button type="button" class="btn btn-ajustar" id="btnAjustarSeqAtraso" onclick="alternarAjustes('seqAtrasoAjustes', this)" aria-expanded="${ajAberto}" title="Início, capacidade, laser, locais, prazos e dias fixos"><i class="fas fa-sliders"></i> <span>${resumoCfg}</span> <i class="fas fa-chevron-down"></i></button>
            <details class="ajuda ajuda-dir"><summary title="Como funciona">?</summary><div>Entram as OPs que ainda não foram cortadas (Programação → Enfesto; as que estão no CORTE ou aguardando matéria-prima ficam fora). Ordem: o maior <strong>dias de atraso</strong> primeiro, depois a Data Finalização mais próxima e a OP maior. São distribuídas nos dias de corte pela capacidade em peças; as do laser não ocupam a capacidade. Dias de atraso e pedidos vêm da Análise de Pedidos.</div></details></span>
        </div>
        <div class="seq-atraso-cfg" id="seqAtrasoAjustes"${ajAberto ? '' : ' style="display:none;"'}>
            <label>Início do corte <input type="date" id="seqAtrasoInicio" value="${cfg.inicio}"></label>
            <label>Capacidade por dia (peças) <input type="number" id="seqAtrasoCap" min="0" step="100" value="${cfg.capacidade}"></label>
            <label>Pode passar até (peças) <input type="number" id="seqAtrasoTol" min="0" step="10" value="${cfg.tolerancia}"></label>
            <label class="seq-atraso-check"><input type="checkbox" id="seqAtrasoLaser"${cfg.laserNaCapacidade ? ' checked' : ''}> Laser conta na capacidade</label>
            <label class="seq-atraso-check"><input type="checkbox" id="seqAtrasoSoPed"${cfg.soComPedido ? ' checked' : ''}> Só OPs que atendem pedido</label>
            ${(() => {
                const fora = new Set((cfg.locaisFora || []).map(v => String(v).toUpperCase()));
                const ls = [...R.locais.entries()].sort((a, b) => b[1].pecas - a[1].pecas || a[0].localeCompare(b[0], 'pt-BR'));
                return `<details class="seq-atraso-mais seq-atraso-locais"${renderizarSequenciaAtraso._locaisAberto ? ' open' : ''}><summary>Local de produção — ${fora.size ? `<span style="color:var(--cor-alerta);">${fora.size} fora do corte (${fmtN(R.excluidas.n)} OPs · ${fmtN(R.excluidas.pecas)} peças)</span>` : 'todos entram'}</summary>
                    <div class="seq-atraso-locais-lista"><span>Desmarque os locais que <strong>não</strong> devem ser alocados no corte (não entram na fila nem ocupam a capacidade). OP com dia fixo entra sempre.</span>
                    ${ls.map(([k, a]) => `<label class="${fora.has(k) ? 'fora' : ''}"><input type="checkbox" class="seqAtrasoLocal" value="${escHtml(k)}"${fora.has(k) ? '' : ' checked'}> ${escHtml(k)} <small>${fmtN(a.n)} OPs · ${fmtN(a.pecas)} pç</small></label>`).join('')}
                    ${ls.length ? '<button class="btn" id="seqAtrasoLocaisTodos" style="padding:3px 10px; font-size:12px;">marcar todos</button>' : ''}</div></details>`;
            })()}
            <details class="seq-atraso-mais"><summary>Prazo das etapas e dias fixos</summary>
                <div class="seq-atraso-etapas"><span>Dias de corte que a OP precisa esperar, pela etapa em que está (0 = pode cortar já):</span>
                ${nomesEtapas.slice(0, 7).map((n, i) => `<label>${escHtml(n)} <input type="number" class="seqAtrasoDiasEtapa" data-etapa="${i}" min="0" value="${cfg.diasEtapa[i]}"></label>`).join('')}</div>
                <label class="seq-atraso-fixos">OPs com dia fixo <small>(uma por linha: chave e dia — ex.: 211-6388 05/01)</small><textarea id="seqAtrasoFixos" rows="3">${escHtml(cfg.fixos)}</textarea></label>
            </details>
            <button class="btn btn-acao" id="seqAtrasoAplicar"><i class="fas fa-rotate"></i> RECALCULAR</button>
        </div>
        ${temAtraso ? '' : '<div class="seq-atraso-aviso"><i class="fas fa-triangle-exclamation"></i> Ainda não tem os dias de atraso da Análise de Pedidos neste computador — a ordem usa a coluna "Dias atraso" da Sincronização. Abra a ANÁLISE PEDIDOS (ou aguarde a nuvem) para usar o cálculo do sistema.</div>'}
        <div class="seq-atraso-dias">${resumo}</div>
        <div class="tabela-pagina"><table class="tabela-dados seq-atraso-tabela"><thead><tr>
            <th class="num">Seq.</th><th class="num">No dia</th><th>OP</th><th>Descrição</th><th>Local atual</th><th>Local de produção</th><th class="num">Peças</th><th class="num">Acum. no dia</th>
            <th>Data finalização</th><th class="num">Dias atraso</th><th>Pedidos que atende</th><th class="num">Min. enfesto</th></tr></thead>
            <tbody>${linhas || '<tr><td colspan="12" class="tabela-vazia">Nenhuma OP antes do corte. Importe a Sincronização.</td></tr>'}</tbody></table></div>`;
    seqAtrasoAtual = R;
    if ($('contSeqAtraso')) $('contSeqAtraso').textContent = '';   // os números estão na barra logo abaixo
    // pedidos de cada OP: quem não vê a Análise busca na nuvem uma vez
    if (R.total && typeof obterPedidosPorOPGuardado === 'function' && !obterPedidosPorOPGuardado() && typeof carregarPedidosPorOPDaNuvem === 'function' && !renderizarSequenciaAtraso._buscou) {
        renderizarSequenciaAtraso._buscou = true;
        carregarPedidosPorOPDaNuvem().then(p => { if (p) renderizarSequenciaAtraso(); });
    }
}
// ---- BUSCA DE OP: leva até a linha e deixa marcada (continua marcada ao recalcular, até fechar ou buscar outra).
// Aceita "5642", "211-5642" ou parte do número; com mais de uma, Enter de novo (ou PRÓXIMA) passa para a seguinte.
const buscaSeqAtraso = { termo: '', chave: '', i: 0 };
let seqAtrasoAtual = null;   // último cálculo desenhado
function acharNaSeqAtraso(termo) {
    const t = String(termo || '').trim().toUpperCase().replace(/\s+/g, ''); if (!t || !seqAtrasoAtual) return [];
    const todas = seqAtrasoAtual.dias.flatMap(d => d.ops.map((x, i) => ({ x, d, i })));
    const exatas = todas.filter(a => a.x.chave.toUpperCase() === t || String(a.x.op.id).toUpperCase() === t);
    return exatas.length ? exatas : todas.filter(a => a.x.chave.toUpperCase().includes(t));
}
// A OP não está na fila: diz por quê, para a pessoa não achar que o sistema perdeu a OP.
function motivoForaSeqAtraso(termo) {
    const t = String(termo || '').trim().toUpperCase().replace(/\s+/g, ''), cfg = obterCfgSeqAtraso();
    const o = (bancoDadosOPs || []).find(x => String(x.id).toUpperCase() === t || montarChaveOP(x.ciclo, x.id).toUpperCase() === t);
    if (!o) return 'não está na Sincronização antes do corte (já foi cortada, espera matéria-prima ou o número está errado)';
    if (o.etapa === 7) return 'já está no CORTE';
    if (/AGUARD/i.test(o.localExcel || '') && /PRIMA/i.test(o.localExcel || '')) return 'está aguardando matéria-prima';
    const lp = String((typeof obterLocalProducaoPorOP === 'function' ? obterLocalProducaoPorOP().get(o.id) : '') || '').trim().toUpperCase() || '(SEM LOCAL)';
    const at = typeof diasAtrasoDaOP === 'function' ? diasAtrasoDaOP(o.id, o.ciclo) : null;
    if (cfg.soComPedido && (at === null || at === undefined || at === '')) return 'não atende nenhum pedido (desmarque "Só OPs que atendem pedido" nos ajustes para ver)';
    if ((cfg.locaisFora || []).some(v => String(v).toUpperCase() === lp)) return `o local de produção ${lp} está desmarcado nos ajustes`;
    return 'está sem peças na Sincronização';
}
function buscarOPSeqAtraso(passo) {
    const termo = ($('seqAtrasoBusca') ? $('seqAtrasoBusca').value : buscaSeqAtraso.termo).trim(), msg = $('seqAtrasoBuscaMsg');
    if (!termo) { limparBuscaSeqAtraso(); return; }
    const achadas = acharNaSeqAtraso(termo);
    buscaSeqAtraso.i = termo === buscaSeqAtraso.termo && buscaSeqAtraso.chave && achadas.length ? (buscaSeqAtraso.i + (passo || 1) + achadas.length) % achadas.length : 0;
    buscaSeqAtraso.termo = termo;
    document.querySelectorAll('.seq-atraso-achada').forEach(tr => tr.classList.remove('seq-atraso-achada'));
    if (!achadas.length) {
        buscaSeqAtraso.chave = ''; mostrarAvisoBuscaSeqAtraso(null);
        if (msg) msg.innerHTML = `<strong>${escHtml(termo)}</strong> não está na sequência: ${escHtml(motivoForaSeqAtraso(termo))}.`;
        return;
    }
    if (msg) msg.textContent = '';
    const a = achadas[buscaSeqAtraso.i]; buscaSeqAtraso.chave = a.x.chave;
    const tr = [...document.querySelectorAll('.seq-atraso-tabela tr[data-chave]')].find(x => x.dataset.chave === a.x.chave);
    if (tr) { tr.classList.add('seq-atraso-achada'); tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    mostrarAvisoBuscaSeqAtraso(a, buscaSeqAtraso.i + 1, achadas.length);
}
// (fica no body: dentro da aba, a animação de entrada prende o position:fixed ao fim da página)
// Etiqueta fixa no rodapé: onde a OP está e o atalho para voltar à busca (o campo ficou lá em cima).
function mostrarAvisoBuscaSeqAtraso(a, n, total) {
    let el = $('seqAtrasoAchou');
    if (!a) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'seqAtrasoAchou'; document.body.appendChild(el); }
    el.innerHTML = `<span><strong>${escHtml(a.x.chave)}</strong> · ${DIA_SEMANA_SEQ_ATRASO[a.d.data.getDay()]} ${String(a.d.data.getDate()).padStart(2, '0')}/${String(a.d.data.getMonth() + 1).padStart(2, '0')} · ${a.i + 1}ª do dia</span>
        ${total > 1 ? `<button type="button" onclick="buscarOPSeqAtraso(1)">PRÓXIMA (${n} de ${total})</button>` : ''}
        <button type="button" onclick="voltarBuscaSeqAtraso()"><i class="fas fa-arrow-up"></i> BUSCAR OUTRA</button><button type="button" onclick="limparBuscaSeqAtraso()" title="Fechar e tirar o destaque"><i class="fas fa-xmark"></i></button>`;
}
function voltarBuscaSeqAtraso() { const i = $('seqAtrasoBusca'); if (!i) return; i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus({ preventScroll: true }); i.select(); }
function limparBuscaSeqAtraso() {
    buscaSeqAtraso.termo = ''; buscaSeqAtraso.chave = ''; buscaSeqAtraso.i = 0; mostrarAvisoBuscaSeqAtraso(null);
    if ($('seqAtrasoBusca')) $('seqAtrasoBusca').value = ''; if ($('seqAtrasoBuscaMsg')) $('seqAtrasoBuscaMsg').textContent = '';
    document.querySelectorAll('.seq-atraso-achada').forEach(tr => tr.classList.remove('seq-atraso-achada'));
}
function lerFormSeqAtraso() {
    return {
        inicio: $('seqAtrasoInicio').value || hojeISOSeqAtraso(), capacidade: Number($('seqAtrasoCap').value) || 0, tolerancia: Number($('seqAtrasoTol').value) || 0,
        laserNaCapacidade: $('seqAtrasoLaser').checked, soComPedido: $('seqAtrasoSoPed').checked,
        diasEtapa: [...document.querySelectorAll('.seqAtrasoDiasEtapa')].sort((a, b) => a.dataset.etapa - b.dataset.etapa).map(i => Math.max(0, Number(i.value) || 0)),
        fixos: $('seqAtrasoFixos').value,
        locaisFora: [...document.querySelectorAll('.seqAtrasoLocal')].filter(c => !c.checked).map(c => c.value)
    };
}
function ligarEventosSeqAtraso() {
    const raiz = $('seqAtrasoConteudo'); if (!raiz || raiz._ligado) return; raiz._ligado = true;
    raiz.addEventListener('keydown', e => { if (e.target.id === 'seqAtrasoBusca' && e.key === 'Enter') { e.preventDefault(); buscarOPSeqAtraso(e.shiftKey ? -1 : 1); } });
    raiz.addEventListener('search', e => { if (e.target.id === 'seqAtrasoBusca' && !e.target.value) limparBuscaSeqAtraso(); }, true);   // o X do campo
    raiz.addEventListener('click', e => {
        if (e.target.closest('#seqAtrasoBuscar')) { buscarOPSeqAtraso(1); return; }
        if (e.target.closest('#seqAtrasoAplicar')) { salvarCfgSeqAtraso(lerFormSeqAtraso()); renderizarSequenciaAtraso(); }
        const qd = e.target.closest('.seq-atraso-quadro'); if (qd) { const tr = $('seqAtrasoDia-' + qd.dataset.dia); if (tr) tr.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
        if (e.target.closest('#seqAtrasoLocaisTodos')) { salvarCfgSeqAtraso({ ...lerFormSeqAtraso(), locaisFora: [] }); renderizarSequenciaAtraso._locaisAberto = true; renderizarSequenciaAtraso(); }
    });
    raiz.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('seq-atraso-locais')) renderizarSequenciaAtraso._locaisAberto = e.target.open; }, true);
    raiz.addEventListener('change', e => { if (e.target.classList.contains('seqAtrasoLocal')) { renderizarSequenciaAtraso._locaisAberto = true; salvarCfgSeqAtraso(lerFormSeqAtraso()); renderizarSequenciaAtraso(); return; } if (['seqAtrasoInicio', 'seqAtrasoCap', 'seqAtrasoTol', 'seqAtrasoLaser', 'seqAtrasoSoPed'].includes(e.target.id)) { salvarCfgSeqAtraso(lerFormSeqAtraso()); renderizarSequenciaAtraso(); } });
}
