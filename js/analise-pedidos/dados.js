// =========================================================================
// 📦 ANÁLISE DE PEDIDOS — IMPORTAÇÃO E ARMAZENAMENTO
// Lê as duas bases (BASE PEDIDOS = relatório de pedidos com "Falta Estoque"; BASE OCUPAÇÃO = OPs por local
// com "Qt OP Local"). Aceita:
//   • a própria PLANILHA_ANALISE_PEDIDOS.xlsx (pega as abas "BASE PEDIDOS" e "BASE OCUPAÇÃO" de uma vez);
//   • os relatórios separados (.xlsx/.xls/.csv) — reconhece qual é qual pelo cabeçalho.
// As colunas são achadas pelo NOME do cabeçalho (sem acento/maiúscula), não pela posição.
// Guardado no IndexedDB do navegador (as bases têm dezenas de milhares de linhas — não cabem no localStorage).
// A configuração (campos amarelos da planilha) fica no localStorage 'configAnalisePedidos'.
// =========================================================================
const normCabAP = s => String(s === undefined || s === null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/\./g, ' ').replace(/\s+/g, ' ').trim();

const COLUNAS_PEDIDOS_AP = {
    pedido: ['PEDIDO'], empresa: ['EMP', 'EMPRESA'], nome: ['NOME'], coligador: ['COLIGADOR'], situacao: ['SITUACAO'], prior: ['PRIOR'], chegada: ['CHEGADA'], inclusao: ['INCLUSAO'],
    prevFat: ['PREV FAT'], necFat: ['NECESSIDADE FAT'], ref: ['REFERENCIA'], desc: ['DESCRICAO'], produto: ['PRODUTO'], cor: ['COR'], tam: ['TAM'],
    rsPendente: ['R$ PENDENTE'], pendente: ['PENDENTE'], fechaFisico: ['FECHA FISICO'], faltaEstoque: ['FALTA ESTOQUE'], restricao: ['RESTRICAO DE FATURAMENTO', 'RESTRICAO FATURAMENTO']
};
const OBRIGATORIAS_PEDIDOS_AP = ['pedido', 'situacao', 'ref', 'tam', 'pendente', 'faltaEstoque'];
const COLUNAS_OCUPACAO_AP = {
    empresa: ['EMPRESA', 'EMP'], ciclo: ['CICLO'], op: ['OP'], situacao: ['SITUACAO'], ref: ['REFERENCIA'], descRef: ['DESCRICAO REFERENCIA'],
    produto: ['PRODUTO'], cor: ['COR'], tam: ['TAM'], qtd: ['QT OP LOCAL'], entrada: ['ENTRADA'], local: ['DESCRICAO LOCAL'], diasLocal: ['DIAS LOCAL']
};
const OBRIGATORIAS_OCUPACAO_AP = ['ciclo', 'op', 'ref', 'tam', 'qtd', 'local'];
const CAMPOS_TEXTO_AP = ['pedido', 'nome', 'coligador', 'situacao', 'ref', 'desc', 'produto', 'cor', 'tam', 'restricao', 'empresa', 'ciclo', 'op', 'descRef', 'local'];
const CAMPOS_DATA_AP = ['chegada', 'prevFat', 'entrada', 'inclusao'];
// SALDO FÍSICO (relatório POR_REFERENCIA_PRODUTO, com "in_matprima é F ou T" pra trazer as peças de revenda) — por SKU
const COLUNAS_SALDO_AP = { produto: ['PRODUTO'], ref: ['REFERENCIA'], desc: ['DESCRICAO'], estoque: ['ESTOQUE FISICO'], vendas: ['QT VENDAS'], media: ['MEDIA VENDAS'], minimo: ['ESTOQUE MINIMO'] };
const OBRIGATORIAS_SALDO_AP = ['produto', 'estoque'];
// SALDO POR REFERÊNCIA (relatório SALDO_ESTOQUE_POR_REFERENCIA: uma linha por referência, com mínimo e média) — base da visão ABASTECIMENTO por referência
const COLUNAS_SALDOREF_AP = { ref: ['REFERENCIA'], desc: ['DESCRICAO'], vendas: ['QT VENDAS'], estoque: ['ESTOQUE FISICO'], media: ['MEDIA VENDAS'], minimo: ['ESTOQUE MINIMO'] };
const OBRIGATORIAS_SALDOREF_AP = ['ref', 'estoque', 'media'];
// ESTADOS (relatório PEDIDOS DE VENDA A FATURAR: uma linha por pedido, com a coluna Estado) — só pedido → estado
const COLUNAS_ESTADOS_AP = { pedido: ['PEDIDO'], estado: ['ESTADO'] };
const NOMES_CAMPOS_AP = { produto: 'Produto', estoque: 'Estoque Físico', pedido: 'Pedido', situacao: 'Situação', ref: 'Referência', tam: 'Tam', pendente: 'Pendente', faltaEstoque: 'Falta Estoque', ciclo: 'Ciclo', op: 'OP', qtd: 'Qt OP Local', local: 'Descrição Local' };

// Acha a linha de cabeçalho (nas 15 primeiras) e o índice de cada campo. null se não for essa base.
function mapearColunasAP(linhas, mapa, obrigatorias) {
    for (let r = 0; r < Math.min(linhas.length, 15); r++) {
        const cab = (linhas[r] || []).map(normCabAP);
        const idx = {};
        for (const [campo, nomes] of Object.entries(mapa)) { const i = cab.findIndex(c => nomes.includes(c)); if (i >= 0) idx[campo] = i; }
        const faltando = obrigatorias.filter(c => idx[c] === undefined);
        if (faltando.length <= 1 && Object.keys(idx).length >= obrigatorias.length) return { linhaCab: r, idx, faltando };
    }
    return null;
}
function converterLinhasAP(linhas, mapeamento) {
    const out = [];
    for (let r = mapeamento.linhaCab + 1; r < linhas.length; r++) {
        const l = linhas[r]; if (!l) continue;
        const o = {};
        for (const [campo, i] of Object.entries(mapeamento.idx)) {
            let v = l[i]; if (v === undefined || v === '') v = null;
            if (v !== null && CAMPOS_TEXTO_AP.includes(campo)) v = String(v).trim();
            if (v !== null && CAMPOS_DATA_AP.includes(campo) && typeof v === 'string') v = serialDeTextoAP(v);
            if (v instanceof Date) v = MotorAnalisePedidos.serialDeData(v);
            o[campo] = v;
        }
        out.push(o);
    }
    return out;
}
function serialDeTextoAP(s) {
    const m = String(s).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) { const n = MotorAnalisePedidos.num(s); return n || null; }
    return Math.round((Date.UTC(+m[3], +m[2] - 1, +m[1]) - Date.UTC(1899, 11, 30)) / 86400000);
}

// Lê um arquivo e devolve { pedidos?, ocupacao?, saldo? } com o que achou nele.
async function lerArquivoAnalisePedidosAP(arquivo) {
    const buf = await arquivo.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: false, cellFormula: false, cellHTML: false, cellStyles: false, raw: /\.csv$/i.test(arquivo.name) ? true : undefined });   // CSV: lê tudo como texto (senão 26/11 vira data americana)
    const achado = {};
    const ler = ws => XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
    const nomes = wb.SheetNames;
    const porNome = n => nomes.find(x => normCabAP(x) === n);
    const ordem = [porNome('BASE PEDIDOS'), porNome('BASE OCUPACAO'), ...nomes].filter((x, i, a) => x && a.indexOf(x) === i);
    for (const nome of ordem) {
        if (achado.pedidos && achado.ocupacao && achado.saldo && achado.saldoRef && achado.estados) break;
        const ws = wb.Sheets[nome]; if (!ws || !ws['!ref']) continue;
        const linhas = ler(ws);
        if (!achado.pedidos) {
            const m = mapearColunasAP(linhas, COLUNAS_PEDIDOS_AP, OBRIGATORIAS_PEDIDOS_AP);
            if (m && !m.faltando.length) { achado.pedidos = converterLinhasAP(linhas, m).filter(l => l.pedido); achado.abaPedidos = nome; continue; }
            if (m && m.faltando.length && /PEDIDO/.test(normCabAP(nome))) achado.erroPedidos = m.faltando;
        }
        if (!achado.ocupacao) {
            const m = mapearColunasAP(linhas, COLUNAS_OCUPACAO_AP, OBRIGATORIAS_OCUPACAO_AP);
            if (m && !m.faltando.length) { achado.ocupacao = converterLinhasAP(linhas, m).filter(l => l.ref || l.ciclo || l.op); achado.abaOcupacao = nome; continue; }
            if (m && m.faltando.length) achado.erroOcupacao = m.faltando;
        }
        if (!achado.saldo) {
            const m = mapearColunasAP(linhas, COLUNAS_SALDO_AP, OBRIGATORIAS_SALDO_AP);
            if (m && !m.faltando.length && m.idx.produto !== undefined && m.idx.estoque !== undefined) {
                achado.saldo = converterLinhasAP(linhas, m).filter(l => l.produto && normCabAP(l.ref) !== 'TOTAL' && !/^FILTROS/i.test(String(l.ref || '')));
                achado.saldo.forEach(l => { l.estoque = MotorAnalisePedidos.num(l.estoque); if (l.minimo !== undefined) l.minimo = MotorAnalisePedidos.num(l.minimo); if (l.media !== undefined) l.media = MotorAnalisePedidos.num(l.media); if (l.vendas !== undefined) l.vendas = MotorAnalisePedidos.num(l.vendas); if (l.desc) l.desc = String(l.desc).slice(0, 60); });   // mínimo/média alimentam a visão ABASTECIMENTO
                achado.abaSaldo = nome;
                continue;
            }
        }
        if (!achado.saldoRef && !achado.saldo) {
            const m = mapearColunasAP(linhas, COLUNAS_SALDOREF_AP, OBRIGATORIAS_SALDOREF_AP);
            if (m && !m.faltando.length) {
                achado.saldoRef = converterLinhasAP(linhas, m).filter(l => l.ref && normCabAP(l.ref) !== 'TOTAL' && !/^FILTROS/i.test(String(l.ref)));
                achado.saldoRef.forEach(l => { l.ref = String(l.ref).trim(); l.estoque = MotorAnalisePedidos.num(l.estoque); l.media = MotorAnalisePedidos.num(l.media); l.minimo = MotorAnalisePedidos.num(l.minimo); if (l.desc) l.desc = String(l.desc).slice(0, 60); delete l.vendas; });
                achado.abaSaldoRef = nome;
            }
        }
        if (!achado.estados) {   // uma linha por pedido, com Pedido e Estado (e sem Referência: não confunde com a BASE PEDIDOS)
            const m = mapearColunasAP(linhas, COLUNAS_ESTADOS_AP, ['pedido', 'estado']);
            if (m && m.idx.pedido !== undefined && m.idx.estado !== undefined && !mapearColunasAP(linhas, { ref: ['REFERENCIA'] }, ['ref'])) {
                const vistos = new Set();
                achado.estados = converterLinhasAP(linhas, m).filter(l => l.pedido && !vistos.has(String(l.pedido).trim()) && vistos.add(String(l.pedido).trim()))
                    .map(l => ({ pedido: String(l.pedido).trim(), estado: String(l.estado || '').trim().toUpperCase() }));
                achado.abaEstados = nome;
            }
        }
    }
    return achado;
}

// ---------- IndexedDB ----------
function abrirIDBAnalisePedidos() {
    return new Promise((ok, erro) => {
        const r = indexedDB.open('corte-pro-analise-pedidos', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    });
}
async function salvarBaseAnalisePedidos(chave, valor) {
    const db = await abrirIDBAnalisePedidos();
    return new Promise((ok, erro) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(valor, chave); tx.oncomplete = () => ok(); tx.onerror = () => erro(tx.error); });
}
async function lerBaseAnalisePedidos(chave) {
    try {
        const db = await abrirIDBAnalisePedidos();
        return await new Promise((ok, erro) => { const r = db.transaction('kv').objectStore('kv').get(chave); r.onsuccess = () => ok(r.result || null); r.onerror = () => erro(r.error); });
    } catch (e) { registrarLogDebug('error', ['Análise de pedidos: não consegui ler o banco do navegador: ' + e.message]); return null; }
}

// ---------- configuração ----------
function obterConfigAnalisePedidos(salvoEntrada) {
    const salvo = salvoEntrada || lerJSONLocal('configAnalisePedidos', {});
    const p = MotorAnalisePedidos.CONFIG_PADRAO;
    return {
        ...p, ...salvo,
        naoAlocaveisCicloLocal: { ...p.naoAlocaveisCicloLocal, ...(salvo.naoAlocaveisCicloLocal || {}) },
        naoAlocaveisEmpresaCiclo: { ...p.naoAlocaveisEmpresaCiclo, ...(salvo.naoAlocaveisEmpresaCiclo || {}) },
        locaisPrioritarios: { ...p.locaisPrioritarios, ...(salvo.locaisPrioritarios || {}) },
        remessa: { ...p.remessa, ...(salvo.remessa || {}) },
        abastecimento: { ...p.abastecimento, ...(salvo.abastecimento || {}) }
    };
}
function salvarConfigAnalisePedidos(cfg) { localStorage.setItem('configAnalisePedidos', JSON.stringify(cfg)); }

// ---------- ☁️ NUVEM (tabela analise_pedidos, linha 'atual') ----------
// Só o ADMIN publica (as duas bases compactadas + a configuração). Quem tem a liberação individual
// (papeis_usuario.ve_analise_pedidos — hoje Luis e Raquel) só lê; a regra está no banco (RLS), não só na tela.
// As bases vão em formato enxuto (lista de campos + linhas) e compactadas com gzip: ~0,5 MB no total.
const CAMPOS_NUVEM_ESTADOS_AP = ['pedido', 'estado'];
const CAMPOS_NUVEM_PEDIDOS_AP = Object.keys(COLUNAS_PEDIDOS_AP), CAMPOS_NUVEM_OCUPACAO_AP = Object.keys(COLUNAS_OCUPACAO_AP), CAMPOS_NUVEM_SALDO_AP = ['produto', 'ref', 'desc', 'estoque', 'media', 'minimo'], CAMPOS_NUVEM_SALDOREF_AP = ['ref', 'desc', 'estoque', 'media', 'minimo'];
async function compactarBaseAP(linhas, campos) {
    return comprimirTextoBackup(JSON.stringify({ campos, linhas: linhas.map(l => campos.map(c => l[c] === undefined ? null : l[c])) }));
}
async function descompactarBaseAP(texto) {
    const { campos, linhas } = JSON.parse(await descomprimirTextoBackup(texto));
    return linhas.map(v => { const o = {}; campos.forEach((c, i) => { if (v[i] !== null) o[c] = v[i]; }); return o; });
}
// oQue: 'tudo' (bases + config) ou 'config'
async function publicarAnalisePedidosNuvem(oQue, meta, pedidos, ocupacao, config, saldo, saldoRef, estados) {
    if (!supabaseClient || !sessaoAdminAtual || papelUsuarioAtual !== 'admin') return { ok: false, motivo: 'só o admin publica' };
    try {
        const agora = new Date().toISOString(), por = String((sessaoAdminAtual.user && sessaoAdminAtual.user.email) || '').split('@')[0];
        const linha = { id: 'atual', config, publicado_em: agora, publicado_por: por, meta: { ...meta, publicadoEm: agora } };
        if (oQue === 'tudo') {
            linha.pedidos = await compactarBaseAP(pedidos, CAMPOS_NUVEM_PEDIDOS_AP); linha.ocupacao = await compactarBaseAP(ocupacao, CAMPOS_NUVEM_OCUPACAO_AP);
            linha.saldo = saldo && saldo.length ? await compactarBaseAP(saldo, CAMPOS_NUVEM_SALDO_AP) : null;
            linha.saldo_ref = saldoRef && saldoRef.length ? await compactarBaseAP(saldoRef, CAMPOS_NUVEM_SALDOREF_AP) : null;
            linha.estados = estados && estados.length ? await compactarBaseAP(estados, CAMPOS_NUVEM_ESTADOS_AP) : null;
        }
        let { error } = oQue === 'tudo'
            ? await supabaseClient.from('analise_pedidos').upsert(linha)
            : await supabaseClient.from('analise_pedidos').update({ config, publicado_em: agora, publicado_por: por, meta: linha.meta }).eq('id', 'atual');
        if (error && oQue === 'tudo' && /estados/i.test(error.message || '')) { delete linha.estados; ({ error } = await supabaseClient.from('analise_pedidos').upsert(linha)); }   // banco sem a coluna ainda
        if (error) throw error;
        return { ok: true, publicadoEm: agora, meta: linha.meta };
    } catch (e) {
        registrarLogDebug('error', ['Falha ao publicar a análise de pedidos na nuvem: ' + e.message]);
        return { ok: false, motivo: e.message };
    }
}
// Baixa da nuvem se lá estiver mais novo que a cópia deste navegador. Só baixa as bases (a parte pesada) se elas
// mudaram (meta.basesEm diferente) — se só a configuração mudou, aproveita as bases que já estão aqui.
// local: { publicadoEm, basesEm, temBases }. Devolve { atualizou, pedidos?, ocupacao?, config, meta } ou null se falhou.
async function carregarAnalisePedidosDaNuvem(local) {
    if (!supabaseClient || !sessaoAdminAtual) return null;
    try {
        const { data: cab, error: e1 } = await supabaseClient.from('analise_pedidos').select('publicado_em, publicado_por, meta, config').eq('id', 'atual').maybeSingle();
        if (e1) throw e1;
        if (!cab) return { atualizou: false, vazio: true };
        const meta = { ...(cab.meta || {}), publicadoEm: cab.publicado_em, publicadoPor: cab.publicado_por };
        if (local.publicadoEm && new Date(local.publicadoEm) >= new Date(cab.publicado_em)) return { atualizou: false, config: cab.config, meta };
        if (local.temBases && meta.basesEm && local.basesEm === meta.basesEm) return { atualizou: true, config: cab.config, meta };
        const { data, error } = await supabaseClient.from('analise_pedidos').select('*').eq('id', 'atual').single();
        if (error) throw error;
        if (!data.pedidos || !data.ocupacao) return { atualizou: false, config: cab.config, meta };
        const pedidos = await descompactarBaseAP(data.pedidos), ocupacao = await descompactarBaseAP(data.ocupacao);
        const saldo = data.saldo ? await descompactarBaseAP(data.saldo) : null;
        const saldoRef = data.saldo_ref ? await descompactarBaseAP(data.saldo_ref) : null;
        const estados = data.estados ? await descompactarBaseAP(data.estados) : null;
        await salvarBaseAnalisePedidos('pedidos', pedidos); await salvarBaseAnalisePedidos('ocupacao', ocupacao); await salvarBaseAnalisePedidos('saldo', saldo); await salvarBaseAnalisePedidos('saldoRef', saldoRef); await salvarBaseAnalisePedidos('estados', estados);
        return { atualizou: true, pedidos, ocupacao, saldo, saldoRef, estados, config: cab.config, meta };
    } catch (e) {
        registrarLogDebug('error', ['Falha ao carregar a análise de pedidos da nuvem: ' + e.message]);
        return null;
    }
}
