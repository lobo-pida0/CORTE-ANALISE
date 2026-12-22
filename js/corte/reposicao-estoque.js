// =========================================================================
// 📦 REPOSIÇÃO DE ESTOQUE → FILA DE CORTE
// Importa o relatório SALDO_ESTOQUE_POR_REFERENCIA (Referência, Descrição, Qt Vendas, Estoque Físico,
// Pendente Pedido, Qt OP Local, Média Vendas, Estoque Mínimo, Status...) e mostra o que mais precisa repor
// porque sai muito e está com pouca cobertura. Dessa lista o admin monta e ordena a FILA DE CORTE DE REPOSIÇÃO.
//
// Regras:
//   • Linha com a descrição começando por "CORTE" NÃO entra (não é produto de reposição).
//   • Disponível = Estoque Físico − Pendente Pedido + Qt OP Local (o que já está em produção conta).
//   • Cobertura (meses) = Disponível ÷ Média de vendas por mês.
//   • A cortar = (Cobertura alvo × Média) − Disponível  (ou o Estoque Mínimo, se marcado e for maior).
//   • Nível: RUPTURA (pedido sem estoque nem OP para atender) → CRÍTICO (< 1 mês) → BAIXO (< alvo).
//   • Ordem padrão (Prioridade): RUPTURA e CRÍTICO juntos no topo, de quem precisa de MAIS peças (sai muito e está
//     sem cobertura) para quem precisa de menos; depois os BAIXO. Também dá para ordenar só por cobertura ou só por volume.
//   • Curva ABC pelas vendas do período (A = 80% das vendas, B = até 95%, C = o resto).
// O saldo importado (milhares de linhas) fica no IndexedDB do navegador — no localStorage não cabe junto com o resto do
// sistema. A configuração e a fila (pequenas) ficam no localStorage. A fila não depende de reimportar.
// =========================================================================
const CHAVE_BASE_REPOSICAO = 'reposicaoEstoqueBase';
const CHAVE_CONFIG_REPOSICAO = 'reposicaoEstoqueConfig';
const CHAVE_FILA_REPOSICAO = 'reposicaoFilaCorte';
const CONFIG_PADRAO_REPOSICAO = { alvoMeses: 2, mediaMin: 10, usarMinimo: false, ordem: 'prioridade', arredondar: 10 };
const NIVEIS_REPOSICAO = [
    { id: 0, nome: 'RUPTURA', cor: 'var(--cor-alerta)', dica: 'Tem pedido pendente maior que o estoque + OPs: já está faltando' },
    { id: 1, nome: 'CRÍTICO', cor: '#C97A2B', dica: 'Menos de 1 mês de cobertura' },
    { id: 2, nome: 'BAIXO', cor: 'var(--cor-sugestao)', dica: 'Abaixo da cobertura alvo' },
    { id: 3, nome: 'OK', cor: 'var(--cor-despacho)', dica: 'Coberto' }
];
const filtrosReposicao = { busca: '', linha: '', abc: '', nivel: '', limite: 200 };

const normCabRep = s => String(s === undefined || s === null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[.\-]/g, ' ').replace(/\s+/g, ' ').trim();
const numRep = v => {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    let s = String(v).trim().replace(/\s/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');   // 1.234,56 → 1234.56
    const n = parseFloat(s); return isFinite(n) ? n : 0;
};
const fmtRep = (v, casas = 0) => (v === null || v === undefined || !isFinite(v)) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

// Descrição começando por "CORTE" fica de fora da análise.
function ehLinhaCorteReposicao(desc) { return /^CORTE\b/.test(normCabRep(desc)); }
// Linha (cliente/coleção) = letras do começo da referência: "SEGP235" → "SEGP". Referência só número → "S/ LINHA".
function linhaDaReferenciaRep(ref) { const m = String(ref || '').toUpperCase().match(/^[A-Z]+/); return m ? m[0] : 'S/ LINHA'; }

const COLUNAS_REPOSICAO = {
    ref: ['REFERENCIA'], desc: ['DESCRICAO'], vendas: ['QT VENDAS'], estoque: ['ESTOQUE FISICO'], pendente: ['PENDENTE PEDIDO'],
    op: ['QT OP LOCAL'], media: ['MEDIA VENDAS'], minimo: ['ESTOQUE MINIMO'], status: ['STATUS SALDO ESTOQUE MESES']
};
const OBRIGATORIAS_REPOSICAO = ['ref', 'desc', 'vendas', 'estoque'];

// Lê as linhas da planilha (matriz) e devolve { itens, ignoradosCorte, periodo } — sem tocar na tela (dá pra testar).
function lerLinhasReposicao(linhas) {
    let linhaCab = -1, idx = {};
    for (let r = 0; r < Math.min(linhas.length, 15) && linhaCab < 0; r++) {
        const cab = (linhas[r] || []).map(normCabRep), achou = {};
        for (const [campo, nomes] of Object.entries(COLUNAS_REPOSICAO)) { const i = cab.findIndex(c => nomes.includes(c)); if (i >= 0) achou[campo] = i; }
        if (OBRIGATORIAS_REPOSICAO.every(c => achou[c] !== undefined)) { linhaCab = r; idx = achou; }
    }
    if (linhaCab < 0) throw new Error('Não achei as colunas Referência, Descrição, Qt Vendas e Estoque Físico no cabeçalho.');
    const itens = [], ignorados = [];
    let periodo = '';
    for (let r = linhaCab + 1; r < linhas.length; r++) {
        const l = linhas[r]; if (!l) continue;
        const refBruta = l[idx.ref];
        const ref = refBruta === null || refBruta === undefined ? '' : String(refBruta).trim();
        if (/^FILTROS/i.test(ref)) { const m = ref.match(/Dt Calendario\s*([0-9/]+\s*-\s*[0-9/]+)/i); if (m) periodo = m[1]; continue; }
        if (!ref || normCabRep(ref) === 'TOTAL') continue;
        const desc = l[idx.desc] === null || l[idx.desc] === undefined ? '' : String(l[idx.desc]).trim();
        if (ehLinhaCorteReposicao(desc)) { ignorados.push(ref); continue; }
        const v = c => idx[c] === undefined ? 0 : numRep(l[idx[c]]);
        itens.push({
            ref: ref.toUpperCase(), desc, vendas: v('vendas'), estoque: v('estoque'), pendente: v('pendente'), op: v('op'),
            media: v('media'), minimo: v('minimo'), status: idx.status !== undefined && l[idx.status] ? String(l[idx.status]).trim() : ''
        });
    }
    // Sem coluna de média: usa vendas ÷ 12 (o relatório é de 12 meses)
    if (idx.media === undefined) itens.forEach(i => { i.media = Math.round(i.vendas / 12); });
    return { itens, ignoradosCorte: ignorados, periodo };
}

// Quem não é admin (liberação ve_reposicao) só consulta: vê o saldo, a fila e a configuração que o admin publicou.
const ehAdminReposicao = () => !!(typeof sessaoAdminAtual !== 'undefined' && sessaoAdminAtual && papelUsuarioAtual === 'admin');
const reposicaoNuvem = { fila: null, config: null, por: '', em: null };   // o que veio da nuvem (só para quem consulta)
function obterConfigReposicao() { return Object.assign({}, CONFIG_PADRAO_REPOSICAO, ehAdminReposicao() ? lerJSONLocal(CHAVE_CONFIG_REPOSICAO, {}) : (reposicaoNuvem.config || {})); }
function salvarConfigReposicao(cfg) { if (!ehAdminReposicao()) return; try { localStorage.setItem(CHAVE_CONFIG_REPOSICAO, JSON.stringify(cfg)); } catch (e) { /* ignora */ } agendarPublicacaoFilaReposicao(); }
let baseReposicaoMemoria = null;
function obterBaseReposicao() { return baseReposicaoMemoria; }
function definirBaseReposicao(base) { baseReposicaoMemoria = base; }
function abrirIDBReposicao() {
    return new Promise((ok, erro) => {
        const r = indexedDB.open('corte-pro-reposicao', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    });
}
async function salvarBaseReposicaoIDB(base) {
    const db = await abrirIDBReposicao();
    return new Promise((ok, erro) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(base, 'base'); tx.oncomplete = () => ok(); tx.onerror = () => erro(tx.error); });
}
// Lê o saldo guardado (uma vez por página). Aproveita e tira do localStorage uma cópia antiga, se houver.
async function carregarBaseReposicao() {
    if (!ehAdminReposicao()) return carregarReposicaoDaNuvem();
    if (baseReposicaoMemoria) { sincronizarReposicaoComNuvem(); return baseReposicaoMemoria; }
    try {
        const db = await abrirIDBReposicao();
        const base = await new Promise((ok, erro) => { const r = db.transaction('kv').objectStore('kv').get('base'); r.onsuccess = () => ok(r.result || null); r.onerror = () => erro(r.error); });
        if (base && !baseReposicaoMemoria) baseReposicaoMemoria = base;
    } catch (e) { registrarLogDebug('error', ['Reposição: não consegui ler o banco do navegador: ' + e.message]); }
    try {
        const antiga = lerJSONLocal(CHAVE_BASE_REPOSICAO, null);
        if (antiga) { if (!baseReposicaoMemoria) { baseReposicaoMemoria = antiga; await salvarBaseReposicaoIDB(antiga); } localStorage.removeItem(CHAVE_BASE_REPOSICAO); }
    } catch (e) { /* ignora */ }
    sincronizarReposicaoComNuvem();
    return baseReposicaoMemoria;
}
function obterFilaReposicao() {
    const f = ehAdminReposicao() ? lerJSONLocal(CHAVE_FILA_REPOSICAO, []) : reposicaoNuvem.fila;
    return Array.isArray(f) ? f : [];
}
function salvarFilaReposicao(fila) {
    if (!ehAdminReposicao()) return;
    try { localStorage.setItem(CHAVE_FILA_REPOSICAO, JSON.stringify(fila)); }
    catch (e) { showToast('<i class="fas fa-triangle-exclamation"></i> Não coube a fila no navegador: ' + escHtml(e.message), true); }
    agendarPublicacaoFilaReposicao();
}

// ---------------- NUVEM (tabela reposicao_publicada) ----------------
// Linha 'base' = saldo importado (grande, só muda na importação); linha 'fila' = fila de corte + configuração.
async function publicarReposicaoNuvem(parte) {
    if (!supabaseClient || !ehAdminReposicao()) return;
    const base = baseReposicaoMemoria; if (parte === 'base' && !base) return;
    const linha = parte === 'base'
        ? { id: 'base', dados: base, importado_em: base.importadoEm || null }
        : { id: 'fila', dados: { fila: lerJSONLocal(CHAVE_FILA_REPOSICAO, []), config: lerJSONLocal(CHAVE_CONFIG_REPOSICAO, {}) }, importado_em: base ? base.importadoEm || null : null };
    try {
        const { error } = await supabaseClient.from('reposicao_publicada').upsert({ ...linha, atualizado_em: new Date().toISOString(), atualizado_por: sessaoAdminAtual.user.email.split('@')[0].toUpperCase() });
        if (error) throw error;
        registrarLogDebug('log', [`[NUVEM] Reposição (${parte}) publicada.`]);
    } catch (e) {
        registrarLogDebug('error', ['Reposição: falha ao publicar na nuvem: ' + e.message]);
        showToast('<i class="fas fa-triangle-exclamation"></i> Salvou aqui, mas não consegui publicar a reposição na nuvem — quem só consulta ainda vê a versão anterior.', true);
    }
}
let timerPublicarFilaReposicao = null;
function agendarPublicacaoFilaReposicao() { clearTimeout(timerPublicarFilaReposicao); timerPublicarFilaReposicao = setTimeout(() => publicarReposicaoNuvem('fila'), 1500); }
// Admin: se a nuvem não tem o saldo que está aqui (ou a fila está diferente), publica — vale também para o saldo importado antes de existir a nuvem.
let reposicaoSincronizada = false;
async function sincronizarReposicaoComNuvem() {
    if (reposicaoSincronizada || !supabaseClient || !ehAdminReposicao() || !baseReposicaoMemoria) return;
    reposicaoSincronizada = true;
    try {
        const { data, error } = await supabaseClient.from('reposicao_publicada').select('id, importado_em, dados').eq('id', 'fila').maybeSingle();
        if (error) throw error;
        const { data: cab } = await supabaseClient.from('reposicao_publicada').select('importado_em').eq('id', 'base').maybeSingle();
        if (!cab || cab.importado_em !== (baseReposicaoMemoria.importadoEm || null)) await publicarReposicaoNuvem('base');
        const filaAqui = JSON.stringify({ fila: lerJSONLocal(CHAVE_FILA_REPOSICAO, []), config: lerJSONLocal(CHAVE_CONFIG_REPOSICAO, {}) });
        if (!data || JSON.stringify(data.dados) !== filaAqui) await publicarReposicaoNuvem('fila');
    } catch (e) { reposicaoSincronizada = false; registrarLogDebug('error', ['Reposição: não consegui conferir a nuvem: ' + e.message]); }
}
// Quem só consulta: baixa o que o admin publicou. O saldo (grande) só é baixado de novo quando o admin importar outro.
async function carregarReposicaoDaNuvem() {
    if (!supabaseClient || !sessaoAdminAtual) return baseReposicaoMemoria;
    try {
        const { data: linhas, error } = await supabaseClient.from('reposicao_publicada').select('id, importado_em, atualizado_em, atualizado_por');
        if (error) throw error;
        const cab = Object.fromEntries((linhas || []).map(l => [l.id, l]));
        if (cab.base && (!baseReposicaoMemoria || baseReposicaoMemoria.importadoEm !== cab.base.importado_em)) {
            const { data, error: e2 } = await supabaseClient.from('reposicao_publicada').select('dados').eq('id', 'base').single();
            if (e2) throw e2;
            baseReposicaoMemoria = data.dados;
        }
        if (cab.fila) {
            const { data, error: e3 } = await supabaseClient.from('reposicao_publicada').select('dados').eq('id', 'fila').single();
            if (e3) throw e3;
            reposicaoNuvem.fila = (data.dados && data.dados.fila) || []; reposicaoNuvem.config = (data.dados && data.dados.config) || {};
        }
        const ult = [cab.base, cab.fila].filter(Boolean).sort((a, b) => String(b.atualizado_em).localeCompare(String(a.atualizado_em)))[0];
        reposicaoNuvem.por = ult ? ult.atualizado_por || '' : ''; reposicaoNuvem.em = ult ? ult.atualizado_em : null;
        // "OPs já no caminho do corte" vem das OPs publicadas (quem só usa a Análise de Pedidos não baixa elas sozinho)
        if ((typeof bancoDadosOPs === 'undefined' || !bancoDadosOPs || !bancoDadosOPs.length) && typeof buscarTodasLinhasSupabase === 'function') {
            const ops = await buscarTodasLinhasSupabase('ops');
            if (ops && ops.length) { bancoDadosOPs = ops.map(linhaSupabaseParaOP); cacheGruposPorReferencia = null; }
        }
    } catch (e) { registrarLogDebug('error', ['Reposição: não consegui baixar da nuvem: ' + e.message]); }
    return baseReposicaoMemoria;
}

// Calcula cobertura, nível, quanto cortar e a curva ABC de cada item. Também sem tela.
function calcularReposicao(itens, cfg) {
    cfg = Object.assign({}, CONFIG_PADRAO_REPOSICAO, cfg || {});
    const totalVendas = itens.reduce((t, i) => t + Math.max(0, i.vendas), 0) || 1;
    const abc = {};
    let acum = 0;
    [...itens].sort((a, b) => b.vendas - a.vendas).forEach(i => {
        if (i.vendas <= 0) { abc[i.ref] = '-'; return; }
        const antes = acum / totalVendas; acum += i.vendas;
        abc[i.ref] = antes < 0.80 ? 'A' : (antes < 0.95 ? 'B' : 'C');
    });
    const arred = Math.max(1, parseInt(cfg.arredondar) || 1);
    return itens.map(i => {
        const livre = i.estoque - i.pendente, disponivel = livre + i.op;
        const cobertura = i.media > 0 ? disponivel / i.media : null;
        const meta = Math.max(cfg.alvoMeses * i.media, cfg.usarMinimo ? i.minimo : 0);
        const falta = meta - disponivel;
        const aCortar = falta > 0 ? Math.ceil(falta / arred) * arred : 0;
        let nivel = 3;
        if (i.media > 0 || i.pendente > 0) {
            if (disponivel < 0) nivel = 0;
            else if (cobertura !== null && cobertura < 1) nivel = 1;
            else if (falta > 0) nivel = 2;
        }
        return Object.assign({}, i, { livre, disponivel, cobertura, meta, aCortar, nivel, abc: abc[i.ref] || '-', linha: linhaDaReferenciaRep(i.ref) });
    });
}

// Ranking do que repor: só quem vende o mínimo configurado (ou já tem pedido sem cobertura) e precisa de peça.
function rankingReposicao(calculados, cfg) {
    cfg = Object.assign({}, CONFIG_PADRAO_REPOSICAO, cfg || {});
    const lista = calculados.filter(i => i.aCortar > 0 && i.nivel < 3 && (i.media >= cfg.mediaMin || i.nivel === 0));
    const cob = i => i.cobertura === null ? -Infinity : i.cobertura;
    const grupo = i => i.nivel <= 1 ? 0 : 1;   // ruptura e crítico disputam juntos o topo
    if (cfg.ordem === 'prioridade') lista.sort((a, b) => (grupo(a) - grupo(b)) || (b.aCortar - a.aCortar) || (a.nivel - b.nivel) || (b.media - a.media));
    else if (cfg.ordem === 'volume') lista.sort((a, b) => (a.nivel - b.nivel) || (b.aCortar - a.aCortar) || (b.media - a.media));
    else lista.sort((a, b) => (a.nivel - b.nivel) || (a.nivel === 0 ? (a.disponivel - b.disponivel) : (cob(a) - cob(b))) || (b.media - a.media));
    return lista;
}

// OPs da referência que estão no caminho do corte (bancoDadosOPs, da Sincronização) — ajuda a ver se dá pra só priorizar.
function opsNoCorteDaReferencia(ref) {
    const r = String(ref || '').toUpperCase();
    return (typeof bancoDadosOPs !== 'undefined' && Array.isArray(bancoDadosOPs) ? bancoDadosOPs : []).filter(o => o.referencia === r);
}

// ---------------- IMPORTAÇÃO ----------------
function importarSaldoReposicao(ev) {
    const input = ev && ev.target ? ev.target : document.getElementById('inputSaldoReposicao');
    if (!input || !input.files || !input.files[0]) return;
    if (!exigirAdmin('importar o saldo de estoque')) { input.value = ''; return; }
    if (!exigirBibliotecaExcel()) { input.value = ''; return; }
    const arquivo = input.files[0];
    const r = new FileReader();
    r.onload = async e => {
        try {
            const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', raw: /\.csv$/i.test(arquivo.name) ? true : undefined });
            let res = null, erro = null;
            for (const nome of wb.SheetNames) {
                try { res = lerLinhasReposicao(XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: null, blankrows: false })); break; }
                catch (err) { erro = err; }
            }
            if (!res) throw erro || new Error('Planilha vazia.');
            if (!res.itens.length) throw new Error('Nenhuma referência encontrada.');
            const base = { importadoEm: new Date().toISOString(), arquivo: arquivo.name, periodo: res.periodo, ignoradosCorte: res.ignoradosCorte, itens: res.itens };
            baseReposicaoMemoria = base;
            try { await salvarBaseReposicaoIDB(base); }
            catch (err) { registrarLogDebug('error', ['Reposição: não consegui guardar o saldo no navegador: ' + err.message]); showToast('<i class="fas fa-triangle-exclamation"></i> O saldo foi lido, mas não consegui guardá-lo no navegador: ao recarregar a página, importe de novo.', true); }
            registrarAtualizacao('reposicaoEstoque'); atualizarIndicadoresDeAtualizacao();
            renderizarReposicao();
            publicarReposicaoNuvem('base').then(() => publicarReposicaoNuvem('fila'));   // quem só consulta passa a ver este saldo
            showToast(`<i class="fas fa-check-double"></i> Saldo importado: ${fmtRep(res.itens.length)} referências${res.ignoradosCorte.length ? ` (${res.ignoradosCorte.length} com "CORTE" na descrição ficaram de fora)` : ''}.`);
        } catch (err) {
            console.error('Erro ao importar saldo de estoque:', err);
            alert('❌ Não foi possível ler a planilha de saldo de estoque.\n\nUse o relatório SALDO_ESTOQUE_POR_REFERENCIA (colunas Referência, Descrição, Qt Vendas, Estoque Físico, Pendente Pedido, Qt OP Local, Média Vendas).\n\nDetalhe: ' + err.message);
        }
        input.value = '';
    };
    r.readAsArrayBuffer(arquivo);
}

// ---------------- FILA ----------------
function adicionarNaFilaReposicao(refs) {
    if (!exigirAdmin('montar a fila de corte de reposição')) return;
    const base = obterBaseReposicao(); if (!base) return;
    const calc = new Map(calcularReposicao(base.itens, obterConfigReposicao()).map(i => [i.ref, i]));
    const fila = obterFilaReposicao(), jaTem = new Set(fila.map(f => f.ref));
    let n = 0;
    refs.forEach(ref => {
        const i = calc.get(ref); if (!i || jaTem.has(ref)) return;
        fila.push({ ref, desc: i.desc, qtd: i.aCortar, adicionadoEm: new Date().toISOString() }); jaTem.add(ref); n++;
    });
    salvarFilaReposicao(fila); renderizarReposicao();
    showToast(n ? `<i class="fas fa-plus"></i> ${n} referência(s) na fila de corte.` : 'Essas referências já estavam na fila.');
}
function montarFilaAutomaticaReposicao() {
    if (!exigirAdmin('montar a fila de corte de reposição')) return;
    const base = obterBaseReposicao(); if (!base) return;
    const qtd = parseInt(prompt('Quantas referências do topo do ranking colocar na fila? (as que já estão na fila ficam onde estão)', '20'));
    if (!(qtd > 0)) return;
    const cfg = obterConfigReposicao(), naFila = new Set(obterFilaReposicao().map(f => f.ref));
    adicionarNaFilaReposicao(rankingReposicao(calcularReposicao(base.itens, cfg), cfg).filter(i => !naFila.has(i.ref)).slice(0, qtd).map(i => i.ref));
}
function moverNaFilaReposicao(i, delta) {
    if (!exigirAdmin('reordenar a fila de corte')) return;
    const fila = obterFilaReposicao(), j = i + delta;
    if (j < 0 || j >= fila.length) return;
    [fila[i], fila[j]] = [fila[j], fila[i]];
    salvarFilaReposicao(fila); renderizarReposicao();
}
function moverParaPosicaoFilaReposicao(i, novaPos) {
    if (!exigirAdmin('reordenar a fila de corte')) return;
    const fila = obterFilaReposicao(); if (!fila[i]) return;
    const destino = Math.max(0, Math.min(fila.length - 1, novaPos));
    const [item] = fila.splice(i, 1); fila.splice(destino, 0, item);
    salvarFilaReposicao(fila); renderizarReposicao();
}
function removerDaFilaReposicao(i, cortado) {
    if (!exigirAdmin('mexer na fila de corte')) return;
    const fila = obterFilaReposicao(); if (!fila[i]) return;
    const [item] = fila.splice(i, 1);
    if (cortado) {
        const hist = lerJSONLocal('reposicaoFilaCortados', []);
        hist.unshift(Object.assign({}, item, { cortadoEm: new Date().toISOString() }));
        try { localStorage.setItem('reposicaoFilaCortados', JSON.stringify(hist.slice(0, 300))); } catch (e) { /* ignora */ }
    }
    salvarFilaReposicao(fila); renderizarReposicao();
    if (cortado) showToast(`<i class="fas fa-scissors"></i> ${escHtml(item.ref)} marcada como cortada.`);
}
function alterarQtdFilaReposicao(i, valor) {
    if (!exigirAdmin('mexer na fila de corte')) { renderizarReposicao(); return; }
    const fila = obterFilaReposicao(); if (!fila[i]) return;
    fila[i].qtd = Math.max(0, Math.round(numRep(valor)));
    salvarFilaReposicao(fila); renderizarReposicao();
}
function limparFilaReposicao() {
    if (!exigirAdmin('limpar a fila de corte')) return;
    if (!confirm('Tirar TODAS as referências da fila de corte de reposição?')) return;
    salvarFilaReposicao([]); renderizarReposicao();
}

function baixarExcelReposicao() {
    if (!exigirBibliotecaExcel()) return;
    const base = obterBaseReposicao(); if (!base) return;
    const cfg = obterConfigReposicao(), calc = calcularReposicao(base.itens, cfg), porRef = new Map(calc.map(i => [i.ref, i]));
    const linhaItem = i => ({ 'Referência': i.ref, 'Descrição': i.desc, 'Linha': i.linha, 'Curva': i.abc, 'Nível': NIVEIS_REPOSICAO[i.nivel].nome,
        'Média/mês': i.media, 'Estoque Físico': i.estoque, 'Pendente': i.pendente, 'OP em produção': i.op, 'Disponível': i.disponivel,
        'Cobertura (meses)': i.cobertura === null ? '' : Math.round(i.cobertura * 10) / 10, 'Sugerido cortar': i.aCortar });
    const fila = obterFilaReposicao().map((f, k) => Object.assign({ 'Ordem': k + 1 }, porRef.get(f.ref) ? linhaItem(porRef.get(f.ref)) : { 'Referência': f.ref, 'Descrição': f.desc }, { 'Qtd a cortar (fila)': f.qtd }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fila.length ? fila : [{ 'Ordem': '', 'Referência': '(fila vazia)' }]), 'FILA DE CORTE');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rankingReposicao(calc, cfg).map((i, k) => Object.assign({ '#': k + 1 }, linhaItem(i)))), 'O QUE REPOR');
    XLSX.writeFile(wb, `Reposicao_Fila_Corte_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// ---------------- TELA ----------------
function renderizarReposicao() {
    const raiz = document.getElementById('reposicaoConteudo'); if (!raiz) return;
    const info = document.getElementById('reposicaoInfo');
    const base = obterBaseReposicao();
    if (!base || !Array.isArray(base.itens) || !base.itens.length) {
        if (info) info.textContent = '';
        if (!ehAdminReposicao()) { raiz.innerHTML = `<div class="ap-vazio"><i class="fas fa-boxes-stacked" style="font-size:28px; opacity:.6;"></i><p><strong>O admin ainda não publicou o saldo de estoque.</strong></p><p style="font-size:12px; color:var(--texto-secundario);">Quando ele importar o relatório, a reposição e a fila de corte aparecem aqui.</p></div>`; return; }
        raiz.innerHTML = `<div class="ap-vazio"><i class="fas fa-boxes-stacked" style="font-size:28px; opacity:.6;"></i>
            <p><strong>Importe o relatório SALDO_ESTOQUE_POR_REFERENCIA</strong> (botão IMPORTAR SALDO acima).</p>
            <p style="font-size:12px; color:var(--texto-secundario);">O sistema calcula a cobertura de cada referência (estoque − pendente + OP ÷ média de vendas), mostra o que mais precisa repor e você monta a fila de corte de reposição na ordem que quiser. Linhas com "CORTE" no começo da descrição ficam de fora.</p></div>`;
        return;
    }
    const cfg = obterConfigReposicao();
    const calc = calcularReposicao(base.itens, cfg), porRef = new Map(calc.map(i => [i.ref, i]));
    const ranking = rankingReposicao(calc, cfg);
    const fila = obterFilaReposicao(), naFila = new Set(fila.map(f => f.ref));
    const ehAdmin = !!(sessaoAdminAtual && papelUsuarioAtual === 'admin');
    if (info) info.textContent = `${base.arquivo || 'planilha'} · importado ${formatarTempoRelativoRep(base.importadoEm)}${base.periodo ? ' · vendas de ' + base.periodo : ''}${!ehAdmin && reposicaoNuvem.em ? ` · fila atualizada ${formatarTempoRelativoRep(reposicaoNuvem.em)}${reposicaoNuvem.por ? ' por ' + reposicaoNuvem.por : ''} (só consulta)` : ''}`;

    const contNivel = [0, 0, 0]; let pecas = 0;
    ranking.forEach(i => { contNivel[i.nivel]++; pecas += i.aCortar; });
    const pecasFila = fila.reduce((t, f) => t + (f.qtd || 0), 0);
    const cartao = (titulo, valor, sub, cor) => `<div class="card-resumo" style="border-left:5px solid ${cor}; padding:12px 14px; background:var(--bg-card); border-radius:8px;"><div style="font-size:11px; font-weight:800; color:var(--texto-secundario);">${titulo}</div><div style="font-size:26px; font-weight:900; color:${cor};">${valor}</div><div style="font-size:11px; color:var(--texto-secundario);">${sub}</div></div>`;

    // filtros
    const linhas = [...new Set(ranking.map(i => i.linha))].sort();
    const busca = normCabRep(filtrosReposicao.busca);
    const filtrada = ranking.filter(i => (!filtrosReposicao.linha || i.linha === filtrosReposicao.linha) && (!filtrosReposicao.abc || i.abc === filtrosReposicao.abc)
        && (filtrosReposicao.nivel === '' || String(i.nivel) === filtrosReposicao.nivel) && (!busca || normCabRep(i.ref + ' ' + i.desc).includes(busca)));
    const mostrar = filtrada.slice(0, filtrosReposicao.limite);

    const pillNivel = n => `<span class="pill" title="${escHtml(NIVEIS_REPOSICAO[n].dica)}" style="background:${NIVEIS_REPOSICAO[n].cor}; color:white;">${NIVEIS_REPOSICAO[n].nome}</span>`;
    const pillABC = a => a === '-' ? '' : `<span class="pill" style="background:${a === 'A' ? 'var(--cor-primaria)' : (a === 'B' ? 'var(--cor-historico)' : 'var(--borda-cor)')}; color:${a === 'C' ? 'var(--texto-cor)' : 'white'};">${a}</span>`;
    const txtCob = i => i.cobertura === null ? '—' : `${fmtRep(i.cobertura, 1)} m`;
    const opsTxt = ref => {
        const ops = opsNoCorteDaReferencia(ref);
        if (!ops.length) return '<span style="color:var(--texto-secundario);">—</span>';
        return ops.slice(0, 4).map(o => `<span class="pill" style="background:var(--cor-fila); color:white;" title="${escHtml(o.desc)} · ${fmtRep(o.qtd)} pçs">${escHtml(o.ciclo ? o.ciclo + '-' : '')}${escHtml(o.id)} · ${escHtml(nomesEtapas[o.etapa] || '')}</span>`).join(' ') + (ops.length > 4 ? ` +${ops.length - 4}` : '');
    };

    const linhasFila = fila.map((f, k) => {
        const i = porRef.get(f.ref);
        const sumiu = !i;
        return `<tr>
            <td class="num"><strong>${k + 1}</strong></td>
            <td><strong>${escHtml(f.ref)}</strong></td>
            <td class="ap-col-texto" style="font-size:12px;">${escHtml(f.desc)}${sumiu ? ' <span class="pill" style="background:var(--borda-cor); color:var(--texto-cor);">não veio no último saldo</span>' : ''}</td>
            <td>${i ? pillNivel(i.nivel) : ''}</td>
            <td class="num">${i ? fmtRep(i.media) : '—'}</td>
            <td class="num">${i ? fmtRep(i.disponivel) : '—'}</td>
            <td class="num">${i ? txtCob(i) : '—'}</td>
            <td class="num">${ehAdmin ? `<input type="number" min="0" step="10" value="${f.qtd || 0}" data-rep-qtd="${k}" style="width:80px; text-align:right;">` : `<strong>${fmtRep(f.qtd)}</strong>`}</td>
            <td style="font-size:11px;">${opsTxt(f.ref)}</td>
            <td class="imprimir-esconder" style="white-space:nowrap;">${ehAdmin ? `
                <button class="btn" data-rep-mover="${k}" data-delta="-1" title="Subir" style="margin:0; padding:3px 7px;" ${k === 0 ? 'disabled' : ''}><i class="fas fa-arrow-up"></i></button>
                <button class="btn" data-rep-mover="${k}" data-delta="1" title="Descer" style="margin:0; padding:3px 7px;" ${k === fila.length - 1 ? 'disabled' : ''}><i class="fas fa-arrow-down"></i></button>
                <button class="btn" data-rep-pos="${k}" title="Mandar para a posição..." style="margin:0; padding:3px 7px;"><i class="fas fa-arrow-right-arrow-left"></i></button>
                <button class="btn" data-rep-cortado="${k}" title="Cortado: sai da fila" style="margin:0; padding:3px 7px; background:var(--cor-despacho); color:white;"><i class="fas fa-check"></i></button>
                <button class="btn" data-rep-remover="${k}" title="Tirar da fila" style="margin:0; padding:3px 7px; background:var(--cor-alerta); color:white;"><i class="fas fa-xmark"></i></button>` : ''}</td>
        </tr>`;
    }).join('');

    const linhasRanking = mostrar.map((i, k) => `<tr${naFila.has(i.ref) ? ' style="opacity:.55;"' : ''}>
            <td class="imprimir-esconder">${ehAdmin && !naFila.has(i.ref) ? `<input type="checkbox" class="rep-check" value="${escHtml(i.ref)}">` : ''}</td>
            <td class="num">${k + 1}</td>
            <td><strong>${escHtml(i.ref)}</strong></td>
            <td class="ap-col-texto" style="font-size:12px;">${escHtml(i.desc)}</td>
            <td>${pillNivel(i.nivel)}</td>
            <td style="text-align:center;">${pillABC(i.abc)}</td>
            <td class="num">${fmtRep(i.media)}</td>
            <td class="num">${fmtRep(i.estoque)}</td>
            <td class="num">${fmtRep(i.pendente)}</td>
            <td class="num">${fmtRep(i.op)}</td>
            <td class="num" style="color:${i.disponivel < 0 ? 'var(--cor-alerta)' : 'inherit'}; font-weight:700;">${fmtRep(i.disponivel)}</td>
            <td class="num">${txtCob(i)}</td>
            <td class="num"><strong>${fmtRep(i.aCortar)}</strong></td>
            <td class="imprimir-esconder">${naFila.has(i.ref) ? '<span class="pill" style="background:var(--cor-fila); color:white;">NA FILA</span>' : (ehAdmin ? `<button class="btn" data-rep-add="${escHtml(i.ref)}" style="margin:0; padding:3px 9px; background:var(--cor-fila); color:white;"><i class="fas fa-plus"></i> FILA</button>` : '')}</td>
        </tr>`).join('');

    const sel = (id, opcoes, valor, rot) => `<label>${rot}<select id="${id}"${ehAdmin ? '' : ' disabled'}>${opcoes.map(([v, t]) => `<option value="${escHtml(v)}"${String(valor) === String(v) ? ' selected' : ''}>${escHtml(t)}</option>`).join('')}</select></label>`;
    raiz.innerHTML = `
        <div class="ap-cartoes">
            ${cartao('RUPTURA', fmtRep(contNivel[0]), 'pedido maior que estoque + OP', 'var(--cor-alerta)')}
            ${cartao('CRÍTICO', fmtRep(contNivel[1]), 'menos de 1 mês de cobertura', '#C97A2B')}
            ${cartao('BAIXO', fmtRep(contNivel[2]), `abaixo de ${fmtRep(cfg.alvoMeses, 1)} meses`, 'var(--cor-sugestao)')}
            ${cartao('PEÇAS A CORTAR', fmtRep(pecas), `para chegar a ${fmtRep(cfg.alvoMeses, 1)} meses de cobertura`, 'var(--cor-primaria)')}
            ${cartao('NA FILA DE CORTE', fmtRep(fila.length), `${fmtRep(pecasFila)} peças`, 'var(--cor-fila)')}
        </div>

        <div class="ap-filtros">
            <label title="Quantos meses de venda o estoque + OPs deve cobrir">COBERTURA ALVO (meses)<input type="number" id="repAlvo" ${ehAdmin ? '' : 'disabled'} min="0.5" step="0.5" value="${cfg.alvoMeses}" style="width:90px;"></label>
            <label title="Abaixo disso a referência é considerada de pouca saída e só aparece se estiver em ruptura">VENDA MÍNIMA (pçs/mês)<input type="number" id="repMediaMin" ${ehAdmin ? '' : 'disabled'} min="0" step="5" value="${cfg.mediaMin}" style="width:90px;"></label>
            <label title="Arredonda a sugestão para cima (ex.: múltiplos de 10)">ARREDONDAR<input type="number" id="repArred" ${ehAdmin ? '' : 'disabled'} min="1" step="1" value="${cfg.arredondar}" style="width:70px;"></label>
            ${sel('repOrdem', [['prioridade', 'Prioridade (falta + giro)'], ['urgencia', 'Urgência (menor cobertura)'], ['volume', 'Volume (mais peças a cortar)']], cfg.ordem, 'ORDENAR POR')}
            <label style="flex-direction:row; align-items:center; gap:6px; padding-bottom:6px;" title="Usa o Estoque Mínimo da planilha quando ele for maior que a cobertura alvo"><input type="checkbox" id="repUsarMin" ${ehAdmin ? '' : 'disabled'} ${cfg.usarMinimo ? 'checked' : ''}> RESPEITAR ESTOQUE MÍNIMO</label>
        </div>

        <div class="secao ap-secao" id="secaoFilaReposicao">
            <div class="secao-header" style="background:var(--cor-fila);"><span><i class="fas fa-scissors"></i> FILA DE CORTE — REPOSIÇÃO DE ESTOQUE</span>
                <span class="imprimir-esconder" style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${ehAdmin ? `<button class="btn" id="btnRepAuto" style="margin:0; background:var(--cor-selecao); color:#1c1710;" title="Coloca as primeiras do ranking na fila"><i class="fas fa-wand-magic-sparkles"></i> MONTAR AUTOMÁTICO</button>` : ''}
                    <button class="btn" id="btnRepImprimir" style="margin:0; background:var(--bg-card); color:var(--texto-cor);"><i class="fas fa-print"></i> IMPRIMIR</button>
                    <button class="btn" id="btnRepExcel" style="margin:0; background:var(--cor-excel); color:white;"><i class="fas fa-file-excel"></i> EXCEL</button>
                    ${ehAdmin && fila.length ? `<button class="btn" id="btnRepLimpar" style="margin:0; background:var(--cor-alerta); color:white;"><i class="fas fa-trash"></i> LIMPAR</button>` : ''}
                </span></div>
            <div class="secao-corpo" style="padding:0; overflow:auto;">
                ${fila.length ? `<table class="tabela-dados ap-tabela" style="width:100%;"><thead><tr><th class="num">ORDEM</th><th>REFERÊNCIA</th><th>DESCRIÇÃO</th><th>NÍVEL</th><th class="num">MÉDIA/MÊS</th><th class="num">DISPONÍVEL</th><th class="num">COBERTURA</th><th class="num">CORTAR</th><th>OPs JÁ NO CAMINHO DO CORTE</th><th class="imprimir-esconder"></th></tr></thead><tbody>${linhasFila}</tbody></table>`
                    : `<div style="padding:16px; color:var(--texto-secundario); font-size:13px;">A fila está vazia. Use <strong>+ FILA</strong> no ranking abaixo (ou marque várias e clique em ADICIONAR MARCADAS), ou <strong>MONTAR AUTOMÁTICO</strong> para puxar as primeiras do ranking.</div>`}
            </div>
            <div style="padding:8px 14px; font-size:11px; color:var(--texto-secundario);">A ordem da fila é a ordem de corte. ✔ = cortado (sai da fila). "OPs já no caminho do corte" vem da Sincronização: se a referência já tem OP lá, talvez baste priorizá-la.</div>
        </div>

        <div class="secao ap-secao">
            <div class="secao-header" style="background:var(--cor-primaria);"><span><i class="fas fa-ranking-star"></i> O QUE MAIS PRECISA REPOR</span><span class="ap-cont-linhas">${fmtRep(filtrada.length)} referência(s)${filtrada.length > mostrar.length ? ` · mostrando ${fmtRep(mostrar.length)}` : ''}</span></div>
            <div class="ap-ferramentas">
                <input type="search" id="repBusca" class="ap-busca" placeholder="Buscar referência ou descrição…" value="${escHtml(filtrosReposicao.busca)}" autocomplete="off">
                <select id="repLinha"><option value="">Todas as linhas</option>${linhas.map(l => `<option${filtrosReposicao.linha === l ? ' selected' : ''}>${escHtml(l)}</option>`).join('')}</select>
                <select id="repABC"><option value="">Curva A, B e C</option>${['A', 'B', 'C'].map(a => `<option value="${a}"${filtrosReposicao.abc === a ? ' selected' : ''}>Só curva ${a}</option>`).join('')}</select>
                <select id="repNivel"><option value="">Todos os níveis</option>${[0, 1, 2].map(n => `<option value="${n}"${filtrosReposicao.nivel === String(n) ? ' selected' : ''}>${NIVEIS_REPOSICAO[n].nome}</option>`).join('')}</select>
                ${ehAdmin ? `<button class="btn" id="btnRepAddMarcadas" style="margin:0; background:var(--cor-fila); color:white;"><i class="fas fa-plus"></i> ADICIONAR MARCADAS</button>` : ''}
            </div>
            <div class="secao-corpo ap-tabela-wrap" style="padding:0; overflow:auto;">
                <table class="tabela-dados ap-tabela" style="width:100%;"><thead><tr><th class="imprimir-esconder">${ehAdmin ? '<input type="checkbox" id="repCheckTodos" title="Marcar todas as visíveis">' : ''}</th><th class="num">#</th><th>REFERÊNCIA</th><th>DESCRIÇÃO</th><th>NÍVEL</th><th>CURVA</th><th class="num">MÉDIA/MÊS</th><th class="num">ESTOQUE</th><th class="num">PENDENTE</th><th class="num">OP</th><th class="num">DISPONÍVEL</th><th class="num">COBERTURA</th><th class="num">CORTAR</th><th class="imprimir-esconder"></th></tr></thead>
                <tbody>${linhasRanking || '<tr><td colspan="14" style="padding:14px; color:var(--texto-secundario);">Nada para repor com esses filtros.</td></tr>'}</tbody></table>
                ${filtrada.length > mostrar.length ? `<div class="ap-aviso-limite">Mostrando as ${fmtRep(mostrar.length)} primeiras. <button class="btn" id="btnRepMais" style="margin:0 0 0 6px; padding:3px 10px;">MOSTRAR TODAS</button></div>` : ''}
            </div>
            <div style="padding:8px 14px; font-size:11px; color:var(--texto-secundario); line-height:1.5;">Disponível = Estoque Físico − Pendente Pedido + Qt OP Local · Cobertura = Disponível ÷ Média de vendas/mês · Cortar = (cobertura alvo × média) − disponível.
                Curva ABC pelas vendas do período (A = 80% das vendas). ${base.ignoradosCorte && base.ignoradosCorte.length ? `Ficaram de fora ${base.ignoradosCorte.length} linha(s) com "CORTE" no começo da descrição (${escHtml(base.ignoradosCorte.slice(0, 5).join(', '))}${base.ignoradosCorte.length > 5 ? '…' : ''}).` : ''}</div>
        </div>`;

    // eventos
    const on = (id, ev, fn) => { const e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
    const mudarCfg = (campo, conv) => ev => { const c = obterConfigReposicao(); c[campo] = conv(ev.target); salvarConfigReposicao(c); renderizarReposicao(); };
    on('repAlvo', 'change', mudarCfg('alvoMeses', t => Math.max(0.5, numRep(t.value) || CONFIG_PADRAO_REPOSICAO.alvoMeses)));
    on('repMediaMin', 'change', mudarCfg('mediaMin', t => Math.max(0, numRep(t.value))));
    on('repArred', 'change', mudarCfg('arredondar', t => Math.max(1, Math.round(numRep(t.value)) || 1)));
    on('repOrdem', 'change', mudarCfg('ordem', t => t.value));
    on('repUsarMin', 'change', mudarCfg('usarMinimo', t => t.checked));
    on('repBusca', 'input', debounce(ev => { filtrosReposicao.busca = ev.target.value; renderizarReposicao(); const b = document.getElementById('repBusca'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }, 250));
    on('repLinha', 'change', ev => { filtrosReposicao.linha = ev.target.value; renderizarReposicao(); });
    on('repABC', 'change', ev => { filtrosReposicao.abc = ev.target.value; renderizarReposicao(); });
    on('repNivel', 'change', ev => { filtrosReposicao.nivel = ev.target.value; renderizarReposicao(); });
    on('btnRepMais', 'click', () => { filtrosReposicao.limite = Infinity; renderizarReposicao(); });
    on('btnRepAuto', 'click', montarFilaAutomaticaReposicao);
    on('btnRepExcel', 'click', baixarExcelReposicao);
    on('btnRepImprimir', 'click', () => imprimirSecao('secaoFilaReposicao'));
    on('btnRepLimpar', 'click', limparFilaReposicao);
    on('repCheckTodos', 'change', ev => raiz.querySelectorAll('.rep-check').forEach(c => { c.checked = ev.target.checked; }));
    on('btnRepAddMarcadas', 'click', () => {
        const refs = [...raiz.querySelectorAll('.rep-check:checked')].map(c => c.value);
        if (!refs.length) { showToast('Marque as referências no ranking primeiro.', true); return; }
        adicionarNaFilaReposicao(refs);
    });
    raiz.querySelectorAll('[data-rep-add]').forEach(b => b.addEventListener('click', () => adicionarNaFilaReposicao([b.dataset.repAdd])));
    raiz.querySelectorAll('[data-rep-mover]').forEach(b => b.addEventListener('click', () => moverNaFilaReposicao(+b.dataset.repMover, +b.dataset.delta)));
    raiz.querySelectorAll('[data-rep-pos]').forEach(b => b.addEventListener('click', () => {
        const p = parseInt(prompt(`Mandar ${fila[+b.dataset.repPos].ref} para qual posição da fila? (1 a ${fila.length})`, '1'));
        if (p > 0) moverParaPosicaoFilaReposicao(+b.dataset.repPos, p - 1);
    }));
    raiz.querySelectorAll('[data-rep-cortado]').forEach(b => b.addEventListener('click', () => removerDaFilaReposicao(+b.dataset.repCortado, true)));
    raiz.querySelectorAll('[data-rep-remover]').forEach(b => b.addEventListener('click', () => removerDaFilaReposicao(+b.dataset.repRemover, false)));
    raiz.querySelectorAll('[data-rep-qtd]').forEach(inp => inp.addEventListener('change', () => alterarQtdFilaReposicao(+inp.dataset.repQtd, inp.value)));
}
function formatarTempoRelativoRep(iso) {
    if (typeof formatarTempoRelativo === 'function') return formatarTempoRelativo(iso);
    return iso ? new Date(iso).toLocaleString('pt-BR') : '';
}
