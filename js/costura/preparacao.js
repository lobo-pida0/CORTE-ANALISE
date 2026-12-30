// =========================================================================
// 🧰 PREPARAÇÃO — fila das OPs entre o Corte e a Costura, em 5 grupos, cada um com suas "janelas" (um local por janela).
// Fonte: planilha POR_OP (colunas OP, Ciclo, Descrição Local, Qt OP Local, Data Finalização...). Só as OPs desses locais
// são guardadas. Ordem em cada janela: finalização mais próxima primeiro, depois quem está há mais dias no local.
// A pessoa marca as OPs do dia e clica em SALVAR NO PLANO (plano do dia, guardado por data).
// Para mudar o que entra em cada grupo/janela, é só editar GRUPOS_PREPARACAO. O campo `tempo` de cada janela é a coluna da
// planilha de TEMPO PEÇA POR TIPO DE OPERAÇÃO usada pra calcular o tempo (peças × tempo por peça); janela sem `tempo` não calcula.
// =========================================================================
const GRUPOS_PREPARACAO = [
    { chave: 'SUP', rotulo: 'Preparação parte superior', janelas: [
        { local: 'PNP PREP PARTES SUP', rotulo: 'Partes superiores', tempo: 'PREP PARTES SUPERIOR' }, { local: 'PNP PREP GOLA E PUNHO', rotulo: 'Gola e punho', tempo: 'PREP GLA E PUNHO' },
        // (no sistema o local está escrito "PROGAMADA", sem o R — aceita as duas grafias)
        { local: 'PNP COSTURA PROGAMADA', alias: ['PNP COSTURA PROGRAMADA'], rotulo: 'Costura programada', tempo: 'COSTURA PROGRAMADA' }] },
    { chave: 'INF', rotulo: 'Preparação parte inferior', janelas: [{ local: 'PNP PREP PARTES INF', rotulo: 'Partes inferiores', tempo: 'PREP PARTES INFERIOR' }] },
    { chave: 'LOGO', rotulo: 'Fusionadeira / logo / silk / bordado', janelas: [
        { local: 'PNP FUSIONADEIRA LOGO', rotulo: 'Fusionadeira logo', tempo: 'FUSIO LOGO' }, { local: 'PNP INSPECAO LOGO/MARCA INDIRETO', rotulo: 'Inspeção logo/marca' },
        { local: 'PNP SILK INTERNO', rotulo: 'Silk' }, { local: 'PNP BORDADO INTERNO', rotulo: 'Bordado', tempo: 'BORD INT' },
        { local: 'PNP AGUARD DEFINICAO SILK', rotulo: 'Aguardando definição de silk' }, { local: 'PNP AGUARD DEFINICAO BORDADO', rotulo: 'Aguardando definição de bordado' }] },
    { chave: 'UNIR', rotulo: 'Separar peças / unir corpo', janelas: [{ local: 'PNP SEPARAR PECAS / UNIR CORPO E PTS', rotulo: 'Separar peças / unir corpo', tempo: 'PREP SEPARACAO' }] },
    { chave: 'DIST', rotulo: 'Distribuição', janelas: [
        { local: 'PNP AGUARD BIP DISTRIBUICAO', rotulo: 'Aguardando bipagem' }, { local: 'PNP DISTRIBUICAO INT', rotulo: 'Distribuição interna' }] },
];
const CORES_JANELAS_PREPARACAO = ['#2E86AB', '#E07A1F', '#2E9E6B', '#8E5BB5', '#C2415C', '#B8941F'];   // uma cor por janela (só quando o grupo tem mais de uma)
const normLocalPrep = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const LOCAIS_PREPARACAO = new Set(GRUPOS_PREPARACAO.flatMap(g => g.janelas.flatMap(j => [j.local, ...(j.alias || [])].map(normLocalPrep))));
const CANONICO_LOCAL_PREP = new Map(GRUPOS_PREPARACAO.flatMap(g => g.janelas.flatMap(j => [j.local, ...(j.alias || [])].map(l => [normLocalPrep(l), normLocalPrep(j.local)]))));
const escPrep = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isoLocalPrep = d => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;

function obterOPsPreparacao() { try { return JSON.parse(localStorage.getItem('porOPPreparacao') || '[]'); } catch (e) { return []; } }
function obterPlanosPreparacao() { try { return JSON.parse(localStorage.getItem('planoPreparacao') || '{}') || {}; } catch (e) { return {}; } }
function salvarPlanosPreparacao(p) { try { localStorage.setItem('planoPreparacao', JSON.stringify(p)); } catch (e) { /* ignora */ } }
function hojePreparacao() { return isoLocalPrep(new Date()); }
let subabaPreparacao = GRUPOS_PREPARACAO[0].chave;
let filtroTipoPreparacao = 'todas';   // 'todas' | 'inteiras' | 'partes'
function definirFiltroTipoPreparacao(v) { filtroTipoPreparacao = v; renderizarPreparacao(); }
const passaFiltroTipoPrep = o => filtroTipoPreparacao === 'todas' || (filtroTipoPreparacao === 'partes') === !!o.parte;
const chaveLinhaPrep = o => `${chaveOPPrep(o)}|${o.local}|${o.parte ? 'P' : 'I'}`;   // uma linha da tela (OP + local + inteira/parte): usada na ordem manual e nas marcações
function abrirSubabaPreparacao(chave) { subabaPreparacao = chave; renderizarPreparacao(); }
const chaveOPPrep = o => `${o.ciclo || ''}-${o.op}`;

// Parte pura (testável): linhas da planilha → OPs nos locais da preparação.
function extrairOPsPreparacaoDasLinhas(rows, parte = false, todasSaida = null) {
    const semAc = normLocalPrep;
    const iCab = [0, 1, 2, 3].find(i => rows[i] && rows[i].some(c => semAc(c) === 'OP'));
    if (iCab === undefined) throw new Error('Não achei a linha de títulos (coluna OP).');
    const cab = rows[iCab].map(semAc), f = fn => cab.findIndex(fn);
    const ix = {
        local: f(c => c === 'DESCRICAO LOCAL' || (c.startsWith('DESCRI') && c.endsWith(' LOCAL') && !c.includes('REFER'))), op: f(c => c === 'OP'), ciclo: f(c => c === 'CICLO'), ref: f(c => c.startsWith('REFERENCIA') && !c.includes('DESCRICAO')),
        descRef: f(c => c.includes('DESCRICAO') && c.includes('REFER')), cor: f(c => c === 'COR'), qtd: f(c => c.startsWith('QT') && c.includes('LOCAL')),
        tipo: f(c => c.includes('TIPO') && c.includes('PRODUTO')), localProd: f(c => c === 'LOCAL OBS' || c === 'LOCAL OBS.' || c.startsWith('LOCAL OBS')), dataFin: f(c => c.includes('DATA') && c.includes('FINALIZ')), dias: f(c => c === 'DIAS LOCAL'),
    };
    if (ix.local === -1 || ix.op === -1) throw new Error('Faltam as colunas "Descrição Local" e/ou "OP".');
    const lista = [];
    for (let i = iCab + 1; i < rows.length; i++) {
        const r = rows[i]; if (!r || r[ix.op] === undefined || r[ix.op] === null || r[ix.op] === '') continue;
        const localBruto = normLocalPrep(r[ix.local]);
        if (todasSaida) todasSaida.push({ k: `${ix.ciclo !== -1 && r[ix.ciclo] != null ? String(r[ix.ciclo]).trim() : ''}-${String(r[ix.op]).trim()}`, l: localBruto, p: parte ? 1 : 0, q: ix.qtd !== -1 ? (parseFloat(r[ix.qtd]) || 0) : 0 });   // todas as linhas (qualquer local), pra mostrar onde está a outra metade
        if (!LOCAIS_PREPARACAO.has(localBruto)) continue;
        const local = CANONICO_LOCAL_PREP.get(localBruto);   // grafia única (PROGAMADA/PROGRAMADA → a mesma janela)
        lista.push({
            op: String(r[ix.op]).trim(), ciclo: ix.ciclo !== -1 && r[ix.ciclo] != null ? String(r[ix.ciclo]).trim() : '', local, parte,
            ref: ix.ref !== -1 && r[ix.ref] ? String(r[ix.ref]).trim().toUpperCase() : '', descRef: ix.descRef !== -1 ? String(r[ix.descRef] || '').trim() : '',
            cor: ix.cor !== -1 && r[ix.cor] ? String(r[ix.cor]).trim().toUpperCase() : '', qtd: ix.qtd !== -1 ? (parseFloat(r[ix.qtd]) || 0) : 0,
            tipo: ix.tipo !== -1 ? semAc(r[ix.tipo]) : '', localProd: ix.localProd !== -1 && r[ix.localProd] ? String(r[ix.localProd]).trim().toUpperCase() : '', fin: ix.dataFin !== -1 ? isoLocalPrep(extrairDataExcel(r[ix.dataFin])) : null,
            dias: ix.dias !== -1 && r[ix.dias] !== '' && r[ix.dias] != null ? (parseInt(r[ix.dias]) || 0) : null,
        });
    }
    return lista;
}

// Nome curto do local no balanço: a janela (ex.: "Gola e punho", "Silk").
// A planilha pode ter 2 abas: "sem partes" (OPs inteiras) e "somente partes" (as partes das OPs, cada uma com o local dela).
// Aba com "PARTE" no nome e "SOMENTE"/"SO" = partes; "SEM PARTES" = inteiras; arquivo de 1 aba só = tudo é OP inteira (como antes).
function abasInteirasEPartesPreparacao(nomes) {
    const partes = [], inteiras = [];
    nomes.forEach(n => { const s = normLocalPrep(n); if (s.includes('PARTE') && !s.includes('SEM') && /SOMENTE|SO PARTE|^PARTES/.test(s)) partes.push(n); else inteiras.push(n); });
    if (partes.length && !inteiras.length) throw new Error('Achei só a aba de partes; falta a aba das OPs inteiras ("sem partes").');
    return { inteiras: partes.length ? inteiras : [nomes[0]], partes };
}
// Em cada OP/parte guarda onde estão as OUTRAS linhas da mesma OP (a inteira em um local, as partes em outros) — mesmo fora da preparação.
function anexarOutrasMetadesPreparacao(lista, todas) {
    const por = new Map(); todas.forEach(x => { if (!por.has(x.k)) por.set(x.k, []); por.get(x.k).push(x); });
    lista.forEach(o => {
        const k = `${o.ciclo}-${o.op}`, outros = (por.get(k) || []).filter(x => !(x.l === o.local && x.p === (o.parte ? 1 : 0)));
        if (outros.length) o.outros = outros.slice(0, 5).map(x => [x.l, x.p, x.q]);   // no máx. 5 (o localStorage é pequeno)
    });
}
const paraBalancoPrep = o => o.parte ? { ...o, op: `${o.op} (parte)` } : o;   // no balanço a parte conta à parte (senão "inteira + parte" viraria uma OP só)

function nomeLocalPreparacao(local) {
    for (const g of GRUPOS_PREPARACAO) { const j = g.janelas.find(x => normLocalPrep(x.local) === normLocalPrep(local)); if (j) return j.rotulo; }
    return local;
}

function processarPorOPPreparacao() {
    if (!exigirAdminOuUsuario('importar a planilha da preparação')) return;
    if (!exigirBibliotecaExcel()) return;
    const input = $('inputPorOPPreparacao'); if (!input.files[0]) return;
    const r = new FileReader();
    r.onload = e => {
        try {
            const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
            const abas = abasInteirasEPartesPreparacao(wb.SheetNames), todas = [], lista = [];
            abas.inteiras.forEach(n => lista.push(...extrairOPsPreparacaoDasLinhas(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }), false, todas)));
            abas.partes.forEach(n => lista.push(...extrairOPsPreparacaoDasLinhas(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }), true, todas)));
            anexarOutrasMetadesPreparacao(lista, todas);
            if (!lista.length) throw new Error('Nenhuma OP nos locais da preparação foi encontrada.');
            const antes = obterOPsPreparacao();   // foto anterior, pro balanço
            localStorage.setItem('porOPPreparacao', JSON.stringify(lista));
            localStorage.setItem('porOPPreparacaoEm', new Date().toISOString());
            input.value = ''; renderizarPreparacao(); publicarOPsPreparacao();
            showToast(`<i class="fas fa-check-double"></i> ${lista.length} OPs da preparação importadas${abas.partes.length ? ` (${lista.filter(o => o.parte).length} são partes)` : ''}!`);
            if (antes.length) exibirBalancoSeqCostura(antes.map(paraBalancoPrep), lista.map(paraBalancoPrep), { titulo: 'BALANÇO DA PREPARAÇÃO', icone: 'fa-boxes-packing', setor: 'PREPARAÇÃO', nomeLocal: nomeLocalPreparacao, semHistorico: true });
        } catch (err) { alert('❌ Não foi possível processar a planilha.\n\n' + err.message); input.value = ''; }
    };
    r.readAsArrayBuffer(input.files[0]);
}

// ---- TEMPO PEÇA POR TIPO DE OPERAÇÃO: planilha (1 linha por OP; colunas "Tempo Peca OP Local" com o nome da operação na linha de cima) ----
// Parte pura (testável): linhas → { 'ciclo-op': { 'PREP PARTES SUPERIOR': 7.76, ... }, 'op': {...} }  (valor = minutos por peça)
function extrairTemposPreparacaoDasLinhas(rows, soOperacoes) {
    const iCab = [0, 1, 2, 3].find(i => rows[i] && rows[i].some(c => normLocalPrep(c) === 'OP'));
    if (iCab === undefined || iCab === 0) throw new Error('Não achei a linha de títulos (coluna OP) com os nomes das operações acima dela.');
    const cab = rows[iCab].map(normLocalPrep), nomes = rows[iCab - 1].map(normLocalPrep);
    const iOP = cab.indexOf('OP'), iCiclo = cab.indexOf('CICLO');
    const colunas = cab.map((c, i) => (c.startsWith('TEMPO PECA') && nomes[i]) ? i : -1).filter(i => i !== -1);
    if (iOP === -1 || !colunas.length) throw new Error('Não achei as colunas "Tempo Peça" por operação.');
    const mapa = {}; let ciclo = '';
    for (let i = iCab + 1; i < rows.length; i++) {
        const r = rows[i]; if (!r) continue;
        if (iCiclo !== -1 && r[iCiclo] != null && r[iCiclo] !== '') ciclo = String(r[iCiclo]).trim();
        if (r[iOP] == null || r[iOP] === '') continue;   // linhas só com o local (mesma OP em outro local) repetem os mesmos tempos
        const tempos = {}; colunas.forEach(c => { const v = parseFloat(r[c]); if (v > 0 && (!soOperacoes || soOperacoes.has(nomes[c]))) tempos[nomes[c]] = Math.round(v * 1000) / 1000; });
        if (!Object.keys(tempos).length) continue;
        const op = String(r[iOP]).trim();
        mapa[`${ciclo}-${op}`] = tempos; if (!(op in mapa)) mapa[op] = tempos;
    }
    return mapa;
}
// Os tempos ficam no IndexedDB (a planilha é grande e o localStorage de 5 MB já enche com as outras abas); só as operações usadas pelas janelas.
let temposPreparacaoCache = {};
function abrirIDBTempos() { return new Promise((ok, erro) => { const r = indexedDB.open('corte-pro-tempos', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); }); }
async function salvarTemposIDB(valor) { const db = await abrirIDBTempos(); return new Promise((ok, erro) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(valor, 'temposPreparacao'); tx.oncomplete = () => ok(); tx.onerror = () => erro(tx.error); }); }
async function carregarTemposPreparacao() {
    try { const db = await abrirIDBTempos(); temposPreparacaoCache = await new Promise((ok, erro) => { const r = db.transaction('kv').objectStore('kv').get('temposPreparacao'); r.onsuccess = () => ok(r.result || {}); r.onerror = () => erro(r.error); }); } catch (e) { temposPreparacaoCache = {}; }
    renderizarPreparacao();
}
// Pessoas por GRUPO (digitadas) → tempo disponível por dia = pessoas × minutos por pessoa (528 = 8h48, igual à Eficiência da Costura).
function obterPessoasPreparacao() { try { return JSON.parse(localStorage.getItem('pessoasPreparacao') || '{}') || {}; } catch (e) { return {}; } }
function obterMinPessoaPreparacao() { return parseFloat(localStorage.getItem('minPessoaPreparacao')) || 528; }
function definirPessoasPreparacao(chave, valor) {
    const p = obterPessoasPreparacao(), n = parseFloat(String(valor).replace(',', '.'));
    if (n > 0) p[chave] = n; else delete p[chave];
    try { localStorage.setItem('pessoasPreparacao', JSON.stringify(p)); } catch (e) { /* ignora */ }
    renderizarPreparacao();
}
function definirMinPessoaPreparacao(valor) { const n = parseFloat(String(valor).replace(',', '.')); try { if (n > 0) localStorage.setItem('minPessoaPreparacao', String(n)); else localStorage.removeItem('minPessoaPreparacao'); } catch (e) { /* ignora */ } renderizarPreparacao(); }
const fmtDiasPrep = d => d < 0.05 ? '< 0,1 dia' : `${d.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dia${d >= 1.05 ? 's' : ''}`;
function obterTemposPreparacao() { return temposPreparacaoCache; }
function operacoesUsadasPreparacao() { return new Set(GRUPOS_PREPARACAO.flatMap(g => g.janelas.map(j => j.tempo ? normLocalPrep(j.tempo) : null)).filter(Boolean)); }
function tempoPecaPreparacao(o, janela, tempos) {
    if (!janela.tempo) return 0;
    const t = tempos[`${o.ciclo}-${o.op}`] || tempos[o.op];
    return t ? (t[normLocalPrep(janela.tempo)] || 0) : 0;
}
const fmtMinPrep = min => { if (!min) return '—'; const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`; };
function importarTemposPreparacao() {
    if (!exigirAdminOuUsuario('importar a planilha de tempos da preparação')) return;
    if (!exigirBibliotecaExcel()) return;
    const input = $('inputTemposPreparacao'); if (!input.files[0]) return;
    const r = new FileReader();
    r.onload = async e => {
        try {
            const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
            const mapa = extrairTemposPreparacaoDasLinhas(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }), operacoesUsadasPreparacao());
            await salvarTemposIDB(mapa); temposPreparacaoCache = mapa;
            try { localStorage.removeItem('temposPreparacao'); localStorage.setItem('temposPreparacaoEm', new Date().toISOString()); } catch (e2) { /* localStorage cheio: só perde a data */ }
            input.value = ''; renderizarPreparacao();
            showToast(`<i class="fas fa-check-double"></i> Tempos de ${Object.keys(mapa).filter(k => k.includes('-')).length} OPs importados!`);
        } catch (err) { alert('❌ Não foi possível processar a planilha de tempos.\n\n' + err.message); input.value = ''; }
    };
    r.readAsArrayBuffer(input.files[0]);
}

// ---- URGENTE e OBSERVAÇÃO: são da OP (chave "ciclo-OP"), não do local — acompanham a OP em qualquer janela, inteira ou parte. ----
// Compartilhados na tabela destino_producao (linhas 'urgentes_preparacao' e 'obs_preparacao'). Cada mudança fica numa lista de
// PENDENTES até a nuvem confirmar; ao gravar, lê a nuvem e aplica só as pendentes, uma gravação por vez — assim duas anotações
// seguidas, ou duas pessoas ao mesmo tempo, não apagam uma à outra, e o que falhar é reenviado depois.
const PREP_NUVEM = {
    urgentes: { id: 'urgentes_preparacao', ls: 'urgentesPreparacao', pend: 'urgentesPrepPend', em: 'urgentesNuvemEm', vazio: () => [], ler: d => (d && d.chaves) || [], dados: v => ({ chaves: v }),
        aplicar: (v, pend) => { const u = new Set(v); Object.entries(pend).forEach(([k, on]) => { if (on) u.add(k); else u.delete(k); }); return [...u]; } },
    obs: { id: 'obs_preparacao', ls: 'obsPreparacao', pend: 'obsPrepPend', em: 'obsNuvemEm', vazio: () => ({}), ler: d => (d && d.obs) || {}, dados: v => ({ obs: v }),
        aplicar: (v, pend) => { const o = { ...v }; Object.entries(pend).forEach(([k, t]) => { Object.keys(o).forEach(x => { if (x === k || x.startsWith(k + '|')) delete o[x]; }); if (t) o[k] = t; }); return o; } }   // tira também as antigas, que eram por local
};
const obterPendPrep = c => lerJSONLocal(c.pend, {}) || {};
function gravarLocalPrep(chave, valor) { try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* ignora */ } }
function mudarPrepLocal(tipo, chave, valor) {
    const c = PREP_NUVEM[tipo], pend = obterPendPrep(c); pend[chave] = valor;
    gravarLocalPrep(c.pend, pend); gravarLocalPrep(c.ls, c.aplicar(lerJSONLocal(c.ls, c.vazio()) || c.vazio(), { [chave]: valor }));
}
let filaPrepNuvem = Promise.resolve();
function publicarPendentesPrep(tipo) { const r = filaPrepNuvem.then(() => publicarPendentesPrepAgora(tipo)); filaPrepNuvem = r.catch(() => {}); return r; }
async function publicarPendentesPrepAgora(tipo) {
    const c = PREP_NUVEM[tipo], pend = obterPendPrep(c); if (!Object.keys(pend).length) return true;
    if (!supabaseClient || !sessaoAdminAtual) return false;
    try {
        const { data, error: e1 } = await supabaseClient.from('destino_producao').select('dados').eq('id', c.id).maybeSingle();
        if (e1) throw e1;
        const novo = c.aplicar(c.ler(data && data.dados), pend), agora = new Date().toISOString(), por = String((sessaoAdminAtual.user && sessaoAdminAtual.user.email) || '').split('@')[0].toUpperCase();
        const { error } = await supabaseClient.from('destino_producao').upsert({ id: c.id, dados: c.dados(novo), atualizado_em: agora, atualizado_por: por }, { onConflict: 'id' });
        if (error) throw error;
        const resta = obterPendPrep(c); Object.keys(pend).forEach(k => { if (resta[k] === pend[k]) delete resta[k]; });   // o que mudou enquanto gravava continua pendente
        gravarLocalPrep(c.pend, resta); gravarLocalPrep(c.ls, c.aplicar(novo, resta)); localStorage.setItem(c.em, agora);
        return true;
    } catch (e) {
        registrarLogDebug('error', [`Falha ao publicar ${c.id}: ` + e.message]);
        showToast('<i class="fas fa-triangle-exclamation"></i> Salvo neste computador; a nuvem falhou e vou tentar de novo depois.', true, 5000);
        return false;
    }
}
// Redesenha sem tirar o foco de quem está escrevendo uma observação (espera sair do campo).
function redesenharPrepSemAtrapalhar() {
    const f = document.activeElement;
    if (f && f.classList && f.classList.contains('prep-obs')) { f.addEventListener('blur', () => setTimeout(renderizarPreparacao, 0), { once: true }); return; }
    renderizarPreparacao();
}
async function carregarPrepDaNuvem(tipo) {
    const c = PREP_NUVEM[tipo];
    try {
        if (Object.keys(obterPendPrep(c)).length) await publicarPendentesPrep(tipo);
        const v = await linhaDestinoMudou(c.id, c.em); if (v.existe && !v.mudou) return;
        const { data, error } = await supabaseClient.from('destino_producao').select('dados').eq('id', c.id).maybeSingle();
        if (error) throw error;
        if (!data || !data.dados) return;
        const novo = c.aplicar(c.ler(data.dados), obterPendPrep(c)), mudou = JSON.stringify(novo) !== localStorage.getItem(c.ls);
        gravarLocalPrep(c.ls, novo); localStorage.setItem(c.em, v.em || '');
        if (mudou) redesenharPrepSemAtrapalhar();
    } catch (e) { registrarLogDebug('error', [`Falha ao carregar ${c.id}: ` + e.message]); }
}
async function carregarUrgentesPreparacaoDaNuvem() {   // lista de OPs + urgentes + observações + ordem manual
    if (!supabaseClient) return;
    if (localStorage.getItem('urgentesPendentePublicar') === '1') {   // versão anterior deixou marcações sem enviar: sobem como pendentes
        const pend = obterPendPrep(PREP_NUVEM.urgentes); obterUrgentesPreparacao().forEach(k => { if (!(k in pend)) pend[k] = true; });
        gravarLocalPrep(PREP_NUVEM.urgentes.pend, pend); localStorage.removeItem('urgentesPendentePublicar');
    }
    carregarOrdemPreparacaoDaNuvem();
    await Promise.all([carregarOPsPreparacaoDaNuvem(), carregarPrepDaNuvem('urgentes'), carregarPrepDaNuvem('obs')]);
}

// ---- LISTA DE OPs (planilha POR_OP): quem importa publica; todo mundo que abre a aba vê a mesma lista. Vale a importação mais nova.
// Linha 'por_op_preparacao' da destino_producao: { em: data da importação, lista: OPs compactadas }.
const podeEditarPrep = () => !!sessaoAdminAtual && ['admin', 'usuario'].includes(papelUsuarioAtual);
async function publicarOPsPreparacao() {
    const em = localStorage.getItem('porOPPreparacaoEm'); if (!em || !supabaseClient || !podeEditarPrep()) return false;
    try {
        const agora = new Date().toISOString(), por = String((sessaoAdminAtual.user && sessaoAdminAtual.user.email) || '').split('@')[0].toUpperCase();
        const dados = { em, lista: await comprimirTextoBackup(JSON.stringify(obterOPsPreparacao())) };
        const { error } = await supabaseClient.from('destino_producao').upsert({ id: 'por_op_preparacao', dados, atualizado_em: agora, atualizado_por: por }, { onConflict: 'id' });
        if (error) throw error;
        localStorage.setItem('porOPPrepNuvemEm', agora); localStorage.setItem('porOPPrepPublicadaEm', em);
        return true;
    } catch (e) {
        registrarLogDebug('error', ['Falha ao publicar as OPs da preparação: ' + e.message]);
        showToast('<i class="fas fa-triangle-exclamation"></i> Importou neste computador, mas os outros ainda não veem (falha na nuvem). Vou tentar de novo depois.', true, 6000);
        return false;
    }
}
async function carregarOPsPreparacaoDaNuvem() {
    if (!supabaseClient || !sessaoAdminAtual) return;
    try {
        const v = await linhaDestinoMudou('por_op_preparacao', 'porOPPrepNuvemEm');
        if (!v.existe) localStorage.removeItem('porOPPrepPublicadaEm');
        else if (v.mudou) {
            const { data, error } = await supabaseClient.from('destino_producao').select('dados').eq('id', 'por_op_preparacao').maybeSingle();
            if (error) throw error;
            const d = data && data.dados;
            if (d && d.em && d.lista) {
                if (d.em > (localStorage.getItem('porOPPreparacaoEm') || '')) {
                    localStorage.setItem('porOPPreparacao', await descomprimirTextoBackup(d.lista)); localStorage.setItem('porOPPreparacaoEm', d.em);
                    redesenharPrepSemAtrapalhar();
                }
                localStorage.setItem('porOPPrepNuvemEm', v.em || ''); localStorage.setItem('porOPPrepPublicadaEm', d.em);
            }
        }
        // a importação daqui é mais nova que a da nuvem (falhou antes, ou foi feita antes de existir a publicação): sobe agora
        const local = localStorage.getItem('porOPPreparacaoEm') || '';
        if (local > (localStorage.getItem('porOPPrepPublicadaEm') || '')) await publicarOPsPreparacao();
    } catch (e) { registrarLogDebug('error', ['Falha ao carregar as OPs da preparação: ' + e.message]); }
}

function obterUrgentesPreparacao() { return new Set(lerJSONLocal('urgentesPreparacao', []) || []); }
async function alternarUrgentePreparacao(chave) {
    if (!exigirAdminOuUsuario('marcar OP como urgente')) return;
    const ligar = !obterUrgentesPreparacao().has(chave);
    mudarPrepLocal('urgentes', chave, ligar);
    if (ligar) {   // janela com ordem manual: a urgente vai pro topo (sem ordem manual, a ordem automática já põe urgentes primeiro)
        const todas = obterOrdemPrep(), mexidos = [];
        obterOPsPreparacao().filter(o => chaveOPPrep(o) === chave && (todas[o.local] || []).length).forEach(o => { const k = chaveLinhaPrep(o); todas[o.local] = [k, ...todas[o.local].filter(x => x !== k)]; mexidos.push(o.local); });
        if (mexidos.length) { salvarOrdemPrepLocal(todas); publicarOrdemPrepNaNuvem([...new Set(mexidos)]); }
    }
    renderizarPreparacao();
    await publicarPendentesPrep('urgentes');
}

function obterObsPreparacao() { return lerJSONLocal('obsPreparacao', {}) || {}; }
// Texto da OP. As anotações antigas eram por local ("ciclo-OP|LOCAL|I"): enquanto ninguém editar, vale a do local em que a OP está
// e, se ali não tem, a da etapa mais adiantada (ordem das janelas em GRUPOS_PREPARACAO).
function obsDaOPPrep(o, obs) {
    const k = chaveOPPrep(o); if (obs[k]) return obs[k];
    if (obs[chaveLinhaPrep(o)]) return obs[chaveLinhaPrep(o)];
    const rank = [...LOCAIS_PREPARACAO]; let melhor = '', pos = -2;
    Object.keys(obs).forEach(x => { if (!x.startsWith(k + '|')) return; const r = rank.indexOf(x.split('|')[1]); if (r > pos) { pos = r; melhor = obs[x]; } });
    return melhor;
}
async function salvarObsPreparacao(chave, texto) {   // chave = "ciclo-OP"
    if (!exigirAdminOuUsuario('escrever observação na preparação')) { renderizarPreparacao(); return; }
    texto = String(texto || '').trim().slice(0, 500);
    mudarPrepLocal('obs', chave, texto);
    document.querySelectorAll('.prep-obs').forEach(i => { if (i.dataset.op === chave && i !== document.activeElement) { i.value = texto; i.title = texto; } });   // a mesma OP em outra janela
    await publicarPendentesPrep('obs');
}

// ---- LUPA: procura a OP em TODAS as janelas da Preparação (inteiras e partes) e leva até a linha ----
function buscarOPNaPreparacao(texto) {
    const termo = normLocalPrep(texto); if (termo.length < 2) return [];
    const achados = [];
    GRUPOS_PREPARACAO.forEach(g => g.janelas.forEach((j, ij) => {
        listaDaJanelaPrep(obterOPsPreparacao(), normLocalPrep(j.local), null).forEach((o, i) => {
            if ([o.op, o.ref, o.descRef, o.cor].some(c => normLocalPrep(c).includes(termo))) achados.push({ grupo: g, janela: j, ij, posicao: i + 1, o });
        });
    }));
    return achados;
}
function irParaOPNaPreparacao(chaveGrupo, ij, chaveLinha) {
    subabaPreparacao = chaveGrupo; filtroTipoPreparacao = 'todas'; renderizarPreparacao();
    const tr = [...document.querySelectorAll(`#prepJanela-${chaveGrupo}-${ij} tr[data-prep-linha]`)].find(x => x.dataset.prepLinha === chaveLinha);
    if (!tr) return;
    tr.scrollIntoView({ block: 'center', behavior: 'smooth' });
    tr.style.outline = '3px solid var(--cor-sugestao)'; tr.style.outlineOffset = '-3px';
    setTimeout(() => { tr.style.outline = ''; tr.style.outlineOffset = ''; }, 3500);
}
function renderizarBuscaPreparacao() {
    const inp = $('prepBusca'), box = $('prepBuscaResultado'); if (!inp || !box) return;
    if (inp.value.trim().length < 2) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const achados = buscarOPNaPreparacao(inp.value);
    box.style.display = 'block';
    box.innerHTML = achados.length
        ? `<div style="border:1px solid var(--borda-cor); border-radius:8px; background:var(--bg-card); max-height:280px; overflow:auto;">${achados.slice(0, 50).map(a => `<div style="display:flex; gap:10px; align-items:center; padding:7px 12px; border-bottom:1px solid var(--borda-cor); cursor:pointer; font-size:12px; flex-wrap:wrap;" onclick="irParaOPNaPreparacao('${a.grupo.chave}', ${a.ij}, '${escPrep(chaveLinhaPrep(a.o))}')">
            <strong>${escPrep(a.o.op)}</strong><span style="color:var(--texto-secundario);">${escPrep(a.o.ciclo)}</span>${a.o.parte ? '<span class="pill selo-parte">PARTE</span>' : ''}
            <span class="pill" style="background:var(--cor-primaria); color:white;">${escPrep(a.grupo.rotulo)}</span><strong>${escPrep(a.janela.rotulo)}</strong>
            <span>${a.posicao}º na janela</span><span>${(a.o.qtd || 0).toLocaleString('pt-BR')} peças</span>
            <span style="color:var(--texto-secundario);">${escPrep(String(a.o.descRef || '').slice(0, 50))}</span></div>`).join('')}${achados.length > 50 ? `<div style="padding:6px 12px; font-size:11px; color:var(--texto-secundario);">+${achados.length - 50} resultados — digite mais para afinar.</div>` : ''}</div>`
        : '<div style="padding:8px 12px; font-size:12px; color:var(--texto-secundario);">Nenhuma OP encontrada nas janelas da Preparação.</div>';
}

// ---- ORDEM MANUAL (setinhas ▲▼): por janela (local). Guarda a lista de chaves de linha na ordem escolhida; OP nova (que não estava na lista)
// entra no FIM, na ordem automática — menos a URGENTE, que entra no TOPO (senão ela chega na janela e fica escondida lá embaixo). Marcar urgente leva a OP pro topo da janela se ela já tem ordem manual. Nuvem: destino_producao 'ordem_preparacao'.
function obterOrdemPrep() { try { return JSON.parse(localStorage.getItem('ordemPreparacao') || '{}') || {}; } catch (e) { return {}; } }
function salvarOrdemPrepLocal(o) { try { localStorage.setItem('ordemPreparacao', JSON.stringify(o)); } catch (e) { /* ignora */ } }
function aplicarOrdemManualPrep(lista, local) {
    const ord = obterOrdemPrep()[local]; if (!ord || !ord.length) return lista;
    const pos = new Map(ord.map((k, i) => [k, i])), com = [], sem = [];
    lista.forEach(o => (pos.has(chaveLinhaPrep(o)) ? com : sem).push(o));
    com.sort((a, b) => pos.get(chaveLinhaPrep(a)) - pos.get(chaveLinhaPrep(b)));
    const urg = obterUrgentesPreparacao(), ehUrg = o => urg.has(chaveOPPrep(o));
    return [...sem.filter(ehUrg), ...com, ...sem.filter(o => !ehUrg(o))];
}
function listaDaJanelaPrep(ops, local, filtro) { return aplicarOrdemManualPrep(ops.filter(o => o.local === local && (!filtro || filtro(o))).sort(ordenarPreparacao), local); }
async function publicarOrdemPrepNaNuvem(locais) {   // lê a linha da nuvem, troca só as janelas mexidas e grava (duas pessoas em janelas diferentes não se sobrescrevem)
    if (!supabaseClient || !sessaoAdminAtual) return;
    try {
        const { data, error: e1 } = await supabaseClient.from('destino_producao').select('dados').eq('id', 'ordem_preparacao').maybeSingle();
        if (e1) throw e1;
        const nuvem = { ...((data && data.dados && data.dados.ordem) || {}) }, local = obterOrdemPrep();
        locais.forEach(l => { if (local[l] && local[l].length) nuvem[l] = local[l]; else delete nuvem[l]; });
        const agora = new Date().toISOString(), por = String((sessaoAdminAtual.user && sessaoAdminAtual.user.email) || '').split('@')[0].toUpperCase();
        const { error } = await supabaseClient.from('destino_producao').upsert({ id: 'ordem_preparacao', dados: { ordem: nuvem }, atualizado_em: agora, atualizado_por: por }, { onConflict: 'id' });
        if (error) throw error;
    } catch (e) {
        registrarLogDebug('error', ['Falha ao publicar a ordem da preparação: ' + e.message]);
        showToast('<i class="fas fa-triangle-exclamation"></i> Salvou aqui, mas não consegui avisar a nuvem — outras pessoas podem não ver essa ordem ainda.', true, 6000);
    }
}
async function carregarOrdemPreparacaoDaNuvem() {
    if (!supabaseClient) return;
    try {
        const v = await linhaDestinoMudou('ordem_preparacao', 'ordemPrepNuvemEm'); if (v.existe && !v.mudou) return;
        const { data, error } = await supabaseClient.from('destino_producao').select('dados').eq('id', 'ordem_preparacao').maybeSingle();
        if (error) throw error;
        if (!data || !data.dados || !data.dados.ordem) return;
        localStorage.setItem('ordemPrepNuvemEm', v.em || '');
        const novo = JSON.stringify(data.dados.ordem); if (novo === JSON.stringify(obterOrdemPrep())) return;
        salvarOrdemPrepLocal(data.dados.ordem); renderizarPreparacao();
    } catch (e) { registrarLogDebug('error', ['Falha ao carregar a ordem da preparação: ' + e.message]); }
}
function moverOPPreparacao(chaveLinha, local, direcao) {
    if (!exigirAdminOuUsuario('mudar a ordem na preparação')) return;
    const ops = obterOPsPreparacao();
    const cheia = listaDaJanelaPrep(ops, local, null).map(chaveLinhaPrep);
    const visiveis = listaDaJanelaPrep(ops, local, passaFiltroTipoPrep).map(chaveLinhaPrep);   // o que aparece na tela (filtro Todas/Inteiras/Partes)
    const iv = visiveis.indexOf(chaveLinha), viz = visiveis[iv + direcao];
    if (iv === -1 || viz === undefined) return;
    const a = cheia.indexOf(chaveLinha), b = cheia.indexOf(viz);
    [cheia[a], cheia[b]] = [cheia[b], cheia[a]];
    const todas = obterOrdemPrep(); todas[local] = cheia; salvarOrdemPrepLocal(todas);
    renderizarPreparacao();
    publicarOrdemPrepNaNuvem([local]);
}
function voltarOrdemAutomaticaPrep(local) {
    if (!exigirAdminOuUsuario('voltar a ordem automática da preparação')) return;
    if (!confirm('Voltar esta janela para a ordem automática (urgentes, depois data de finalização)? A ordem que você montou à mão será descartada.')) return;
    const todas = obterOrdemPrep(); delete todas[local]; salvarOrdemPrepLocal(todas);
    renderizarPreparacao(); publicarOrdemPrepNaNuvem([local]);
}
function ordenarPreparacao(a, b) {
    const ua = obterUrgentesPreparacao().has(chaveOPPrep(a)), ub = obterUrgentesPreparacao().has(chaveOPPrep(b));
    if (ua !== ub) return ua ? -1 : 1;   // urgentes primeiro
    if (!!a.fin !== !!b.fin) return a.fin ? -1 : 1;
    if (a.fin !== b.fin) return a.fin < b.fin ? -1 : 1;
    return (b.dias || 0) - (a.dias || 0);
}
const semPNP = l => String(l || '').replace(/^PNP /, '');
function htmlOutrasMetades(o) {
    if (!o.outros || !o.outros.length) return '';
    const txt = o.outros.slice(0, 4).map(([l, p, q]) => `${p ? 'parte' : 'inteira'} em ${semPNP(l)} (${q})`).join('; ') + (o.outros.length > 4 ? ` +${o.outros.length - 4}` : '');
    const tudo = o.outros.map(([l, p, q]) => `${p ? 'parte' : 'inteira'} em ${l} (${q})`).join('\n');
    return `<div class="prep-outros" title="${escPrep(tudo)}">${escPrep(txt)}</div>`;
}
const dataBRPrep = iso => iso ? iso.split('-').reverse().join('/') : '—';
// Data de finalização com cor: vencida (vermelho), vence em até 3 dias (amarelo)
function htmlFinalPrep(iso, hoje) {
    if (!iso) return '<span style="color:var(--texto-secundario);">—</span>';
    const dias = Math.round((new Date(iso + 'T00:00:00') - new Date(hoje + 'T00:00:00')) / 86400000);
    const cls = dias < 0 ? 'prep-chip-vermelho' : dias <= 3 ? 'prep-chip-amarelo' : '';
    const tit = dias < 0 ? `vencida há ${-dias} dia(s)` : dias === 0 ? 'vence hoje' : `faltam ${dias} dia(s)`;
    return `<span class="prep-chip ${cls}" title="${tit}">${dataBRPrep(iso)}</span>`;
}
// Dias no local com cor: 7+ amarelo, 15+ vermelho
function htmlDiasPrep(d) {
    if (d == null) return '—';
    const cls = d >= 15 ? 'prep-chip-vermelho' : d >= 7 ? 'prep-chip-amarelo' : '';
    return cls ? `<span class="prep-chip ${cls}">${d}d</span>` : d + 'd';
}

function renderizarPreparacao() {
    const alvo = $('preparacaoConteudo'); if (!alvo) return;
    const ops = obterOPsPreparacao(), planos = obterPlanosPreparacao(), hoje = hojePreparacao();
    const plano = planos[hoje] ? planos[hoje].ops : [], noPlano = new Set(plano.map(chaveOPPrep));
    const em = localStorage.getItem('porOPPreparacaoEm');
    const info = $('preparacaoInfo'); if (info) info.innerText = em ? `Planilha importada em ${new Date(em).toLocaleString('pt-BR')} · ${ops.length} OPs` : 'Nenhuma planilha importada ainda.';
    const selo = $('preparacaoDataPorOP'); if (selo) selo.innerHTML = ops.length ? htmlSeloDataDado('POR_OP', em, 0, true) : '';
    const infoT = $('preparacaoTemposInfo'); if (infoT) { const eT = (() => { try { return localStorage.getItem('temposPreparacaoEm'); } catch (e) { return null; } })(); infoT.innerText = Object.keys(temposPreparacaoCache).length ? (eT ? `Tempos importados em ${new Date(eT).toLocaleString('pt-BR')}` : 'Tempos importados') : 'Tempos: não importados' }
    if (!ops.length) { alvo.innerHTML = `<div style="padding:30px; text-align:center; color:var(--texto-secundario);">${podeEditarPrep() ? 'Importe a planilha POR_OP para ver as OPs da preparação.' : 'A planilha POR_OP da preparação ainda não foi importada.'}</div>`; return; }

    // Mês de destino (o mesmo da aba Prioridades / importação de Destino de Produção), ex.: "2026-11" → NOV/2026.
    const podeEd = podeEditarPrep();   // o papel "sequencia" só consulta
    const obsTodas = obterObsPreparacao(), tempos = obterTemposPreparacao(), temTempos = Object.keys(tempos).length > 0;
    const urgentes = obterUrgentesPreparacao(), localProdFila = obterLocalProducaoPorOP();
    const htmlLocalProd = o => { const v = o.localProd || localProdFila.get(o.op) || ''; return v ? `<span style="font-size:11px;">${escPrep(v)}</span>` : '<span style="color:var(--texto-secundario);">—</span>'; };
    // Dias de atraso da OP (tomou o lugar do Mês destino): calculado pela Análise de Pedidos (ver diasAtrasoDaOP na Sequência).
    const atrasoDe = o => diasAtrasoDaOP(o.op, o.ciclo);
    const htmlPlano = plano.length ? `<div class="secao" style="margin-bottom:12px;"><div class="secao-header" style="background:var(--cor-despacho);"><span><i class="fas fa-clipboard-check"></i> PLANO DE HOJE (${dataBRPrep(hoje)})</span><span>${plano.length} OP(s) · ${plano.reduce((t, o) => t + (o.qtd || 0), 0).toLocaleString('pt-BR')} peças</span></div>
        <div class="secao-corpo" style="padding:0;"><table class="tabela-dados"><tbody>${plano.map(o => `<tr><td><strong>${escPrep(o.op)}</strong></td><td>ciclo ${escPrep(o.ciclo)}</td><td>${escPrep(o.grupoRotulo)} · ${escPrep(o.janelaRotulo)}</td><td>${escPrep(o.descRef)}</td><td>final.: ${dataBRPrep(o.fin)}</td><td style="text-align:right;">${o.qtd}</td><td><button class="btn btn-perigo" style="padding:2px 8px;" onclick="tirarOPDoPlanoPreparacao('${escPrep(chaveOPPrep(o))}')" title="Tirar do plano"><i class="fas fa-xmark"></i></button></td></tr>`).join('')}</tbody></table></div></div>` : '';

    const marcadasPrep = new Set([...alvo.querySelectorAll('.check-prep:checked:not(:disabled)')].map(c => c.dataset.linha));   // não perde a marcação ao redesenhar
    const gSel = GRUPOS_PREPARACAO.find(g => g.chave === subabaPreparacao) || GRUPOS_PREPARACAO[0];
    const htmlSubabas = `<div class="subabas-programacao">${GRUPOS_PREPARACAO.map(g => { const q = ops.filter(o => g.janelas.some(j => normLocalPrep(j.local) === o.local)).length; return `<button class="subaba-btn${g === gSel ? ' ativo' : ''}" onclick="abrirSubabaPreparacao('${g.chave}')">${escPrep(g.rotulo)} (${q})</button>`; }).join('')}</div>`;
    const htmlGrupos = [gSel].map(g => {
        const pessoasGrupo = obterPessoasPreparacao()[g.chave] || 0, minPessoa = obterMinPessoaPreparacao();
        const janelas = g.janelas.map((j, ij) => {
            const cor = g.janelas.length > 1 ? CORES_JANELAS_PREPARACAO[ij % CORES_JANELAS_PREPARACAO.length] : 'var(--cor-primaria)';
            const lista = listaDaJanelaPrep(ops, normLocalPrep(j.local), passaFiltroTipoPrep), localJ = normLocalPrep(j.local), temOrdemManual = !!(obterOrdemPrep()[localJ] || []).length;
            const pecas = lista.reduce((t, o) => t + (o.qtd || 0), 0), minJanela = temTempos && j.tempo ? lista.reduce((t, o) => t + (o.qtd || 0) * tempoPecaPreparacao(o, j, tempos), 0) : 0;
            const dispDia = pessoasGrupo * minPessoa, diasJanela = dispDia && minJanela ? minJanela / dispDia : 0;
            const colTempo = temTempos && !!j.tempo, tp = o => tempoPecaPreparacao(o, j, tempos);
            // colunas que ficam todas vazias nesta janela não aparecem (Local prod. e Dias atraso dependem de outras importações)
            const colLocalProd = lista.some(o => o.localProd || localProdFila.get(o.op)), colAtraso = lista.some(o => atrasoDe(o) !== null);
            const linhas = lista.map((o, ilinha) => { const urg = urgentes.has(chaveOPPrep(o)); return `<tr data-prep-linha="${escPrep(chaveLinhaPrep(o))}" style="${noPlano.has(chaveOPPrep(o)) ? 'opacity:.55;' : ''}${urg ? 'background:rgba(193,68,78,.14);' : ''}">
                <td><input type="checkbox" class="check-prep" data-chave="${escPrep(chaveOPPrep(o))}" data-linha="${escPrep(chaveLinhaPrep(o))}" data-tempo="${colTempo && tp(o) ? (o.qtd || 0) * tp(o) : ''}" data-pecas="${o.qtd || 0}" ${noPlano.has(chaveOPPrep(o)) ? 'checked disabled' : (marcadasPrep.has(chaveLinhaPrep(o)) ? 'checked' : '')}></td>
                <td class="data-limite-costura-esconde-impressao" style="white-space:nowrap; padding:0 2px;"><span style="display:inline-flex; flex-direction:column; gap:1px; vertical-align:middle;"><button class="btn somente-admin tambem-usuario prep-seta" style="padding:0 4px; font-size:9px; line-height:1.4; background:var(--cor-historico); ${ilinha > 0 ? '' : 'opacity:.25;'}" ${ilinha > 0 ? '' : 'disabled'} onclick="moverOPPreparacao('${escPrep(chaveLinhaPrep(o))}', '${escPrep(localJ)}', -1)" title="Mover pra cima"><i class="fas fa-caret-up"></i></button><button class="btn somente-admin tambem-usuario prep-seta" style="padding:0 4px; font-size:9px; line-height:1.4; background:var(--cor-historico); ${ilinha < lista.length - 1 ? '' : 'opacity:.25;'}" ${ilinha < lista.length - 1 ? '' : 'disabled'} onclick="moverOPPreparacao('${escPrep(chaveLinhaPrep(o))}', '${escPrep(localJ)}', 1)" title="Mover pra baixo"><i class="fas fa-caret-down"></i></button></span></td>
                <td style="text-align:center;"><i class="fas fa-fire prep-urg${urg ? ' ativa' : ''}" style="cursor:${podeEd ? 'pointer' : 'default'}; color:${urg ? 'var(--cor-alerta)' : 'var(--borda-cor)'};" ${podeEd ? `onclick="alternarUrgentePreparacao('${escPrep(chaveOPPrep(o))}')"` : ''} title="${podeEd ? (urg ? 'Tirar urgência' : 'Marcar como urgente') : (urg ? 'Urgente' : '')}"></i></td>
                <td style="white-space:nowrap;"><strong>${escPrep(o.op)}</strong>${o.parte ? ' <span class="pill selo-parte" title="Esta linha é uma PARTE da OP (não a OP inteira)">PARTE</span>' : ''}<div style="font-size:10px; color:var(--texto-secundario);">ciclo ${escPrep(o.ciclo)}</div>${htmlOutrasMetades(o)}</td>
                <td><div class="prep-produto" title="${escPrep(o.descRef)} ${escPrep(o.ref)}">${escPrep(o.descRef)}</div><div style="font-size:10px; color:var(--texto-secundario);">${escPrep(o.ref)}${o.cor ? ' · ' + escPrep(o.cor) : ''}</div></td>
                ${colLocalProd ? `<td>${htmlLocalProd(o)}</td>` : ''}${colAtraso ? `<td style="text-align:right; white-space:nowrap;">${htmlDiasAtrasoOP(atrasoDe(o))}</td>` : ''}<td style="white-space:nowrap;">${htmlFinalPrep(o.fin, hoje)}</td><td style="text-align:right;">${htmlDiasPrep(o.dias)}</td><td class="prep-qtd" style="text-align:right; font-weight:bold;">${o.qtd}</td>${colTempo ? `<td style="text-align:right; white-space:nowrap;">${tp(o) ? tp(o).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—'}</td><td class="prep-qtd" style="text-align:right; white-space:nowrap; font-weight:bold;">${fmtMinPrep((o.qtd || 0) * tp(o))}</td>` : ''}<td class="prep-qtd prep-obs-cel"><input type="text" class="prep-obs" maxlength="500" ${podeEd ? '' : 'readonly'} data-op="${escPrep(chaveOPPrep(o))}" value="${escPrep(obsDaOPPrep(o, obsTodas))}" placeholder="${podeEd ? 'observação…' : ''}" title="${escPrep(obsDaOPPrep(o, obsTodas))}" onchange="salvarObsPreparacao('${escPrep(chaveOPPrep(o))}', this.value)"></td></tr>`; }).join('');
            return `<div id="prepJanela-${g.chave}-${ij}" class="prep-janela" style="border:1px solid ${cor}; border-left:6px solid ${cor}; border-radius:8px; overflow:hidden; min-width:0;">
                <div class="prep-janela-cab" style="padding:8px 12px; background:${cor}2E; border-bottom:2px solid ${cor}; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:13px;"><strong style="display:flex; align-items:center; gap:8px;"><span style="width:12px; height:12px; border-radius:50%; background:${cor}; display:inline-block;"></span>${escPrep(j.rotulo)}</strong><span style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">${temOrdemManual ? `<button class="btn somente-admin tambem-usuario data-limite-costura-esconde-impressao" style="padding:1px 8px; font-size:10px; margin:0; background:var(--bg-card); color:var(--texto-cor); border:1px solid var(--borda-cor);" onclick="voltarOrdemAutomaticaPrep('${escPrep(localJ)}')" title="Você mexeu na ordem desta janela. Clique para voltar à ordem automática."><i class="fas fa-rotate-left"></i> ORDEM AUTOMÁTICA</button>` : ''}<span style="background:${cor}; color:white; padding:2px 10px; border-radius:12px; font-size:11px; font-weight:bold;">${lista.length} OP(s)${lista.some(o => o.parte) ? ` (${lista.filter(o => o.parte).length} parte${lista.filter(o => o.parte).length > 1 ? 's' : ''})` : ''} · ${pecas.toLocaleString('pt-BR')} peças${minJanela ? ' · ⏱ ' + fmtMinPrep(minJanela) : ''}${diasJanela ? ' · 📅 ' + fmtDiasPrep(diasJanela) : ''}${lista.filter(o => urgentes.has(chaveOPPrep(o))).length ? ' · 🔥 ' + lista.filter(o => urgentes.has(chaveOPPrep(o))).length : ''}</span><button class="btn imprimir-esconder-sempre" style="padding:3px 10px; font-size:11px; background:var(--cor-historico); color:white;" onclick="imprimirJanelaPreparacao('prepJanela-${g.chave}-${ij}')" title="Imprime só esta janela (só as OPs marcadas)"><i class="fas fa-print"></i> IMPRIMIR</button></span></div>
                ${lista.length ? `<div class="prep-rolagem" style="max-height:460px; overflow:auto;"><table class="tabela-dados"><thead><tr><th></th><th class="data-limite-costura-esconde-impressao" title="Mudar a ordem"></th><th title="Urgente"><i class="fas fa-fire"></i></th><th>OP</th><th>Produto</th>${colLocalProd ? '<th title="Local de produção (Local Obs. da POR_OP, ou da Fila de Corte)">Local prod.</th>' : ''}${colAtraso ? '<th style="text-align:right;" title="Dias de atraso: hoje − data do pedido mais antigo que a OP atende (Análise de Pedidos). Negativo = ainda no prazo">Dias atraso</th>' : ''}<th>Final.</th><th>No local</th><th class="prep-qtd" style="text-align:right;">Qtd</th>${colTempo ? `<th style="text-align:right;" title="Minutos por peça (${escPrep(j.tempo)})">Min/peça</th><th class="prep-qtd" style="text-align:right;" title="Qtd × minutos por peça">Tempo</th>` : ''}<th class="prep-qtd" style="min-width:220px;">Observação</th></tr></thead><tbody>${linhas}</tbody></table></div>` : '<div style="padding:14px; text-align:center; color:var(--texto-secundario); font-size:12px;">Nenhuma OP neste local.</div>'}</div>`;
        }).join('');
        const todas = ops.filter(o => g.janelas.some(j => normLocalPrep(j.local) === o.local) && passaFiltroTipoPrep(o));
        const minGrupo = temTempos ? g.janelas.reduce((tt, j) => tt + (j.tempo ? ops.filter(o => o.local === normLocalPrep(j.local) && passaFiltroTipoPrep(o)).reduce((s, o) => s + (o.qtd || 0) * tempoPecaPreparacao(o, j, tempos), 0) : 0), 0) : 0;
        const dispDiaG = pessoasGrupo * minPessoa;
        const atrasadasG = todas.filter(o => o.fin && o.fin < hoje).length, urgG = todas.filter(o => urgentes.has(chaveOPPrep(o))).length;
        const cartao = (rot, val, det, cor) => `<div class="prep-cartao" style="border-top-color:${cor};"><div class="prep-cartao-rot">${rot}</div><div class="prep-cartao-num">${val}</div>${det ? `<div class="prep-cartao-det">${det}</div>` : ''}</div>`;
        const barraPessoas = `<div class="prep-resumo imprimir-esconder-sempre">
            ${cartao('OPs na fila', todas.length.toLocaleString('pt-BR'), `${todas.reduce((t, o) => t + (o.qtd || 0), 0).toLocaleString('pt-BR')} peças`, 'var(--cor-primaria)')}
            ${cartao('Finalização vencida', atrasadasG.toLocaleString('pt-BR'), urgG ? `🔥 ${urgG} urgente(s)` : 'nenhuma urgente', atrasadasG ? 'var(--cor-alerta)' : 'var(--cor-despacho)')}
            ${cartao('Fila do grupo', minGrupo ? fmtMinPrep(minGrupo) : '—', temTempos ? 'peças × tempo por peça' : 'importe os TEMPOS', '#6B4E8C')}
            ${cartao('Zera em', pessoasGrupo && minGrupo ? fmtDiasPrep(minGrupo / dispDiaG) : '—', pessoasGrupo ? `disponível ${fmtMinPrep(dispDiaG)}/dia` : 'informe as pessoas', 'var(--cor-sugestao)')}
            <div class="prep-capacidade">
                <label><i class="fas fa-people-group"></i> Pessoas no grupo <input type="number" min="0" step="0.5" value="${pessoasGrupo || ''}" placeholder="0" onchange="definirPessoasPreparacao('${g.chave}', this.value)"></label>
                <label title="Minutos de trabalho por pessoa por dia (padrão 528 = 8h48, o mesmo da Eficiência da Costura)"><i class="fas fa-clock"></i> min/pessoa/dia <input type="number" min="1" value="${minPessoa}" onchange="definirMinPessoaPreparacao(this.value)"></label>
                ${pessoasGrupo && temTempos && g.janelas.length > 1 ? '<small>Em cada janela: dias do grupo inteiro só nela.</small>' : ''}
            </div>
            <div id="prepCapacidadeSelecao" class="seq-capacidade prep-capacidade-barra" data-disp="${dispDiaG}" title="Soma o Tempo (qtd × min/peça) das OPs marcadas nas janelas deste grupo e compara com o disponível por dia (pessoas × min/pessoa/dia)"></div></div>`;
        return `<div class="secao" style="margin-bottom:12px;"><div class="secao-header" style="background:var(--cor-primaria);"><span><i class="fas fa-layer-group"></i> ${escPrep(g.rotulo)}</span><span>${todas.length} OP(s) · ${todas.reduce((t, o) => t + (o.qtd || 0), 0).toLocaleString('pt-BR')} peças</span></div>
            <div class="secao-corpo" style="display:grid; grid-template-columns:1fr; gap:14px; align-items:start;">${barraPessoas}${janelas}</div></div>`;
    }).join('');
    const nPartes = ops.filter(o => o.parte).length;
    const htmlFiltroTipo = nPartes ? `<div class="subabas-programacao" style="margin-bottom:10px;"><span style="font-size:12px; font-weight:bold; margin-right:8px;">Mostrar:</span>${[['todas', 'Todas'], ['inteiras', 'Só OPs inteiras (' + (ops.length - nPartes) + ')'], ['partes', 'Só partes (' + nPartes + ')']].map(([v, r]) => `<button class="subaba-btn${filtroTipoPreparacao === v ? ' ativo' : ''}" onclick="definirFiltroTipoPreparacao('${v}')">${r}</button>`).join('')}</div>` : '';
    // Redesenhar não pode jogar a pessoa pro topo: guarda a rolagem da página e de cada janela e devolve depois.
    const rolagemJanelas = {}; alvo.querySelectorAll('[id^="prepJanela-"]').forEach(j => { const r = j.querySelector('.prep-rolagem'); if (r) rolagemJanelas[j.id] = r.scrollTop; });
    const scrollPagina = window.scrollY, tinhaConteudo = alvo.childElementCount > 0;
    alvo.innerHTML = htmlSubabas + htmlFiltroTipo + htmlPlano + htmlGrupos;
    atualizarBarraCapacidadePrep();
    if (tinhaConteudo) {
        Object.entries(rolagemJanelas).forEach(([id, topo]) => { const j = document.getElementById(id), r = j && j.querySelector('.prep-rolagem'); if (r) r.scrollTop = topo; });
        window.scrollTo(window.scrollX, scrollPagina);
    }
}

function salvarMarcadasNoPlanoPreparacao() {
    if (!exigirAdminOuUsuario('salvar o plano da preparação')) return;
    const marcadas = new Set(Array.from(document.querySelectorAll('.check-prep:checked:not(:disabled)')).map(c => c.dataset.chave));
    if (!marcadas.size) return showToast('Marque as OPs que quer salvar no plano.', true);
    const planos = obterPlanosPreparacao(), hoje = hojePreparacao(), plano = planos[hoje] || { ops: [] };
    const jaTem = new Set(plano.ops.map(chaveOPPrep));
    obterOPsPreparacao().forEach(o => {
        if (!marcadas.has(chaveOPPrep(o)) || jaTem.has(chaveOPPrep(o))) return;
        const g = GRUPOS_PREPARACAO.find(x => x.janelas.some(j => normLocalPrep(j.local) === o.local)), j = g.janelas.find(x => normLocalPrep(x.local) === o.local);
        plano.ops.push({ op: o.op, ciclo: o.ciclo, qtd: o.qtd, fin: o.fin, descRef: o.descRef, local: o.local, grupo: g.chave, grupoRotulo: g.rotulo, janelaRotulo: j.rotulo });
    });
    planos[hoje] = plano; salvarPlanosPreparacao(planos);
    renderizarPreparacao(); showToast(`<i class="fas fa-check"></i> ${marcadas.size} OP(s) salvas no plano de hoje.`);
}
function tirarOPDoPlanoPreparacao(chave) {
    if (!exigirAdminOuUsuario('alterar o plano da preparação')) return;
    const planos = obterPlanosPreparacao(), hoje = hojePreparacao();
    if (planos[hoje]) { planos[hoje].ops = planos[hoje].ops.filter(o => chaveOPPrep(o) !== chave); if (!planos[hoje].ops.length) delete planos[hoje]; }
    salvarPlanosPreparacao(planos); renderizarPreparacao();
}

// Imprime só UMA janela: esconde as OPs não marcadas (se alguma estiver marcada), o botão e a coluna dos checkboxes, e usa o
// mesmo mecanismo de impressão das outras abas (imprimirSecao → área de impressão isolada).
function imprimirJanelaPreparacao(idJanela) {
    const el = document.getElementById(idJanela); if (!el) return;
    const checks = [...el.querySelectorAll('.check-prep')], tem = checks.some(c => c.checked);
    checks.forEach(c => { const tr = c.closest('tr'); if (tr && tem && !c.checked) tr.classList.add('imprimir-esconder'); });
    el.querySelectorAll('button').forEach(b => b.classList.add('imprimir-esconder'));
    el.querySelectorAll('tr').forEach(tr => { const c = tr.firstElementChild; if (c) c.classList.add('imprimir-esconder'); });   // coluna dos checkboxes
    el.querySelectorAll('.prep-urg:not(.ativa)').forEach(i => i.classList.add('imprimir-esconder'));
    el.querySelectorAll('.prep-rolagem').forEach(d => d.classList.add('prep-sem-limite'));
    imprimirSecao(idJanela);
}
window.addEventListener('afterprint', () => { document.querySelectorAll('.prep-sem-limite').forEach(d => d.classList.remove('prep-sem-limite')); });

// ---- Barra de CAPACIDADE do dia (no quadro de resumo do grupo): ao marcar OPs nas janelas, soma o Tempo delas
// (qtd × min/peça) e compara com o disponível por dia do grupo (pessoas × min/pessoa/dia). Mesma barra da Sequência.
function calcularCapacidadeSelecaoPrep() {
    const el = $('prepCapacidadeSelecao'), disp = el ? parseFloat(el.dataset.disp) || 0 : 0;
    const marcadas = [...document.querySelectorAll('#preparacaoConteudo .check-prep:checked:not(:disabled)')];
    let min = 0, semTempo = 0, pecas = 0;
    marcadas.forEach(cb => { const t = parseFloat(cb.dataset.tempo); if (isFinite(t) && t > 0) min += t; else semTempo++; pecas += parseFloat(cb.dataset.pecas) || 0; });
    return { disp, marcadas: marcadas.length, min, semTempo, pecas };
}
function atualizarBarraCapacidadePrep() {
    const el = $('prepCapacidadeSelecao'); if (!el) return;
    const r = calcularCapacidadeSelecaoPrep();
    if (!r.marcadas) { el.dataset.nivel = ''; el.innerHTML = `<span class="seq-capacidade-dica"><i class="fas fa-gauge-high"></i> ${r.disp ? `Marque OPs nas janelas para ver se cabem no dia (${fmtMinPrep(r.disp)} disponíveis)` : 'Informe as pessoas do grupo para ver a capacidade do dia'}</span>`; return; }
    const fmt = v => Math.round(v).toLocaleString('pt-BR');
    const pct = r.disp > 0 ? r.min / r.disp * 100 : Infinity;
    const nivel = !r.disp || pct > 100 ? 'estourou' : (pct >= 80 ? 'cheio' : 'ok');
    const larg = r.disp > 0 ? Math.min(100, r.min / Math.max(r.disp, r.min) * 100) : 100;
    const marcaCap = r.min > r.disp && r.disp > 0 ? r.disp / r.min * 100 : 100;
    const sobra = r.disp - r.min;
    el.dataset.nivel = nivel;
    el.innerHTML = `<div class="seq-capacidade-topo"><span><strong>${fmtMinPrep(r.min) === '—' ? '0min' : fmtMinPrep(r.min)}</strong> de ${r.disp ? fmtMinPrep(r.disp) : '— (informe as pessoas)'} <strong>(${isFinite(pct) ? fmt(pct) : '—'}%)</strong></span>
            <span class="seq-capacidade-status">${!r.disp ? '' : nivel === 'estourou' ? `<i class="fas fa-triangle-exclamation"></i> PASSOU ${fmtMinPrep(-sobra)}` : `sobram ${fmtMinPrep(sobra) === '—' ? '0min' : fmtMinPrep(sobra)}`}</span></div>
        <div class="seq-capacidade-trilho"><div class="seq-capacidade-sel" style="width:${larg}%;"></div><div class="seq-capacidade-marca" style="left:${marcaCap}%;"></div></div>
        <div class="seq-capacidade-rodape">${r.marcadas} marcada(s) · ${fmt(r.pecas)} peças · ${fmt(r.min)} min${r.semTempo ? ` · <span title="OPs sem tempo por peça (importe os TEMPOS): não somam minutos">${r.semTempo} sem tempo</span>` : ''}</div>`;
}
