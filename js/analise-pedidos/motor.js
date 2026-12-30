// =========================================================================
// 📦 ANÁLISE DE PEDIDOS — MOTOR DE CÁLCULO (sem tela, sem DOM)
// Transposição da planilha "PLANILHA_ANALISE_PEDIDOS.xlsx" (abas CALC, ALOCAÇÃO OPs, PAINEL ATRASOS,
// FALTAS SEM OP, OPs A PROGRAMAR e CONSULTA PEDIDO). Mesmas regras, mesma ordem, mesmos números.
//
// Ideia: cada linha de pedido com FALTA DE ESTOQUE é uma "demanda"; cada linha da BASE OCUPAÇÃO (OP × ref ×
// cor × tam × local) é uma "oferta". As duas se casam pela CHAVE Referência|Cor|Tam (a cor vira "*" quando a
// opção "considerar cor" está desligada). Dentro de cada chave:
//   • demandas em fila pela data (Necessidade Fat., ou Prev. Fat.) — o pedido mais atrasado pega primeiro;
//   • ofertas gastas na ordem: etapa mais avançada → locais prioritários → ciclos preferenciais →
//     Em Andamento / Ag. Liberação → entrada mais antiga → OP.
// A alocação é feita por FAIXAS ACUMULADAS (igual às colunas "acum." e "anterior" da planilha): a demanda
// i ocupa o intervalo (L, K] da chave e a oferta j ocupa (AB, AA]; o que se sobrepõe é o que a OP j dá
// ao pedido i. Assim nenhuma peça é contada duas vezes.
//
// DOIS MODOS (a tela escolhe):
//   • ERP (planilha original): a falta de cada linha é a "Falta Estoque" que o ERP calculou — o ERP reserva o estoque
//     pela Chegada → Prior → Inclusão. Exatamente a lógica da planilha (validada linha a linha contra o Excel).
//   • SIMULAÇÃO (simularEstoque + calcular): ignora o Fecha Físico/Falta Estoque do ERP e redistribui o SALDO FÍSICO
//     (relatório POR_REFERENCIA_PRODUTO, por SKU, todas as empresas somadas — dá pra transferir entre elas) entre TODOS
//     os pedidos pendentes pela Necessidade Fat. (ou Prev. Fat.); o que continuar faltando vai pras OPs na mesma fila.
//
// Datas: número de série do Excel (dias desde 30/12/1899), pra conta de dias ficar igual à planilha.
// Funciona no navegador (variável global MotorAnalisePedidos) e no Node (module.exports) — os testes
// comparam este motor com os resultados que o próprio Excel calculou.
// =========================================================================
const MotorAnalisePedidos = (() => {

    // ---------- utilidades que imitam o Excel ----------
    const txt = v => (v === undefined || v === null) ? '' : String(v);                 // valor & ""
    const up = v => txt(v).toUpperCase();                                              // Excel compara texto sem diferenciar maiúscula
    const eqi = (a, b) => up(a) === up(b);
    const num = v => {                                                                  // IFERROR(--v, 0)
        if (typeof v === 'number') return isFinite(v) ? v : 0;
        if (v === undefined || v === null || v === '' || typeof v === 'boolean') return 0;
        const s = String(v).trim().replace(/\s/g, '');
        if (s === '') return 0;
        const n = Number(/,\d{1,2}$/.test(s) && !/\.\d{3},/.test(s) ? s.replace(',', '.') : s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
        return isFinite(n) ? n : 0;
    };
    const somaNum = v => (typeof v === 'number' && isFinite(v)) ? v : 0;               // SUMIFS só soma o que é número
    // Comparação de ordenação do Excel: número < texto; texto sem diferenciar maiúscula
    function cmpExcel(a, b) {
        const na = typeof a === 'number', nb = typeof b === 'number';
        if (a === undefined || a === null || a === '') a = na ? a : '';
        if (b === undefined || b === null || b === '') b = nb ? b : '';
        if (na && nb) return a - b;
        if (na) return -1;
        if (nb) return 1;
        const x = up(a), y = up(b);
        return x < y ? -1 : (x > y ? 1 : 0);
    }
    // SORTBY estável com várias chaves: [[valores, 1|-1], ...]
    function ordenarIndices(n, criterios) {
        const idx = Array.from({ length: n }, (_, i) => i);
        idx.sort((i, j) => {
            for (const [vals, dir] of criterios) {
                const c = cmpExcel(vals[i], vals[j]);
                if (c !== 0) return c * dir;
            }
            return i - j;
        });
        return idx;
    }
    // TEXTSPLIT(TRIM(SUBSTITUTE(SUBSTITUTE(x,","," "),";"," "))," ",,TRUE)
    const listaDe = s => txt(s).replace(/[,;]/g, ' ').trim().split(/\s+/).filter(Boolean);
    const posNaLista = (v, lista) => { const u = up(v); const i = lista.findIndex(x => up(x) === u); return i < 0 ? 0 : i + 1; };
    // DATE(RIGHT(x,4), MID(x,4,2), LEFT(x,2)) → série do Excel (0 se não der)
    function serialDeDMY(s) {
        s = txt(s);
        const a = Number(s.slice(-4)), m = Number(s.slice(3, 5)), d = Number(s.slice(0, 2));
        if (!s || !isFinite(a) || !isFinite(m) || !isFinite(d) || s.slice(-4).trim() === '' || s.slice(3, 5).trim() === '' || s.slice(0, 2).trim() === '') return 0;
        const ms = Date.UTC(Math.trunc(a), Math.trunc(m) - 1, Math.trunc(d));
        const serial = Math.round((ms - Date.UTC(1899, 11, 30)) / 86400000);
        return serial > 0 ? serial : 0;
    }
    function serialDeData(d) { return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86400000); }
    function dataDeSerial(s) { if (!s) return null; const ms = Date.UTC(1899, 11, 30) + Math.round(s) * 86400000; const d = new Date(ms); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
    // Necessidade Fat. (número ou texto dd/mm/aaaa) → se não tiver, Prev. Fat.
    function dataDoPedido(l) {
        const nx = l.necFat;
        const nd = typeof nx === 'number' ? nx : ((nx === null || nx === undefined || nx === '') ? 0 : serialDeDMY(nx));
        return nd > 0 ? nd : num(l.prevFat);
    }

    // ---------- configuração (os campos amarelos da planilha) ----------
    // Posição de cada local no processo (0–19): quanto MAIOR, mais perto de finalizar → a OP é gasta primeiro.
    // 0 = coringa (Compras, Fiscal, Bordado aguard. pedido). Local que não estiver aqui conta como 0.
    const ETAPAS_PADRAO = [
        ["FISCAL REVISAR OP.S",0], ["PNP AGUARD LIBERACAO OP",1], ["PNP AGUARD MATERIA PRIMA",3],
        ["PNP ALMOX. ANALISE DE MEDIDAS",5], ["PNP ALMOX. TECIDOS",8], ["PNP ANALISE DE MATERIA PRIMA",2],
        ["PNP CAD",6], ["PNP COMPRAS",0], ["PNP PPCP - PROGRAMACAO",4],
        ["PNP PPCP-PROGRAMACAO CORTE",7], ["AGRUP CORTE EXTERNO",9], ["EXT BORDADO BORD MAIS - RIO PRETO",12],
        ["EXT BORDADO KADOSH BORDADOS",12], ["EXT CORTE HODAK FRANCINEIDE GRAVATARIA",17], ["EXT MALHARIA NOVA VITORIA",17],
        ["PNP AGUARD DEFINICAO BORDADO",12], ["PNP BORDADO INTERNO",12], ["PNP BORDADO INTERNO - AGUARD PEDIDO",0],
        ["PNP CORTE",10], ["PNP ENFESTO",9], ["PNP ETIQ PROF/AMARR SOC/SEP LOG/SEP GLA",11],
        ["PNP FUSIONADEIRA LOGO",12], ["PNP INSPECAO LOGO/MARCA INDIRETO",12], ["PNP PREP GOLA E PUNHO",12],
        ["PNP PREP PARTES INF",12], ["PNP PREP PARTES SUP",12], ["PNP PREP. LOGO/MARCA INTERNA",12],
        ["PNP SEPARAR PECAS / UNIR CORPO E PTS",13], ["PNP SILK INTERNO",12], ["EXT COSTURA ADILSON ROCHA",17],
        ["EXT COSTURA ALAIANE ESPINOSA",17], ["EXT COSTURA ANGELA FREIRA (SP)",17], ["EXT COSTURA BONETEX (ANDERSON)",17],
        ["EXT COSTURA CARLOS ( ESPINOSA)",17], ["EXT COSTURA CINDYS CONF. - APUCARANA-PR",17], ["EXT COSTURA CLAYTON (ZINHO)",17],
        ["EXT COSTURA COSTURART (CAMILA)",17], ["EXT COSTURA GABRIELA (FILHA DA SELMA)",17], ["EXT COSTURA GILBERTO (JOSE BONIFACIO)",17],
        ["EXT COSTURA J.S CONFECCOES LTDA",17], ["EXT COSTURA JULIANA (KAIROS CONFECCO",17], ["EXT COSTURA JULIANA - SONIA",17],
        ["EXT COSTURA JULIO LAURENTINO DA ROCHA",17], ["EXT COSTURA LIMA DIAS (MALHARIA)",17], ["EXT COSTURA LUCIMARA SANTOS",17],
        ["EXT COSTURA MADALENA (IARAS)",17], ["EXT COSTURA MATEUS ALTO ALEGRE",17], ["EXT COSTURA MATHEUS VESTSIM (PARAGUA",17],
        ["EXT COSTURA PATCON CONFECCOES LTDA",17], ["EXT COSTURA REGINA (BR OLIVEIRA)",17], ["EXT COSTURA ROSA MARA (SEBASTIANOPOLIS)",17],
        ["EXT COSTURA SELMA CONFECCOES",17], ["EXT COSTURA SHIRLEI (PRESIDENTE V)",17], ["EXT COSTURA SILVIO M. (LINDALVA)",17],
        ["EXT COSTURA UNITREND CONFECCOES (NEUSA)",17], ["PNP AGRUP DE DISTRIBUICAO",14], ["PNP AGUARD BIP DISTRIBUICAO",12],
        ["PNP AGUARD DEFINICAO COST INF",16], ["PNP AGUARD DEFINICAO COST SUP",16], ["PNP COST CEL HIBRIDA",17],
        ["PNP COST INF CALCA",17], ["PNP COST SUP CAMISA",17], ["PNP COST SUP MALHA",17],
        ["PNP COST. INT CONSERTOS SUP",17], ["PNP DISTRIBUICAO EXT",15], ["PNP DISTRIBUICAO INT",15],
        ["PNP INT AGUARD. DISTRIBUICAO",14], ["PNP INT COST (2)",17], ["EXT SELVIRIA",16],
        ["EXT UNIFARDAS - SP",17], ["PNP ACABAMENTO",18], ["PNP ACABAMENTO TERCEIROS",19],
        ["PNP AGUARD FINALIZACAO",19], ["PNP QUAL - CONSERTOS",18], ["PNP QUAL - INSPECAO EXT",18],
        ["SLV ACABAMENTO",18], ["SLV AGUARD DEFINICAO COST SOC PROF SU",16], ["SLV AGUARD FINALIZACAO",19],
        ["SLV COST CEL PALETO",17], ["SLV COST INF CEL SOC",17], ["SLV COST SUP CEL 1",17],
        ["SLV COST SUP CEL 2",17], ["SLV COST SUP CEL 3",17], ["SLV QUAL - AGUARD DEFINICAO",18],
        ["SLV RECEB PENAPOLIS",16], ["PNP RECEB EXT",18], ["PNP AGUARD DEFINICAO SILK",12]
    ];
    const NOMES_POSICAO = ['Coringa (qualquer ponto)', 'Aguard liberação OP', 'Análise matéria-prima', 'Aguard matéria-prima', 'PPCP programação', 'Análise de medidas', 'CAD', 'PPCP programação corte', 'Almox tecidos', 'Enfesto / Agrup corte ext', 'Corte', 'Etiquetação', 'Preparação / bordado / silk', 'Separar peças', 'Agrup / aguard distribuição', 'Distribuição int/ext', 'Definição costura / trânsito SLV', 'Costura / oficinas', 'Acabamento / receb ext / qualidade', 'Aguard finalização'];
    const CONFIG_PADRAO = {
        ciclosPreferenciais: '211 811',
        incluirBloqueados: true,
        considerarCor: false,
        naoAlocaveisCicloLocal: { ciclos: '110 111', locais: ['PNP AGUARD LIBERACAO OP', 'PNP ANALISE DE MATERIA PRIMA', 'PNP INT AGUARD. DISTRIBUICAO', 'PNP PPCP - PROGRAMACAO'] },
        naoAlocaveisEmpresaCiclo: { empresa: '1', ciclos: '111' },
        ciclosExcluidos: '611',
        // OP de REMESSA (ciclo 611, empresa 2) é espelho da OP original (ciclo 211): enquanto a 211 existir, a parte da 611
        // que repete a 211 não conta (só existe pra justificar o saldo entre as empresas); o que a 611 tem A MAIS (peças que
        // já saíram da 211) conta. Quando só sobra a 611, a 211 já finalizou e a 611 conta inteira.
        remessa: { ativo: true, cicloRemessa: '611', ciclosOriginais: '211' },
        // ABASTECIMENTO: cobertura abaixo desse nº de dias de venda entra como "cobertura curta"
        abastecimento: { coberturaCurtaDias: 15 },
        locaisPrioritarios: { ciclos: '211 811', locais: ['PNP ACABAMENTO', 'PNP ACABAMENTO TERCEIROS', 'PNP AGUARD DEFINICAO COST INF', 'PNP AGUARD DEFINICAO COST SUP', 'PNP AGUARD FINALIZACAO', 'PNP COST CEL HIBRIDA', 'PNP COST INF CALCA', 'PNP COST SUP CAMISA', 'PNP COST SUP MALHA', 'PNP DISTRIBUICAO INT', 'PNP QUAL - CONSERTOS', 'PNP QUAL - INSPECAO EXT', 'PNP RECEB EXT'] },
        etapas: ETAPAS_PADRAO,                     // [[descrição do local, posição 0–19], ...]
        atrasoMinimo: 1,
        faixas: [['1-7 dias', 1], ['8-15 dias', 8], ['16-30 dias', 16], ['31-60 dias', 31], ['+60 dias', 61]],
        posicaoDe: 0, posicaoAte: 19,
        // PRIORIDADE POR ESTADO (teste): pedidos desses estados (UF por extenso, como vem no relatório PEDIDOS DE VENDA A FATURAR)
        // passam na frente na fila do estoque (simulação) e das OPs, na ordem da lista; os outros estados vêm depois, como sempre.
        prioridadeEstados: [],
        // ESTADOS FORA DO CÁLCULO (teste): os pedidos desses estados não pegam estoque (simulação) nem OP — as peças ficam para os outros.
        estadosForaDoCalculo: []
    };

    // Posição do estado do pedido na lista de prioridade (0 = primeiro); fora da lista = depois de todos.
    const rankEstadoDe = cfg => { const lista = ((cfg && cfg.prioridadeEstados) || []).map(up).filter(Boolean); return { ativo: lista.length > 0, rank: l => { const i = lista.indexOf(up(l && l.estado)); return i < 0 ? lista.length : i; } }; };
    // Pedido que não entra na fila de estoque/OPs: bloqueado (se a configuração não incluir bloqueados) ou de um estado fora do cálculo.
    const cacheEstadosFora = new WeakMap();
    function foraDoCalculo(l, cfg) {
        if (eqi(l.situacao, 'Bloqueado') && !cfg.incluirBloqueados) return true;
        const lista = cfg.estadosForaDoCalculo; if (!lista || !lista.length) return false;
        let s = cacheEstadosFora.get(lista); if (!s) { s = new Set(lista.map(up)); cacheEstadosFora.set(lista, s); }
        return s.has(up(l.estado));
    }
    const criteriosERP = ls => [[ls.map(d => d.chegada > 0 ? d.chegada : 99999), 1], [ls.map(d => d.prior), 1], [ls.map(d => d.inclusao > 0 ? d.inclusao : 99999), 1], [ls.map(d => d.pedido), 1]];

    // =====================================================================
    // SIMULAÇÃO DO ESTOQUE — redistribui o saldo físico pela Necessidade Fat.
    // Devolve uma CÓPIA dos pedidos com fechaFisico/faltaEstoque simulados (e os do ERP guardados em erpFecha/erpFalta),
    // pronta pra entrar no calcular() — assim o painel, a alocação de OPs, as faltas e a consulta passam a refletir a simulação.
    // saldo: [{ produto, estoque }]. SKU que não vier no saldo usa a soma do Fecha Físico do ERP como estimativa.
    // =====================================================================
    function simularEstoque(pedidos, saldo, cfgEntrada) {
        const cfg = { ...CONFIG_PADRAO, ...(cfgEntrada || {}) };
        const estoque = new Map();
        (saldo || []).forEach(s => { const k = up(s.produto); if (k) estoque.set(k, (estoque.get(k) || 0) + num(s.estoque)); });
        const chaveSKU = l => txt(l.produto) !== '' ? up(l.produto) : '';
        const estimados = new Map();   // SKU fora do saldo → estoque estimado (Fecha Físico do ERP)
        pedidos.forEach(l => { const k = chaveSKU(l); if (k && !estoque.has(k)) estimados.set(k, (estimados.get(k) || 0) + num(l.fechaFisico)); });
        const disponivel = new Map([...estoque, ...estimados]);
        const total = new Map(disponivel);
        const copia = pedidos.map(l => ({ ...l, erpFecha: num(l.fechaFisico), erpFalta: num(l.faltaEstoque) }));
        const rkE = rankEstadoDe(cfg);
        const fila = [];
        copia.forEach((l, i) => {
            const pend = num(l.pendente);
            l.fechaFisico = 0; l.faltaEstoque = pend > 0 ? pend : 0;
            if (txt(l.pedido) === '' || !(pend > 0)) return;
            if (foraDoCalculo(l, cfg)) return;
            fila.push({ i, prev: dataDoPedido(l), chegada: num(l.chegada), prior: num(l.prior), inclusao: num(l.inclusao), pedido: l.pedido, rk: rkE.rank(l) });
        });
        const ord = ordenarIndices(fila.length, [...(rkE.ativo ? [[fila.map(f => f.rk), 1]] : []), [fila.map(f => f.prev > 0 ? f.prev : 99999), 1], ...criteriosERP(fila)]);   // estados prioritários primeiro (se houver)
        for (const j of ord) {
            const l = copia[fila[j].i], k = chaveSKU(l), pend = num(l.pendente);
            const tem = k ? (disponivel.get(k) || 0) : 0;
            const da = Math.max(0, Math.min(pend, tem));
            l.fechaFisico = da; l.faltaEstoque = pend - da;
            if (k) disponivel.set(k, tem - da);
        }
        // comparação ERP × simulação, por pedido
        const porPed = new Map(), ordemPed = [];
        copia.forEach(l => {
            const p = txt(l.pedido); if (!p) return;
            let a = porPed.get(up(p)); if (!a) { a = { pedido: l.pedido, l, pend: 0, erp: 0, sim: 0, itensMudam: 0, rs: 0 }; porPed.set(up(p), a); ordemPed.push(up(p)); }
            const pend = num(l.pendente); a.pend += pend; a.erp += l.erpFecha; a.sim += l.fechaFisico; a.rs += num(l.rsPendente);
            if (Math.abs(l.erpFecha - l.fechaFisico) > 1e-9) a.itensMudam++;
        });
        const comparacao = ordemPed.map(k => porPed.get(k)).filter(a => a.pend > 0).map(a => {
            const erp100 = a.erp >= a.pend - 1e-9, sim100 = a.sim >= a.pend - 1e-9, dif = a.sim - a.erp;
            const mudanca = erp100 === sim100 ? (Math.abs(dif) < 1e-9 ? 'Igual' : (dif > 0 ? 'Ganha peças' : 'Perde peças')) : (sim100 ? 'Passa a fechar' : 'Deixa de fechar');
            return { pedido: a.pedido, cliente: a.l.coligador ?? '', estado: a.l.estado || '', situacao: a.l.situacao, chegada: num(a.l.chegada) || '', prior: a.l.prior, prev: dataDoPedido(a.l),
                pendente: a.pend, erpFecha: a.erp, simFecha: a.sim, erpPct: a.erp / a.pend, simPct: a.sim / a.pend, diferenca: dif, itensMudam: a.itensMudam, mudanca, rsPendente: a.rs };
        });
        const conta = m => comparacao.filter(c => c.mudanca === m).length;
        let estoqueUsado = 0, estoqueTotal = 0; for (const [k, v] of total) { estoqueTotal += v; estoqueUsado += v - (disponivel.get(k) || 0); }
        return {
            pedidos: copia, comparacao, estimados: [...estimados.keys()],
            resumo: { passamAFechar: conta('Passa a fechar'), deixamDeFechar: conta('Deixa de fechar'), ganhamPecas: conta('Ganha peças'), perdemPecas: conta('Perde peças'),
                pecasRedistribuidas: comparacao.reduce((s, c) => s + (c.diferenca > 0 ? c.diferenca : 0), 0), skusEstimados: estimados.size, estoqueUsado, estoqueTotal,
                fechaERP: copia.reduce((s, l) => s + (txt(l.pedido) ? l.erpFecha : 0), 0), fechaSim: copia.reduce((s, l) => s + (txt(l.pedido) ? l.fechaFisico : 0), 0) }   // sem a linha "Total" do relatório
        };
    }

    // =====================================================================
    // SITUAÇÃO DE CADA PEDIDO (visão PEDIDOS 100%): quanto fecha com o ESTOQUE e quanto com as OPs já alocadas.
    // pedidos: os pedidos efetivos do modo (na simulação, os de simularEstoque — com erpFecha guardado).
    // R: resultado do calcular() com esses mesmos pedidos.
    // =====================================================================
    function situacaoPedidos(pedidos, R) {
        const porPed = new Map(), ordem = [];
        for (const l of pedidos) {
            const p = txt(l.pedido); if (!p) continue;
            const k = up(p); let a = porPed.get(k);
            if (!a) { a = { l, pend: 0, estoque: 0, erp: 0, rs: 0, op: 0, ops: [] }; porPed.set(k, a); ordem.push(k); }
            a.pend += num(l.pendente); a.estoque += num(l.fechaFisico); a.erp += (l.erpFecha !== undefined ? num(l.erpFecha) : num(l.fechaFisico)); a.rs += num(l.rsPendente);
        }
        for (const x of (R ? R.alocacao : [])) {
            const a = porPed.get(up(x.pedido)); if (!a) continue;
            a.op += x.alocado;
            for (const parte of txt(x.opsUsadas).split(', ')) { const m = parte.match(/^(.*)-\d+(?:\.\d+)?$/); if (m && !a.ops.includes(m[1])) a.ops.push(m[1]); }
        }
        return ordem.map(k => porPed.get(k)).filter(a => a.pend > 0).map(a => {
            const l = a.l, eps = 1e-9, falta = Math.max(0, a.pend - a.estoque - a.op);
            const status = a.estoque >= a.pend - eps ? 'Fecha com estoque' : (a.estoque + a.op >= a.pend - eps ? 'Fecha com estoque + OPs' : ((a.estoque + a.op) > eps ? 'Parcial' : 'Sem estoque e sem OP'));
            return { pedido: l.pedido, empresa: txt(l.empresa), cliente: l.coligador ?? '', estado: l.estado || '', situacao: l.situacao, prev: dataDoPedido(l), necFat: l.necFat ?? '', prevFat: num(l.prevFat) || '', chegada: num(l.chegada) || '', prior: l.prior,
                pendente: a.pend, doEstoque: a.estoque, dasOPs: a.op, falta, ops: a.ops.join(', '), rsPendente: a.rs, status, fechaNoERP: a.erp >= a.pend - eps };
        });
    }

    // REMESSA COM A ORIGINAL AINDA ABERTA: a 611 repete a grade que ainda está na 211 (essas peças não contam duas
    // vezes), mas pode ter peças A MAIS, que já saíram da 211 e só existem na 611 (ex.: 611-4896 com PP 14 e EG 6 em
    // SLV AGUARD FINALIZACAO, tamanho que a 211-4768 nem tem mais). Por referência+cor+tamanho, desconta da 611 o que
    // a 211 ainda tem — primeiro das linhas nos locais menos avançados (onde fica a cópia) — e o que sobra conta.
    // Devolve as linhas da ocupação na mesma ordem; as da remessa viram cópias com qtd = o que sobra (pode ser 0),
    // qtdLinha = a quantidade original da linha e remessaDe = a OP original.
    function ocupacaoComRemessa(ocupacao, cfgEntrada) {
        const cfg = { ...CONFIG_PADRAO, ...(cfgEntrada || {}) };
        const lista = ocupacao || [], pares = paresRemessa(lista, cfg);
        if (!pares.length) return lista;
        const origDe = new Map(pares.map(p => [up(p.remessa), p.original])), orig = new Set(pares.map(p => up(p.original)));
        const mapaEtapa = new Map(); (cfg.etapas || []).forEach(([loc, pos]) => { const k = up(loc); if (!mapaEtapa.has(k)) mapaEtapa.set(k, num(pos)); });
        const etapaDe = loc => mapaEtapa.has(up(loc)) ? mapaEtapa.get(up(loc)) : 0;
        const rot = o => up(txt(o.ciclo) + '-' + txt(o.op)), grade = o => up(o.ref) + '|' + up(o.cor) + '|' + up(o.tam);
        const naOriginal = new Map();   // 'ORIGINAL#ref|cor|tam' → peças que a 211 ainda tem
        for (const o of lista) if (orig.has(rot(o))) { const k = rot(o) + '#' + grade(o); naOriginal.set(k, (naOriginal.get(k) || 0) + num(o.qtd)); }
        const grupos = new Map();       // 'REMESSA#ref|cor|tam' → índices das linhas
        lista.forEach((o, i) => { if (origDe.has(rot(o))) { const k = rot(o) + '#' + grade(o); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(i); } });
        const saida = lista.slice();
        for (const [k, idx] of grupos) {
            const r = k.split('#')[0], original = origDe.get(r);
            let resta = naOriginal.get(up(original) + '#' + k.split('#')[1]) || 0;
            idx.slice().sort((a, b) => (etapaDe(lista[a].local) - etapaDe(lista[b].local)) || (a - b)).forEach(i => {
                const o = lista[i], q = num(o.qtd), desc = Math.min(q, resta); resta -= desc;
                saida[i] = { ...o, qtd: q - desc, qtdLinha: o.qtd, remessaDe: original };
            });
        }
        return saida;
    }

    // Regras que decidem se uma linha da BASE OCUPAÇÃO conta como oferta: devolve '' (conta) ou o motivo de não contar
    // (remessa que só repete a OP original que ainda existe, ciclo excluído, empresa+ciclo ou ciclo+local bloqueados).
    // Recebe as linhas já passadas por ocupacaoComRemessa (a quantidade de uma remessa já vem descontada).
    function criarAvaliadorOP(cfg) {
        const bcl = listaDe(cfg.naoAlocaveisCicloLocal.ciclos), blLoc = (cfg.naoAlocaveisCicloLocal.locais || []).filter(x => txt(x) !== '');
        const ecl = listaDe(cfg.naoAlocaveisEmpresaCiclo.ciclos), empBloq = txt(cfg.naoAlocaveisEmpresaCiclo.empresa), xcl = listaDe(cfg.ciclosExcluidos);
        return o => {
            const cic = txt(o.ciclo);
            if (o.remessaDe && !(num(o.qtd) > 0)) return 'remessa de ' + o.remessaDe;
            if (posNaLista(cic, xcl)) return 'ciclo ' + cic + ' excluído';
            if (eqi(o.empresa, empBloq) && posNaLista(cic, ecl)) return 'empresa ' + txt(o.empresa) + ' + ciclo ' + cic + ' bloqueado';
            if (posNaLista(cic, bcl) && posNaLista(o.local, blLoc)) return 'ciclo ' + cic + ' bloqueado neste local';
            return '';
        };
    }

    // =====================================================================
    // QUASE FECHANDO: pedidos a que faltam até `maxFalta` peças (só com o ESTOQUE) — uma linha por item que falta,
    // com ONDE está a peça: as OPs alocadas a esse item (ciclo-OP-peças e local [etapa]) ou "sem OP".
    // =====================================================================
    function quaseFechados(pedidos, R, maxFalta, ocupacao) {
        const mapaDias = ocupacao ? diasNoLocal(ocupacao) : null;
        const max = num(maxFalta) || 1;
        const porPed = new Map();
        for (const l of pedidos) {
            const p = txt(l.pedido); if (!p) continue;
            const k = up(p); let a = porPed.get(k);
            if (!a) { a = { l, pend: 0, est: 0, erp: 0, rs: 0, itens: [] }; porPed.set(k, a); }
            a.pend += num(l.pendente); a.est += num(l.fechaFisico); a.rs += num(l.rsPendente);
            a.erp += l.erpFecha !== undefined ? num(l.erpFecha) : num(l.fechaFisico);
            if (num(l.faltaEstoque) > 0) a.itens.push(l);
        }
        const aloc = new Map(); (R ? R.alocacao : []).forEach(x => aloc.set([up(x.pedido), up(x.ref), up(x.cor), up(x.tam)].join('|'), x));
        const linhas = [];
        for (const a of porPed.values()) {
            const falta = a.pend - a.est;
            if (!(falta > 0 && falta <= max + 1e-9)) continue;
            const l0 = a.l;
            for (const it of a.itens) {
                const x = aloc.get([up(it.pedido), up(it.ref), up(it.cor), up(it.tam)].join('|'));
                const naOP = x ? x.alocado : 0, semCobertura = num(it.faltaEstoque) - naOP;
                // onde está a peça: se tiver mais de uma OP/local, o mais atrasado (menor etapa) — é o que segura o item
                let peca = null;
                if (x) txt(x.locaisOps).split(' | ').forEach(s => { const m = s.match(/^(.+?): (.*) \[E(\d+)\]$/); if (m && (!peca || Number(m[3]) < peca.et)) peca = { rot: m[1], local: m[2], et: Number(m[3]) }; });
                linhas.push({
                    pedido: l0.pedido, cliente: l0.coligador ?? '', situacao: l0.situacao, necFat: l0.necFat ?? '', prevFat: num(l0.prevFat) || '', chegada: num(l0.chegada) || '',
                    pendentePedido: a.pend, doEstoquePedido: a.est, faltaPedido: falta, fechaNoERP: a.erp >= a.pend - 1e-9, rsPendente: a.rs,
                    ref: it.ref, desc: it.desc, cor: it.cor, tam: it.tam, produto: it.produto ?? '', faltaItem: num(it.faltaEstoque), naOP, semCobertura,
                    opsUsadas: x ? x.opsUsadas : '', locaisOps: x ? x.locaisOps : '',
                    opPeca: peca ? peca.rot : '', localPeca: peca ? peca.local : '', etapaPeca: peca ? peca.et : '', diasLocal: peca ? diasDe(mapaDias, peca.rot, peca.local) : '',
                    onde: naOP >= num(it.faltaEstoque) - 1e-9 ? 'Em OP' : (naOP > 0 ? 'Parte em OP' : 'Sem OP')
                });
            }
        }
        const dataNec = l => { const s = txt(l.necFat); return typeof l.necFat === 'number' ? l.necFat : (s ? serialDeDMY(s) : 0); };
        return ordenarIndices(linhas.length, [[linhas.map(x => x.faltaPedido), 1], [linhas.map(x => dataNec(x) || x.prevFat || 99999), 1], [linhas.map(x => x.pedido), 1]]).map(i => linhas[i]);
    }

    // Dias que cada OP está em cada local (coluna "Dias Local" da BASE OCUPAÇÃO): chave "CICLO-OP|LOCAL" → dias.
    // Se a mesma OP tiver mais de uma linha no mesmo local (tamanhos diferentes), vale o maior.
    function diasNoLocal(ocupacao) {
        const m = new Map();
        for (const o of (ocupacao || [])) {
            if (o.diasLocal === undefined || o.diasLocal === null || o.diasLocal === '') continue;
            const k = up(txt(o.ciclo) + '-' + txt(o.op)) + '|' + up(o.local), d = num(o.diasLocal);
            if (!m.has(k) || d > m.get(k)) m.set(k, d);
        }
        return m;
    }
    const diasDe = (mapa, rot, local) => { if (!mapa) return ''; const d = mapa.get(up(rot) + '|' + up(local)); return d === undefined ? '' : d; };

    // =====================================================================
    // ORDEM DE FECHAMENTO: quão perto cada pedido está de fechar, pelas OPs alocadas a ele e ONDE elas estão.
    // O pedido só fecha quando a OP mais atrasada (menor etapa, 0–19) chegar — ela é o "gargalo" do pedido.
    // Pedidos que fecham só com estoque já estão prontos; os que nem com as OPs fecham ficam de fora do ranking.
    // =====================================================================
    function ordemFechamento(pedidos, R, ocupacao) {
        const mapaDias = ocupacao ? diasNoLocal(ocupacao) : null;
        const sit = situacaoPedidos(pedidos, R), porPed = new Map();
        for (const x of (R ? R.alocacao : [])) {
            if (!(x.alocado > 0)) continue;
            const k = up(x.pedido); let a = porPed.get(k);
            if (!a) { a = { pecas: new Map(), locais: [], itens: 0 }; porPed.set(k, a); }
            a.itens++;
            txt(x.opsUsadas).split(', ').forEach(p => { const m = p.match(/^(.*)-(\d+(?:\.\d+)?)$/); if (m) a.pecas.set(m[1], (a.pecas.get(m[1]) || 0) + Number(m[2])); });
            txt(x.locaisOps).split(' | ').forEach(s => { const m = s.match(/^(.+?): (.*) \[E(\d+)\]$/); if (m && !a.locais.some(l => l.rot === m[1] && l.local === m[2])) a.locais.push({ rot: m[1], local: m[2], et: Number(m[3]) }); });
        }
        const linhas = [];
        for (const p of sit) {
            if (p.status === 'Sem estoque e sem OP' || p.status === 'Parcial') continue;
            const a = porPed.get(up(p.pedido));
            let gargalo = null;
            if (a) for (const l of a.locais) if (!gargalo || l.et < gargalo.et) gargalo = l;
            const ops = a ? [...a.pecas.keys()] : [];
            linhas.push({
                ...p, nOPs: ops.length, itensComOP: a ? a.itens : 0,
                etapaGargalo: gargalo ? gargalo.et : 20, opGargalo: gargalo ? gargalo.rot : '', localGargalo: gargalo ? gargalo.local : '',
                etapasFaltam: gargalo ? 19 - gargalo.et : 0, diasGargalo: gargalo ? diasDe(mapaDias, gargalo.rot, gargalo.local) : '',
                opsUsadas: a ? [...a.pecas].map(([r, q]) => r + '-' + q).join(', ') : '',
                locaisOps: a ? a.locais.map(l => `${l.rot}: ${l.local} [E${l.et}]`).join(' | ') : ''
            });
        }
        const dataNec = l => { const s = txt(l.necFat); return typeof l.necFat === 'number' ? l.necFat : (s ? serialDeDMY(s) : 0); };
        // mais perto primeiro: prontos (só estoque) → etapa do gargalo mais avançada → menos OPs → Nec. Fat. mais antiga
        return ordenarIndices(linhas.length, [[linhas.map(x => -x.etapaGargalo), 1], [linhas.map(x => x.nOPs), 1], [linhas.map(x => dataNec(x) || x.prev || 99999), 1], [linhas.map(x => x.pedido), 1]]).map((i, n) => ({ posicao: n + 1, ...linhas[i] }));
    }

    // =====================================================================
    // PARES REMESSA × ORIGINAL — liga cada OP de remessa (611) à OP original (211) que ainda existe na BASE OCUPAÇÃO.
    // Critério (testado com a base real): mesma referência+cor; todos os tamanhos da original existem na remessa com
    // quantidade ≤ (a remessa tem a quantidade cheia; a original pode ter menos, se parte já saiu); nº da original menor
    // (a remessa é criada depois); a original cobre ≥ metade das peças, ou ≥ metade dos tamanhos (se a remessa tiver 2+
    // tamanhos); cada OP entra em no máximo 1 par
    // (o mais parecido primeiro).
    // =====================================================================
    function paresRemessa(ocupacao, cfgEntrada) {
        const cfg = { ...CONFIG_PADRAO, ...(cfgEntrada || {}) }, r = { ...CONFIG_PADRAO.remessa, ...(cfg.remessa || {}) };
        if (!r.ativo) return [];
        const cRem = listaDe(r.cicloRemessa), cOri = listaDe(r.ciclosOriginais);
        if (!cRem.length || !cOri.length) return [];
        const ops = new Map();
        for (const x of ocupacao || []) {
            if (txt(x.op) === '' || txt(x.ciclo) === '') continue;
            const cic = txt(x.ciclo), ehRem = posNaLista(cic, cRem) > 0, ehOri = posNaLista(cic, cOri) > 0;
            if (!ehRem && !ehOri) continue;
            const k = up(cic + '-' + txt(x.op)); let o = ops.get(k);
            if (!o) { o = { rotulo: cic + '-' + txt(x.op), ciclo: cic, op: txt(x.op), ehRem, grade: new Map(), refs: new Set(), total: 0, locais: [] }; ops.set(k, o); }
            const g = up(x.ref) + '|' + up(x.cor) + '|' + up(x.tam), q = num(x.qtd);
            o.grade.set(g, (o.grade.get(g) || 0) + q); o.refs.add(up(x.ref) + '|' + up(x.cor)); o.total += q;
            if (!o.locais.some(l => eqi(l, x.local))) o.locais.push(x.local);
        }
        const rem = [...ops.values()].filter(o => o.ehRem), ori = [...ops.values()].filter(o => !o.ehRem);
        const porRef = new Map(); ori.forEach(a => a.refs.forEach(rf => { if (!porRef.has(rf)) porRef.set(rf, []); porRef.get(rf).push(a); }));
        const cabe = (a, b) => { for (const [g, q] of a.grade) { const qb = b.grade.get(g); if (qb === undefined || q > qb * 1.02 + 2) return false; } return true; };
        const cands = [];
        for (const b of rem) {
            const vistos = new Set();
            for (const rf of b.refs) for (const a of (porRef.get(rf) || [])) {
                if (vistos.has(a.rotulo)) continue; vistos.add(a.rotulo);
                const na = Number(a.op), nb = Number(b.op);
                if (isFinite(na) && isFinite(nb) && !(na < nb)) continue;
                if (![...a.refs].every(x => b.refs.has(x)) || !cabe(a, b)) continue;
                const cobTam = a.grade.size / b.grade.size, cobPc = b.total ? a.total / b.total : 0;
                if (cobPc < 0.5 && (cobTam < 0.5 || b.grade.size < 2)) continue;   // com 1 tamanho só, "metade dos tamanhos" sempre passa: aí exige metade das peças
                cands.push({ a, b, nota: cobTam + cobPc });
            }
        }
        cands.sort((x, y) => y.nota - x.nota);
        const usA = new Set(), usB = new Set(), pares = [];
        for (const c of cands) {
            if (usA.has(c.a.rotulo) || usB.has(c.b.rotulo)) continue;
            usA.add(c.a.rotulo); usB.add(c.b.rotulo);
            let aMais = 0; for (const [g, q] of c.b.grade) aMais += Math.max(0, q - (c.a.grade.get(g) || 0));   // o que só existe na remessa
            pares.push({ remessa: c.b.rotulo, pecasRemessa: c.b.total, pecasAMais: aMais, locaisRemessa: c.b.locais.map(txt).join(' / '), original: c.a.rotulo, pecasOriginal: c.a.total, locaisOriginal: c.a.locais.map(txt).join(' / '), referencia: [...c.b.refs].map(x => x.split('|')[0]).filter((v, i, l) => l.indexOf(v) === i).join(', ') });
        }
        return ordenarIndices(pares.length, [[pares.map(p => p.remessa), 1]]).map(i => pares[i]);
    }

    // =====================================================================
    // GARGALO POR LOCAL: de todos os pedidos que dependem de OP, quantos (e que % do total) têm o gargalo — a OP que falta
    // chegar — em cada local. É o "mapa de onde os pedidos ficam presos". `ordem` = resultado de ordemFechamento().
    // =====================================================================
    function gargaloPorLocal(ordem) {
        const dep = (ordem || []).filter(x => x.etapaGargalo < 20 && txt(x.localGargalo) !== '');
        const m = new Map(); let totRs = 0;
        for (const x of dep) {
            const k = up(x.localGargalo); let a = m.get(k);
            if (!a) { a = { local: x.localGargalo, etapa: x.etapaGargalo, pedidos: 0, pecas: 0, rs: 0, ops: new Set(), somaDias: 0, nDias: 0 }; m.set(k, a); }
            a.pedidos++; a.pecas += x.pendente; a.rs += x.rsPendente; totRs += x.rsPendente; a.ops.add(x.opGargalo);
            if (x.diasGargalo !== '' && x.diasGargalo !== undefined) { a.somaDias += num(x.diasGargalo); a.nDias++; }
        }
        const lista = [...m.values()].map(a => ({ local: a.local, etapa: a.etapa, pedidos: a.pedidos, pct: dep.length ? a.pedidos / dep.length : 0, opsGargalo: a.ops.size,
            pecas: a.pecas, rs: a.rs, pctRs: totRs ? a.rs / totRs : 0, diasMedios: a.nDias ? a.somaDias / a.nDias : '' }));
        const ord = ordenarIndices(lista.length, [[lista.map(x => x.pedidos), -1], [lista.map(x => x.rs), -1]]).map(i => lista[i]);
        let ac = 0; ord.forEach(x => { ac += x.pct; x.pctAcum = ac; });
        return ord;
    }

    // =====================================================================
    // NECESSIDADE DE ABASTECIMENTO — o que mais precisa entrar no estoque, pela demanda (não é fila de corte).
    // Por SKU (produto): estoque físico (relatório de saldo), pedidos pendentes (a demanda), OPs abertas que contam (o que já
    // está a caminho), estoque mínimo e média mensal de vendas.
    //   posição = estoque + OPs − pedidos pendentes
    //   falta p/ pedidos = o que os pedidos pedem e nem o estoque nem as OPs cobrem
    //   sugestão = o que falta pra cobrir os pedidos E chegar ao mínimo = máx(0, mínimo − posição)
    //   cobertura (dias) = posição (≥0) ÷ (média mensal ÷ 30)
    // Situação (prioridade, da mais urgente): 1 pedido sem cobertura (nenhuma OP) · 2 pedido com OP parcial · 3 abaixo do
    // mínimo · 4 cobertura curta (< cfg.abastecimento.coberturaCurtaDias dias de venda).
    // saldo: [{ produto, ref, desc, estoque, minimo, media }]. saldoRef (opcional): [{ ref, desc, estoque, minimo, media }] — relatório
    // por referência; quando vem, a visão por referência usa o estoque/mínimo/média dele (pendente e OPs continuam sendo os da análise).
    // Devolve { skus, refs, resumo, resumoRef }.
    // =====================================================================
    const ROTULOS_ABAST = { 1: 'Pedido sem cobertura', 2: 'Pedido com OP parcial', 3: 'Abaixo do mínimo', 4: 'Cobertura curta' };
    function necessidadeAbastecimento(pedidos, saldo, ocupacao, cfgEntrada, hoje, saldoRef) {
        const cfg = { ...CONFIG_PADRAO, ...(cfgEntrada || {}), abastecimento: { ...CONFIG_PADRAO.abastecimento, ...((cfgEntrada || {}).abastecimento || {}) } };
        const limiteDias = num(cfg.abastecimento.coberturaCurtaDias);
        // O mesmo SKU tem códigos de produto diferentes por empresa/ciclo (ex.: pedido 83783 × OP 211 1061262), então o SKU é
        // identificado como na alocação: referência + tamanho (+ cor se a configuração pedir). O saldo (por produto) entra pela
        // chave do produto que aparece nos pedidos/OPs.
        const cc = !!cfg.considerarCor, skuDe = (produto, ref, cor, tam) => txt(ref) !== '' && txt(tam) !== '' ? chave(ref, cor, tam, cc) : 'P|' + up(produto);
        const chaveDoProduto = new Map();
        for (const l of pedidos || []) if (txt(l.produto) !== '' && !chaveDoProduto.has(up(l.produto))) chaveDoProduto.set(up(l.produto), skuDe(l.produto, l.ref, l.cor, l.tam));
        for (const o of ocupacao || []) if (txt(o.produto) !== '' && !chaveDoProduto.has(up(o.produto))) chaveDoProduto.set(up(o.produto), skuDe(o.produto, o.ref, o.cor, o.tam));
        const m = new Map();
        const pega = k => { let a = m.get(k); if (!a) { a = { chave: k, produto: '', ref: '', desc: '', cor: '', tam: '', estoque: 0, temSaldo: false, minP: new Map(), mediaP: new Map(), fisicoERP: 0, minimo: 0, media: 0, demanda: 0, pedidos: new Map(), ops: new Map(), opsTotal: 0 }; m.set(k, a); } return a; };
        for (const s of saldo || []) {
            if (txt(s.produto) === '') continue;
            const pk = up(s.produto), k = chaveDoProduto.get(pk) || ('P|' + pk);
            const a = pega(k); if (!a.produto) a.produto = txt(s.produto); a.temSaldo = true; a.estoque += num(s.estoque);
            a.minP.set(pk, Math.max(a.minP.get(pk) || 0, num(s.minimo))); a.mediaP.set(pk, Math.max(a.mediaP.get(pk) || 0, num(s.media)));
            if (!a.ref) a.ref = txt(s.ref); if (!a.desc) a.desc = txt(s.desc);
        }
        for (const l of pedidos || []) {
            const pend = num(l.pendente); if (!(pend > 0) || txt(l.pedido) === '') continue;
            if (foraDoCalculo(l, cfg)) continue;
            const a = pega(skuDe(l.produto, l.ref, l.cor, l.tam));
            if (!a.produto) a.produto = txt(l.produto); if (!a.ref) a.ref = txt(l.ref); if (!a.desc) a.desc = txt(l.desc);
            if (!a.cor) a.cor = txt(l.cor); if (!a.tam) a.tam = txt(l.tam);
            a.demanda += pend; a.fisicoERP += num(l.fechaFisico);
            const pk = up(l.pedido); let p = a.pedidos.get(pk); if (!p) { p = { pedido: l.pedido, pend: 0, prev: 0 }; a.pedidos.set(pk, p); }
            p.pend += pend; const pv = dataDoPedido(l); if (pv > 0 && (p.prev === 0 || pv < p.prev)) p.prev = pv;
        }
        const conta = criarAvaliadorOP(cfg);
        for (const o of ocupacaoComRemessa(ocupacao, cfg)) {
            const q = num(o.qtd); if (!(q > 0) || conta(o) !== '') continue;
            const k = skuDe(o.produto, o.ref, o.cor, o.tam), a = pega(k);
            if (!a.produto) a.produto = txt(o.produto); if (!a.ref) a.ref = txt(o.ref); if (!a.desc) a.desc = txt(o.descRef);
            if (!a.cor) a.cor = txt(o.cor); if (!a.tam) a.tam = txt(o.tam);
            const rot = txt(o.ciclo) + '-' + txt(o.op); let r = a.ops.get(rot); if (!r) { r = { q: 0, locais: new Map() }; a.ops.set(rot, r); }
            r.q += q; a.opsTotal += q;
            const lk = up(o.local); let lc = r.locais.get(lk); if (!lc) { lc = { local: txt(o.local), et: etapaPadrao(o.local, cfg) }; r.locais.set(lk, lc); }
        }
        const dias = d => d > 0 && hoje > d ? hoje - d : 0;
        const linhas = [];
        for (const a of m.values()) {
            // SKU que não veio no relatório de saldo: usa o Fecha Físico do ERP como estimativa (igual à simulação)
            a.minimo = [...a.minP.values()].reduce((x, y) => x + y, 0); a.media = [...a.mediaP.values()].reduce((x, y) => x + y, 0);
            const estimado = !a.temSaldo; if (estimado) a.estoque = a.fisicoERP;
            const posicao = a.estoque + a.opsTotal - a.demanda;
            const faltaPedidos = Math.max(0, a.demanda - a.estoque - a.opsTotal);
            const sugestao = Math.max(0, a.minimo - posicao), paraMinimo = Math.max(0, sugestao - faltaPedidos);
            const cobDias = a.media > 0 ? Math.max(posicao, 0) / (a.media / 30) : '';
            let tier = 0;
            if (faltaPedidos > 0) tier = a.opsTotal > 0 ? 2 : 1;
            else if (sugestao > 0) tier = 3;
            else if (a.media > 0 && cobDias !== '' && limiteDias > 0 && cobDias < limiteDias) tier = 4;
            if (!tier) continue;
            const pedidosOrd = [...a.pedidos.values()].sort((x, y) => (x.prev || 99999) - (y.prev || 99999));
            const prevMin = pedidosOrd.reduce((s, p) => p.prev > 0 && (s === 0 || p.prev < s) ? p.prev : s, 0);
            // OPs: mais avançadas primeiro (etapa maior), com peças e locais
            const lista = [...a.ops].map(([rot, r]) => ({ rot, q: r.q, locais: [...r.locais.values()], et: Math.max(...[...r.locais.values()].map(l => l.et)) }));
            lista.sort((x, y) => y.et - x.et || y.q - x.q);
            linhas.push({
                produto: a.produto, ref: a.ref, desc: a.desc, cor: a.cor, tam: a.tam, estoque: a.estoque, estimado, minimo: a.minimo, media: a.media,
                demanda: a.demanda, nPedidos: a.pedidos.size, pedidos: pedidosOrd.map(p => txt(p.pedido)), atraso: dias(prevMin), prevMin,
                ops: a.opsTotal, nOPs: lista.length, opsUsadas: lista.map(x => x.rot + '-' + x.q).join(', '),
                locaisOps: lista.flatMap(x => x.locais.map(l => `${x.rot}: ${l.local} [E${l.et}]`)).join(' | '),
                posicao, faltaPedidos, paraMinimo, sugestao, cobDias, tier, status: ROTULOS_ABAST[tier]
            });
        }
        const cmp = (x, y) => x.tier - y.tier
            || (x.tier <= 2 ? (y.atraso - x.atraso || y.faltaPedidos - x.faltaPedidos)
                : ((x.cobDias === '' ? 1e9 : x.cobDias) - (y.cobDias === '' ? 1e9 : y.cobDias) || y.sugestao - x.sugestao));
        const skus = ordenarIndices(linhas.length, [[linhas.map(x => x.tier), 1], [linhas.map(x => x.tier <= 2 ? -x.atraso : (x.cobDias === '' ? 1e9 : x.cobDias)), 1], [linhas.map(x => x.tier <= 2 ? -x.faltaPedidos : -x.sugestao), 1]]).map((i, n) => ({ posicao_rank: n + 1, ...linhas[i] }));
        // por referência: soma dos SKUs; situação = a mais urgente; OPs juntadas por OP
        const gr = new Map();
        for (const x of skus) {
            const k = up(x.ref) || ('(sem ref) ' + x.produto); let g = gr.get(k);
            if (!g) { g = { ref: x.ref, desc: x.desc, nSkus: 0, estoque: 0, minimo: 0, media: 0, demanda: 0, ops: 0, faltaPedidos: 0, paraMinimo: 0, sugestao: 0, posicao: 0, tier: 9, atraso: 0, pedidos: new Set(), opsMap: new Map(), estimados: 0 }; gr.set(k, g); }
            g.nSkus++; g.estoque += x.estoque; g.minimo += x.minimo; g.media += x.media; g.demanda += x.demanda; g.ops += x.ops; g.faltaPedidos += x.faltaPedidos;
            g.paraMinimo += x.paraMinimo; g.sugestao += x.sugestao; g.posicao += Math.max(x.posicao, 0); if (x.tier < g.tier) g.tier = x.tier; if (x.atraso > g.atraso) g.atraso = x.atraso; if (x.estimado) g.estimados++;
            x.pedidos.forEach(p => g.pedidos.add(p));
            const ops = x.opsUsadas ? x.opsUsadas.split(', ') : [], locs = x.locaisOps ? x.locaisOps.split(' | ') : [];
            ops.forEach(s => { const mm = s.match(/^(.*)-(\d+(?:\.\d+)?)$/); if (mm) { const e = g.opsMap.get(mm[1]) || { q: 0, locs: [] }; e.q += Number(mm[2]); g.opsMap.set(mm[1], e); } });
            locs.forEach(s => { const mm = s.match(/^(.+?): (.*) \[E(\d+)\]$/); if (mm) { const e = g.opsMap.get(mm[1]); if (e && !e.locs.some(l => l.local === mm[2])) e.locs.push({ local: mm[2], et: Number(mm[3]) }); } });
        }
        const refsL = [...gr.values()].map(g => {
            const lista = [...g.opsMap].map(([rot, e]) => ({ rot, q: e.q, locs: e.locs, et: e.locs.length ? Math.max(...e.locs.map(l => l.et)) : 0 })).sort((a, b) => b.et - a.et || b.q - a.q);
            return { ref: g.ref, desc: g.desc, nSkus: g.nSkus, estoque: g.estoque, minimo: g.minimo, media: g.media, demanda: g.demanda, ops: g.ops, nOPs: lista.length,
                faltaPedidos: g.faltaPedidos, paraMinimo: g.paraMinimo, sugestao: g.sugestao, cobDias: g.media > 0 ? g.posicao / (g.media / 30) : '', tier: g.tier, status: ROTULOS_ABAST[g.tier],
                atraso: g.atraso, nPedidos: g.pedidos.size, pedidos: [...g.pedidos], estimados: g.estimados,
                opsUsadas: lista.map(x => x.rot + '-' + x.q).join(', '), locaisOps: lista.flatMap(x => x.locs.map(l => `${x.rot}: ${l.local} [E${l.et}]`)).join(' | ') };
        });
        const refs = ordenarIndices(refsL.length, [[refsL.map(x => x.tier), 1], [refsL.map(x => x.tier <= 2 ? -x.atraso : (x.cobDias === '' ? 1e9 : x.cobDias)), 1], [refsL.map(x => x.tier <= 2 ? -x.faltaPedidos : -x.sugestao), 1]]).map((i, n) => ({ posicao_rank: n + 1, ...refsL[i] }));
        const cont = t => skus.filter(x => x.tier === t).length;
        let refsFinal = refs, resumoRef = null;
        if (saldoRef && saldoRef.length) { refsFinal = refsDoRelatorio(saldoRef, pedidos, ocupacao, cfg, hoje, limiteDias); resumoRef = resumirAbast(refsFinal); }
        const resumo = { skus: skus.length, refs: refs.length, sem: cont(1), parcial: cont(2), minimo: cont(3), curta: cont(4), faltaPedidos: skus.reduce((s, x) => s + x.faltaPedidos, 0),
            sugestao: skus.reduce((s, x) => s + x.sugestao, 0), opsACaminho: skus.reduce((s, x) => s + x.ops, 0), estimados: skus.filter(x => x.estimado).length,
            saldoTemMinimoMedia: (saldo || []).some(s => s.minimo !== undefined || s.media !== undefined) };
        return { skus, refs: refsFinal, resumo, resumoRef, refsDoSku: refs };
    }
    const resumirAbast = rows => {
        const c = t => rows.filter(x => x.tier === t).length, soma = f => rows.reduce((s, x) => s + f(x), 0);
        return { refs: rows.length, sem: c(1), parcial: c(2), minimo: c(3), curta: c(4), faltaPedidos: soma(x => x.faltaPedidos), sugestao: soma(x => x.sugestao), opsACaminho: soma(x => x.ops), estimados: rows.filter(x => x.estimado).length };
    };
    // Visão por referência com base no relatório de saldo por referência (uma linha por referência).
    function refsDoRelatorio(saldoRef, pedidos, ocupacao, cfg, hoje, limiteDias) {
        const m = new Map();
        const pega = ref => { const k = up(ref); let a = m.get(k); if (!a) { a = { ref: txt(ref), desc: '', estoque: 0, noRelatorio: false, fisicoERP: 0, minimo: 0, media: 0, demanda: 0, pedidos: new Map(), ops: new Map(), opsTotal: 0, skus: new Set() }; m.set(k, a); } return a; };
        for (const s of saldoRef) { if (txt(s.ref) === '') continue; const a = pega(s.ref); a.noRelatorio = true; a.estoque += num(s.estoque); a.minimo += num(s.minimo); a.media += num(s.media); if (!a.desc) a.desc = txt(s.desc); }
        for (const l of pedidos || []) {
            const pend = num(l.pendente); if (!(pend > 0) || txt(l.pedido) === '' || txt(l.ref) === '') continue;
            if (foraDoCalculo(l, cfg)) continue;
            const a = pega(l.ref); if (!a.desc) a.desc = txt(l.desc);
            a.demanda += pend; a.fisicoERP += num(l.fechaFisico); a.skus.add(txt(l.produto));
            const pk = up(l.pedido); let p = a.pedidos.get(pk); if (!p) { p = { pedido: l.pedido, pend: 0, prev: 0 }; a.pedidos.set(pk, p); }
            p.pend += pend; const pv = dataDoPedido(l); if (pv > 0 && (p.prev === 0 || pv < p.prev)) p.prev = pv;
        }
        const conta = criarAvaliadorOP(cfg);
        for (const o of ocupacaoComRemessa(ocupacao, cfg)) {
            const q = num(o.qtd); if (!(q > 0) || txt(o.ref) === '' || conta(o) !== '') continue;
            const a = pega(o.ref); if (!a.desc) a.desc = txt(o.descRef); a.skus.add(txt(o.produto));
            const rot = txt(o.ciclo) + '-' + txt(o.op); let r = a.ops.get(rot); if (!r) { r = { q: 0, locais: new Map() }; a.ops.set(rot, r); }
            r.q += q; a.opsTotal += q;
            const lk = up(o.local); if (!r.locais.has(lk)) r.locais.set(lk, { local: txt(o.local), et: etapaPadrao(o.local, cfg) });
        }
        const dias = d => d > 0 && hoje > d ? hoje - d : 0, linhas = [];
        for (const a of m.values()) {
            const estimado = !a.noRelatorio; if (estimado) a.estoque = a.fisicoERP;
            const posicao = a.estoque + a.opsTotal - a.demanda;
            const faltaPedidos = Math.max(0, a.demanda - a.estoque - a.opsTotal);
            const sugestao = Math.max(0, a.minimo - posicao), paraMinimo = Math.max(0, sugestao - faltaPedidos);
            const cobDias = a.media > 0 ? Math.max(posicao, 0) / (a.media / 30) : '';
            let tier = 0;
            if (faltaPedidos > 0) tier = a.opsTotal > 0 ? 2 : 1;
            else if (sugestao > 0) tier = 3;
            else if (a.media > 0 && limiteDias > 0 && cobDias < limiteDias) tier = 4;
            if (!tier) continue;
            const pedidosOrd = [...a.pedidos.values()].sort((x, y) => (x.prev || 99999) - (y.prev || 99999));
            const prevMin = pedidosOrd.reduce((s, p) => p.prev > 0 && (s === 0 || p.prev < s) ? p.prev : s, 0);
            const lista = [...a.ops].map(([rot, r]) => ({ rot, q: r.q, locs: [...r.locais.values()], et: Math.max(...[...r.locais.values()].map(l => l.et)) })).sort((x, y) => y.et - x.et || y.q - x.q);
            linhas.push({ ref: a.ref, desc: a.desc, nSkus: a.skus.size, estoque: a.estoque, estimado, minimo: a.minimo, media: a.media, demanda: a.demanda, ops: a.opsTotal, nOPs: lista.length,
                faltaPedidos, paraMinimo, sugestao, posicao, cobDias, tier, status: ROTULOS_ABAST[tier], atraso: dias(prevMin), nPedidos: a.pedidos.size, pedidos: pedidosOrd.map(p => txt(p.pedido)), estimados: estimado ? 1 : 0,
                opsUsadas: lista.map(x => x.rot + '-' + x.q).join(', '), locaisOps: lista.flatMap(x => x.locs.map(l => `${x.rot}: ${l.local} [E${l.et}]`)).join(' | ') });
        }
        return ordenarIndices(linhas.length, [[linhas.map(x => x.tier), 1], [linhas.map(x => x.tier <= 2 ? -x.atraso : (x.cobDias === '' ? 1e9 : x.cobDias)), 1], [linhas.map(x => x.tier <= 2 ? -x.faltaPedidos : -x.sugestao), 1]]).map((i, n) => ({ posicao_rank: n + 1, ...linhas[i] }));
    }
    // =====================================================================
    // PEDIDOS ATRASADOS × OPs — as referências dos pedidos mais atrasados e as OPs que existem pra elas (pra dar prioridade).
    // Atrasado = Necessidade Fat. (ou Prev. Fat.) anterior a hoje, com peças pendentes. Falta de estoque = pendente − Fecha Físico
    // (o que o estoque, do ERP ou da simulação, não cobre). As OPs são as que contam (mesmas regras de remessa/ciclo da Consulta).
    // Situação da referência: Estoque cobre (o atraso não é falta de peça) · Sem OP · OP não cobre tudo · OP cobre.
    // Devolve { refs, ops, resumo }.
    // =====================================================================
    function atrasadosComOPs(pedidos, ocupacao, cfgEntrada, hoje) {
        const cfg = { ...CONFIG_PADRAO, ...(cfgEntrada || {}) };
        const m = new Map();
        const pega = ref => { const k = up(ref); let a = m.get(k); if (!a) { a = { ref: txt(ref), desc: '', pendTotal: 0, faltaTotal: 0, pecasAtr: 0, faltaAtr: 0, atrasoMax: 0, ped: new Map(), ops: new Map(), opsTotal: 0 }; m.set(k, a); } return a; };
        for (const l of pedidos || []) {
            const pend = num(l.pendente); if (!(pend > 0) || txt(l.pedido) === '' || txt(l.ref) === '') continue;
            if (foraDoCalculo(l, cfg)) continue;
            const a = pega(l.ref); if (!a.desc) a.desc = txt(l.desc);
            const falta = Math.max(0, pend - num(l.fechaFisico)); a.pendTotal += pend; a.faltaTotal += falta;
            const prev = dataDoPedido(l); if (!(prev > 0 && prev < hoje)) continue;
            const atraso = hoje - prev; a.pecasAtr += pend; a.faltaAtr += falta; if (atraso > a.atrasoMax) a.atrasoMax = atraso;
            const pk = up(l.pedido); let p = a.ped.get(pk); if (!p) { p = { pedido: txt(l.pedido), atraso, cliente: txt(l.coligador) }; a.ped.set(pk, p); } if (atraso > p.atraso) p.atraso = atraso;
        }
        const conta = criarAvaliadorOP(cfg);
        for (const o of ocupacaoComRemessa(ocupacao, cfg)) {
            const q = num(o.qtd); if (!(q > 0) || txt(o.ref) === '') continue;
            const a = m.get(up(o.ref)); if (!a || !a.ped.size || conta(o) !== '') continue;
            const rot = txt(o.ciclo) + '-' + txt(o.op); let r = a.ops.get(rot); if (!r) { r = { q: 0, locais: new Map(), dias: 0 }; a.ops.set(rot, r); }
            r.q += q; a.opsTotal += q; r.dias = Math.max(r.dias, num(o.diasLocal));
            const lk = up(o.local); if (!r.locais.has(lk)) r.locais.set(lk, { local: txt(o.local), et: etapaPadrao(o.local, cfg) });
        }
        const rotulo = a => a.faltaTotal <= 0 ? 'Estoque cobre' : a.opsTotal <= 0 ? 'Sem OP' : a.opsTotal < a.faltaTotal ? 'OP não cobre tudo' : 'OP cobre';
        const refs = [], ops = [];
        for (const a of m.values()) {
            if (!a.ped.size) continue;
            const pedOrd = [...a.ped.values()].sort((x, y) => y.atraso - x.atraso);
            const lista = [...a.ops].map(([rot, r]) => ({ rot, q: r.q, dias: r.dias, locs: [...r.locais.values()], et: Math.max(...[...r.locais.values()].map(l => l.et)) })).sort((x, y) => y.et - x.et || y.q - x.q);
            const status = rotulo(a), clientes = [...new Set(pedOrd.map(p => p.cliente).filter(Boolean))];
            refs.push({ ref: a.ref, desc: a.desc, atrasoMax: a.atrasoMax, nPedidosAtr: a.ped.size, pecasAtr: a.pecasAtr, faltaAtr: a.faltaAtr, pendTotal: a.pendTotal, faltaTotal: a.faltaTotal,
                ops: a.opsTotal, nOPs: lista.length, status, pedidos: pedOrd.map(p => p.pedido), clientes: clientes.slice(0, 3).join(', ') + (clientes.length > 3 ? ' +' + (clientes.length - 3) : ''),
                opsUsadas: lista.map(x => x.rot + '-' + x.q).join(', '), locaisOps: lista.flatMap(x => x.locs.map(l => `${x.rot}: ${l.local} [E${l.et}]`)).join(' | ') });
            for (const x of lista) ops.push({ op: x.rot, ref: a.ref, desc: a.desc, q: x.q, local: x.locs.map(l => l.local).join(' + '), dias: x.dias || '', et: x.et, atrasoMax: a.atrasoMax, nPedidosAtr: a.ped.size, pecasAtr: a.pecasAtr, faltaTotal: a.faltaTotal, status, nOPsRef: lista.length });
        }
        refs.sort((x, y) => y.atrasoMax - x.atrasoMax || y.faltaAtr - x.faltaAtr); refs.forEach((x, i) => { x.posicao_rank = i + 1; });
        ops.sort((x, y) => y.atrasoMax - x.atrasoMax || y.et - x.et || y.q - x.q); ops.forEach((x, i) => { x.posicao_rank = i + 1; });
        const c = t => refs.filter(x => x.status === t).length;
        return { refs, ops, resumo: { refs: refs.length, pedidos: new Set(refs.flatMap(x => x.pedidos)).size, pecasAtr: refs.reduce((s, x) => s + x.pecasAtr, 0), faltaAtr: refs.reduce((s, x) => s + x.faltaAtr, 0),
            semOP: c('Sem OP'), parcial: c('OP não cobre tudo'), cobre: c('OP cobre'), estoqueCobre: c('Estoque cobre'), nOPs: ops.length } };
    }
    // etapa (0–19) de um local, pela tabela de etapas da configuração (0 se não estiver nela)
    function etapaPadrao(local, cfg) {
        const k = up(local); for (const [loc, pos] of (cfg.etapas || [])) if (up(loc) === k) return num(pos); return 0;
    }

    function chave(ref, cor, tam, considerarCor) { return up(ref) + '|' + (considerarCor ? up(cor) : '*') + '|' + up(tam); }

    // =====================================================================
    // CÁLCULO PRINCIPAL
    // pedidos: [{ pedido, nome, coligador, situacao, prior, chegada, prevFat, necFat, ref, desc, produto, cor, tam,
    //             rsPendente, pendente, fechaFisico, faltaEstoque, restricao }]
    // ocupacao: [{ empresa, ciclo, op, situacao, ref, descRef, produto, cor, tam, qtd, entrada, local, diasLocal }]
    // hoje: série do Excel (número) — "Data base" do painel
    // =====================================================================
    // Escopo de exibição (filtro por cliente e/ou "Nec. Fat. até o mês"): conjunto de pedidos (em maiúsculas) ou null = tudo.
    // O escopo NÃO muda a alocação (estoque e OPs continuam sendo disputados por todos os pedidos); só limita o que aparece.
    function mesDoSerial(v) { const d = v > 0 ? dataDeSerial(v) : null; return d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') : ''; }
    function escopoPedidos(pedidos, filtro) {
        // filtro.meses = lista de meses 'AAAA-MM' escolhidos: só os pedidos com Nec. Fat. (ou Prev.) nesses meses
        // filtro.semBloqueados = esconde os pedidos com situação Bloqueado (só na tela; a alocação segue a configuração)
        const clientes = new Set([...((filtro && filtro.clientes) || []), filtro && filtro.cliente].map(txt).filter(Boolean)), meses = new Set(((filtro && filtro.meses) || []).map(txt).filter(Boolean)), semBloq = !!(filtro && filtro.semBloqueados), estado = up(filtro && filtro.estado);
        if (!clientes.size && !meses.size && !semBloq && !estado) return null;
        const bloqueados = new Set(); if (semBloq) for (const l of pedidos || []) if (eqi(l.situacao, 'Bloqueado')) bloqueados.add(up(l.pedido));
        const set = new Set(), vistos = new Set();
        for (const l of pedidos || []) {
            const k = up(l.pedido); if (k === '' || vistos.has(k)) continue; vistos.add(k);
            if (clientes.size && !clientes.has(txt(l.coligador))) continue;   // um ou mais clientes
            if (semBloq && bloqueados.has(k)) continue;
            if (estado && up(l.estado) !== estado) continue;
            if (meses.size) { const m = mesDoSerial(dataDoPedido(l)); if (!m || !meses.has(m)) continue; }
            set.add(k);
        }
        return set;
    }
    function calcular(pedidos, ocupacao, cfgEntrada, hoje, escopo) {
        const cfg = { ...CONFIG_PADRAO, ...(cfgEntrada || {}) };
        const cc = !!cfg.considerarCor;
        const mapaEtapa = new Map(); (cfg.etapas || []).forEach(([loc, pos]) => { const k = up(loc); if (!mapaEtapa.has(k)) mapaEtapa.set(k, num(pos)); });
        const etapaDe = loc => mapaEtapa.has(up(loc)) ? mapaEtapa.get(up(loc)) : 0;

        const rkEd = rankEstadoDe(cfg);
        // ---------- DEMANDA (CALC A:H) ----------
        const dem0 = [];
        for (const l of pedidos) {
            const f = num(l.faltaEstoque);
            if (!(f > 0) || txt(l.pedido) === '') continue;
            if (foraDoCalculo(l, cfg)) continue;
            dem0.push({ linha: l, pedido: l.pedido, rk: rkEd.rank(l), cliente: l.coligador ?? '', ref: l.ref, cor: l.cor, tam: l.tam, falta: f, prev: dataDoPedido(l), situacao: l.situacao, desc: l.desc, chegada: num(l.chegada), prior: num(l.prior), inclusao: num(l.inclusao) });
        }
        // Empate na data: a planilha original desempata só pelo nº do pedido; na simulação usa a ordem do ERP (chegada, prior, inclusão)
        const prEst = rkEd.ativo ? [[dem0.map(d => d.rk), 1]] : [];   // estados prioritários pegam as OPs primeiro
        const ordD = ordenarIndices(dem0.length, cfg.desempateERP
            ? [...prEst, [dem0.map(d => d.prev > 0 ? d.prev : 99999), 1], ...criteriosERP(dem0)]
            : [...prEst, [dem0.map(d => d.prev > 0 ? d.prev : 99999), 1], [dem0.map(d => d.pedido), 1]]);
        const dem = ordD.map(i => dem0[i]);
        const chavesDem = new Set();
        const acumD = new Map();
        dem.forEach((d, i) => {
            d.idx = i + 1; d.chave = chave(d.ref, d.cor, d.tam, cc); chavesDem.add(d.chave);
            const a = (acumD.get(d.chave) || 0) + d.falta; acumD.set(d.chave, a);
            d.demAcum = a; d.demAnt = a - d.falta;
        });
        const demandaPorChave = acumD;   // total por chave (AC)

        // ---------- OFERTA (CALC R:X) ----------
        const bcl = listaDe(cfg.naoAlocaveisCicloLocal.ciclos), blLoc = (cfg.naoAlocaveisCicloLocal.locais || []).filter(x => txt(x) !== '');
        const ecl = listaDe(cfg.naoAlocaveisEmpresaCiclo.ciclos), empBloq = txt(cfg.naoAlocaveisEmpresaCiclo.empresa);
        const xcl = listaDe(cfg.ciclosExcluidos), pl = listaDe(cfg.ciclosPreferenciais);
        const pcl = listaDe(cfg.locaisPrioritarios.ciclos), lpLocs = (cfg.locaisPrioritarios.locais || []).filter(x => txt(x) !== '');
        const pares = paresRemessa(ocupacao, cfg);
        const of0 = [];
        for (const o of ocupacaoComRemessa(ocupacao, cfg)) {
            const q = num(o.qtd);   // remessa: só o que ela tem a mais que a 211 original que ainda existe
            const k = chave(o.ref, o.cor, o.tam, cc);
            if (!chavesDem.has(k) || !(q > 0)) continue;
            const cic = txt(o.ciclo);
            if (posNaLista(cic, bcl) && posNaLista(o.local, blLoc)) continue;
            if (eqi(o.empresa, empBloq) && posNaLista(cic, ecl)) continue;
            if (posNaLista(cic, xcl)) continue;
            const cr = posNaLista(cic, pl) || 99;
            const lp = posNaLista(cic, pcl) ? (posNaLista(o.local, lpLocs) || 99) : 99;
            const sr = eqi(o.situacao, 'Em Andamento') ? 1 : (eqi(o.situacao, 'Ag. Liberação') ? 2 : 3);
            of0.push({ chave: k, ref: o.ref, cor: o.cor, tam: o.tam, ciclo: o.ciclo, op: o.op, situacao: o.situacao, qtd: q, entrada: o.entrada, local: o.local, et: etapaDe(o.local), lp, cr, sr });
        }
        const ordO = ordenarIndices(of0.length, [[of0.map(o => o.chave), 1], [of0.map(o => o.et), -1], [of0.map(o => o.lp), 1], [of0.map(o => o.cr), 1], [of0.map(o => o.sr), 1], [of0.map(o => o.entrada), 1], [of0.map(o => o.op), 1]]);
        const ofe = ordO.map(i => of0[i]);
        const acumO = new Map(), faixaO = new Map();   // chave → [ini, fim] índices em ofe
        ofe.forEach((o, i) => {
            o.idx = i + 1; o.rotulo = txt(o.ciclo) + '-' + txt(o.op);
            const a = (acumO.get(o.chave) || 0) + o.qtd; acumO.set(o.chave, a);
            o.ofAcum = a; o.ofAnt = a - o.qtd;
            const ac = demandaPorChave.get(o.chave) || 0;
            o.alocado = ac >= o.ofAcum ? o.qtd : (ac > o.ofAnt ? ac - o.ofAnt : 0);
            const fx = faixaO.get(o.chave); if (fx) fx[1] = i; else faixaO.set(o.chave, [i, i]);
        });

        // ---------- ALOCAÇÃO POR LINHA (CALC M:Q) ----------
        const faixaD = new Map();
        dem.forEach((d, i) => {
            const fx = faixaD.get(d.chave); if (fx) fx.push(i); else faixaD.set(d.chave, [i]);
            const m = acumO.get(d.chave) || 0;
            d.pecasOP = m;
            d.alocado = m >= d.demAcum ? d.falta : (m > d.demAnt ? m - d.demAnt : 0);
            d.descoberto = d.falta - d.alocado;
            d.opsUsadas = ''; d.locaisOps = ''; d.partes = [];
            if (d.alocado === 0) return;
            const fo = faixaO.get(d.chave); if (!fo) return;
            const porRot = new Map(), locs = [];
            for (let j = fo[0]; j <= fo[1]; j++) {
                const o = ofe[j];
                if (o.ofAnt >= d.demAcum) break;                 // ofertas já passaram desta demanda
                const q = Math.min(o.ofAcum, d.demAcum) - Math.max(o.ofAnt, d.demAnt);
                if (q > 0) {
                    porRot.set(o.rotulo, (porRot.get(o.rotulo) || 0) + q);
                    d.partes.push({ rotulo: o.rotulo, ciclo: o.ciclo, op: o.op, situacao: o.situacao, local: txt(o.local), et: o.et, entrada: o.entrada, pecas: q });
                    const r = o.rotulo + ': ' + txt(o.local) + ' [E' + o.et + ']';
                    if (!locs.includes(r)) locs.push(r);
                }
            }
            d.opsUsadas = [...porRot].map(([r, q]) => r + '-' + q).join(', ');
            d.locaisOps = locs.join(' | ');
        });
        // linhas atendidas por oferta (AE)
        ofe.forEach(o => {
            const ds = faixaD.get(o.chave) || []; let n = 0;
            for (const i of ds) { const d = dem[i]; if (d.demAcum > o.ofAnt && d.demAnt < o.ofAcum) n++; }
            o.linhas = n;
        });

        // ---------- lookups na base de pedidos ----------
        const primeiroPorPedido = new Map(), descPorRef = new Map();
        for (const l of pedidos) {
            const p = txt(l.pedido); if (p !== '' && !primeiroPorPedido.has(up(p))) primeiroPorPedido.set(up(p), l);
            const r = up(l.ref); if (r !== '' && !descPorRef.has(r)) descPorRef.set(r, l.desc);
        }
        const diasDe = prev => prev > 0 ? (hoje > prev ? hoje - prev : 0) : '';

        // ---------- ABA ALOCAÇÃO OPs ----------
        const noEsc = p => !escopo || escopo.has(up(p)), demE = escopo ? dem.filter(d => noEsc(d.pedido)) : dem;
        const alocacao = demE.map(d => {
            const p = primeiroPorPedido.get(up(d.pedido));
            return {
                pedido: d.pedido, cliente: p ? (p.coligador ?? '') : '', situacao: d.situacao, prev: d.prev, diasAtraso: diasDe(d.prev),
                ref: d.ref, desc: d.desc, cor: d.cor, tam: d.tam, falta: d.falta, alocado: d.alocado, descoberto: d.descoberto,
                status: d.descoberto === 0 ? 'Coberto' : (d.alocado > 0 ? 'Parcial' : 'Sem OP'),
                opsUsadas: d.opsUsadas, locaisOps: d.locaisOps
            };
        });
        // Resumo por OP (P:W)
        const porOP = new Map();
        ofe.forEach(o => {
            let r = porOP.get(up(o.rotulo));
            if (!r) { r = { ciclo: o.ciclo, op: o.op, situacao: o.situacao, qtd: 0, alocado: 0, linhas: 0, locais: [] }; porOP.set(up(o.rotulo), r); }
            r.qtd += o.qtd; r.alocado += o.alocado; r.linhas += o.linhas;
            if (!r.locais.some(x => eqi(x, o.local))) r.locais.push(o.local);
        });
        const resumo0 = [...porOP.values()].map(r => ({ ...r, sobra: r.qtd - r.alocado, locais: r.locais.map(txt).filter(Boolean).join(', '), cr: posNaLista(txt(r.ciclo), pl) || 99 }));
        const resumoOP = ordenarIndices(resumo0.length, [[resumo0.map(r => r.cr), 1], [resumo0.map(r => r.alocado), -1]]).map(i => resumo0[i]);

        let somaFalta = 0, somaAloc = 0, somaDesc = 0; demE.forEach(d => { somaFalta += d.falta; somaAloc += d.alocado; somaDesc += d.descoberto; });
        let somaOf = 0, somaOfAloc = 0; ofe.forEach(o => { somaOf += o.qtd; somaOfAloc += o.alocado; });
        let pecasBloqEmpresa = 0, pecasBloqCicloLocal = 0;
        for (const o of ocupacao) {
            const q = num(o.qtd), cic = txt(o.ciclo);
            if (eqi(o.empresa, empBloq) && posNaLista(cic, ecl)) pecasBloqEmpresa += q;
            if (posNaLista(cic, bcl) && posNaLista(o.local, blLoc)) pecasBloqCicloLocal += q;
        }
        const indicadores = {
            linhasEmFalta: demE.length, pecasEmFalta: somaFalta, pecasCobertas: somaAloc,
            coberturaReal: somaFalta ? somaAloc / somaFalta : 0, pecasDescobertas: somaDesc, pecasOPSobrando: somaOf - somaOfAloc,
            pecasBloqueadasEmpresaCiclo: pecasBloqEmpresa, pecasBloqueadasCicloLocal: pecasBloqCicloLocal
        };

        // ---------- ABA PAINEL ATRASOS ----------
        const porPedido = new Map(); const ordemPedidos = [];
        for (const l of pedidos) {
            const p = txt(l.pedido); if (p === '') continue;
            const k = up(p);
            let a = porPedido.get(k);
            if (!a) { a = { primeira: l, pend: 0, fis: 0, rs: 0, rsFalta: 0 }; porPedido.set(k, a); ordemPedidos.push(k); }
            a.pend += somaNum(l.pendente); a.fis += somaNum(l.fechaFisico); a.rs += somaNum(l.rsPendente);
            const v = num(l.pendente), w = num(l.fechaFisico), rs = num(l.rsPendente);
            a.rsFalta += v > 0 ? rs * (v - w > 0 ? v - w : 0) / v : 0;
        }
        const alocPorPedido = new Map(); dem.forEach(d => { const k = up(d.pedido); alocPorPedido.set(k, (alocPorPedido.get(k) || 0) + d.alocado); });
        const faixasOrd = [...cfg.faixas].sort((a, b) => num(a[1]) - num(b[1]));
        const faixaDe = dias => { let r = ''; for (const [nome, de] of faixasOrd) if (num(de) <= dias) r = nome; return r; };
        let naoAtendidos = 0; const painel0 = [];
        for (const k of ordemPedidos) {
            if (escopo && !escopo.has(k)) continue;
            const a = porPedido.get(k), l = a.primeira;
            if (a.pend > a.fis) naoAtendidos++;
            const prev = dataDoPedido(l), dias = hoje - prev, falta = a.pend - a.fis;
            if (!(falta > 0 && prev > 0 && dias >= num(cfg.atrasoMinimo))) continue;
            const cob = alocPorPedido.get(k) || 0;
            painel0.push({
                pedido: l.pedido, cliente: l.coligador ?? '', situacao: l.situacao, prior: l.prior, chegada: l.chegada, prev, dias, faixa: faixaDe(dias),
                pendentes: a.pend, fechaFisico: a.fis, pctAtendido: a.pend ? a.fis / a.pend : 0, falta, rsTotal: a.rs, restricao: txt(l.restricao),
                cobertoOP: cob, pctComOPs: a.pend ? (a.fis + cob) / a.pend : 0,
                statusOPs: foraDoCalculo(l, cfg) ? ((eqi(l.situacao, 'Bloqueado') && !cfg.incluirBloqueados) ? 'Bloqueado (fora)' : 'Estado fora do cálculo') : (cob >= falta ? 'Coberto por OP' : (cob > 0 ? 'Parcial' : 'Sem OP')),
                rsFalta: a.rsFalta
            });
        }
        const painel = ordenarIndices(painel0.length, [[painel0.map(p => p.dias), -1]]).map(i => painel0[i]);
        const faixas = cfg.faixas.map(([nome, de]) => {
            const ps = painel.filter(p => p.faixa === nome);
            return { faixa: nome, aPartirDe: de, pedidos: ps.length, rsFalta: ps.reduce((s, p) => s + p.rsFalta, 0), pecasFalta: ps.reduce((s, p) => s + p.falta, 0), rsTotal: ps.reduce((s, p) => s + p.rsTotal, 0) };
        });
        const porCliente = new Map();
        painel.forEach(p => {
            const k = up(p.cliente); let c = porCliente.get(k);
            if (!c) { c = { cliente: p.cliente, pedidos: 0, rsFalta: 0, maiorAtraso: -Infinity }; porCliente.set(k, c); }
            c.pedidos++; c.rsFalta += p.rsFalta; if (p.dias > c.maiorAtraso) c.maiorAtraso = p.dias;
        });
        const cl = [...porCliente.values()];
        const top10 = ordenarIndices(cl.length, [[cl.map(c => c.rsFalta), -1]]).slice(0, 10).map(i => cl[i]);
        const indicadoresPainel = {
            naoAtendidos, atrasados: painel.length, pctAtrasados: naoAtendidos ? painel.length / naoAtendidos : 0,
            rsFaltaAtrasado: painel.reduce((s, p) => s + p.rsFalta, 0), pecasFaltaAtrasadas: painel.reduce((s, p) => s + p.falta, 0)
        };

        // ---------- ABA FALTAS SEM OP ----------
        const porChave = new Map(); const ordemChaves = [];
        demE.forEach(d => {
            let c = porChave.get(d.chave);
            if (!c) { c = { d, falta: 0, alocado: 0, n: 0, menorPrev: 0 }; porChave.set(d.chave, c); ordemChaves.push(d.chave); }
            c.falta += d.falta; c.alocado += d.alocado; c.n++;
            if (d.prev > 0 && (c.menorPrev === 0 || d.prev < c.menorPrev)) c.menorPrev = d.prev;
        });
        const faltas0 = [];
        for (const k of ordemChaves) {
            const c = porChave.get(k), d = c.d, des = c.falta - c.alocado;
            if (!(des > 0)) continue;
            faltas0.push({
                ref: d.ref, desc: d.desc, cor: cc ? d.cor : '(todas)', tam: d.tam, faltaTotal: c.falta, pecasOP: d.pecasOP, alocado: c.alocado,
                descoberto: des, pedidos: c.n, maiorAtraso: diasDe(c.menorPrev), situacao: d.pecasOP === 0 ? 'Sem nenhuma OP' : 'OP insuficiente'
            });
        }
        const faltasSemOP = ordenarIndices(faltas0.length, [[faltas0.map(f => f.descoberto), -1]]).map(i => faltas0[i]);
        const indicadoresFaltas = { itens: faltasSemOP.length, pecasDescobertas: faltasSemOP.reduce((s, f) => s + f.descoberto, 0), semNenhumaOP: faltasSemOP.filter(f => f.situacao === 'Sem nenhuma OP').length };

        // ---------- ABA OPs A PROGRAMAR ----------
        const corPorOPRefTam = new Map();
        for (const o of ocupacao) { const k = up(txt(o.ciclo) + '-' + txt(o.op) + '|' + txt(o.ref) + '|' + txt(o.tam)); if (!corPorOPRefTam.has(k)) corPorOPRefTam.set(k, o.cor); }
        const opp0 = [];
        ofe.forEach(o => {
            if (!(o.alocado > 0 && o.et >= num(cfg.posicaoDe) && o.et <= num(cfg.posicaoAte))) return;
            // ref/tam vêm da própria linha da OP; sem "considerar cor", a cor é a da 1ª linha dessa OP+ref+tam na base
            const refT = o.ref, tamT = o.tam;
            const cor = cc ? o.cor : (corPorOPRefTam.get(up(o.rotulo + '|' + txt(refT) + '|' + txt(tamT))) ?? '');
            const peds = [], pedSet = new Set(), detalhe = new Map(); let pv = 0, alocEsc = 0, linEsc = 0;
            for (const i of (faixaD.get(o.chave) || [])) {
                const d = dem[i];
                if (d.demAcum > o.ofAnt && d.demAnt < o.ofAcum) {
                    if (!noEsc(d.pedido)) continue;
                    const parte = Math.min(o.ofAcum, d.demAcum) - Math.max(o.ofAnt, d.demAnt);
                    alocEsc += parte; linEsc++;
                    const k = up(d.pedido); if (!pedSet.has(k)) { pedSet.add(k); peds.push(txt(d.pedido)); }
                    // detalhe por pedido (quem a OP atende): cliente, data (Nec. Fat. ou Prev.), peças dessa OP que vão para ele
                    const dt = detalhe.get(k) || { pedido: txt(d.pedido), cliente: txt(d.cliente), prev: d.prev || '', pecas: 0 };
                    dt.pecas += parte; if (d.prev > 0 && (!dt.prev || d.prev < dt.prev)) dt.prev = d.prev; detalhe.set(k, dt);
                    if (d.prev > 0 && (pv === 0 || d.prev < pv)) pv = d.prev;
                }
            }
            if (escopo && !peds.length) return;
            let tx = peds.join(', ');
            if (tx.length > 240) tx = peds.slice(0, 20).join(', ') + ' … (+' + (peds.length - 20) + ' pedidos)';
            opp0.push({
                ciclo: o.ciclo, op: o.op, situacao: o.situacao, local: o.local, posicao: o.et, ref: refT, desc: descPorRef.get(up(refT)) ?? '', cor, tam: tamT,
                qtd: o.qtd, alocado: escopo ? alocEsc : o.alocado, sobra: o.qtd - o.alocado, linhas: escopo ? linEsc : o.linhas, pedidos: tx, pedidosLista: peds, pedidosDetalhe: [...detalhe.values()], prevMaisAntiga: pv || '', diasAtraso: pv ? hoje - pv : ''
            });
        });
        const opsAProgramar = ordenarIndices(opp0.length, [[opp0.map(o => o.prevMaisAntiga === '' ? 99999999 : o.prevMaisAntiga), 1], [opp0.map(o => o.op), 1]]).map((i, n) => ({ prioridade: n + 1, ...opp0[i] }));

        // locais da ocupação sem etapa cadastrada (aba ETAPAS, coluna F)
        const semEtapa = []; const vistos = new Set();
        for (const o of ocupacao) { const l = txt(o.local); if (l && !mapaEtapa.has(up(l)) && !vistos.has(up(l))) { vistos.add(up(l)); semEtapa.push(l); } }

        return { alocacao, resumoOP, indicadores, painel, faixas, top10, indicadoresPainel, faltasSemOP, indicadoresFaltas, opsAProgramar, locaisSemEtapa: semEtapa, paresRemessa: pares, _demanda: dem, _oferta: ofe };
    }

    // =====================================================================
    // CONSULTA DE UM PEDIDO (aba CONSULTA PEDIDO) — não depende da alocação: mostra TODAS as OPs que têm
    // a referência/tamanho dos itens em falta, ordenadas pelos ciclos preferenciais digitados.
    // =====================================================================
    function consultarPedido(pedidos, ocupacao, numeroPedido, ciclosPref, cfgEntrada) {
        const cfg = { ...CONFIG_PADRAO, ...(cfgEntrada || {}) }; const cc = !!cfg.considerarCor;
        const alvo = up(numeroPedido);
        const motivoNaoConta = criarAvaliadorOP(cfg);   // mesmas regras da alocação: a consulta mostra a OP, mas diz por que ela não conta
        const ehRemessa = o => motivoNaoConta(o) !== '';
        ocupacao = ocupacaoComRemessa(ocupacao, cfg);
        const linhasPed = pedidos.filter(l => up(l.pedido) === alvo);
        const cab = linhasPed[0];
        const itens = linhasPed.filter(l => num(l.faltaEstoque) > 0).map(l => {
            const ops = ocupacao.filter(o => eqi(o.ref, l.ref) && eqi(o.cor, l.cor) && eqi(o.tam, l.tam) && !ehRemessa(o));   // remessa e OPs bloqueadas não somam
            const emOPs = ops.reduce((s, o) => s + somaNum(o.qtd), 0), falta = num(l.faltaEstoque);
            return { ref: l.ref, desc: l.desc, produto: l.produto, cor: l.cor, tam: l.tam, pendente: num(l.pendente), falta, emOPs,
                faltaAposOPs: emOPs >= falta ? 0 : falta - emOPs, status: emOPs === 0 ? 'Sem OP' : (emOPs >= falta ? 'Fecha' : 'Parcial'), linhasOP: ops.length };
        });
        const faltaPorChave = new Map(); itens.forEach(i => { const k = chave(i.ref, i.cor, i.tam, cc); if (!faltaPorChave.has(k)) faltaPorChave.set(k, i.falta); });
        const pl = listaDe(ciclosPref);
        let ops = ocupacao.filter(o => txt(o.ref) !== '' && faltaPorChave.has(chave(o.ref, o.cor, o.tam, cc))).map(o => {
            const fi = faltaPorChave.get(chave(o.ref, o.cor, o.tam, cc)), q = o.qtd;
            const motivo = motivoNaoConta(o) || (o.remessaDe && num(o.qtd) < num(o.qtdLinha) ? `remessa de ${o.remessaDe}: conta só ${num(o.qtd)} (o que a original não tem)` : '');
            return { ref: o.ref, cor: o.cor, tam: o.tam, ciclo: o.ciclo, op: o.op, situacao: o.situacao, qtd: o.qtdLinha !== undefined ? o.qtdLinha : q, local: o.local, diasLocal: o.diasLocal, entrada: o.entrada, produto: o.produto, faltaItem: fi, util: motivoNaoConta(o) ? 0 : Math.min(num(q), fi), naoConta: motivo };
        });
        const pecasPorOP = new Map(); ops.forEach(o => { const k = up(txt(o.ciclo) + '-' + txt(o.op)); pecasPorOP.set(k, (pecasPorOP.get(k) || 0) + o.util); });
        const crDe = c => posNaLista(txt(c), pl) || 99;
        ops = ordenarIndices(ops.length, [[ops.map(o => crDe(o.ciclo)), 1], [ops.map(o => pecasPorOP.get(up(txt(o.ciclo) + '-' + txt(o.op)))), -1], [ops.map(o => o.ciclo), 1], [ops.map(o => o.op), 1], [ops.map(o => o.ref), 1], [ops.map(o => o.cor), 1], [ops.map(o => o.tam), 1]]).map(i => ops[i]);
        const res = new Map();
        ops.forEach(o => { const k = up(txt(o.ciclo) + '-' + txt(o.op) + '-' + txt(o.situacao)); let r = res.get(k); if (!r) { r = { ciclo: o.ciclo, op: o.op, situacao: o.situacao, pecas: 0, itens: 0 }; res.set(k, r); } r.pecas += o.util; r.itens++; });
        const r0 = [...res.values()];
        const resumo = ordenarIndices(r0.length, [[r0.map(r => crDe(r.ciclo)), 1], [r0.map(r => r.pecas), -1]]).map(i => r0[i]);
        const pecasFalta = itens.reduce((s, i) => s + i.falta, 0), cobertas = pecasFalta - itens.reduce((s, i) => s + i.faltaAposOPs, 0);
        return {
            encontrado: !!cab, cliente: cab ? cab.nome : '', situacao: cab ? cab.situacao : '',
            pecasFalta, pecasCobertas: cobertas, cobertura: pecasFalta ? cobertas / pecasFalta : 0,
            itensFecham: itens.filter(i => i.status === 'Fecha').length, itensTotal: itens.length, itens, ops, resumo
        };
    }

    // CONSULTA PEDIDO pela MESMA conta da Alocação (R = calcular(pedidos, ...), com a mesma lista de pedidos): cada linha do
    // pedido com o que vem do estoque, o que vem de cada OP RESERVADA para ele e o que falta de verdade (sem OP).
    function consultaPelaAlocacao(pedidos, R, numeroPedido, cfgEntrada) {
        const cfg = { ...CONFIG_PADRAO, ...(cfgEntrada || {}) }, alvo = up(numeroPedido);
        const linhas = (pedidos || []).filter(l => up(l.pedido) === alvo), cab = linhas[0]; if (!cab) return null;
        const demPorLinha = new Map(); ((R && R._demanda) || []).forEach(d => { if (up(d.pedido) === alvo) demPorLinha.set(d.linha, d); });
        const ops = new Map(), restr = new Set();
        const grade = linhas.filter(l => num(l.pendente) > 0).map(l => {
            const d = demPorLinha.get(l), pend = num(l.pendente), est = Math.min(pend, num(l.fechaFisico)), op = d ? d.alocado : 0, falta = Math.max(0, pend - est - op);
            const status = falta > 0 ? (est + op > 0 ? 'Falta parte' : 'Falta tudo') : (op > 0 ? (est > 0 ? 'Estoque + OP' : 'Vem de OP') : 'No estoque');
            ((d && d.partes) || []).forEach(x => {
                const k = up(x.rotulo + '|' + x.local); let o = ops.get(k);
                if (!o) { o = { ...x, pecas: 0, grades: 0, refs: [] }; ops.set(k, o); }
                o.pecas += x.pecas; o.grades++; if (!o.refs.includes(txt(l.ref))) o.refs.push(txt(l.ref));
            });
            return { ref: l.ref, desc: l.desc, produto: l.produto, cor: l.cor, tam: l.tam, pendente: pend, doEstoque: est, dasOPs: op, falta, rsPendente: num(l.rsPendente), status,
                opsUsadas: d ? d.opsUsadas : '', locaisOps: d ? d.locaisOps : '', emOPsDeOutros: falta > 0 && d ? Math.max(0, d.pecasOP - op) : 0 };
        });
        linhas.forEach(l => { if (txt(l.restricao)) restr.add(txt(l.restricao)); });
        const soma = f => grade.reduce((s, g) => s + g[f], 0);
        // a OP mais longe de terminar primeiro: é ela que segura o pedido
        const lista = [...ops.values()].sort((a, b) => a.et - b.et || b.pecas - a.pecas);
        return { pedido: txt(cab.pedido), cliente: txt(cab.coligador) || txt(cab.nome), nome: txt(cab.nome), estado: txt(cab.estado), situacao: txt(cab.situacao), prev: dataDoPedido(cab), chegada: num(cab.chegada) || '', prior: cab.prior,
            restricao: [...restr].join(' / '), foraDoCalculo: foraDoCalculo(cab, cfg), grade, ops: lista, nOPs: new Set(lista.map(o => up(o.rotulo))).size,
            pendente: soma('pendente'), doEstoque: soma('doEstoque'), dasOPs: soma('dasOPs'), falta: soma('falta'), rsPendente: soma('rsPendente') };
    }

    return { calcular, consultarPedido, consultaPelaAlocacao, ocupacaoComRemessa, simularEstoque, situacaoPedidos, quaseFechados, ordemFechamento, gargaloPorLocal, necessidadeAbastecimento, atrasadosComOPs, escopoPedidos, mesDoSerial, dataDoPedido, diasNoLocal, paresRemessa, CONFIG_PADRAO, NOMES_POSICAO, serialDeData, dataDeSerial, num, listaDe, _cmpExcel: cmpExcel };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = MotorAnalisePedidos;
