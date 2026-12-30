// Testes automáticos do Corte Pro: abrem o index.html num Chromium headless e exercitam as regras de negócio
// (importação do KPI, ciclo+OP, externo x fábrica, grupos de produto, tempo no setor, nuvem, backup).
// Rodar:  cd tests && npm install && CHROMIUM_PATH=/caminho/do/chrome node run.js
const { chromium } = require('playwright-core');
const fs = require('fs'), os = require('os'), path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const CHROME = process.env.CHROMIUM_PATH || process.env.CH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const CAB = 'Emp;Ciclo;Nr. Op;Cod. Localorigem;Ds. Localorigem;Cod. Localdestino;Ds. Localdestino;Dt. Movimento;Qt. Movimento;Ds. Ult Nivel;Ds. Produto;Tipo;Cod. Nome Do Operador;Cod. Loc Prod Cost\n';
// linha de relatório: (ciclo, op, origem, destino, data, qtd, produto, colunaN)
const L = (c, op, o, d, dt, q, prod = '', n = 'INT') => `1;${c};${op};1;${o};2;${d};${dt};${q};x;${prod};;;${n}\n`;
const ALMOX = 'PNP ALMOX. TECIDOS', PCP = 'PNP PPCP-PROGRAMACAO CORTE', AM = 'PNP ALMOX. ANALISE DE MEDIDAS', CAD = 'PNP CAD', ENF = 'PNP ENFESTO', CORTE = 'PNP CORTE';

let ok = 0, falhas = [];
function igual(nome, obtido, esperado) {
  const a = JSON.stringify(obtido), b = JSON.stringify(esperado);
  if (a === b) ok++; else falhas.push(`${nome}\n    esperado: ${b}\n    obtido:   ${a}`);
}
function verdade(nome, cond, detalhe) { if (cond) ok++; else falhas.push(`${nome}${detalhe ? '\n    ' + detalhe : ''}`); }

(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
  // Os testes NUNCA falam com a internet (Supabase/CDN de verdade): as bibliotecas vêm do node_modules e a nuvem é simulada.
  // Sem isso, num ambiente com internet o resultado dependeria da rede (e o teste mexeria na nuvem real).
  const semInternet = pg => pg.route(/^https?:\/\//, r => r.abort());
  await semInternet(p);
  const errosPagina = [];
  p.on('pageerror', e => errosPagina.push(e.message.slice(0, 160)));
  p.on('dialog', d => d.accept());
  await p.addInitScript(fs.readFileSync(path.join(__dirname, 'node_modules', 'chart.js', 'dist', 'chart.umd.js'), 'utf8') + ';window.ChartDataLabels={};window.Hammer=function(){};window.html2canvas=()=>{};');
  await p.addInitScript(fs.readFileSync(path.join(__dirname, 'node_modules', 'exceljs', 'dist', 'exceljs.min.js'), 'utf8'));
  await p.goto('file://' + path.join(RAIZ, 'index.html'));
  await p.waitForTimeout(1500);
  await p.evaluate(() => { papelUsuarioAtual = 'admin'; sessaoAdminAtual = {}; aplicarRestricaoDeAbaVisitante(); aplicarTelaDeLogin(); abrirAba(null, 'aba-kpi'); });

  const reset = () => p.evaluate(() => { ['movimentacoesPorSetorKPI', 'kpiVisaoExterno', 'oficinasKPIClassificacao', 'bancoOPs'].forEach(k => localStorage.removeItem(k)); bancoDadosOPs = []; });
  const importar = async (seletor, csv) => { const f = path.join(os.tmpdir(), 'corte-pro-teste.csv'); fs.writeFileSync(f, CAB + csv); await p.setInputFiles(seletor, f); await p.waitForTimeout(500); };
  const normal = csv => importar('#inputMovimentacaoKPI', csv);
  const externo = csv => importar('#inputExternoAlmoxKPI', csv);
  const bruto = () => p.evaluate(() => obterMovimentacoesPorSetorBruto());
  const chaves = async setor => Object.keys((await bruto())[setor] || {}).sort();
  const total = async (setor, modo) => p.evaluate(([s, m]) => Object.values(obterMovimentacoesPorSetor(m)[s] || {}).reduce((a, x) => a + x.qtd, 0), [setor, modo]);

  // ---------- 1. Ciclo + OP ----------
  await reset();
  await normal(L(211, 3855, ALMOX, ENF, '07/10/2026', 100, 'AVENTAL') + L(111, 3855, ALMOX, ENF, '07/10/2026', 40, 'CALCADO'));
  igual('mesma OP em 2 ciclos no mesmo dia/setor ficam as duas', await chaves('ALMOX TECIDO'), ['111-3855|2026-10-07', '211-3855|2026-10-07']);
  await normal(L(211, 3855, ALMOX, ENF, '07/10/2026', 100, 'AVENTAL') + L(111, 3855, ALMOX, ENF, '07/10/2026', 40, 'CALCADO'));
  igual('reimportar não duplica', (await chaves('ALMOX TECIDO')).length, 2);
  await p.evaluate(() => { const t = obterMovimentacoesPorSetorBruto(); t['ALMOX TECIDO'] = { '3855|2026-10-07': { op: '3855', ciclo: '211', data: '2026-10-07T03:00:00.000Z', qtd: 100 } }; salvarMovimentacoesPorSetor(t); });
  await normal(L(211, 3855, ALMOX, ENF, '07/10/2026', 100, 'AVENTAL'));
  igual('importação remove a chave antiga (sem ciclo) da mesma OP', await chaves('ALMOX TECIDO'), ['211-3855|2026-10-07']);
  igual('OPs distintas contam por ciclo', await p.evaluate(() => { const s = new Set(); Object.values(obterMovimentacoesPorSetorBruto()['ALMOX TECIDO']).forEach(m => s.add(idOPKPI(m))); return [...s]; }), ['211-3855']);

  // ---------- 2. Regras da importação normal ----------
  await reset();
  await normal(
    L(211, 1, ENF, CORTE, '07/10/2026', 10, 'PALETO MASC') +          // multiplicador x3 no Enfesto
    L(211, 2, ENF, CORTE, '07/10/2026', 10, 'JAQUETA UNX') +          // x2
    L(211, 3, ENF, CORTE, '07/10/2026', 10, 'CALCA UNX') +            // x1
    L(211, 4, CORTE, ENF, '07/10/2026', 50, 'CALCA') +                // voltou pra trás: ignora
    L(211, 5, CORTE, '', '07/10/2026', 50, 'CALCA') +                 // sem destino: ignora
    L(211, 6, 'LOCAL QUE NAO EXISTE', CORTE, '07/10/2026', 50, 'CALCA'));   // origem desconhecida: ignora
  igual('multiplicador de camadas no Enfesto (paletó 3x, jaqueta 2x, calça 1x)', await total('ENFESTO', 'juntos'), 30 + 20 + 10);
  igual('retrocesso, sem destino e origem desconhecida são ignorados', await chaves('CORTE'), []);
  await reset();
  await normal(L(211, 1, CORTE, 'PNP ETIQ PROF/AMARR SOC/SEP LOG/SEP GLA', '07/10/2026', 10, 'PALETO'));
  igual('multiplicador NÃO vale fora de Enfesto/Corte? (Corte também multiplica)', await total('CORTE', 'juntos'), 30);

  // ---------- 3. Classificação de oficinas ----------
  const ext = t => p.evaluate(x => oficinaEhExternaKPI(x), t);
  igual('INT é fábrica', await ext('INT'), false);
  igual('vazio é fábrica', await ext(''), false);
  igual('texto com CORTE é externo', await ext('GILBERTO CORTE E PRODUCAO'), true);
  igual('ANDERSON é externo', await ext('ANDERSON'), true);
  igual('MATHEUS-MG é externo', await ext('MATHEUS-MG'), true);
  igual('ARI como palavra é externo', await ext('ARI'), true);
  igual('MARIA NÃO é externo (ARI só como palavra inteira)', await ext('MARIA'), false);
  igual('REGINA não é externo', await ext('REGINA'), false);
  await p.evaluate(() => localStorage.setItem('oficinasKPIClassificacao', JSON.stringify({ 'REGINA': 'EXT', 'GILBERTO CORTE E PRODUCAO': 'INT' })));
  igual('override manual EXT vale', await ext('REGINA'), true);
  igual('override manual INT vence a palavra CORTE', await ext('GILBERTO CORTE E PRODUCAO'), false);

  // ---------- 4. Fábrica x externo nas visões ----------
  await reset();
  await normal(L(211, 1, CORTE, 'PNP ETIQ PROF/AMARR SOC/SEP LOG/SEP GLA', '07/10/2026', 100, 'CALCA', 'INT') + L(211, 2, CORTE, 'PNP ETIQ PROF/AMARR SOC/SEP LOG/SEP GLA', '07/10/2026', 40, 'CALCA', 'GILBERTO CORTE'));
  igual('visão fábrica não conta externo', await total('CORTE', 'fabrica'), 100);
  igual('visão externo só conta externo', await total('CORTE', 'externo'), 40);
  igual('visão juntos conta tudo', await total('CORTE', 'juntos'), 140);
  // destino externo no Almox (regra do importador normal)
  await reset();
  await normal(L(211, 1, ALMOX, 'AGRUP CORTE EXTERNO', '07/10/2026', 70, 'JAQUETA') + L(211, 2, ENF.replace('ENFESTO', 'CAD'), 'AGRUP CORTE EXTERNO', '07/10/2026', 30, 'CALCA'));
  igual('Almox com destino EXTERNO vira externo na importação normal', await total('ALMOX TECIDO', 'externo'), 70);

  // ---------- 5. Importar externo (ALMOX) ----------
  await reset();
  await externo(
    L(211, 10, ALMOX, 'AGRUP CORTE EXTERNO', '05/10/2026', 100, 'CORTE CALCA UNX') +
    L(211, 11, PCP, 'AGRUP CORTE EXTERNO', '05/10/2026', 200, 'CORTE CAMISA POLO') +
    L(211, 12, AM, 'AGRUP CORTE EXTERNO', '06/10/2026', 300, 'CORTE BONE') +
    L(211, 13, CAD, 'AGRUP CORTE EXTERNO', '06/10/2026', 50, 'CORTE BLUSA') +
    L(211, 14, ENF, 'AGRUP CORTE EXTERNO', '06/10/2026', 999, 'CORTE CALCA') +           // origem DEPOIS do Almox: ignora
    L(211, 15, ALMOX, 'ENFESTO', '06/10/2026', 999, 'CORTE CALCA'));                       // destino não é externo: ignora
  igual('externo do Almox: só Almox', (await chaves('ALMOX TECIDO')).filter(k => k.startsWith('211-10|')).length, 1);
  igual('externo vindo do PCP conta no PCP', await total('PCP PROGRAMACAO-CORTE', 'externo'), 200 + 300 + 50);
  igual('externo vindo da Análise de Medidas conta em Análise, CAD, PCP e Almox', [await total('ANALISE DE MEDIDAS', 'externo'), await total('CAD', 'externo'), await total('ALMOX TECIDO', 'externo')], [300, 300 + 50, 100 + 200 + 300 + 50]);
  igual('origem depois do Almox (Enfesto) é ignorada', await total('ENFESTO', 'juntos'), 0);
  igual('nada disso entra na visão fábrica', [await total('ALMOX TECIDO', 'fabrica'), await total('PCP PROGRAMACAO-CORTE', 'fabrica')], [0, 0]);
  await externo(L(211, 10, ALMOX, 'AGRUP CORTE EXTERNO', '05/10/2026', 100, 'CORTE CALCA UNX'));
  igual('reimportar externo não duplica', (await chaves('ALMOX TECIDO')).filter(k => k.startsWith('211-10|')).length, 1);

  // ---------- 6. Grupos de produto ----------
  const g = d => p.evaluate(x => grupoProdutoKPI(x), d);
  igual('CORTE CALCA ... = CALÇA', await g('CORTE CALCA UNX CARGO SARJA OPER. MELI007'), 'CALÇA');
  igual('SEMI - ACABADO CORTE CAMISA POLO = CAMISA POLO', await g('SEMI - ACABADO CORTE CAMISA POLO UNX MC MALHA SEGP232'), 'CAMISA POLO');
  igual('CAMISETA não vira CAMISA', await g('CORTE CAMISETA UNISSEX MC MALHA UNIV. SDXB004'), 'CAMISETA');
  igual('CAMISA FEM = CAMISA', await g('CAMISA FEM ML MICROFIBRA C/ LOGO PAIR503'), 'CAMISA');
  igual('JAQUETA', await g('CORTE JAQUETA UNX C/ FX. MICROFIBRA'), 'JAQUETA');
  igual('BERMUDA', await g('CORTE BERMUDA UNX CARGO SARJA'), 'BERMUDA');
  igual('BLUSA', await g('BLUSA FEM ML MICROFIBRA'), 'BLUSA');
  igual('CAPA DE COLETE = COLETE', await g('CORTE CAPA DE COLETE MASC C/ LOGO'), 'COLETE');
  igual('PALETÓ / BLAZER', await g('PALETO MASC'), 'PALETÓ / BLAZER');
  igual('vazio = SEM PRODUTO', await g(''), 'SEM PRODUTO');
  igual('desconhecido = OUTROS', await g('XPTO QUALQUER'), 'OUTROS');

  // ---------- 7. Tempo no setor ----------
  await reset();
  await normal(
    L(211, 1, PCP, ALMOX, '01/10/2026', 100, 'CALCA') + L(211, 1, ALMOX, ENF, '05/10/2026', 100, 'CALCA') +      // qui -> seg = 2 dias úteis
    L(211, 2, PCP, ALMOX, '02/10/2026', 50, 'CAMISA') + L(211, 2, ALMOX, ENF, '14/10/2026', 50, 'CAMISA') +      // sex -> qua = 8
    L(111, 2, ALMOX, ENF, '14/10/2026', 30, 'SEM ENTRADA'));                                                       // sem entrada registrada
  await externo(L(211, 3, PCP, 'AGRUP CORTE EXTERNO', '06/10/2026', 70, 'CORTE JAQUETA'));                         // externo não entra
  const t = await p.evaluate(() => { const r = calcularTempoNoSetorKPI('ALMOX TECIDO', '2026-10'); return { itens: r.itens.map(x => [x.op, x.ciclo, x.dias]).sort(), media: r.media, mediana: r.mediana, sem: r.semEntrada, ant: r.anterior }; });
  igual('tempo no setor em dias úteis (2 e 8)', t.itens, [['1', '211', 2], ['2', '211', 8]]);
  igual('média e mediana', [t.media, t.mediana], [5, 5]);
  igual('OP sem entrada é contada à parte; externo não entra', [t.sem, t.ant], [1, 'PCP PROGRAMACAO-CORTE']);
  igual('dias úteis: sex -> seg = 1', await p.evaluate(() => diasUteisEntreKPI('2026-10-02', '2026-10-05')), 1);
  igual('dias úteis: mesmo dia = 0', await p.evaluate(() => diasUteisEntreKPI('2026-10-05', '2026-10-05')), 0);

  // ---------- 8. Nuvem: ids com ciclo e volta ----------
  await reset();
  await normal(L(211, 7, ALMOX, ENF, '07/10/2026', 100, 'CALCA UNX', 'GILBERTO CORTE'));
  const nuvem = await p.evaluate(() => {
    const linhas = movimentacoesParaLinhasSupabase();
    const volta = linhasSupabaseParaMovimentacoes(linhas);
    const m = volta['ALMOX TECIDO']['211-7|2026-10-07'];
    return { id: linhas[0].id, produto: linhas[0].produto, oficina: linhas[0].oficina, restaurado: m && [m.ds, m.of, m.qtd, m.ciclo] };
  });
  igual('id na nuvem inclui o ciclo', nuvem.id, 'ALMOX TECIDO|211-7|2026-10-07');
  igual('produto e oficina vão para a nuvem', [nuvem.produto, nuvem.oficina], ['CALCA UNX', 'GILBERTO CORTE']);
  igual('e voltam da nuvem', nuvem.restaurado, ['CALCA UNX', 'GILBERTO CORTE', 100, '211']);

  // ---------- 9. Planilhas do mês (Excel) ----------
  await reset();
  await normal(L(211, 1, ALMOX, ENF, '07/10/2026', 100, 'CORTE CALCA UNX', 'INT') + L(211, 2, ALMOX, ENF, '07/10/2026', 40, 'CORTE CAMISA POLO', 'GILBERTO CORTE'));
  const plan = await p.evaluate(() => { definirVisaoKPI('juntos'); const d = montarPlanilhasMesKPI('2026-10'); return { produtos: d.produtos.filter(r => r[0] === 'ALMOX TECIDO').map(r => r.slice(0, 7)), cab: d.movimentacoes[0], tipo: d.movimentacoes.slice(1).map(r => r[5]).sort() }; });
  igual('aba PRODUTOS em fábrica+externo', plan.produtos, [['ALMOX TECIDO', 'CALÇA', 100, '71%', 1, 100, ''], ['ALMOX TECIDO', 'CAMISA POLO', 40, '29%', 1, 0, 40], ['ALMOX TECIDO', 'TOTAL DO SETOR', 140, '100%', 2, 100, 40]]);
  igual('MOVIMENTAÇÕES traz TIPO e grupo de produto', [plan.cab.includes('TIPO'), plan.cab.includes('GRUPO DE PRODUTO'), plan.tipo], [true, true, ['EXTERNO', 'FÁBRICA']]);
  {   // Excel do mês do KPI: linhas de total em destaque
    await p.evaluate(() => { definirVisaoKPI('fabrica'); const s = document.getElementById('seletorMesKPI') || document.querySelector('select[id*="MesKPI"]'); if (s) { s.innerHTML = '<option value="2026-10">x</option>'; s.value = '2026-10'; } });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.evaluate(() => baixarMesKPIExcel('2026-10'))]);
    const arq = path.join(os.tmpdir(), 'corte-pro-kpi.xlsx'); await dl.saveAs(arq);
    const ExcelJSnode = require('exceljs'); const wb = new ExcelJSnode.Workbook(); await wb.xlsx.readFile(arq);
    const destaque = [];
    wb.eachSheet(ws => ws.eachRow(r => { if (['TOTAL DO SETOR', 'TOTAL DO MÊS'].includes(r.getCell(2).value)) destaque.push(r.getCell(1).fill && r.getCell(1).fill.fgColor && r.getCell(1).fill.fgColor.argb); }));
    igual('Excel do mês (KPI): linhas de total em destaque azul', destaque.length > 0 && destaque.every(c => c === 'FFBDD7EE'), true);
  }


  // ---------- 10. Backup na nuvem (compressão) ----------
  const bk = await p.evaluate(async () => { const txt = JSON.stringify({ a: Array.from({ length: 3000 }, (_, i) => ({ i, t: 'ÁÇÃO ' + i })) }); const c = await comprimirTextoBackup(txt); return [await descomprimirTextoBackup(c) === txt, c.length < txt.length]; });
  igual('compressão do backup volta idêntica e menor', bk, [true, true]);

  igual('lupa da Sequência: acha a OP em qualquer grupo, mostra posição e leva até a linha', await p.evaluate(() => {
    const base = { local: 'PNP COST INF CALCA', ref: 'REF9', descRef: 'CALCA TESTE', cor: '', tempoPecaCostura: 1, diasLocal: 1, tipoProduto: '', prioridade: 99, minutosCostura: 10, minutosAcabamento: 0, dataFinalizacao: null };
    localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ ...base, op: '9101', ciclo: '211', qtd: 50 }, { ...base, op: '9102', ciclo: '211', qtd: 70 }, { ...base, local: 'PNP COST SUP CAMISA', op: '9200', ciclo: '211', qtd: 20, descRef: 'CAMISA X' }]));
    abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CAMISA'; renderizarSequenciamentoCostura();
    const inp = $('seqCostBusca'); inp.value = '9102'; renderizarBuscaSequenciaCostura();
    const r1 = $('seqCostBuscaResultado').innerText, ach = buscarOPNaSequenciaCostura('9102');
    irParaOPNaSequenciaCostura(ach[0].grupo, chaveOPCostura('9102', '211'));
    const r = [ach.length, ach[0].grupo, /Calça/i.test(r1), /fila/.test(r1), $('seqCostGrupo').value, !!document.querySelector('#seqCostListaOPs tr[data-seq-chave="9102|211"]')];
    inp.value = 'zzzz'; renderizarBuscaSequenciaCostura(); r.push(/Nenhuma OP/.test($('seqCostBuscaResultado').innerText), buscarOPNaSequenciaCostura('9').length);
    inp.value = ''; renderizarBuscaSequenciaCostura(); r.push($('seqCostBuscaResultado').style.display); return r;
  }), [1, 'CALCA', true, true, 'CALCA', true, true, 0, 'none']);
  igual('limpar mês da eficiência: apaga local e na nuvem, e o dia não volta ao reabrir a aba', await p.evaluate(async () => {
    const velho = supabaseClient, velhaSessao = sessaoAdminAtual, velhoPapel = papelUsuarioAtual, velhoConfirm = window.confirm;
    const nuvem = { '2026-09-10': { locais: { 'PNP COST SUP CEL 2': { pecas: 5, minutos: 50, ops: 1, semTempo: 0 } }, pessoasLocal: {} }, '2026-10-05': { locais: { 'PNP COST SUP CEL 2': { pecas: 9, minutos: 90, ops: 1, semTempo: 0 } }, pessoasLocal: {} } };
    supabaseClient = { from: () => ({
      upsert: rows => { (Array.isArray(rows) ? rows : [rows]).forEach(r => { nuvem[r.id] = r.dados; }); return Promise.resolve({ error: null }); },
      select: () => { const res = Promise.resolve({ data: Object.entries(nuvem).map(([id, dados]) => ({ id, dados })), error: null }); res.in = () => res; return res; } }) };
    sessaoAdminAtual = { user: { email: 'admin@x.com' } }; papelUsuarioAtual = 'admin'; window.confirm = () => true;
    localStorage.setItem('eficienciaCostura', JSON.stringify({ ...nuvem })); localStorage.removeItem('eficienciaCosturaPendentes');
    popularSeletorMesEfCostura(); $('seletorMesEfCostura').value = '2026-09';
    limparMesEfCostura(); await new Promise(r => setTimeout(r, 100));
    const aposLimpar = Object.keys(obterEficienciaCostura());
    await carregarEfCosturaDaNuvem();
    const r = [aposLimpar.join(), Object.keys(obterEficienciaCostura()).join(), nuvem['2026-09-10'].apagado === true, '2026-10-05' in nuvem && !nuvem['2026-10-05'].apagado];
    // gráficos de um mês sem dados não podem ficar na tela
    graficoEfCosturaInstance = new Chart($('graficoEfCostura'), { type: 'line', data: { labels: ['a'], datasets: [{ data: [1] }] } }); $('graficoEfCosturaJuntoWrap').style.display = '';
    $('seletorMesEfCostura').value = '2026-09'; renderizarEficienciaCostura();
    r.push(graficoEfCosturaInstance === null, $('graficoEfCosturaJuntoWrap').style.display);
    supabaseClient = velho; sessaoAdminAtual = velhaSessao; papelUsuarioAtual = velhoPapel; window.confirm = velhoConfirm; localStorage.removeItem('eficienciaCostura'); return r;
  }), ['2026-10-05', '2026-10-05', true, true, true, 'none']);
  igual('grupo Híbrida na Sequência: existe no seletor, pega o local da célula e só ele', await p.evaluate(() => {
    const base = { ref: 'RH', descRef: 'JALECO HIBRIDO', cor: '', tempoPecaCostura: 2, diasLocal: 1, tipoProduto: '', prioridade: 99, minutosCostura: 40, minutosAcabamento: 0, dataFinalizacao: null, ciclo: '211' };
    const bak = localStorage.getItem('porOPCosturaDetalhado'), grupoBak = $('seqCostGrupo').value;
    localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ ...base, op: '9301', local: 'PNP COST CEL HIBRIDA', qtd: 20 }, { ...base, op: '9302', local: 'PNP COST INF CALCA', qtd: 30 }]));
    abrirAba(null, 'aba-seq-costura'); const sel = $('seqCostGrupo'); sel.value = 'HIBRIDA'; renderizarSequenciamentoCostura();
    const fila = montarFilaSequenciamentoCostura('HIBRIDA'), cal = montarFilaSequenciamentoCostura('CALCA');
    const r = [[...sel.options].some(o => o.value === 'HIBRIDA'), fila.map(o => o.op).join(), cal.map(o => o.op).join(), !!document.querySelector('#seqCostListaOPs tr[data-seq-chave="9301|211"]'), buscarOPNaSequenciaCostura('9301')[0].rotulo];
    localStorage.setItem('porOPCosturaDetalhado', bak); sel.value = grupoBak; renderizarSequenciamentoCostura(); return r;
  }), [true, '9301', '9302', true, 'Híbrida']);
  igual('eficiência no cantinho da Sequência: quem só abre a Sequência (Luis) recebe da nuvem', await p.evaluate(async () => {
    const velho = supabaseClient, velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual, bak = localStorage.getItem('eficienciaCostura');
    const hoje = new Date(); const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-05`;
    supabaseClient = { from: () => ({ select: () => Promise.resolve({ data: [{ id: dia, dados: { locais: { 'PNP COST INF CALCA': { pecas: 10, minutos: 264, ops: 1, semTempo: 0 } }, pessoasLocal: { 'PNP COST INF CALCA': 1 } } }], error: null }) }) };
    sessaoAdminAtual = { user: { email: 'luis@x.com' } }; papelUsuarioAtual = 'sequencia'; localStorage.removeItem('eficienciaCostura');
    abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CALCA';
    document.getElementById('abrirAba-aba-seq-costura').click(); await new Promise(r => setTimeout(r, 500));
    const txt = $('seqCostEfKpi').innerText;
    supabaseClient = velho; sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP; if (bak) localStorage.setItem('eficienciaCostura', bak); else localStorage.removeItem('eficienciaCostura');
    return /50/.test(txt);
  }), true);
  igual('dias extras trabalhados: sábado vira dia útil no cronograma e nos prazos', await p.evaluate(() => {
    const bak = localStorage.getItem('diasExtrasSeqProducao'), bakF = localStorage.getItem('feriadosSeqProducao');
    localStorage.removeItem('diasExtrasSeqProducao'); localStorage.setItem('feriadosSeqProducao', '[]');
    const sex = new Date(2026, 10, 13), iso = d => d.toISOString().slice(0, 10), r = [];
    r.push(iso(proximoDiaUtilCostura(sex)), iso(somarDiasUteisCostura(sex, 1)), iso(subtrairDiasUteisCostura(new Date(2026, 10, 16), 1)));   // sem extra: pula o fim de semana
    localStorage.setItem('diasExtrasSeqProducao', JSON.stringify(['2026-11-14']));
    r.push(iso(proximoDiaUtilCostura(sex)), iso(somarDiasUteisCostura(sex, 1)), iso(subtrairDiasUteisCostura(new Date(2026, 10, 16), 1)));   // com sábado extra: conta o sábado
    localStorage.setItem('feriadosSeqProducao', JSON.stringify(['2026-11-14'])); r.push(ehDiaDeTrabalhoCostura(new Date(2026, 10, 14)));   // extra vale até se também for feriado
    adicionarDiaExtra('2026-11-21'); r.push(obterDiasExtras().join()); removerDiaExtra('2026-11-21'); r.push(obterDiasExtras().join(), /sábado/.test((renderizarModalDiasExtras(), $('modalDiasExtras').innerText)));
    if (bak) localStorage.setItem('diasExtrasSeqProducao', bak); else localStorage.removeItem('diasExtrasSeqProducao'); if (bakF) localStorage.setItem('feriadosSeqProducao', bakF); else localStorage.removeItem('feriadosSeqProducao');
    return r;
  }), ['2026-11-16', '2026-11-16', '2026-11-13', '2026-11-14', '2026-11-14', '2026-11-14', true, '2026-11-14,2026-11-21', '2026-11-14', true]);
  igual('calendário na nuvem: dia extra e feriado cadastrados chegam a outro navegador; nuvem vazia sobe o que já existe', await p.evaluate(async () => {
    const velho = supabaseClient, velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual, bakE = localStorage.getItem('diasExtrasSeqProducao'), bakF = localStorage.getItem('feriadosSeqProducao');
    const nuvem = {};
    supabaseClient = { from: () => ({ select: () => ({ eq: (_c, id) => ({ maybeSingle: () => Promise.resolve({ data: nuvem[id] ? { dados: nuvem[id] } : null, error: null }) }) }),
      upsert: row => { nuvem[row.id] = row.dados; return Promise.resolve({ error: null }); } }) };
    sessaoAdminAtual = { user: { email: 'admin@x.com' } }; papelUsuarioAtual = 'admin';
    localStorage.setItem('feriadosSeqProducao', JSON.stringify(['2026-12-25'])); localStorage.removeItem('diasExtrasSeqProducao');
    await carregarCalendarioProducaoDaNuvem();                       // nuvem vazia → sobe o feriado que já existia
    const r = [JSON.stringify(nuvem.calendario_producao)];
    adicionarDiaExtra('2026-11-14'); await new Promise(x => setTimeout(x, 80)); r.push(nuvem.calendario_producao.extras.join());
    localStorage.clear(); papelUsuarioAtual = 'sequencia';          // outro navegador (Luis) sem nada local
    await carregarCalendarioProducaoDaNuvem(); r.push(obterDiasExtras().join(), obterFeriados().join());
    papelUsuarioAtual = 'admin'; removerDiaExtra('2026-11-14'); await new Promise(x => setTimeout(x, 80)); r.push(nuvem.calendario_producao.extras.length, obterDiasExtras().length);
    supabaseClient = velho; sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP;
    if (bakE) localStorage.setItem('diasExtrasSeqProducao', bakE); else localStorage.removeItem('diasExtrasSeqProducao'); if (bakF) localStorage.setItem('feriadosSeqProducao', bakF); else localStorage.removeItem('feriadosSeqProducao');
    return r;
  }), ['{"feriados":["2026-12-25"],"extras":[]}', '2026-11-14', '2026-11-14', '2026-12-25', 0, 0]);
  igual('papel sequencia: vê o botão DIAS EXTRAS e consegue cadastrar/remover (feriados continuam fechados)', await p.evaluate(() => {
    const velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual, bak = localStorage.getItem('diasExtrasSeqProducao');
    sessaoAdminAtual = { user: { email: 'luis@x.com' } }; papelUsuarioAtual = 'sequencia'; document.body.classList.add('modo-sequencia', 'modo-visitante'); abrirAba(null, 'aba-seq-costura');
    const vis = id => { const b = document.getElementById(id); return !!b && getComputedStyle(b).display !== 'none'; };
    const r = [vis('btnGerenciarDiasExtras'), vis('btnGerenciarFeriados')];
    renderizarModalDiasExtras(); $('modalDiasExtras').style.display = 'flex'; r.push(vis('inputNovoDiaExtra'));
    adicionarDiaExtra('2026-12-06'); r.push(obterDiasExtras().includes('2026-12-06')); renderizarModalDiasExtras(); removerDiaExtra('2026-12-06'); r.push(!obterDiasExtras().includes('2026-12-06'));
    $('modalDiasExtras').style.display = 'none'; sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP; document.body.classList.remove('modo-sequencia', 'modo-visitante'); aplicarRestricaoDeAbaVisitante();
    if (bak) localStorage.setItem('diasExtrasSeqProducao', bak); else localStorage.removeItem('diasExtrasSeqProducao'); return r;
  }), [true, false, true, true, true]);
  igual('papel sequencia: acessa Sequência, KPI (só eficiência da costura), Plano da costura, Produção por grupo e Preparação; o resto continua fechado', await p.evaluate(() => {
    const velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual, velhoSel = document.querySelector('.aba-conteudo.ativa').id;
    sessaoAdminAtual = { user: { email: 'luis@x.com' } }; papelUsuarioAtual = 'sequencia'; document.body.classList.add('modo-sequencia', 'modo-visitante');
    const liberada = ['aba-seq-costura', 'aba-kpi', 'aba-plano-costura', 'aba-prioridades', 'aba-preparacao', 'aba-producao-grupo'].map(abaLiberadaAgora);
    abrirAba(null, 'aba-kpi'); const vis = sel => { const b = document.querySelector(sel); return !!b && getComputedStyle(b).display !== 'none'; };
    const r = [liberada.join(), vis('#aba-kpi > .secao:not(#secaoEficienciaCostura)'), vis('#secaoEficienciaCostura'), vis('#btnBaixarMesEfCostura'), vis('#btnLimparMesEfCostura'), vis('#btnPlanoSeqCostura')];
    r.push(exigirLogadoNaSequencia('x'));
    document.body.classList.remove('modo-sequencia', 'modo-visitante'); sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP; abrirAba(null, velhoSel); return r;
  }), ['true,true,true,false,true,true', false, true, true, false, true, true]);
  // ---------- 10b. Plano da costura ----------
  await p.evaluate(() => {
    localStorage.removeItem('planoCostura'); localStorage.removeItem('eficienciaCostura');
    const base = { local: 'PNP COST INF CALCA', ref: '', descRef: 'CALCA TESTE', cor: '', tempoPecaCostura: 1, diasLocal: 1, tipoProduto: '', prioridade: 99, minutosCostura: 10, minutosAcabamento: 0, dataFinalizacao: null };
    localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ ...base, op: '101', ciclo: '211', qtd: 100, dataFinalizacao: '2026-10-20T12:00:00.000Z' }, { ...base, op: '102', ciclo: '211', qtd: 80 }, { ...base, op: '103', ciclo: '211', qtd: 60 }]));
    abrirAba(null, 'aba-plano-costura'); $('planoCosturaData').value = '2026-10-23'; renderizarPlanoCostura();   // sexta-feira
  });
  igual('acabamento, enfesto e etiquetação ficam fora do plano', await p.evaluate(() => opsDisponiveisPlanoCostura().map(g => g.chave).filter(c => ['ACABAMENTO', 'ENFESTO', 'ETIQUETACAO'].includes(c))), []);
  await p.evaluate(() => { abrirAba(null, 'aba-seq-costura'); renderizarSequenciamentoCostura(); document.querySelectorAll('.check-imprimir-seq').forEach(c => { c.checked = true; }); });
  igual('botão SALVAR NO PLANO existe', await p.evaluate(() => !!document.getElementById('btnPlanoSeqCostura')), true);
  await p.evaluate(async () => { await adicionarMarcadasAoPlanoCostura(); });
  igual('marcadas entram no plano de hoje', await p.evaluate(() => ['101', '102', '103'].every(o => opEstaNoPlanoCostura(o, '211'))), true);
  await p.evaluate(async () => { await tirarOPDoPlanoCostura('102', '211'); });
  igual('TIRAR remove a OP do plano', await p.evaluate(() => opEstaNoPlanoCostura('102', '211')), false);
  await p.evaluate(async () => { renderizarSequenciamentoCostura(); document.querySelectorAll('.check-imprimir-seq').forEach(c => { c.checked = true; }); await adicionarMarcadasAoPlanoCostura(); });
  igual('plano guarda a data de finalização do dia em que foi salvo', await p.evaluate(() => obterPlanosCostura()[hojeISOLocalPlanoCostura()].ops.every(o => 'fin' in o)), true);
  igual('data de finalização salva aparece no plano', await p.evaluate(() => { renderizarPlanoCostura(); return obterPlanosCostura()[hojeISOLocalPlanoCostura()].ops.find(o => o.op === '101').fin.startsWith('2026-10-20'); }), true);
  igual('se a data mudar na sequência, o plano avisa', await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('porOPCosturaDetalhado')); l.find(x => x.op === '101').dataFinalizacao = '2026-10-25T12:00:00.000Z'; localStorage.setItem('porOPCosturaDetalhado', JSON.stringify(l)); const o = obterPlanosCostura()[hojeISOLocalPlanoCostura()].ops.find(x => x.op === '101'); return /agora/.test(htmlFinalizacaoPlanoCostura(o, mapaFinAtualPlanoCostura()));
  }), true);
  igual('plano guarda pessoas e eficiência do dia', await p.evaluate(() => { const c = obterPlanosCostura()[hojeISOLocalPlanoCostura()].cap; return !!c && c.pessoas === (parseFloat(document.getElementById('seqCostPessoas').value) || 0) && c.ef > 0; }), true);
  igual('balanço da costura mostra a referência da OP', await p.evaluate(() => { const r = compararSeqCostura([{ op: '9', ciclo: '1', local: 'X', descRef: 'CORTE CAMISA MASC LONGA NOME', ref: 'HSTC012', qtd: 5 }], []); return r.saidaTotal[0].codRef; }), 'HSTC012');
  {   // sincronização: local "AGRUP CORTE EXTERNO" não pode virar etapa CORTE
    const linhaSinc = (op, loc) => { const c = Array(41).fill(''); c[3] = 'CORTE CAMISA TESTE'; c[4] = '211'; c[5] = op; c[6] = '10'; c[21] = loc; c[25] = '1'; c[26] = '1005989'; c[27] = 'TECIDO X'; c[28] = 'segp031'; return c.join(';'); };
    const fs2 = path.join(os.tmpdir(), 'corte-pro-sinc.csv');
    fs.writeFileSync(fs2, Array(41).fill('X').map((v, i) => i === 0 ? 'CHAVE' : i === 26 ? 'CODIGO M.P' : i === 27 ? 'DESCRIÇÃO M.P' : i === 28 ? 'REFERENCIA' : v).join(';') + '\n' + linhaSinc('7001', 'PNP CORTE') + '\n' + linhaSinc('7002', 'PNP AGRUP CORTE EXTERNO') + '\n');
    await p.setInputFiles('#inputExcel', fs2);
    await p.evaluate(() => { processarExcel(); }); await p.waitForTimeout(800);
    igual('local externo (AGRUP CORTE EXTERNO) não vira etapa CORTE na sincronização', await p.evaluate(() => [bancoDadosOPs.some(o => o.id === '7001' && o.etapa === 7), bancoDadosOPs.some(o => o.id === '7002')]), [true, false]);
  }
  igual('sincronização lê referência e matéria-prima pelo título (colunas mudaram de lugar)', await p.evaluate(() => { const o = bancoDadosOPs.find(x => x.id === '7001'); return [o.referencia, o.codigoMP]; }), ['SEGP031', '1005989']);
  {   // aba PREPARAÇÃO: janelas por local, ordem por finalização, plano do dia
    const cab = 'Emp;Descrição Local;Ciclo;OP;Descrição Referência;Qt OP Local;Data Finalização;Dias Local;Local Obs.\n';
    const lin = (loc, op, qtd, fin, dias) => `1;${loc};211;${op};CORTE CALCA X;${qtd};${fin};${dias};GILBERTO\n`;
    const fp = path.join(os.tmpdir(), 'corte-pro-prep.csv');
    fs.writeFileSync(fp, cab + lin('PNP PREP PARTES SUP', '1', 10, '2026-11-05', 3) + lin('PNP PREP PARTES SUP', '2', 20, '2026-11-01', 1) + lin('PNP PREP GOLA E PUNHO', '3', 5, '2026-11-02', 2) + lin('PNP SILK INTERNO', '4', 7, '', 9) + lin('PNP DISTRIBUICAO INT', '5', 9, '2026-11-03', 1) + lin('PNP CORTE', '6', 99, '2026-11-03', 1) + lin('PNP COSTURA PROGAMADA', '9', 30, '2026-11-04', 2) + lin('PNP COSTURA PROGRAMADA', '10', 5, '2026-11-04', 2));
    await p.setInputFiles('#inputPorOPPreparacao', fp);
    await p.evaluate(() => { processarPorOPPreparacao(); }); await p.waitForTimeout(800);
    igual('grafias PROGAMADA e PROGRAMADA caem na mesma janela', await p.evaluate(() => obterOPsPreparacao().filter(o => o.local === 'PNP COSTURA PROGAMADA').map(o => o.op).sort()), ['10', '9']);
    igual('preparação guarda só as OPs dos locais da preparação', await p.evaluate(() => obterOPsPreparacao().map(o => o.op).sort()), ['1', '10', '2', '3', '4', '5', '9']);
    {   // balanço da preparação: reimporta com mudanças (1 saiu, 4 mudou de janela, 6 nova)
      fs.writeFileSync(fp, cab + lin('PNP PREP PARTES SUP', '1', 10, '2026-11-05', 3) + lin('PNP PREP PARTES SUP', '2', 12, '2026-11-01', 1) + lin('PNP PREP GOLA E PUNHO', '3', 5, '2026-11-02', 2) + lin('PNP BORDADO INTERNO', '4', 7, '', 9) + lin('PNP DISTRIBUICAO INT', '5', 9, '2026-11-03', 1) + lin('PNP PREP PARTES INF', '8', 40, '2026-11-09', 0));
      await p.setInputFiles('#inputPorOPPreparacao', fp); await p.waitForTimeout(800);   // o próprio evento 'change' importa
      const b = await p.evaluate(() => { const t = document.getElementById('modalBalancoSincronizacao').innerText; return { titulo: /BALANÇO DA PREPARAÇÃO/.test(t), parcial: /saiu 8 de 20/i.test(t), novas: /NOVAS NA PREPARAÇÃO/i.test(t), local: /Silk[^\n]*Bordado/i.test(t) }; });
      igual('reimportar a preparação mostra o balanço (parcial, nova, mudou de janela)', b, { titulo: true, parcial: true, novas: true, local: true });
      await p.evaluate(() => fecharModais());
    }
    await p.evaluate(() => { abrirAba(null, 'aba-preparacao'); renderizarPreparacao(); });
    igual('janela ordena pela finalização mais próxima', await p.evaluate(() => Array.from(document.querySelectorAll('.check-prep')).slice(0, 2).map(c => c.dataset.chave)), ['211-2', '211-1']);
    {   // setinhas ▲▼: ordem manual por janela
      igual('setas: aparecem em cada linha; a 1ª não sobe e a última não desce', await p.evaluate(() => { const t = [...document.querySelectorAll('#prepJanela-SUP-0 tbody tr')]; return [t[0].querySelectorAll('.prep-seta')[0].disabled, t[0].querySelectorAll('.prep-seta')[1].disabled, t[t.length - 1].querySelectorAll('.prep-seta')[1].disabled, document.querySelectorAll('.prep-seta').length > 2]; }), [true, false, true, true]);
      await p.evaluate(() => { localStorage.removeItem('ordemPreparacao'); window.__ini = Array.from(document.querySelectorAll('#prepJanela-SUP-0 tbody tr')).map(tr => tr.dataset.prepLinha); document.querySelector('#prepJanela-SUP-0 tbody tr .prep-seta:nth-child(2)').click(); });
      igual('setas: ▼ na 1ª troca com a 2ª e fica guardado', await p.evaluate(() => [Array.from(document.querySelectorAll('#prepJanela-SUP-0 tbody tr')).slice(0, 2).map(tr => tr.dataset.prepLinha).join() === [window.__ini[1], window.__ini[0]].join(), (obterOrdemPrep()['PNP PREP PARTES SUP'] || []).length === window.__ini.length]), [true, true]);
      igual('setas: aparece o botão ORDEM AUTOMÁTICA só na janela mexida', await p.evaluate(() => [/ORDEM AUTOMÁTICA/.test(document.getElementById('prepJanela-SUP-0').innerText), /ORDEM AUTOMÁTICA/.test(document.getElementById('prepJanela-SUP-1').innerText)]), [true, false]);
      igual('setas: ▲ desfaz', await p.evaluate(() => { document.querySelectorAll('#prepJanela-SUP-0 tbody tr')[1].querySelectorAll('.prep-seta')[0].click(); return Array.from(document.querySelectorAll('#prepJanela-SUP-0 tbody tr')).map(tr => tr.dataset.prepLinha).join() === window.__ini.join(); }), true);
      igual('setas: OP marcada urgente com ordem manual vai pro topo da janela', await p.evaluate(async () => {
        const ult = window.__ini[window.__ini.length - 1], ch = ult.split('|')[0], vel = localStorage.getItem('urgentesPreparacao');
        await alternarUrgentePreparacao(ch);
        const topo = document.querySelector('#prepJanela-SUP-0 tbody tr').dataset.prepLinha === ult;
        localStorage.setItem('urgentesPreparacao', vel || '[]'); return topo;
      }), true);
      igual('Preparação: barra de capacidade soma o Tempo das OPs marcadas, mantém a marcação ao redesenhar e avisa quando passa do dia', await p.evaluate(() => {
        const g = GRUPOS_PREPARACAO.find(x => x.chave === subabaPreparacao) || GRUPOS_PREPARACAO[0], j = g.janelas.find(x => x.tempo) || g.janelas[0];
        const velT = temposPreparacaoCache, velP = localStorage.getItem('pessoasPreparacao'), velM = localStorage.getItem('minPessoaPreparacao');
        temposPreparacaoCache = {}; obterOPsPreparacao().forEach(o => { temposPreparacaoCache[`${o.ciclo}-${o.op}`] = { [normLocalPrep(j.tempo || 'X')]: 2 }; });
        localStorage.setItem('pessoasPreparacao', JSON.stringify({ [g.chave]: 1 })); localStorage.setItem('minPessoaPreparacao', '100');   // 100 min/dia
        renderizarPreparacao();
        const el = () => $('prepCapacidadeSelecao'), txt = () => el().textContent.replace(/\s+/g, ' ');
        const antes = /Marque OPs/.test(txt());
        const cbs = [...document.querySelectorAll('#preparacaoConteudo .check-prep:not(:disabled)')].filter(c => parseFloat(c.dataset.tempo) > 0);
        if (cbs.length < 2) return 'sem OPs com tempo: ' + cbs.length;
        const soma = (parseFloat(cbs[0].dataset.tempo) || 0) + (parseFloat(cbs[1].dataset.tempo) || 0);
        cbs[0].checked = true; cbs[0].dispatchEvent(new Event('change', { bubbles: true }));
        cbs[1].checked = true; cbs[1].dispatchEvent(new Event('change', { bubbles: true }));
        const marcadas = /2 marcada/.test(txt()) && txt().includes(Math.round(soma).toLocaleString('pt-BR') + ' min');
        renderizarPreparacao();   // redesenha: continua marcada
        const continua = document.querySelectorAll('#preparacaoConteudo .check-prep:checked:not(:disabled)').length === 2 && /2 marcada/.test(txt());
        const nivel = el().dataset.nivel, esperado = soma > 100 ? 'estourou' : (soma >= 80 ? 'cheio' : 'ok');
        document.querySelectorAll('#preparacaoConteudo .check-prep').forEach(c => { if (!c.disabled) c.checked = false; });
        temposPreparacaoCache = velT;
        if (velP) localStorage.setItem('pessoasPreparacao', velP); else localStorage.removeItem('pessoasPreparacao');
        if (velM) localStorage.setItem('minPessoaPreparacao', velM); else localStorage.removeItem('minPessoaPreparacao');
        renderizarPreparacao();
        return [antes, marcadas, continua, nivel === esperado];
      }), [true, true, true, true]);
      igual('setas: com filtro "só partes" ou OP nova, a ordem manual continua valendo e OP fora da lista vai pro fim', await p.evaluate(() => {
        const todas = obterOrdemPrep(); todas['PNP PREP PARTES SUP'] = todas['PNP PREP PARTES SUP'].slice(0, 1); salvarOrdemPrepLocal(todas);   // só a 1ª está "guardada"
        renderizarPreparacao(); const lin = Array.from(document.querySelectorAll('#prepJanela-SUP-0 tbody tr')).map(tr => tr.dataset.prepLinha);
        return lin[0] === todas['PNP PREP PARTES SUP'][0] && lin.length === window.__ini.length;
      }), true);
      igual('setas: ORDEM AUTOMÁTICA devolve a ordem original', await p.evaluate(() => { const v = window.confirm; window.confirm = () => true; voltarOrdemAutomaticaPrep('PNP PREP PARTES SUP'); window.confirm = v; return [Array.from(document.querySelectorAll('#prepJanela-SUP-0 tbody tr')).map(tr => tr.dataset.prepLinha).join() === window.__ini.join(), !obterOrdemPrep()['PNP PREP PARTES SUP']]; }), [true, true]);
      igual('setas: ordem sobe e desce da nuvem (outro navegador recebe, só a janela mexida)', await p.evaluate(async () => {
        const velho = supabaseClient, velhaS = sessaoAdminAtual; const nuvem = {};
        supabaseClient = { from: () => ({ upsert: row => { nuvem[row.id] = row; return Promise.resolve({ error: null }); }, select: () => ({ eq: (_c, id) => ({ maybeSingle: () => Promise.resolve({ data: nuvem[id] ? { dados: nuvem[id].dados } : null, error: null }) }) }) }) };
        sessaoAdminAtual = { user: { email: 'raquel@x.com' } };
        localStorage.removeItem('ordemPreparacao'); document.querySelector('#prepJanela-SUP-0 tbody tr .prep-seta:nth-child(2)').click(); await new Promise(r => setTimeout(r, 150));
        const gravou = Object.keys((nuvem.ordem_preparacao || { dados: { ordem: {} } }).dados.ordem);
        const guardada = obterOrdemPrep(); localStorage.removeItem('ordemPreparacao'); await carregarOrdemPreparacaoDaNuvem();
        const r = [gravou.join(), JSON.stringify(obterOrdemPrep()) === JSON.stringify(guardada)];
        localStorage.removeItem('ordemPreparacao'); supabaseClient = velho; sessaoAdminAtual = velhaS; renderizarPreparacao(); return r;
      }), ['PNP PREP PARTES SUP', true]);
    }
    await p.evaluate(() => { document.querySelectorAll('.check-prep').forEach(c => { if (['211-2', '211-3'].includes(c.dataset.chave)) c.checked = true; }); salvarMarcadasNoPlanoPreparacao(); });
    igual('plano da preparação salva as marcadas', await p.evaluate(() => obterPlanosPreparacao()[hojePreparacao()].ops.map(o => o.op).sort()), ['2', '3']);
    await p.evaluate(() => abrirSubabaPreparacao('LOGO'));
    igual('sub-aba mostra só o grupo escolhido', await p.evaluate(() => [/Silk/.test(document.getElementById('preparacaoConteudo').innerText), document.querySelectorAll('.check-prep').length]), [true, 1]);
    igual('preparação: coluna Dias atraso (Análise de Pedidos) no lugar do Mês destino', await p.evaluate(() => {
      const bakA = localStorage.getItem('atrasoPorOP'); localStorage.setItem('opsMesDestino', JSON.stringify({ '211-4': '2026-11' }));
      guardarAtrasoPorOP({ '211-4': 17 }, new Date().toISOString()); renderizarPreparacao();
      const t = document.getElementById('preparacaoConteudo').innerText, r = [/Dias atraso/i.test(t), /\b17\b/.test(t), /NOV\/2026|M[êe]s destino/i.test(t)];
      if (bakA) localStorage.setItem('atrasoPorOP', bakA); else localStorage.removeItem('atrasoPorOP'); renderizarPreparacao(); return r;
    }), [true, true, false]);
    igual('tempos da preparação: lê a planilha (ciclo desce nas linhas, linha só de local é ignorada)', await p.evaluate(() => {
      const m = extrairTemposPreparacaoDasLinhas([['Tipo de Operacao', null, null, 'PREP PARTES SUPERIOR', 'PREP SEPARACAO'], ['Empresa', 'Ciclo', 'OP', 'Tempo Peca OP Local', 'Tempo Peca OP Local'], ['1', '211', '1', 6, 0.5], [null, null, null, 6, 0.5], [null, null, '7', 2.5, null]]);
      return [m['211-1']['PREP PARTES SUPERIOR'], m['211-7']['PREP PARTES SUPERIOR'], '211-7' in m && !('PREP SEPARACAO' in m['211-7']), Object.keys(m).length];
    }), [6, 2.5, true, 4]);
    igual('tempos da preparação: janela mostra min/peça e tempo total da OP', await p.evaluate(() => {
      temposPreparacaoCache = { '211-1': { 'PREP PARTES SUPERIOR': 2 } }; abrirSubabaPreparacao('SUP');
      const j = document.getElementById('prepJanela-SUP-0'), op = obterOPsPreparacao().find(o => o.ciclo === '211' && o.op === '1');
      return [/Min\/peça/.test(j.innerText), j.innerText.includes(fmtMinPrep(op.qtd * 2)), fmtMinPrep(150)];
    }), [true, true, '2h30']);
    igual('pessoas por grupo: calcula disponível/dia, fila e dias para zerar', await p.evaluate(() => {
      temposPreparacaoCache = { '211-1': { 'PREP PARTES SUPERIOR': 60 }, '211-2': { 'PREP PARTES SUPERIOR': 60 } }; abrirSubabaPreparacao('SUP');
      definirPessoasPreparacao('SUP', '2');
      const c = document.getElementById('preparacaoConteudo').innerText, qtd = obterOPsPreparacao().filter(o => o.local === 'PNP PREP PARTES SUP' && ['1', '2'].includes(o.op)).reduce((s, o) => s + o.qtd, 0);
      const zera = () => [...document.querySelectorAll('#preparacaoConteudo .prep-cartao')].find(x => /zera em/i.test(x.querySelector('.prep-cartao-rot').textContent)).querySelector('.prep-cartao-num').textContent;
      const ok = [/disponível 17h36\/dia/.test(c), zera() !== '—', c.includes(fmtMinPrep(qtd * 60))];
      definirPessoasPreparacao('SUP', '0'); return [...ok, zera() === '—', fmtDiasPrep(0.5)];
    }), [true, true, true, true, '0,5 dia']);
    igual('observação por OP: salva, aparece no campo e persiste ao redesenhar', await p.evaluate(async () => {
      abrirSubabaPreparacao('SUP'); const o1 = obterOPsPreparacao().find(o => o.ciclo === '211' && o.op === '1'), k1 = chaveOPPrep(o1); await salvarObsPreparacao(k1, '  falta botão  '); renderizarPreparacao();
      const inp = [...document.querySelectorAll('#prepJanela-SUP-0 tr')].find(tr => tr.querySelector('.check-prep') && tr.querySelector('.check-prep').dataset.chave === '211-1').querySelector('.prep-obs');
      const r = [inp.value, obterObsPreparacao()[k1]]; await salvarObsPreparacao(k1, ''); return [...r, k1 in obterObsPreparacao()];
    }), ['falta botão', 'falta botão', false]);
    igual('partes: reconhece as 2 abas, marca PARTE e guarda onde está a outra metade', await p.evaluate(() => {
      const ab = abasInteirasEPartesPreparacao(['sem partes', 'somente partes']), um = abasInteirasEPartesPreparacao(['Planilha1']);
      const cab = ['Descrição Local', 'Ciclo', 'OP', 'Qt OP Local'], todas = [];
      const inteiras = extrairOPsPreparacaoDasLinhas([cab, ['PNP SEPARAR PECAS / UNIR CORPO E PTS', '211', '9001', 10]], false, todas);
      const partes = extrairOPsPreparacaoDasLinhas([cab, ['PNP PREP GOLA E PUNHO', '211', '9001', 10], ['EXT BORDADO X', '211', '9001', 10]], true, todas);
      const lista = [...inteiras, ...partes]; anexarOutrasMetadesPreparacao(lista, todas);
      return [ab.partes.join(), ab.inteiras.join(), um.partes.length, um.inteiras.join(), inteiras[0].parte, partes[0].parte, lista[0].outros.length, lista[1].outros.map(x => x[1] + x[0]).join('|'), paraBalancoPrep(partes[0]).op];
    }), ['somente partes', 'sem partes', 0, 'Planilha1', false, true, 2, '0PNP SEPARAR PECAS / UNIR CORPO E PTS|1EXT BORDADO X', '9001 (parte)']);
    igual('partes: selo PARTE e filtro Só partes / Só inteiras', await p.evaluate(() => {
      const bak = obterOPsPreparacao(); const mk = (op, parte) => ({ op, ciclo: '300', local: 'PNP PREP GOLA E PUNHO', parte, ref: '', descRef: 'X', cor: '', qtd: 5, tipo: '', localProd: '', fin: null, dias: 1, outros: parte ? [['PNP SEPARAR PECAS / UNIR CORPO E PTS', 0, 5]] : undefined });
      localStorage.setItem('porOPPreparacao', JSON.stringify([mk('A1', false), mk('A2', true)])); abrirSubabaPreparacao('SUP');
      const n = () => document.querySelectorAll('#prepJanela-SUP-1 .check-prep').length, selos = () => document.querySelectorAll('#prepJanela-SUP-1 .selo-parte').length;
      const r = [n(), selos(), /inteira em SEPARAR PECAS/.test(document.getElementById('preparacaoConteudo').innerText)];
      definirFiltroTipoPreparacao('partes'); r.push(n()); definirFiltroTipoPreparacao('inteiras'); r.push(n()); definirFiltroTipoPreparacao('todas');
      localStorage.setItem('porOPPreparacao', JSON.stringify(bak)); renderizarPreparacao(); return r;
    }), [2, 1, true, 1, 1]);
    igual('PREPARAÇÃO na nuvem: quem importa publica, os outros veem a mesma lista (só a mais nova vale) e o papel "sequencia" só consulta', await p.evaluate(async () => {
      const ks = ['porOPPreparacao', 'porOPPreparacaoEm', 'porOPPrepNuvemEm', 'porOPPrepPublicadaEm'], bak = ks.map(k => localStorage.getItem(k)), limpa = () => ks.forEach(k => localStorage.removeItem(k));
      const velho = supabaseClient, velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual, T = {}; let falhar = false, envios = 0;
      supabaseClient = { from: () => ({ upsert: async l => { if (falhar) return { error: { message: 'sem rede' } }; envios++; T[l.id] = JSON.parse(JSON.stringify(l)); return { error: null }; }, select: () => ({ eq: (_, id) => ({ maybeSingle: async () => ({ data: T[id] || null, error: null }) }) }) }) };
      const mk = op => ({ op, ciclo: '900', local: 'PNP PREP PARTES SUP', parte: false, ref: 'R', descRef: 'CALÇA É', cor: '', qtd: 5, tipo: '', localProd: '', fin: null, dias: 1 });
      const tem = (ops, em) => { localStorage.setItem('porOPPreparacao', JSON.stringify(ops.map(mk))); localStorage.setItem('porOPPreparacaoEm', em); }, lista = () => obterOPsPreparacao().map(o => o.op).join();
      const entra = (quem, papel) => { sessaoAdminAtual = { user: { email: quem + '@x.com' } }; papelUsuarioAtual = papel; };
      try {
        limpa(); entra('raquel', 'usuario'); tem(['1', '2'], '2026-12-30T10:00:00.000Z'); await carregarOPsPreparacaoDaNuvem();   // já tinha importado antes de existir a publicação
        const r = [envios];
        limpa(); entra('luis', 'sequencia'); await carregarOPsPreparacaoDaNuvem(); abrirSubabaPreparacao('SUP');
        const inp = $('preparacaoConteudo').querySelector('.prep-obs'), fogo = $('preparacaoConteudo').querySelector('.prep-urg');
        r.push(lista(), obterOPsPreparacao()[0].descRef, abaLiberadaAgora('aba-preparacao'), inp.readOnly, fogo.hasAttribute('onclick'));
        tem(['velha'], '2026-12-31T10:00:00.000Z'); await carregarOPsPreparacaoDaNuvem(); r.push(envios);   // quem só consulta nunca publica
        limpa(); entra('admin', 'admin'); tem(['antiga'], '2026-12-01T10:00:00.000Z'); await carregarOPsPreparacaoDaNuvem(); r.push(lista(), envios);   // a daqui é mais velha: vale a da nuvem
        falhar = true; tem(['3'], '2026-12-30T12:00:00.000Z'); await publicarOPsPreparacao(); await carregarOPsPreparacaoDaNuvem(); r.push(lista(), envios);
        falhar = false; await carregarOPsPreparacaoDaNuvem(); await carregarOPsPreparacaoDaNuvem(); r.push(envios);   // reenvia uma vez só
        return r;
      } finally { supabaseClient = velho; sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP; ks.forEach((k, i) => bak[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, bak[i])); renderizarPreparacao(); }
    }), [1, '1,2', 'CALÇA É', true, true, false, 1, '1,2', 1, '3', 1, 2]);
    igual('visual: ajustes recolhidos abrem pelo botão e a escolha fica gravada; resumo da capacidade no botão; título da Sequência Atraso preso ao rolar; "?" fecha ao clicar fora', await p.evaluate(async () => {
      const abaAntes = document.querySelector('.aba-conteudo.ativa'), vel = bancoDadosOPs, velCfg = localStorage.getItem('ajustesAbertos'), velSeq = localStorage.getItem('seqAtrasoCfg'), q = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      localStorage.removeItem('ajustesAbertos'); localStorage.setItem('seqAtrasoCfg', JSON.stringify({ soComPedido: false }));
      abrirAba(null, 'aba-seq-costura'); renderizarSequenciamentoCostura(); const aj = $('seqCostAjustes'); aj.style.display = 'none';
      const r = [/pessoas .* min\/dia/.test($('seqCostResumoCfg').textContent)]; $('btnAjustarSeqCost').click(); r.push(aj.offsetParent !== null, ajustesAbertos('seqCostAjustes')); $('btnAjustarSeqCost').click(); r.push(aj.offsetParent === null);
      bancoDadosOPs = Array.from({ length: 150 }, (_, i) => ({ id: String(8000 + i), ciclo: '211', etapa: 6, qtd: 100, desc: 'X', diasAtraso: 5 }));
      abrirAba(null, 'aba-prioridades'); renderizarAbaPrioridades(); r.push($('seqAtrasoAjustes').offsetParent === null);
      $('btnAjustarSeqAtraso').click(); renderizarAbaPrioridades(); r.push($('seqAtrasoAjustes').offsetParent !== null);   // continua aberto ao recalcular
      const aj2 = document.querySelector('#seqAtrasoConteudo .ajuda'); aj2.open = true; document.body.click(); r.push(!aj2.open);
      window.scrollTo(0, 2000); await new Promise(ok => setTimeout(ok, 700)); await q(); r.push(window.innerWidth < 1100 || Math.abs(document.querySelector('.seq-atraso-tabela thead th').getBoundingClientRect().top) < 2);
      bancoDadosOPs = vel; [['ajustesAbertos', velCfg], ['seqAtrasoCfg', velSeq]].forEach(([k, v]) => v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
      renderizarAbaPrioridades(); if (abaAntes) abrirAba(null, abaAntes.id); window.scrollTo(0, 0); return r;
    }), [true, true, true, true, true, true, true, true]);
    igual('SEQUÊNCIA ATRASO: buscar OP leva até a linha e destaca; repete na próxima com o mesmo número; destaque fica ao recalcular; fora da fila explica o motivo', await p.evaluate(async () => {
      const abaAntes = document.querySelector('.aba-conteudo.ativa'), vel = bancoDadosOPs, ks = ['seqAtrasoCfg', 'atrasoPorOP', 'localProducaoSinc'], bak = ks.map(k => localStorage.getItem(k)), espera = ms => new Promise(r => setTimeout(r, ms));
      localStorage.removeItem('atrasoPorOP'); localStorage.setItem('localProducaoSinc', JSON.stringify({ 9500: 'MS' })); localStorage.setItem('seqAtrasoCfg', JSON.stringify({ locaisFora: ['MS'] }));
      const mk = (id, ciclo, mais) => ({ id: String(id), ciclo, etapa: 6, qtd: 100, desc: 'X', diasAtraso: 5, localExcel: 'PNP ENFESTO', ...mais });
      bancoDadosOPs = [...Array.from({ length: 150 }, (_, i) => mk(8000 + i, '211')), mk(8010, '811', { diasAtraso: 1 }), mk(9500, '211'), mk(9501, '211', { etapa: 7 }), mk(9502, '211', { diasAtraso: null }), mk(9503, '211', { localExcel: 'PNP AGUARD MAT PRIMA', etapa: 0 })];
      abrirAba(null, 'aba-prioridades'); renderizarAbaPrioridades(); window.scrollTo(0, 0);
      const digita = v => { const i = $('seqAtrasoBusca'); i.value = v; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, achada = () => [...document.querySelectorAll('.seq-atraso-achada')].map(t => t.dataset.chave).join();
      digita('8001'); await espera(1200); const box = document.querySelector('.seq-atraso-achada').getBoundingClientRect(), r = [achada(), window.scrollY > 500, box.top > 0 && box.bottom < innerHeight, /211-8001/.test($('seqAtrasoAchou').textContent) && $('seqAtrasoAchou').getBoundingClientRect().bottom <= innerHeight && $('seqAtrasoAchou').getBoundingClientRect().top > 0];
      renderizarAbaPrioridades(); r.push(achada());
      digita('8010'); const p1 = achada(); digita('8010'); const p2 = achada(); digita('8010'); r.push([p1, p2, achada()].join('>')); digita('811-8010'); r.push(achada());
      const motivo = v => { digita(v); return [achada(), $('seqAtrasoAchou') === null, $('seqAtrasoBuscaMsg').textContent.replace(/^.*?: /, '').slice(0, 24)].join('|'); };
      r.push(motivo('9500'), motivo('9501'), motivo('211-9502'), motivo('9503'), motivo('1'.repeat(6)));
      bancoDadosOPs = vel; ks.forEach((k, i) => bak[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, bak[i])); limparBuscaSeqAtraso(); renderizarAbaPrioridades(); if (abaAntes) abrirAba(null, abaAntes.id); window.scrollTo(0, 0); return r;
    }), ['211-8001', true, true, true, '211-8001', '211-8010>811-8010>211-8010', '811-8010', '|true|o local de produção MS e', '|true|já está no CORTE.', '|true|não atende nenhum pedido', '|true|está aguardando matéria-', '|true|não está na Sincronizaçã']);
    igual('Análise: menu em grupos — abre a visão do grupo, lembra a última usada, todas as visões continuam no menu e a Simulação × ERP só abre na simulação', await p.evaluate(() => {
      const vel = [estadoAP.visao, estadoAP.modo, estadoAP.ultimaDoGrupo], g = n => document.querySelector(`.ap-nav [data-grupo="${n}"]`), aberta = () => [...document.querySelectorAll('.ap-nav-sub.aberta')].map(d => d.dataset.sub).join();
      estadoAP.ultimaDoGrupo = {}; estadoAP.visao = 'painel'; renderizarAnalisePedidos(); const r = [aberta(), g('atrasos').classList.contains('ativo')];
      g('fechamento').click(); r.push(estadoAP.visao, aberta()); document.querySelector('.ap-nav [data-visao=ordem]').click(); g('ops').click(); r.push(estadoAP.visao); g('fechamento').click(); r.push(estadoAP.visao);
      document.querySelector('.ap-nav [data-visao=consulta]').click(); r.push(estadoAP.visao, aberta());
      estadoAP.modo = 'erp'; estadoAP.ultimaDoGrupo.estoque = 'comparacao'; g('estoque').click(); r.push(estadoAP.visao);
      r.push(new Set([...document.querySelectorAll('.ap-nav [data-visao]')].map(b => b.dataset.visao)).size);
      [estadoAP.visao, estadoAP.modo, estadoAP.ultimaDoGrupo] = vel; renderizarAnalisePedidos(); return r;
    }), ['atrasos', true, 'fechados', 'fechamento', 'alocacao', 'ordem', 'consulta', '', 'faltas', 15]);
    igual('RESUMO DO DIA: números iguais aos das telas, dia útil anterior pula feriado, clique leva à tela certa e cada papel só vê os quadros das telas que já abre', await p.evaluate(async () => {
      const ks = ['planoCostura', 'planoAcabamento', 'planoEnfesto', 'eficienciaCostura', 'eficienciaAcabamento', 'feriadosSeqProducao', 'diasExtrasSeqProducao', 'porOPPreparacao', 'porOPPreparacaoEm', 'urgentesPreparacao', 'atrasoPorOP', 'seqAtrasoCfg', 'localProducaoSinc'], bak = ks.map(k => localStorage.getItem(k));
      const abaAntes = document.querySelector('.aba-conteudo.ativa'), vel = [bancoDadosOPs, supabaseClient, sessaoAdminAtual, papelUsuarioAtual, veAnalisePedidosAtual], poe = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      ks.forEach(k => localStorage.removeItem(k)); supabaseClient = null; sessaoAdminAtual = { user: { email: 'a@x.com' } }; papelUsuarioAtual = 'admin';
      const hoje = isoResumo(new Date()), r = [];
      poe('feriadosSeqProducao', ['2026-12-31', '2027-01-01']); r.push(diaUtilAnteriorResumo('2027-01-04')); poe('diasExtrasSeqProducao', ['2027-01-02']); r.push(diaUtilAnteriorResumo('2027-01-04'));
      poe('feriadosSeqProducao', []); poe('diasExtrasSeqProducao', []); const ontem = diaUtilAnteriorResumo(hoje), op = (n, q) => ({ op: String(n), ciclo: '211', grupo: 'Calça', qtd: q, desc: 'x' });
      poe('planoCostura', { [ontem]: { ops: [op(1, 10), op(2, 10), op(3, 10)], obs: { '211-2': 'faltou linha' }, salvoEm: 'x' }, [hoje]: { ops: [op(4, 7), op(5, 8)], salvoEm: 'x' } });
      poe('eficienciaCostura', { [ontem]: { locais: {}, opsMov: { '211-1': { q: 10 } } } });
      const mk = (o, mais) => ({ op: o, ciclo: '900', local: 'PNP PREP PARTES SUP', parte: false, ref: '', descRef: '', qtd: 5, fin: null, dias: 1, ...mais });
      poe('porOPPreparacao', [mk('1', { fin: '2020-01-01', dias: 20 }), mk('1', { parte: true, fin: '2020-01-01' }), mk('2'), mk('3', { dias: 15 })]); poe('urgentesPreparacao', ['900-2', '999-9']);
      bancoDadosOPs = Array.from({ length: 80 }, (_, i) => ({ id: String(7000 + i), ciclo: '211', etapa: 6, qtd: 100, desc: 'CALCA', diasAtraso: i < 70 ? 70 - i : -3 }));
      const p1 = planoResumo(ontem)[0]; r.push([p1.pct, p1.naoSairam, p1.semJustificativa].join()); poe('planoAcabamento', { [ontem]: { ops: [op(9, 1)], salvoEm: 'x' } }); r.push(planoResumo(hoje).map(p => p.plano ? p.ops + '/' + p.pecas : (p.costuma ? 'cobra' : '-')).join());
      { const p = preparacaoResumo(hoje); r.push([p.total, p.urgentes, p.vencidas, p.paradas].join()); } const c = corteResumo(hoje); r.push([c.total, c.atrasadas, c.piores[0].x.chave, c.piores.length].join());
      $('abrirAba-aba-resumo').click(); await new Promise(ok => setTimeout(ok, 200)); renderizarResumoDia();
      const quadros = () => { renderizarResumoDia(); return [...document.querySelectorAll('#resumoDiaConteudo .rd-abrir')].map(b => b.dataset.aba.replace('aba-', '')).join(); };
      r.push(quadros(), document.querySelectorAll('#resumoDiaConteudo .rd-vazio').length <= 5);
      if (estadoAP.resultado) r.push(pedidosResumo().atrasados === estadoAP.resultado.indicadoresPainel.atrasados); else r.push(pedidosResumo() === null);
      document.querySelector('#resumoDiaConteudo [data-op]').click(); r.push(document.querySelector('.aba-conteudo.ativa').id, document.querySelector('.seq-atraso-achada').dataset.chave); limparBuscaSeqAtraso();
      $('abrirAba-aba-resumo').click(); document.querySelector(`#resumoDiaConteudo [data-tipo=acabamento][data-dia="${ontem}"]`).click(); r.push(document.querySelector('.aba-conteudo.ativa').id, $('subaba-plano-acabamento').style.display, $('planoAcabData').value === ontem); abrirSubabaPlano('costura');
      papelUsuarioAtual = 'usuario'; veAnalisePedidosAtual = false; r.push(quadros()); papelUsuarioAtual = 'sequencia'; veAnalisePedidosAtual = true; r.push(quadros()); papelUsuarioAtual = 'analise'; r.push(abaLiberadaAgora('aba-resumo'));
      [bancoDadosOPs, supabaseClient, sessaoAdminAtual, papelUsuarioAtual, veAnalisePedidosAtual] = vel; ks.forEach((k, i) => bak[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, bak[i]));
      $('planoAcabData').value = ''; renderizarPlanoCostura(); renderizarPreparacao(); renderizarAbaPrioridades(); if (abaAntes) abrirAba(null, abaAntes.id); window.scrollTo(0, 0); return r;
    }), ['2026-12-30', '2027-01-02', '33,2,1', '2/15,cobra,-', '3,1,1,2', '80,70,211-7000,5', 'analise-pedidos,prioridades,preparacao,seq-costura,seq-costura,plano-costura,plano-costura,analise-pedidos', true, true, 'aba-prioridades', '211-7000', 'aba-plano-costura', '', true, 'prioridades,preparacao,seq-costura,seq-costura', 'analise-pedidos,preparacao,seq-costura,seq-costura,plano-costura,plano-costura,analise-pedidos', false]);
    igual('RESUMO: costura, acabamento e preparação mostram as mais atrasadas (sem repetir OP) e o clique abre a OP no grupo certo', await p.evaluate(async () => {
      const ks = ['porOPCosturaDetalhado', 'porOPPreparacao', 'atrasoPorOP', 'urgentesPreparacao'], bak = ks.map(k => localStorage.getItem(k)), abaAntes = document.querySelector('.aba-conteudo.ativa'), vel = [supabaseClient, sessaoAdminAtual, papelUsuarioAtual, $('seqCostGrupo').value];
      supabaseClient = null; sessaoAdminAtual = { user: { email: 'a@x.com' } }; papelUsuarioAtual = 'admin';
      const mk = (op, local, qtd) => ({ op, ciclo: '211', local, ref: 'R', descRef: 'CALCA ' + op, cor: '', tempoPecaCostura: 1, diasLocal: 1, tipoProduto: '', prioridade: 99, qtd, minutosCostura: 1, minutosAcabamento: 1, dataFinalizacao: null });
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([mk('1', 'PNP COST INF CALCA', 10), mk('1', 'PNP AGUARD DEFINICAO COST INF', 5), mk('2', 'PNP COST SUP MALHA', 20), mk('3', 'PNP COST INF CALCA', 7), mk('4', 'PNP ACABAMENTO', 9), mk('5', 'PNP ACABAMENTO TERCEIROS', 1)]));
      localStorage.setItem('porOPPreparacao', JSON.stringify([['6', 'PNP PREP PARTES SUP'], ['7', 'PNP SILK INTERNO']].map(([op, local]) => ({ op, ciclo: '211', local, parte: false, ref: '', descRef: 'X', qtd: 1, fin: null, dias: 1 }))));
      localStorage.setItem('atrasoPorOP', JSON.stringify({ mapa: { '211-1': 8, '211-2': 30, '211-3': -4, '211-4': 2, '211-7': 12 }, em: 'x' }));
      const cos = sequenciaResumo(GRUPOS_COSTURA_RESUMO), aca = sequenciaResumo(['ACABAMENTO']), pre = preparacaoResumo('2026-01-01');
      const r = [[cos.total, cos.atrasadas, cos.pecas, cos.pecasAndamento].join(), cos.piores.map(p => p.chave + '/' + p.dias + '/' + p.onde).join(), [aca.total, aca.atrasadas, aca.piores[0].chave, aca.piores[0].onde].join(), pre.piores.map(p => p.chave + '/' + p.onde).join()];
      const clica = async (aba, linha) => { $('abrirAba-aba-resumo').click(); renderizarResumoDia(); [...document.querySelectorAll(`#resumoDiaConteudo .rd-linha[data-aba="${aba}"]`)].find(b => b.dataset.linha && b.dataset.linha.startsWith(linha)).click(); };
      await clica('aba-seq-costura', '2'); r.push([document.querySelector('.aba-conteudo.ativa').id, $('seqCostGrupo').value, [...document.querySelectorAll('#seqCostListaOPs tr[data-seq-chave]')].filter(t => t.style.outline).map(t => t.dataset.seqChave).join()].join());
      $('abrirAba-aba-resumo').click(); renderizarResumoDia(); document.querySelector('#resumoDiaConteudo .rd-abrir[data-grupo=ACABAMENTO]').click(); r.push($('seqCostGrupo').value);
      await clica('aba-preparacao', '211-7'); r.push([document.querySelector('.aba-conteudo.ativa').id, subabaPreparacao, [...document.querySelectorAll('#preparacaoConteudo tr[data-prep-linha]')].filter(t => t.style.outline).length].join());
      [supabaseClient, sessaoAdminAtual, papelUsuarioAtual] = vel; $('seqCostGrupo').value = vel[3]; subabaPreparacao = 'SUP'; ks.forEach((k, i) => bak[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, bak[i]));
      renderizarSequenciamentoCostura(); renderizarPreparacao(); if (abaAntes) abrirAba(null, abaAntes.id); window.scrollTo(0, 0); return r;
    }), ['3,2,42,37', '211-2/30/Malha,211-1/8/Calça', '2,1,211-4,interno', '211-7/Silk', 'aba-seq-costura,MALHA,2|211', 'ACABAMENTO', 'aba-preparacao,LOGO,1']);
    igual('RESUMO, matéria-prima: só os 3 locais, soma a grade da OP, mais atrasadas primeiro; OP abre os pedidos dela; ABRIR vai para OPs a programar filtrado', await p.evaluate(() => {
      const abaAntes = document.querySelector('.aba-conteudo.ativa'), velA = localStorage.getItem('atrasoPorOP'), vel = [estadoAP.ocupacao, supabaseClient, sessaoAdminAtual, papelUsuarioAtual, estadoAP.visao, estadoAP.busca.ops, abrirPedidosDaOPSequencia];
      supabaseClient = null; sessaoAdminAtual = { user: { email: 'a@x.com' } }; papelUsuarioAtual = 'admin'; localStorage.setItem('atrasoPorOP', JSON.stringify({ mapa: { '211-1': 5, '211-2': 40, '211-4': 90 }, em: 'x' }));
      const o = (op, local, qtd) => ({ op, ciclo: '211', local, qtd, descRef: 'X' }), A = 'PNP AGUARD MATERIA PRIMA', E = 'PNP AGUARD PROGRAMACAO-MAT PRIMA ESTOQUE', N = 'PNP ANALISE DE MATERIA PRIMA';
      estadoAP.ocupacao = [o('1', A, 10), o('1', A, 5), o('2', N, 7), o('3', E, 9), o('4', 'PNP CORTE', 99)];
      const m = materiaPrimaResumo(), r = [m.locais.map(l => l.ops + '/' + l.pecas).join(), m.total, m.atrasadas, m.piores.map(x => x.chave + '/' + x.onde).join()];
      let abriu = ''; abrirPedidosDaOPSequencia = (op, c) => { abriu = c + '-' + op; }; abrirAba(null, 'aba-resumo'); renderizarResumoDia(); document.querySelector('#resumoDiaConteudo [data-pedidos-op]').click(); r.push(abriu);
      abrirPedidosDaOPSequencia = vel[6]; estadoAP.ocupacao = vel[0]; if (velA) localStorage.setItem('atrasoPorOP', velA); else localStorage.removeItem('atrasoPorOP');
      renderizarResumoDia(); document.querySelector('#resumoDiaConteudo .rd-abrir[data-visao=ops]').click(); r.push(estadoAP.visao, estadoAP.busca.ops);
      supabaseClient = vel[1]; sessaoAdminAtual = vel[2]; papelUsuarioAtual = vel[3]; estadoAP.visao = vel[4]; estadoAP.busca.ops = vel[5]; renderizarAnalisePedidos(); if (abaAntes) abrirAba(null, abaAntes.id); return r;
    }), ['1/15,1/9,1/7', 3, 2, '211-2/em análise,211-1/aguardando', '211-2', 'ops', 'PRIMA']);
    igual('marcar urgente não tira a janela do lugar na tela (nem a página, nem o quadro do grupo, nem a janela voltam pro topo)', await p.evaluate(async () => {
      const bak = localStorage.getItem('porOPPreparacao'), L = [], abaAntes = document.querySelector('.aba-conteudo.ativa');
      ['PNP PREP PARTES SUP', 'PNP PREP GOLA E PUNHO', 'PNP COSTURA PROGAMADA'].forEach((local, j) => { for (let i = 0; i < 40; i++) L.push({ op: 'S' + j + i, ciclo: '400', local, parte: false, ref: '', descRef: 'X', cor: '', qtd: 1, tipo: '', localProd: '', fin: null, dias: i }); });
      localStorage.setItem('porOPPreparacao', JSON.stringify(L)); abrirAba(null, 'aba-preparacao'); abrirSubabaPreparacao('SUP');
      const jan = () => document.querySelector('#prepJanela-SUP-1 .prep-rolagem'), quadro = jan().closest('.secao-corpo');
      quadro.scrollTop = 600; jan().scrollTop = 300; window.scrollTo(0, 700);
      const topo = () => [Math.round(jan().getBoundingClientRect().top), jan().scrollTop], antes = topo(), visivel = jan().offsetParent !== null;
      await alternarUrgentePreparacao('400-S120'); const depois = topo(); await alternarUrgentePreparacao('400-S120');
      localStorage.setItem('porOPPreparacao', bak); renderizarPreparacao(); if (abaAntes) abrirAba(null, abaAntes.id); window.scrollTo(0, 0);
      return [visivel, antes[1], JSON.stringify(antes) === JSON.stringify(depois)];
    }), [true, 300, true]);
    igual('marcar urgente não joga a rolagem da janela pro topo', await p.evaluate(async () => {
      const bak = localStorage.getItem('porOPPreparacao'), L = [];
      for (let i = 0; i < 60; i++) L.push({ op: 'R' + i, ciclo: '400', local: 'PNP PREP PARTES SUP', parte: false, ref: '', descRef: 'X', cor: '', qtd: 1, tipo: '', localProd: '', fin: '2026-12-' + String(1 + (i % 28)).padStart(2, '0'), dias: 1 });
      localStorage.setItem('porOPPreparacao', JSON.stringify(L)); abrirSubabaPreparacao('SUP');
      const r0 = document.querySelector('#prepJanela-SUP-0 .prep-rolagem'); r0.scrollTop = 300; const antes = r0.scrollTop;
      await alternarUrgentePreparacao('400-R30'); const depois = document.querySelector('#prepJanela-SUP-0 .prep-rolagem').scrollTop;
      await alternarUrgentePreparacao('400-R30'); localStorage.setItem('porOPPreparacao', bak); renderizarPreparacao(); return [antes > 0, depois === antes];
    }), [true, true]);
    igual('lupa da Preparação: acha OP inteira e parte, troca de sub-aba e destaca a linha', await p.evaluate(() => {
      const bak = localStorage.getItem('porOPPreparacao'), mk = (op, local, parte) => ({ op, ciclo: '500', local, parte, ref: 'RF1', descRef: 'JALECO TESTE', cor: 'BR', qtd: 7, tipo: '', localProd: '', fin: null, dias: 1 });
      localStorage.setItem('porOPPreparacao', JSON.stringify([mk('7777', 'PNP PREP PARTES INF', false), mk('7777', 'PNP PREP GOLA E PUNHO', true), mk('8888', 'PNP SILK INTERNO', false)]));
      abrirSubabaPreparacao('SUP'); $('prepBusca').value = '7777'; renderizarBuscaPreparacao();
      const box = $('prepBuscaResultado').innerText, ach = buscarOPNaPreparacao('7777');
      const gola = ach.find(a => a.o.parte); irParaOPNaPreparacao(gola.grupo.chave, gola.ij, chaveLinhaPrep(gola.o));
      const r = [ach.length, /PARTE/.test(box), subabaPreparacao, !!document.querySelector('#prepJanela-SUP-1 tr[data-prep-linha]')];
      $('prepBusca').value = 'zzzz'; renderizarBuscaPreparacao(); r.push(/Nenhuma OP/.test($('prepBuscaResultado').innerText));
      $('prepBusca').value = ''; renderizarBuscaPreparacao(); r.push($('prepBuscaResultado').style.display);
      localStorage.setItem('porOPPreparacao', bak); renderizarPreparacao(); return r;
    }), [2, true, 'SUP', true, true, 'none']);
    await p.evaluate(() => abrirSubabaPreparacao('SUP'));
    {   // impressão de uma janela só, só com as marcadas
      await p.evaluate(() => { abrirSubabaPreparacao('SUP'); window.print = () => { window.dispatchEvent(new Event('beforeprint')); }; });
      const r = await p.evaluate(() => { const j = document.getElementById('prepJanela-SUP-0'); j.querySelectorAll('.check-prep').forEach(c => { c.checked = c.dataset.chave === '211-1'; }); imprimirJanelaPreparacao('prepJanela-SUP-0'); const a = document.getElementById('areaImpressaoGenerica'); const tr = [...a.querySelectorAll('tbody tr')]; const out = { janela: /Partes superiores/.test(a.innerText), outra: /Gola e punho/.test(a.innerText), escondidas: tr.filter(x => x.classList.contains('imprimir-esconder')).length, total: tr.length }; window.dispatchEvent(new Event('afterprint')); return out; });
      igual('imprimir janela: só a janela escolhida, só as marcadas', r, { janela: true, outra: false, escondidas: 1, total: 2 });
    }
    {   // Destino compartilhado: quem importa publica, os outros baixam
      const r = await p.evaluate(async () => {
        let linha = null; const velho = supabaseClient, velhaSessao = sessaoAdminAtual, velhoPapel = papelUsuarioAtual;
        supabaseClient = { from: () => ({ upsert: row => { linha = row; return Promise.resolve({ error: null }); }, select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: linha, error: null }) }) }) }) };
        sessaoAdminAtual = { user: { email: 'admin@x.com' } }; papelUsuarioAtual = 'admin';
        localStorage.setItem('opsMesDestino', JSON.stringify({ '211-4': '2026-12' })); localStorage.setItem('prioridadesDestino', JSON.stringify(['211-4']));
        const pub = await publicarDestinoNuvem();
        localStorage.removeItem('opsMesDestino'); localStorage.removeItem('prioridadesDestino'); localStorage.removeItem('destinoNuvemEm');   // "outro computador"
        papelUsuarioAtual = 'usuario'; await carregarDestinoDaNuvem();
        const out = { pub, linha: linha && linha.id, mes: obterOpsMesDestino()['211-4'], prio: obterPrioridadesDestino().has('211-4') };
        supabaseClient = velho; sessaoAdminAtual = velhaSessao; papelUsuarioAtual = velhoPapel; return out;
      });
      igual('Destino publicado na nuvem aparece para outro usuário', r, { pub: true, linha: 'global', mes: '2026-12', prio: true });
    }
    {   // nova janela, local de produção e urgência
      igual('janela "Costura programada" aceita as duas grafias (PROGAMADA e PROGRAMADA)', await p.evaluate(() => { renderizarPreparacao(); const t = document.getElementById('preparacaoConteudo').innerText; return [/Costura programada/i.test(t), /GILBERTO/.test(t)]; }), [true, true]);
      await p.evaluate(() => alternarUrgentePreparacao('211-1')); await p.waitForTimeout(100);
      igual('marcar urgente: vai pro topo da janela e fica salvo', await p.evaluate(() => [Array.from(document.querySelectorAll('#prepJanela-SUP-0 .check-prep'))[0].dataset.chave, JSON.parse(localStorage.getItem('urgentesPreparacao'))]), ['211-1', ['211-1']]);
      await p.evaluate(() => alternarUrgentePreparacao('211-1')); await p.waitForTimeout(100);
      igual('tirar urgência volta à ordem normal', await p.evaluate(() => [Array.from(document.querySelectorAll('#prepJanela-SUP-0 .check-prep'))[0].dataset.chave, JSON.parse(localStorage.getItem('urgentesPreparacao')).length]), ['211-2', 0]);
    }
    igual('plano mostra grupo e janela', await p.evaluate(() => /Gola e punho/.test(document.getElementById('preparacaoConteudo').innerText)), true);
    await p.evaluate(() => tirarOPDoPlanoPreparacao('211-3'));
    igual('tirar do plano remove só a OP', await p.evaluate(() => obterPlanosPreparacao()[hojePreparacao()].ops.map(o => o.op)), ['2']);
  }
  {   // sincronização no layout novo (sem T.E./Dublado; colunas deslocadas) — tudo lido pelo título
    const cab = ['CHAVE','Sequencia','DT.REVIS.','DESCRIÇÃO','Ciclo','Num. Op','Qtde Peças','Liberação pcp','Local','Local atual','Dt corte Programada','Dias local','CODIGO M.P','DESCRIÇÃO M.P','REFERENCIA','PRODUTO','Tipo','Dias atraso','Metros tecido','Tempo enfesto'];
    const lin = (op, loc, tp = 'PEDIDO') => ['x','1','','CORTE CALCA NOVA','211', op, '33','2026-01-01','GILBERTO CORTE/ INT', loc,'','4','1005990','TECIDO Y','HSTC031','CALCA', tp, op === '7101' ? '5' : '', '12', op === '7101' ? '2:46' : ''].join(';');
    const f3 = path.join(os.tmpdir(), 'corte-pro-sinc-novo.csv');
    fs.writeFileSync(f3, 'BANDA;;;;;;;;;;\n' + cab.join(';') + '\n' + lin('7101', 'PNP ENFESTO') + '\n' + lin('7102', 'PNP PPCP - PROGRAMACAO') + '\n' + lin('7103', 'PNP AGUARD MATERIA PRIMA', 'REPOSICAO') + '\n');
    await p.setInputFiles('#inputExcel', f3);
    await p.evaluate(() => { processarExcel(); }); await p.waitForTimeout(800);
    igual('sincronização lê o layout novo pelo título (sem T.E./Dublado)', await p.evaluate(() => { const o = bancoDadosOPs.find(x => x.id === '7101'); return o ? [o.ciclo, o.qtd, o.etapa, o.localDestino, o.diasLocal, o.referencia, o.tempoCorte, o.temDublado] : null; }), ['211', 33, 6, 'GILBERTO CORTE/ INT', 4, 'HSTC031', 0, false]);
    igual('sincronização lê "Tempo enfesto" (h:mm → minutos) e "Dias atraso" pelo título', await p.evaluate(() => { const o = bancoDadosOPs.find(x => x.id === '7101'), o2 = bancoDadosOPs.find(x => x.id === '7102'); return [o.minEnfesto, o.diasAtraso, o2.minEnfesto, o2.diasAtraso, opParaLinhaSupabase(o).min_enfesto, linhaSupabaseParaOP(opParaLinhaSupabase(o)).diasAtraso]; }), [166, 5, null, null, 166, 5]);
    igual('SEQUÊNCIA → ENFESTO mostra o tempo do enfesto e a coluna DIAS ATRASO (no lugar do MÊS DESTINO, em todos os grupos)', await p.evaluate(() => {
      const bak = localStorage.getItem('porOPCosturaDetalhado'), bakG = $('seqCostGrupo').value;
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ op: '7101', ciclo: '211', local: 'PNP ENFESTO', ref: '', descRef: 'CALCA', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 1, qtd: 33, minutosCostura: null, dataFinalizacao: null }]));
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'ENFESTO'; renderizarSequenciamentoCostura();
      const tr = document.querySelector('#seqCostListaOPs tr[data-seq-chave]'), tds = tr ? [...tr.children].map(td => td.innerText.trim()) : [];
      const r = [getComputedStyle($('thDiasAtrasoSeq')).display !== 'none', tds[5], tds.includes('166,0'), tds.includes('5,03')];
      $('seqCostGrupo').value = 'CALCA'; renderizarSequenciamentoCostura(); r.push(getComputedStyle($('thDiasAtrasoSeq')).display !== 'none' && !/M[ÊE]S DESTINO/.test(document.querySelector('#seqCostListaOPs').closest('table').querySelector('thead').innerText));
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado'); $('seqCostGrupo').value = bakG; return r;
    }), [true, '5', true, true, true]);
    igual('dias atraso da Sequência do ENFESTO: calculado pela Análise de Pedidos (maior atraso da OP em OPs a programar); sem análise, usa a Sincronização', await p.evaluate(() => {
      const bak = localStorage.getItem('porOPCosturaDetalhado'), bakA = localStorage.getItem('atrasoPorOP');
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ op: '7101', ciclo: '211', local: 'PNP ENFESTO', ref: '', descRef: 'CALCA', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 1, qtd: 33, minutosCostura: null, dataFinalizacao: null }, { op: '7102', ciclo: '211', local: 'PNP ENFESTO', ref: '', descRef: 'X', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 1, qtd: 3, minutosCostura: null, dataFinalizacao: null }]));
      const mapa = mapaAtrasoDoResultadoAP({ opsAProgramar: [{ ciclo: 211, op: 7101, diasAtraso: 12 }, { ciclo: 211, op: 7101, diasAtraso: 30 }, { ciclo: 211, op: 7101, diasAtraso: '' }, { ciclo: 611, op: 7102, diasAtraso: -4 }] });
      const atraso = () => Object.fromEntries(montarFilaSequenciamentoCostura('ENFESTO').map(o => [o.op, o.diasAtraso]));
      localStorage.removeItem('atrasoPorOP'); const semAnalise = atraso();
      guardarAtrasoPorOP(mapa, new Date().toISOString()); const comAnalise = atraso();
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      if (bakA) localStorage.setItem('atrasoPorOP', bakA); else localStorage.removeItem('atrasoPorOP');
      return [mapa, semAnalise, comAnalise];
    }), [{ '211-7101': 30, '611-7102': -4 }, { '7101': 5, '7102': null }, { '7101': 30, '7102': null }]);
    igual('duplo clique na OP da Sequência abre os pedidos que ela atende (mais atrasado primeiro, com cliente e peças)', await p.evaluate(() => {
      const bak = localStorage.getItem('porOPCosturaDetalhado'), bakA = localStorage.getItem('atrasoPorOP'), grupoBak = $('seqCostGrupo').value;
      const R = { opsAProgramar: [
        { ciclo: 211, op: 8301, diasAtraso: 41, pedidosDetalhe: [{ pedido: 'P1', cliente: 'CLIENTE A', prev: 46000, pecas: 30 }, { pedido: 'P2', cliente: 'CLIENTE B', prev: 46030, pecas: 10 }] },
        { ciclo: 211, op: 8301, diasAtraso: 20, pedidosDetalhe: [{ pedido: 'P1', cliente: 'CLIENTE A', prev: 46000, pecas: 5 }] },
        { ciclo: 211, op: 8302, diasAtraso: '', pedidosDetalhe: [] }] };
      const ped = pedidosPorOPDoResultadoAP(R, 46041);
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ op: '8301', ciclo: '211', local: 'PNP COST INF CALCA', ref: '', descRef: 'CALCA X', cor: 'AZ', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 45, minutosCostura: 10, dataFinalizacao: null },
        { op: '8302', ciclo: '211', local: 'PNP COST INF CALCA', ref: '', descRef: 'CALCA Y', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 5, minutosCostura: 10, dataFinalizacao: null }]));
      guardarAtrasoPorOP(mapaAtrasoDoResultadoAP(R), new Date().toISOString(), ped);
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CALCA'; renderizarSequenciamentoCostura();
      const dbl = op => document.querySelector(`#seqCostListaOPs tr[data-seq-chave="${op}|211"] td:nth-child(8)`).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      dbl('8301'); const m = $('modalPedidosDaOP'), aberto = m.style.display === 'flex';
      const linhas = [...m.querySelectorAll('tbody tr')].map(tr => [...tr.cells].map(c => c.textContent.trim()).join('|'));
      const titulo = /OP 8301/.test(m.textContent), total = m.querySelector('tfoot').textContent.replace(/\s+/g, ' ').trim();
      fecharModais(); dbl('8302'); const semPedido = /não atende nenhum pedido/.test(m.textContent); fecharModais();
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      if (bakA) localStorage.setItem('atrasoPorOP', bakA); else localStorage.removeItem('atrasoPorOP');
      $('seqCostGrupo').value = grupoBak; renderizarSequenciamentoCostura();
      return [ped['211-8301'].map(x => x.pedido + ':' + x.dias + ':' + x.pecas), aberto, titulo, linhas, total, semPedido];
    }), [['P1:41:35', 'P2:11:10'], true, true, ['P1|CLIENTE A|09/12/2025|41|35', 'P2|CLIENTE B|08/01/2026|11|10'], '2 pedido(s)45', true]);
    igual('pedidos da OP: com o navegador sem espaço, a lista fica na memória e, se faltar, a janela busca na nuvem', await p.evaluate(async () => {
      const bak = localStorage.getItem('porOPCosturaDetalhado'), bakA = localStorage.getItem('atrasoPorOP'), grupoBak = $('seqCostGrupo').value, velho = [supabaseClient, sessaoAdminAtual];
      const setOrig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (k === 'atrasoPorOPPedidos') throw new Error('QuotaExceededError'); return setOrig.call(this, k, v); };
      guardarAtrasoPorOP({ '211-8401': 9 }, new Date().toISOString(), { '211-8401': [{ pedido: 'PM', cliente: 'MEM', nec: '2026-12-01', dias: 9, pecas: 3 }] });
      Storage.prototype.setItem = setOrig;
      const naMemoria = (obterPedidosDaOPAtraso('211-8401') || []).map(x => x.pedido).join();
      // outra página (memória vazia, nada no navegador): busca na nuvem ao abrir a janela
      _pedidosPorOPMemoria = null; localStorage.removeItem('atrasoPorOPPedidos');
      let buscou = 0;
      supabaseClient = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => { buscou++; return Promise.resolve({ data: { pedidos: { '211-8401': [{ pedido: 'PN', cliente: 'NUVEM', nec: '2026-12-02', dias: 8, pecas: 4 }] } }, error: null }); } }) }) }) };
      sessaoAdminAtual = sessaoAdminAtual || { user: { email: 'x@x' } };
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ op: '8401', ciclo: '211', local: 'PNP COST INF CALCA', ref: '', descRef: 'CALCA Z', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 4, minutosCostura: 10, dataFinalizacao: null }]));
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CALCA'; renderizarSequenciamentoCostura();
      document.querySelector('#seqCostListaOPs tr[data-seq-chave="8401|211"] td:nth-child(8)').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await new Promise(ok => setTimeout(ok, 50));
      const m = $('modalPedidosDaOP'), mostrou = /PN/.test(m.querySelector('tbody') ? m.querySelector('tbody').textContent : '') && /NUVEM/.test(m.textContent);
      fecharModais(); [supabaseClient, sessaoAdminAtual] = velho; _pedidosPorOPMemoria = null;
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      if (bakA) localStorage.setItem('atrasoPorOP', bakA); else localStorage.removeItem('atrasoPorOP');
      $('seqCostGrupo').value = grupoBak; renderizarSequenciamentoCostura();
      return [naMemoria, buscou, mostrou];
    }), ['PM', 1, true]);
    igual('Sequência: ⚠ nas OPs que estavam em plano de dia anterior e continuam na fila; clique mostra os dias do plano', await p.evaluate(() => {
      const ls = cfgPlano('costura').ls, bakP = localStorage.getItem(ls), bak = localStorage.getItem('porOPCosturaDetalhado'), grupoBak = $('seqCostGrupo').value;
      const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      const item = (op, qtd) => ({ op, ciclo: '211', grupo: 'Calça', local: 'Aguardando', qtd, desc: 'CALCA', fin: '' });
      localStorage.setItem(ls, JSON.stringify({ [dia(-3)]: { ops: [item('8501', 50)], salvoEm: '' }, [dia(-1)]: { ops: [item('8501', 40), item('8599', 10)], salvoEm: '' }, [dia(0)]: { ops: [item('8502', 30)], salvoEm: '' } }));
      const op = n => ({ op: n, ciclo: '211', local: 'PNP AGUARD DEFINICAO COST INF', ref: '', descRef: 'CALCA ' + n, cor: '', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 50, minutosCostura: 10, dataFinalizacao: null });
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([op('8501'), op('8502'), op('8503')]));
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CALCA'; renderizarSequenciamentoCostura();
      const comAlerta = [...document.querySelectorAll('#seqCostListaOPs .alerta-plano-seq')].map(b => b.dataset.planoOp);
      const tituloAlerta = document.querySelector('.alerta-plano-seq').title;
      document.querySelector('.alerta-plano-seq').click();
      const m = $('modalPedidosDaOP'), dias = [...m.querySelectorAll('tbody tr')].map(tr => tr.cells[0].textContent.trim().slice(0, 10) + '|' + tr.cells[1].textContent.trim());
      const br = iso => iso.split('-').reverse().join('/');
      fecharModais();
      if (bakP) localStorage.setItem(ls, bakP); else localStorage.removeItem(ls);
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      $('seqCostGrupo').value = grupoBak; renderizarSequenciamentoCostura();
      return [comAlerta, tituloAlerta.includes(br(dia(-1))) && /mais 1 plano/.test(tituloAlerta), JSON.stringify(dias) === JSON.stringify([br(dia(-1)) + '|40', br(dia(-3)) + '|50'])];
    }), [['8501|211'], true, true]);
    igual('botão ESPAÇO do console: lista o que ocupa o navegador, maior primeiro; pedidos por OP não vão mais para o navegador', await p.evaluate(() => {
      localStorage.setItem('__testeGrande', 'x'.repeat(200000));
      $('btnEspacoConsoleDebug').click();
      const u = usoEspacoNavegador(), logs = $('corpoConsoleDebug').textContent;
      guardarAtrasoPorOP({ '211-1': 1 }, new Date().toISOString(), { '211-1': [{ pedido: 'X' }] });
      const r = [u.itens[0].chave, u.itens[0].kb >= 390, /ESPAÇO DO NAVEGADOR/.test(logs) && /__testeGrande/.test(logs), localStorage.getItem('atrasoPorOPPedidos') === null, (obterPedidosDaOPAtraso('211-1') || []).length];
      localStorage.removeItem('__testeGrande'); _pedidosPorOPMemoria = null; localStorage.removeItem('atrasoPorOP');
      return r;
    }), ['__testeGrande', true, true, true, 1]);
    igual('O que vem para a costura interna: etapas 9-15 dos locais PNP, por grupo; filtros de ciclo e destino; etapa 16 = já aguardando', await p.evaluate(() => {
      const oc = [
        { empresa: '1', ciclo: '211', op: '7001', ref: 'R1', descRef: 'CORTE CALCA MASC CARGO', cor: 'AZ', tam: 'M', qtd: 10, local: 'PNP PREP PARTES INF', diasLocal: 2 },
        { empresa: '1', ciclo: '211', op: '7001', ref: 'R1', descRef: 'CORTE CALCA MASC CARGO', cor: 'AZ', tam: 'G', qtd: 5, local: 'PNP PREP PARTES INF', diasLocal: 4 },
        { empresa: '1', ciclo: '211', op: '7002', ref: 'R2', descRef: 'CORTE CAMISA POLO MASC MC MALHA', cor: 'BR', tam: 'M', qtd: 20, local: 'PNP CORTE', diasLocal: 1 },
        { empresa: '1', ciclo: '111', op: '7003', ref: 'R3', descRef: 'CORTE CAMISA MASC ML SARJA', cor: 'CZ', tam: 'M', qtd: 40, local: 'PNP INT AGUARD. DISTRIBUICAO', diasLocal: 9 },
        { empresa: '1', ciclo: '211', op: '7004', ref: 'R4', descRef: 'CORTE JAQUETA UNX', cor: 'PT', tam: 'G', qtd: 7, local: 'PNP DISTRIBUICAO EXT', diasLocal: 1 },
        { empresa: '1', ciclo: '211', op: '7005', ref: 'R5', descRef: 'CORTE CALCA FEM', cor: 'AZ', tam: 'P', qtd: 9, local: 'PNP AGUARD DEFINICAO COST INF', diasLocal: 1 },
        { empresa: '2', ciclo: '611', op: '7006', ref: 'R6', descRef: 'CORTE CALCA FEM', cor: 'AZ', tam: 'P', qtd: 99, local: 'PNP CORTE', diasLocal: 1 },
        { empresa: '2', ciclo: '211', op: '7007', ref: 'R7', descRef: 'CORTE CAMISA', cor: 'AZ', tam: 'P', qtd: 50, local: 'SLV COST SUP CEL 1', diasLocal: 1 },
        { empresa: '1', ciclo: '211', op: '7008', ref: 'R8', descRef: 'CORTE CAMISA SOC', cor: 'AZ', tam: 'P', qtd: 30, local: 'PNP SEPARAR PECAS / UNIR CORPO E PTS', diasLocal: 1 },
      ];
      const lista = entradaCosturaDaOcupacaoAP(oc);
      const prod = new Map([['7008', 'JULIO']]);   // 7008 vai para oficina externa
      const r1 = montarEntradaCostura(lista, prod, { ciclos: 'todos', destino: 'interna' });
      const r2 = montarEntradaCostura(lista, prod, { ciclos: 'pedido', destino: 'todos' });
      // tela
      const vel = _entradaCosturaMemoria; _entradaCosturaMemoria = lista;
      abrirAba(null, 'aba-seq-costura'); renderizarEntradaCostura();
      const tela = $('entradaCosturaConteudo').textContent.replace(/\s+/g, ' ');
      _entradaCosturaMemoria = vel; renderizarEntradaCostura();
      return [lista.map(o => o.op + ':' + o.qtd + ':' + o.et).sort(), lista.find(o => o.op === '7001').dias,
        r1.quadro['Calça'][12].pecas, r1.quadro['Malha'][10].pecas, r1.quadro['Camisa'][14].pecas, r1.quadro['Camisa'][13].pecas, r1.quadro['Jaqueta/Gandola/Parka'].total.pecas, r1.jaNaFila['Calça'],
        r2.quadro['Camisa'][14].pecas, r2.quadro['Camisa'][13].pecas, r2.quadro['Jaqueta/Gandola/Parka'][15].pecas,
        /TOTAL QUE VEM/.test(tela) && /JÁ AGUARDANDO/.test(tela) && /105 peças vindo · 1 linha\(s\) fora do filtro/.test(tela)];
    }), [['7001:15:12', '7002:20:10', '7003:40:14', '7004:7:15', '7005:9:16', '7008:30:13'], 4, 15, 20, 40, 0, 0, 9, 0, 30, 7, true]);
    igual('Sequência: embaixo das OPs do grupo, uma linha separadora e as OPs que VÊM AÍ (mesmo grupo e filtros do quadro)', await p.evaluate(() => {
      const bak = localStorage.getItem('porOPCosturaDetalhado'), grupoBak = $('seqCostGrupo').value, vel = _entradaCosturaMemoria, filtroVel = { ...filtroEntradaCostura };
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ op: '7101', ciclo: '211', local: 'PNP AGUARD DEFINICAO COST INF', ref: '', descRef: 'CALCA A', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 10, minutosCostura: 10, dataFinalizacao: null }]));
      _entradaCosturaMemoria = entradaCosturaDaOcupacaoAP([
        { empresa: '1', ciclo: '211', op: '7201', descRef: 'CORTE CALCA MASC', cor: 'AZ', qtd: 30, local: 'PNP SEPARAR PECAS / UNIR CORPO E PTS', diasLocal: 2 },
        { empresa: '1', ciclo: '211', op: '7202', descRef: 'CORTE CALCA FEM', cor: 'PT', qtd: 12, local: 'PNP DISTRIBUICAO INT', diasLocal: 1 },
        { empresa: '1', ciclo: '111', op: '7203', descRef: 'CORTE CALCA UNX', cor: 'CZ', qtd: 99, local: 'PNP INT AGUARD. DISTRIBUICAO', diasLocal: 5 },
        { empresa: '1', ciclo: '211', op: '7204', descRef: 'CORTE CAMISA SOC', cor: 'BR', qtd: 8, local: 'PNP CORTE', diasLocal: 1 }]);
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CALCA'; renderizarSequenciamentoCostura();
      const ordem = () => [...document.querySelectorAll('#seqCostListaOPs tr')].map(tr => tr.classList.contains('seq-vem-ai-sep') ? 'SEP' : (tr.dataset.seqChave || '').split('|')[0]);
      const todos = ordem(), sep = document.querySelector('#seqCostListaOPs .seq-vem-ai-sep').textContent.replace(/\s+/g, ' ');
      $('entradaCosturaCiclos').value = 'pedido'; $('entradaCosturaCiclos').dispatchEvent(new Event('change'));
      const soPedido = ordem();
      Object.assign(filtroEntradaCostura, filtroVel); _entradaCosturaMemoria = vel;
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      $('seqCostGrupo').value = grupoBak; renderizarSequenciamentoCostura();
      return [todos, /3 OP\(s\) · 141 peças/.test(sep), soPedido];
    }), [['7101', 'SEP', '7202', '7203', '7201'], true, ['7101', 'SEP', '7202', '7201']]);
    igual('Programação da semana: marca OPs da fila e do VEM AÍ, salva no plano do DIA escolhido e tira de um dia futuro', await p.evaluate(async () => {
      const ls = cfgPlano('costura').ls, bakP = localStorage.getItem(ls), bak = localStorage.getItem('porOPCosturaDetalhado'), grupoBak = $('seqCostGrupo').value, vel = _entradaCosturaMemoria;
      const velS = [sessaoAdminAtual, papelUsuarioAtual, supabaseClient];
      sessaoAdminAtual = sessaoAdminAtual || { user: { email: 'x@x' } }; papelUsuarioAtual = 'admin'; supabaseClient = null;
      localStorage.removeItem(ls);
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ op: '7301', ciclo: '211', local: 'PNP AGUARD DEFINICAO COST INF', ref: '', descRef: 'CALCA A', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 10, minutosCostura: 10, dataFinalizacao: null }]));
      _entradaCosturaMemoria = entradaCosturaDaOcupacaoAP([{ empresa: '1', ciclo: '211', op: '7302', descRef: 'CORTE CALCA MASC', cor: 'AZ', qtd: 30, local: 'PNP SEPARAR PECAS / UNIR CORPO E PTS', diasLocal: 2 }]);
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CALCA'; $('seqCostDiaPlano').value = ''; renderizarSequenciamentoCostura();
      const diaPadrao = $('seqCostDiaPlano').value === hojeISOLocalPlanoCostura();
      // "marcar todas" não marca as do VEM AÍ
      $('checkTudoSeqCostura').checked = true; $('checkTudoSeqCostura').dispatchEvent(new Event('change'));
      const vemMarcadaPeloTodas = document.querySelector('#seqCostListaOPs tr.seq-vem-ai .check-imprimir-seq').checked;
      document.querySelector('#seqCostListaOPs tr.seq-vem-ai .check-imprimir-seq').checked = true;
      renderizarSequenciamentoCostura();   // a marcação do VEM AÍ continua depois de redesenhar
      const continuaMarcada = document.querySelector('#seqCostListaOPs tr.seq-vem-ai .check-imprimir-seq').checked;
      const d = new Date(); d.setDate(d.getDate() + 1); const amanha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      $('seqCostDiaPlano').value = amanha;
      await adicionarMarcadasAoPlanoCostura();
      const pl = obterPlanosCostura('costura'), noDia = (pl[amanha] || { ops: [] }).ops.map(o => o.op + ':' + o.local + ':' + o.qtd), hoje = !!pl[hojeISOLocalPlanoCostura()];
      await tirarOPDoPlanoCostura('7302', '211', 'costura', amanha);
      const depois = (obterPlanosCostura('costura')[amanha] || { ops: [] }).ops.map(o => o.op);
      [sessaoAdminAtual, papelUsuarioAtual, supabaseClient] = velS; _entradaCosturaMemoria = vel; $('seqCostDiaPlano').value = '';
      $('checkTudoSeqCostura').checked = false;
      if (bakP) localStorage.setItem(ls, bakP); else localStorage.removeItem(ls);
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      $('seqCostGrupo').value = grupoBak; renderizarSequenciamentoCostura();
      return [diaPadrao, vemMarcadaPeloTodas, continuaMarcada, noDia, hoje, depois];
    }), [true, false, true, ['7301:Aguardando:10', '7302:Vem: Separar peças:30'], false, ['7301']]);
    igual('Barra de capacidade: soma o tempo das OPs marcadas (+ o que já está no plano do dia) e avisa quando passa dos minutos do dia', await p.evaluate(() => {
      const ls = cfgPlano('costura').ls, bakP = localStorage.getItem(ls), bak = localStorage.getItem('porOPCosturaDetalhado'), grupoBak = $('seqCostGrupo').value;
      const capBak = ['seqCostPessoas', 'seqCostHoras', 'seqCostEficiencia'].map(id => $(id).value);
      const op = (n, min) => ({ op: n, ciclo: '211', local: 'PNP AGUARD DEFINICAO COST INF', ref: '', descRef: 'CALCA ' + n, cor: '', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 10, minutosCostura: min, dataFinalizacao: null });
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([op('7401', 300), op('7402', 500), op('7403', null), op('7404', 200)]));
      const hoje = hojeISOLocalPlanoCostura();
      localStorage.setItem(ls, JSON.stringify({ [hoje]: { ops: [{ op: '7404', ciclo: '211', grupo: 'Calça', local: 'Aguardando', qtd: 10, desc: 'x', fin: '' }], salvoEm: '' } }));
      $('seqCostPessoas').value = '2'; $('seqCostHoras').value = '8'; $('seqCostEficiencia').value = '100';   // 960 min
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CALCA'; $('seqCostDiaPlano').value = hoje; renderizarSequenciamentoCostura();
      const el = $('seqCapacidadeSelecao'), txt = () => el.textContent.replace(/\s+/g, ' ');
      const so_plano = [el.dataset.nivel, /200 de 960 min/.test(txt())];
      const marcar = id => { const cb = document.querySelector(`#seqCostListaOPs .check-imprimir-seq[data-id="${id}|211"]`); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); };
      marcar('7401'); const um = [el.dataset.nivel, /500 de 960 min/.test(txt())];
      marcar('7403'); const semTempo = /1 sem tempo/.test(txt());
      marcar('7402'); const estourou = [el.dataset.nivel, /PASSOU 40 min/.test(txt()), /3 marcada/.test(txt())];
      ['seqCostPessoas', 'seqCostHoras', 'seqCostEficiencia'].forEach((id, i) => { $(id).value = capBak[i]; });
      document.querySelectorAll('#seqCostListaOPs .check-imprimir-seq').forEach(c => { c.checked = false; });
      if (bakP) localStorage.setItem(ls, bakP); else localStorage.removeItem(ls);
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      $('seqCostGrupo').value = grupoBak; $('seqCostDiaPlano').value = ''; renderizarSequenciamentoCostura();
      return [so_plano, um, semTempo, estourou];
    }), [['ok', true], ['ok', true], true, ['estourou', true, true]]);
    igual('Sequência do ACABAMENTO: mostra PNP ACABAMENTO e PNP ACABAMENTO TERCEIROS juntos (terceiros com selo)', await p.evaluate(() => {
      const bak = localStorage.getItem('porOPCosturaDetalhado'), grupoBak = $('seqCostGrupo').value;
      const op = (n, local) => ({ op: n, ciclo: '211', local, ref: '', descRef: 'CAMISA ' + n, cor: '', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 5, minutosCostura: 0, minutosAcabamento: 10, dataFinalizacao: null });
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([op('7501', 'PNP ACABAMENTO'), op('7502', 'PNP ACABAMENTO TERCEIROS'), op('7503', 'PNP COST SUP CAMISA')]));
      const fila = montarFilaSequenciamentoCostura('ACABAMENTO').map(o => o.op).sort();
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'ACABAMENTO'; renderizarSequenciamentoCostura();
      const selo = !!document.querySelector('#seqCostListaOPs tr[data-seq-chave="7502|211"] .pill') && !document.querySelector('#seqCostListaOPs tr[data-seq-chave="7501|211"] .pill');
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      $('seqCostGrupo').value = grupoBak; renderizarSequenciamentoCostura();
      return [fila, selo];
    }), [['7501', '7502'], true]);
    igual('Sequência da CALÇA em ordem de DIAS ATRASO (Em andamento antes de Aguardando; maior atraso primeiro, "—" no fim)', await p.evaluate(() => {
      const bak = localStorage.getItem('porOPCosturaDetalhado'), bakA = localStorage.getItem('atrasoPorOP');
      const op = (n, local, fin) => ({ op: n, ciclo: '211', local, ref: '', descRef: 'CALCA', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 99, qtd: 10, minutosCostura: 10, dataFinalizacao: fin });
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([op('8101', 'PNP COST INF CALCA', '2026-12-01T12:00:00Z'), op('8102', 'PNP COST INF CALCA', '2026-12-20T12:00:00Z'),
        op('8201', 'PNP AGUARD DEFINICAO COST INF', '2026-11-01T12:00:00Z'), op('8202', 'PNP AGUARD DEFINICAO COST INF', '2026-12-30T12:00:00Z'), op('8203', 'PNP AGUARD DEFINICAO COST INF', null), op('8204', 'PNP AGUARD DEFINICAO COST INF', '2026-12-10T12:00:00Z')]));
      guardarAtrasoPorOP({ '211-8101': 2, '211-8102': 20, '211-8201': 4, '211-8202': 41, '211-8203': 15 }, new Date().toISOString());
      const fila = montarFilaSequenciamentoCostura('CALCA').map(o => o.situacaoCostura[0] + ':' + o.op);
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      if (bakA) localStorage.setItem('atrasoPorOP', bakA); else localStorage.removeItem('atrasoPorOP');
      return fila;
    }), ['E:8102', 'E:8101', 'A:8202', 'A:8203', 'A:8201', 'A:8204']);
    igual('Sequência do ENFESTO em ordem de DIAS ATRASO (maior primeiro, "—" no fim)', await p.evaluate(() => {
      const bak = localStorage.getItem('porOPCosturaDetalhado'), bakA = localStorage.getItem('atrasoPorOP'), bakO = localStorage.getItem('ordemManualEnfesto');
      const op = (n, local) => ({ op: n, ciclo: '211', local, ref: '', descRef: 'X', cor: '', diasLocal: 1, tipoProduto: '', prioridade: 1, qtd: 1, minutosCostura: null, dataFinalizacao: null });
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([op('8001', 'PNP ENFESTO'), op('8002', 'PNP ENFESTO'), op('8003', 'PNP ENFESTO'), op('8004', 'PNP ENFESTO')]));
      localStorage.removeItem('ordemManualEnfesto');
      guardarAtrasoPorOP({ '211-8001': 3, '211-8002': 25, '211-8004': -2 }, new Date().toISOString());
      const fila = montarFilaSequenciamentoCostura('ENFESTO').map(o => o.op);
      if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado');
      if (bakA) localStorage.setItem('atrasoPorOP', bakA); else localStorage.removeItem('atrasoPorOP');
      if (bakO) localStorage.setItem('ordemManualEnfesto', bakO);
      return fila;
    }), ['8002', '8001', '8004', '8003']);
    igual('papel "sequencia" baixa as OPs publicadas (tempo do enfesto) e os dias de atraso por OP; admin segue o fluxo local', await p.evaluate(async () => {
      const velho = supabaseClient, velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual, velhasOPs = bancoDadosOPs, bakA = localStorage.getItem('atrasoPorOP'); let buscou = 0;
      supabaseClient = { from: t => ({ select: () => ({ range: () => { buscou++; return Promise.resolve({ data: buscou > 1 ? [] : [{ id: '211-7201', ciclo: '211', descricao: 'X', qtd: 3, etapa: 6, local_excel: 'PNP ENFESTO', min_enfesto: 12.5, dias_atraso: 2 }], error: null }); }, eq: () => ({ maybeSingle: () => Promise.resolve({ data: { mapa: { '211-7201': 9 }, gerado_em: '2999-01-01T00:00:00Z' }, error: null }) }) }) }) };
      sessaoAdminAtual = { user: { email: 's@x.com' } }; papelUsuarioAtual = 'sequencia';
      await carregarOPsDaNuvemParaVisitante(); await carregarAtrasoPorOPDaNuvem();
      const r = [bancoDadosOPs.length === 1 && bancoDadosOPs[0].minEnfesto === 12.5, obterAtrasoPorOP()['211-7201']];
      papelUsuarioAtual = 'admin'; bancoDadosOPs = velhasOPs; buscou = 0; await carregarOPsDaNuvemParaVisitante(); r.push(buscou);
      supabaseClient = velho; sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP; bancoDadosOPs = velhasOPs;
      if (bakA) localStorage.setItem('atrasoPorOP', bakA); else localStorage.removeItem('atrasoPorOP'); return r;
    }), [true, 9, 0]);
    igual('agrupar OPs por referência mostra o tipo (inclui aguardando matéria-prima)', await p.evaluate(() => { cacheGruposPorReferencia = null; abrirAgrupamentoReferencia(); const txt = document.body.innerText; return [/REPOSICAO/.test(txt), /PEDIDO/.test(txt)]; }), [true, true]);
    igual('sincronização guarda o tipo (reposição/pedido) e a Fila Geral continua montando sem a aba Programação', await p.evaluate(() => { const o = bancoDadosOPs.find(x => x.id === '7101'); renderizarTudoImediato(); return [o.tipoOP, filaGeralDadosGlobais.some(f => f.op.id === '7101'), !document.getElementById('aba-programacao')]; }), ['PEDIDO', true, true]);
  }
  {   // aba META CORTE (paletó/blazer)
    const r = await p.evaluate(() => {
      const dias = diasDaSemanaMetaCorte(0), seg = dias[0];
      const mv = {}; mv[`211-8001|${seg}`] = { op: '8001', ciclo: '211', data: seg + 'T12:00:00Z', qtd: 300, ds: 'CORTE PALETO MASC TESTE', of: 'INT' };   // 300 do KPI = 100 reais (x3)
      mv[`211-8002|${seg}`] = { op: '8002', ciclo: '211', data: seg + 'T12:00:00Z', qtd: 50, ds: 'CORTE CALCA TESTE', of: 'INT' };   // calça não conta
      localStorage.setItem('movimentacoesPorSetorKPI', JSON.stringify({ CORTE: mv }));
      const ant = bancoDadosOPs; bancoDadosOPs = [
        { id: '9001', ciclo: '211', desc: 'CORTE BLAZER A', qtd: 20, etapa: 4, dataInclusao: '2026-09-01', diasLocal: 3 },
        { id: '9002', ciclo: '211', desc: 'CORTE BLAZER B', qtd: 30, etapa: 7, dataInclusao: '2026-10-01', diasLocal: 1 },
        { id: '9003', ciclo: '211', desc: 'CORTE BLAZER C', qtd: 25, etapa: 7, dataInclusao: '2026-09-15', diasLocal: 2 },
        { id: '9004', ciclo: '211', desc: 'CORTE CALCA X', qtd: 99, etapa: 7, dataInclusao: '2026-08-01', diasLocal: 9 }];
      const c = calcularCortadoMetaCorte(dias), ordem = sugerirOPsMetaCorte().map(o => o.id);
      abrirAba(null, 'aba-urgencias'); renderizarMetaCorte(); bancoDadosOPs = ant;
      return { total: c.total, ordem, txt: document.getElementById('metaCorteConteudo').innerText };
    });
    igual('meta corte: conta só paletó/blazer em peças reais', r.total, 100);
    igual('meta corte: sugestão = etapa mais perto, depois mais antiga', r.ordem, ['9003', '9002', '9001']);
    igual('meta corte: tela mostra progresso', /100\s+de\s+400/.test(r.txt.replace(/\n/g, ' ')) && /faltam 300/.test(r.txt), true);
  }
  igual('elaboração: só empresa 02 nos locais certos', await p.evaluate(() => {
    const cab = ['Emp', 'Local', 'Descrição Local', 'Referência', 'Descrição Referência', 'Cor', 'Ciclo', 'OP', 'Qt OP Local', 'Tipo Produto'];
    const l = (emp, loc, op, tipo, q) => [emp, '1', loc, 'R', 'DESC ' + tipo, 'AZ', '111', op, q || 10, tipo];
    const rows = [cab, l('2', 'SLV COST CEL PALETO', 'A', 'BLAZER', 100), l('1', 'SLV COST CEL PALETO', 'B', 'BLAZER'), l('2', 'SLV ACABAMENTO', 'D', 'PALETO'), l('2', 'SLV RECEB PENAPOLIS', 'E', 'PALETO', 120), l('2', 'SLV RECEB PENAPOLIS', 'F', 'CALCA', 50), l('2', 'SLV RECEB PENAPOLIS', 'G', 'CAMISA POLO', 70), l('2', 'SLV COST SUP CEL 1', 'H', 'JALECO', 30), ['Total']];
    const lista = extrairOPsElaboracaoDasLinhas(rows);
    const res = Object.fromEntries(GRUPOS_ELABORACAO_COSTURA.map(g => [g.chave, calcularResumoGrupoElab(g, lista).pecas]));
    localStorage.setItem('mediasElaboracaoCostura', JSON.stringify({ PALETOS: 110 }));
    const pal = calcularResumoGrupoElab(GRUPOS_ELABORACAO_COSTURA[2], lista);
    return [lista.map(o => o.op).join(''), res, Math.round(pal.dias * 10) / 10, !!pal.dataPrevista];
  }), ['AEFGH', { CAMISAS: 30, MALHA: 0, PALETOS: 220, CALCA: 50 }, 2, true]);
  igual('reposição do paletó: avisa quando a elaboração baixa e sugere o que mandar', await p.evaluate(() => {
    localStorage.setItem('porOPElaboracaoCostura', JSON.stringify([{ op: '1', ciclo: '1', local: 'SLV COST CEL PALETO', qtd: 220, tipoProduto: 'BLAZER', descRef: 'BLAZER X' }]));   // 220 / 110 = 2 dias
    localStorage.setItem('mediasElaboracaoCostura', JSON.stringify({ PALETOS: 110 })); localStorage.removeItem('configReposicaoPaleto');
    localStorage.setItem('porOPPaletoEmp1', JSON.stringify([
      { op: '10', ciclo: '1', local: 'PNP SEPARAR PECAS / UNIR CORPO E PTS', qtd: 600, descRef: 'BLAZER A', dataInclusao: '2026-09-01' },
      { op: '11', ciclo: '1', local: 'PNP QUAL - INSPECAO EXT', qtd: 500, descRef: 'BLAZER B' }, { op: '12', ciclo: '1', local: 'EXT COSTURA FULANO', qtd: 400, descRef: 'BLAZER C' },
      { op: '13', ciclo: '1', local: 'PNP AGUARD BIP DISTRIBUICAO', qtd: 900, descRef: 'BLAZER D', dataInclusao: '2026-09-10', localProd: 'MS' },
      { op: '14', ciclo: '1', local: 'PNP ETIQ PROF/AMARR SOC/SEP LOG/SEP GLA', qtd: 700, descRef: 'BLAZER E' }, { op: '16', ciclo: '1', local: 'PNP DISTRIBUICAO EXT', qtd: 100, descRef: 'BLAZER G', dataInclusao: '2026-10-01', diasLocal: 4 }, { op: '15', ciclo: '1', local: 'PNP BORDADO INTERNO', qtd: 300, descRef: 'BLAZER F' }]));
    renderizarElaboracaoCostura();
    const rp = calcularReposicaoPaleto(obterPorOPElab()), bn = document.getElementById('alertaReposicaoPaleto');
    return [rp.nivel, rp.faltam, rp.candidatos.filter(c => c.pegar).map(c => c.op), bn.style.display, /baixando|CRÍTICA/.test(bn.innerText)];
  }), ['vermelho', 1430, ['16', '13', '10'], 'block', true]);
  igual('reposição: OPs com MS no local de produção vêm primeiro e a coluna aparece', await p.evaluate(() => { const rp = calcularReposicaoPaleto(obterPorOPElab()); return [rp.candidatos[0].op, rp.candidatos[1].op, rp.candidatos[1].prod, /LOCAL DE PRODUÇÃO/.test(document.getElementById('reposicaoPaletoConteudo').innerHTML)]; }), ['16', '13', 'MS', true]);
  igual('reposição: coluna DIAS LOCAL aparece e traz os dias da OP', await p.evaluate(() => { const rp = calcularReposicaoPaleto(obterPorOPElab()); return [/DIAS LOCAL/.test(document.getElementById('reposicaoPaletoConteudo').innerHTML), rp.candidatos.filter(o => o.situacao === 'JÁ CORTADA').every(o => o.dias === null || typeof o.dias === 'number'), rp.candidatos.some(o => o.dias != null)]; }), [true, true, true]);
  igual('reposição do paletó: lê tudo que está nos locais de "já cortada" (qualquer produto) da empresa 01', await p.evaluate(() => {
    const rows = [['Emp', 'Descrição Local', 'OP', 'Ciclo', 'Descrição Referência', 'Qt OP Local', 'Tipo Produto', 'Local Obs.'],
      [1, 'PNP SEPARAR PECAS / UNIR CORPO E PTS', 20, 211, 'CALCA X', 10, 'CALCA', 'ms'], [1, 'PNP AGUARD BIP DISTRIBUICAO', 21, 211, 'BLAZER Y', 5, 'PALETO'],
      [1, 'PNP BORDADO INTERNO', 22, 211, 'BLAZER Z', 5, 'PALETO'], [1, 'PNP PREP PARTES INF', 24, 211, 'CALCA V', 5, 'CALCA'], [2, 'PNP SEPARAR PECAS / UNIR CORPO E PTS', 23, 211, 'CALCA W', 5, 'CALCA']];
    const l = extrairOPsPaletoEmp1DasLinhas(rows); return [l.map(o => o.op).sort(), l.find(o => o.op === '20').localProd];
  }), [['20', '21', '24'], 'MS']);
  {   // papel "sequencia": só a aba Sequência da costura, sem ações de admin/usuário
    const r = await p.evaluate(() => {
      const velhoP = papelUsuarioAtual, velhaS = sessaoAdminAtual;
      sessaoAdminAtual = { user: { email: 'luis@x.com' } }; papelUsuarioAtual = 'sequencia'; atualizarIndicadorLogin();
      const visiveis = [...document.querySelectorAll('[id^="abrirAba-"]')].filter(b => b.style.display !== 'none').map(b => b.id.replace('abrirAba-', ''));
      const ativa = document.querySelector('.aba-conteudo.ativa').id;
      const out = { visiveis, ativa, usuario: exigirAdminOuUsuario('x'), admin: exigirAdmin('x'), visitante: document.body.classList.contains('modo-visitante') };
      papelUsuarioAtual = velhoP; sessaoAdminAtual = velhaS; aplicarRestricaoDeAbaVisitante(); return out;
    });
    igual('papel "sequencia": Sequência, KPI e Plano da costura, sem ações de admin ou usuário', r, { visiveis: ['aba-resumo', 'aba-kpi', 'aba-seq-costura', 'aba-preparacao', 'aba-plano-costura', 'aba-producao-grupo'], ativa: 'aba-seq-costura', usuario: false, admin: false, visitante: true });
    const fSeq = path.join(os.tmpdir(), 'corte-pro-seq-role.csv');
    fs.writeFileSync(fSeq, 'Descricao Local;OP;Ciclo;Qt OP Local\nPNP COST INF CALCA;9901;211;40\n');
    await p.evaluate(() => { localStorage.removeItem('porOPCosturaDetalhado'); sessaoAdminAtual = { user: { email: 'luis@x.com' } }; papelUsuarioAtual = 'sequencia'; atualizarIndicadorLogin(); });
    const visivelBtn = await p.evaluate(() => { const l = document.getElementById('inputPorOPCostura').closest('label'); return getComputedStyle(l).display !== 'none'; });
    await p.evaluate(() => { document.querySelector('#abrirAba-aba-seq-costura') && document.querySelector('#abrirAba-aba-seq-costura').click(); });
    await p.setInputFiles('#inputPorOPCostura', fSeq); await p.waitForTimeout(800);
    igual('papel "sequencia": vê o botão de importar a POR_OP e consegue importar', [visivelBtn, await p.evaluate(() => JSON.parse(localStorage.getItem('porOPCosturaDetalhado') || '[]').map(o => o.op))], [true, ['9901']]);
    igual('papel "sequencia": vê e usa ocultar/remover/reexibir/restaurar da Sequência', await p.evaluate(() => {
      const lista = JSON.parse(localStorage.getItem('porOPCosturaDetalhado') || '[]'); if (!lista.length) return 'sem OPs';
      const a = lista[0], visivel = sel => { const b = document.querySelector(sel); return !!b && getComputedStyle(b).display !== 'none'; };
      const velhoConfirm = window.confirm, velhoPrompt = window.prompt; window.confirm = () => true; window.prompt = () => 'teste';
      document.getElementById('seqCostGrupo').value = ['CALCA', 'CAMISA', 'MALHA', 'JAQUETA_GANDOLA_PARKA', 'ACABAMENTO', 'ENFESTO', 'ETIQUETACAO'].find(g => montarFilaSequenciamentoCostura(g).length); renderizarSequenciamentoCostura();
      const r = [visivel('#seqCostListaOPs button[onclick^="ocultarOPDaSequenciaCostura"]'), visivel('#seqCostListaOPs button[onclick^="removerOPDaSequenciaCostura"]')];
      ocultarOPDaSequenciaCostura(a.op, a.ciclo || ''); const chave = chaveOPCostura(a.op, a.ciclo || ''); r.push(!!obterOpsOcultasSeqCostura()[chave]);
      renderizarOpsOcultasSeqCostura(); r.push(visivel('#seqCostListaOcultas button'));
      reexibirOPOcultaSeqCostura(chave); r.push(!obterOpsOcultasSeqCostura()[chave]);
      removerOPDaSequenciaCostura(a.op, a.ciclo || ''); r.push(!!obterOpsRemovidasSeqCostura()[chave]);
      renderizarOpsRemovidasSeqCostura(); r.push(visivel('#seqCostListaRemovidas button'));
      window.confirm = velhoConfirm; window.prompt = velhoPrompt; return r;
    }), [true, true, true, true, true, true, true]);
    await p.evaluate(() => { papelUsuarioAtual = 'admin'; sessaoAdminAtual = {}; localStorage.removeItem('porOPCosturaImportadaLocal'); aplicarRestricaoDeAbaVisitante(); });
  }
  igual('aba inicial: admin começa no RESUMO; quem vê a Análise de Pedidos começa nela; os outros papéis na aba deles', await p.evaluate(() => {
    const vS = sessaoAdminAtual, vP = papelUsuarioAtual, vA = veAnalisePedidosAtual, r = [];
    sessaoAdminAtual = { user: { email: 'x@x.com' } };
    for (const [papel, ve] of [['admin', true], ['analise', true], ['remessa', true], ['usuario', true], ['usuario', false], ['sequencia', false], ['tv', false]]) { papelUsuarioAtual = papel; veAnalisePedidosAtual = ve; r.push(abaInicialDoPapel()); }
    papelUsuarioAtual = 'admin'; veAnalisePedidosAtual = true; abrirAba(null, 'aba-fila'); abaInicialJaAberta = false; aplicarRestricaoDeAbaVisitante();   // como logo depois do login
    const abriu = document.querySelector('.aba-conteudo.ativa').id;
    abrirAba(null, 'aba-fila'); aplicarRestricaoDeAbaVisitante(); const ficou = document.querySelector('.aba-conteudo.ativa').id;   // reaplicar o papel não tira a pessoa da aba
    sessaoAdminAtual = vS; papelUsuarioAtual = vP; veAnalisePedidosAtual = vA;
    return [r.join(), abriu + ' ' + ficou, !document.getElementById('abrirAba-aba-programacao')];
  }), ['aba-resumo,aba-analise-pedidos,aba-analise-pedidos,aba-analise-pedidos,aba-prioridades,aba-seq-costura,aba-fila', 'aba-resumo aba-fila', true]);
  igual('salvar de novo soma sem duplicar', await p.evaluate(() => obterPlanosCostura()[hojeISOLocalPlanoCostura()].ops.length), 3);
  await p.evaluate(() => { const h = hojeISOLocalPlanoCostura(), pl = obterPlanosCostura(); if (h !== '2026-10-26') { pl['2026-10-26'] = pl[h]; delete pl[h]; } salvarPlanosCostura(pl); abrirAba(null, 'aba-plano-costura'); $('planoCosturaData').value = '2026-10-26'; renderizarPlanoCostura(); });
  igual('aba do plano lista só as OPs adicionadas', await p.evaluate(() => document.querySelectorAll('#planoCosturaLista strong').length >= 3 && /101/.test(document.getElementById('planoCosturaLista').innerText)), true);
  await p.waitForTimeout(300);
  igual('plano salvo com 3 OPs / 240 peças', await p.evaluate(() => { const pl = obterPlanosCostura()['2026-10-26']; return pl && [pl.ops.length, pl.ops.reduce((t, o) => t + o.qtd, 0)]; }), [3, 240]);
  igual('plano é conferido com a saída do próprio dia', await p.evaluate(() => compararPlanoCostura('2026-10-26').dataConf), '2026-10-26');
  igual('sem relatório do dia, fica aguardando', await p.evaluate(() => compararPlanoCostura('2026-10-26').estado), 'aguardando');
  const CABEF = 'Empresa;Grupo Local;Ds. Descricao;Tp Produto;Cd Local;Ds Local;Ref.;Ciclo;Op;Dt. Movimento;Qt. Movimento;Cod. Tempo;Cod. Tempolocal;Tipo Mov\n';
  const lef = (ciclo, op, qtd, dt) => `1;x;desc;CALCA;1;PNP COST INF CALCA;REF;${ciclo};${op};${dt};${qtd};1,5;1,5;NORMAL\n`;
  const fef = path.join(os.tmpdir(), 'corte-pro-ef.csv');
  fs.writeFileSync(fef, CABEF + lef(211, 101, 100, '26/10/2026') + lef(211, 102, 30, '26/10/2026') + lef(211, 999, 50, '26/10/2026') + lef(211, 103, 60, '27/10/2026'));   // 103 saiu no dia ERRADO (terça)
  await p.setInputFiles('#inputEfCostura', fef); await p.waitForTimeout(700);
  igual('costura guarda a produção por grupo de produto (pelo Tp Produto quando a descrição não diz)', await p.evaluate(() => { const g = obterEficienciaCostura()['2026-10-26'].grupos; return [g['CALÇA'].p, g['CALÇA'].o]; }), [180, 3]);
  igual('baixar mês da costura: aba PRODUÇÃO POR GRUPO com total do mês', await p.evaluate(() => { const d = montarDadosMesEfCostura('2026-10'); const lin = d.producaoGrupo.find(r => r[0] === 'CALÇA'); const tot = d.producaoGrupo.find(r => r[0] === 'TOTAL DO MÊS'); return [d.temGrupos, lin[1], tot[1] >= lin[1]]; }), [true, 240, true]);
  igual('dia antigo (só opsMov) tem o grupo deduzido pela descrição da OP', await p.evaluate(() => {
    const ef = obterEficienciaCostura(); ef['2026-09-01'] = { locais: {}, opsTotal: 2, opsMov: { '211-5001': { q: 40, l: [] }, '211-5002': { q: 10, l: [] } }, pessoasLocal: {} };
    localStorage.setItem('eficienciaCostura', JSON.stringify(ef));
    const ant = bancoDadosOPs; bancoDadosOPs = [{ id: '5001', ciclo: '211', desc: 'CORTE BERMUDA MASC TESTE', qtd: 40, etapa: 7 }];
    const g = obterEficienciaCosturaComGrupos()['2026-09-01'].grupos; bancoDadosOPs = ant;
    delete ef['2026-09-01']; localStorage.setItem('eficienciaCostura', JSON.stringify(ef));
    return [g['BERMUDA'].p, g['SEM PRODUTO'].p];
  }), [40, 10]);
  igual('aba produção por grupo: soma o período e mostra a tela', await p.evaluate(() => {
    const r = somarGruposProducao(obterEficienciaCostura(), ['2026-10-26', '2026-10-27']);
    visaoProducaoGrupo = 'semana'; ancoraProducaoGrupo = '2026-10-26'; abrirAba(null, 'aba-producao-grupo'); renderizarProducaoGrupo();
    return [r.grupos['CALÇA'].p, /CALÇA/.test(document.getElementById('producaoGrupoConteudo').innerText), /TOTAL/.test(document.getElementById('producaoGrupoConteudo').innerText)];
  }), [240, true, true]);
  const conf = await p.evaluate(() => { const r = compararPlanoCostura('2026-10-26'); return { estado: r.estado, st: r.itens.map(x => [x.op, x.status, x.saiu]).sort(), pct: r.pct, cump: r.pecasCumpridas, prog: r.pecasProgramadas, extras: r.extras.map(x => [x.chave, x.saiu]) }; });
  igual('conferência: completo, parcial e não saiu (saída em outro dia não vale)', [conf.estado, conf.st], ['conferido', [['101', 'completa', 100], ['102', 'parcial', 30], ['103', 'nao', 0]]]);
  igual('percentual cumprido (130 de 240)', [conf.cump, conf.prog, conf.pct], [130, 240, 54]);
  igual('saiu sem estar no plano', conf.extras, [['211-999', 50]]);
  igual('tela de conferência mostra o plano', await p.evaluate(() => /54% cumprido/.test(document.getElementById('planoCosturaConferencia').innerText)), true);

  // ---------- 10b. Eficiência do ACABAMENTO (KPI): 1 local só, PNP ACABAMENTO ----------
  {
    const CABAC = 'Empresa;Grupo Local;Ds. Descricao;Tp Produto;Cd Local;Ds Local;Ref.;Ciclo;Op;Dt. Movimento;Qt. Movimento;Cod. Tempo;Cod. Tempolocal;Tipo Mov\n';
    const lac = (local, ciclo, op, qtd, dt, tempo, tipo) => `1;x;desc;CAMISA;1;${local};REF;${ciclo};${op};${dt};${qtd};${tempo};${tempo};${tipo || 'NORMAL'}\n`;
    const fac = path.join(os.tmpdir(), 'corte-pro-acab.csv');
    fs.writeFileSync(fac, CABAC + lac('PNP ACABAMENTO', 211, 701, 100, '26/10/2026', '4,5') + lac('PNP ACABAMENTO', 211, 702, 10, '26/10/2026', '') + lac('PNP ACABAMENTO', 211, 703, 50, '27/10/2026', '2')
      + lac('PNP ACABAMENTO TERCEIROS', 211, 704, 999, '26/10/2026', '9') + lac('SLV ACABAMENTO', 211, 705, 999, '26/10/2026', '9') + lac('PNP ACABAMENTO', 211, 706, 999, '26/10/2026', '9', 'PARTE') + lac('PNP COST SUP CAMISA', 211, 707, 999, '26/10/2026', '9'));
    await p.evaluate(() => { papelUsuarioAtual = 'admin'; sessaoAdminAtual = sessaoAdminAtual || { user: { email: 'admin@x.com' } }; localStorage.removeItem('eficienciaAcabamento'); });
    await p.setInputFiles('#inputEfAcab', fac); await p.waitForTimeout(700);
    igual('acabamento: só o local PNP ACABAMENTO (sem terceiros, Selvíria, parte nem costura)', await p.evaluate(() => { const e = obterEfAcab(); return [Object.keys(e).sort().join(), e['2026-10-26'].pecas, e['2026-10-26'].minutos, e['2026-10-26'].ops, e['2026-10-26'].semTempo, e['2026-10-27'].pecas, e['2026-10-27'].minutos]; }), ['2026-10-26,2026-10-27', 110, 450, 2, 10, 50, 100]);
    igual('acabamento: eficiência = minutos ÷ (pessoas × 528) e aparece na tela com gráfico', await p.evaluate(() => {
      popularSeletorMesEfAcab('2026-10'); $('seletorMesEfAcab').value = '2026-10'; definirPessoasEfAcab('2026-10-26', '1');
      const m = calcularMesEfAcab('2026-10', 528);
      return [Math.round(m.linhas[0].efic * 10) / 10, m.linhas[1].efic, Math.round(m.tot.efic * 10) / 10, /85,2%/.test($('efAcabCorpo').innerText), graficoEfAcabInstance !== null];
    }), [85.2, null, 85.2, true, true]);
    await p.setInputFiles('#inputEfAcab', fac); await p.waitForTimeout(700);
    igual('acabamento: reimportar o dia mantém as pessoas digitadas', await p.evaluate(() => obterEfAcab()['2026-10-26'].pessoas), 1);
    igual('acabamento: importar a COSTURA leva o acabamento junto', await p.evaluate(async () => {
      localStorage.removeItem('eficienciaAcabamento'); return 1;
    }), 1);
    await p.setInputFiles('#inputEfCostura', fac); await p.waitForTimeout(700);
    igual('acabamento: o mesmo CSV importado pelo botão da costura alimenta o acabamento', await p.evaluate(() => [obterEfAcab()['2026-10-26'] && obterEfAcab()['2026-10-26'].pecas, Object.keys(obterEfAcab()).length]), [110, 2]);
    igual('acabamento na nuvem: sobe só o dia, outro navegador recebe, LIMPAR MÊS vira marca e some de quem abre depois', await p.evaluate(async () => {
      const velho = supabaseClient, velhaSessao = sessaoAdminAtual, velhoPapel = papelUsuarioAtual, velhoConfirm = window.confirm, bak = localStorage.getItem('eficienciaAcabamento');
      const nuvem = {};
      supabaseClient = { from: () => ({
        upsert: row => { nuvem[row.id] = row; return Promise.resolve({ error: null }); },
        select: () => ({ eq: (_c, id) => ({ maybeSingle: () => Promise.resolve({ data: nuvem[id] ? { dados: nuvem[id].dados } : null, error: null }) }) }) }) };
      sessaoAdminAtual = { user: { email: 'admin@x.com' } }; papelUsuarioAtual = 'admin'; window.confirm = () => true;
      localStorage.setItem('eficienciaAcabamento', JSON.stringify({ '2026-10-26': { pecas: 110, minutos: 450, ops: 2, semTempo: 10, pessoas: 0 }, '2026-11-02': { pecas: 5, minutos: 20, ops: 1, semTempo: 0, pessoas: 0 } }));
      localStorage.removeItem('eficienciaAcabamentoPend'); localStorage.removeItem('eficienciaAcabamentoApagPend');
      definirPessoasEfAcab('2026-10-26', '2'); await new Promise(r => setTimeout(r, 100));
      const r = [nuvem['eficiencia_acabamento'].dados.dias['2026-10-26'].pessoas, '2026-11-02' in nuvem['eficiencia_acabamento'].dados.dias];
      // outro navegador (vazio) abre a aba e recebe o dia
      localStorage.setItem('eficienciaAcabamento', '{}'); await carregarEfAcabDaNuvem(); r.push(Object.keys(obterEfAcab()).join());
      // limpar outubro
      popularSeletorMesEfAcab('2026-10'); $('seletorMesEfAcab').value = '2026-10'; limparMesEfAcab(); await new Promise(r => setTimeout(r, 100));
      r.push(Object.keys(obterEfAcab()).length, nuvem['eficiencia_acabamento'].dados.dias['2026-10-26'].apagado === true);
      // um navegador antigo ainda com outubro: ao abrir a aba, outubro some
      localStorage.setItem('eficienciaAcabamento', JSON.stringify({ '2026-10-26': { pecas: 1, minutos: 1, ops: 1, semTempo: 0, pessoas: 0 } })); await carregarEfAcabDaNuvem(); r.push(Object.keys(obterEfAcab()).length);
      // gráfico de mês sem dados não fica na tela
      $('seletorMesEfAcab').value = '2026-10'; renderizarEficienciaAcabamento(); r.push(graficoEfAcabInstance === null);
      supabaseClient = velho; sessaoAdminAtual = velhaSessao; papelUsuarioAtual = velhoPapel; window.confirm = velhoConfirm; if (bak) localStorage.setItem('eficienciaAcabamento', bak); else localStorage.removeItem('eficienciaAcabamento'); return r;
    }), [2, false, '2026-10-26', 0, true, 0, true]);
    igual('acabamento: o usuário "sequencia" (Luis) vê o bloco, importa, informa pessoas e baixa o mês, mas não limpa o mês', await p.evaluate(() => {
      const velho = papelUsuarioAtual; papelUsuarioAtual = 'sequencia'; document.body.classList.add('modo-sequencia', 'modo-visitante');
      const vis = id => getComputedStyle($(id)).display !== 'none';
      const r = [vis('secaoEficienciaAcabamento'), vis('btnBaixarMesEfAcab'), vis('btnLimparMesEfAcab'), vis('secaoEficienciaCostura'), [...document.querySelectorAll('#aba-kpi > .secao')].filter(e => e.id !== 'secaoEficienciaCostura' && e.id !== 'secaoEficienciaAcabamento').every(e => getComputedStyle(e).display === 'none')];
      localStorage.setItem('eficienciaAcabamento', JSON.stringify({ '2026-10-26': { pecas: 10, minutos: 40, ops: 1, semTempo: 0, pessoas: 0 } })); popularSeletorMesEfAcab('2026-10');
      definirPessoasEfAcab('2026-10-26', '2'); r.push(obterEfAcab()['2026-10-26'].pessoas);
      papelUsuarioAtual = velho; document.body.classList.remove('modo-sequencia', 'modo-visitante'); localStorage.removeItem('eficienciaAcabamento'); return r;
    }), [true, true, false, true, true, 2]);
  }

  // ---------- 10c. Plano do ACABAMENTO (sub-aba do plano da costura) ----------
  {
    const hoje = await p.evaluate(() => hojeISOLocalPlanoCostura());
    const CABP = 'Empresa;Grupo Local;Ds. Descricao;Tp Produto;Cd Local;Ds Local;Ref.;Ciclo;Op;Dt. Movimento;Qt. Movimento;Cod. Tempo;Cod. Tempolocal;Tipo Mov\n';
    const lp = (op, qtd) => `1;x;desc;CAMISA;1;PNP ACABAMENTO;REF;211;${op};${hoje.split('-').reverse().join('/')};${qtd};3;3;NORMAL\n`;
    await p.evaluate(() => {
      window.__bakPOC = localStorage.getItem('porOPCosturaDetalhado'); localStorage.removeItem('planoAcabamento'); localStorage.removeItem('eficienciaAcabamento');
      const base = { local: 'PNP ACABAMENTO', ref: '', descRef: 'CAMISA TESTE', cor: '', tempoPecaCostura: 1, diasLocal: 1, tipoProduto: '', prioridade: 99, minutosCostura: 0, minutosAcabamento: 5, dataFinalizacao: '2026-10-30T12:00:00.000Z' };
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ ...base, op: '801', ciclo: '211', qtd: 100 }, { ...base, op: '802', ciclo: '211', qtd: 60 }]));
      papelUsuarioAtual = 'admin'; sessaoAdminAtual = sessaoAdminAtual || { user: { email: 'admin@x.com' } };
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'ACABAMENTO'; renderizarSequenciamentoCostura();
    });
    const planoAntes = await p.evaluate(() => JSON.stringify(obterPlanosCostura()));
    await p.evaluate(async () => { document.querySelectorAll('.check-imprimir-seq').forEach(c => { c.checked = true; }); await adicionarMarcadasAoPlanoCostura(); });
    igual('plano do acabamento: OPs marcadas com o grupo ACABAMENTO vão pra sub-aba do acabamento e não pro plano da costura', await p.evaluate(() => [obterPlanosCostura('acabamento')[hojeISOLocalPlanoCostura()].ops.map(o => o.op).sort(), obterPlanosCostura('acabamento')[hojeISOLocalPlanoCostura()].ops[0].grupo, opEstaNoPlanoCostura('801', '211')]), [['801', '802'], 'Acabamento', true]);
    igual('plano da costura não foi mexido', await p.evaluate(() => JSON.stringify(obterPlanosCostura())), planoAntes);
    await p.setInputFiles('#inputEfAcab', await (async () => { const f = path.join(os.tmpdir(), 'corte-pro-planoacab.csv'); fs.writeFileSync(f, CABP + lp(801, 100) + lp(802, 20) + lp(899, 7)); return f; })()); await p.waitForTimeout(700);
    igual('plano do acabamento: conferido com a saída do PNP ACABAMENTO (completa, parcial, sem estar no plano)', await p.evaluate(() => { const r = compararPlanoCostura(hojeISOLocalPlanoCostura(), 'acabamento'); return [r.estado, r.itens.map(x => [x.op, x.status, x.saiu]).sort(), r.pecasCumpridas, r.pecasProgramadas, r.pct, r.extras.map(x => [x.chave, x.saiu])]; }), ['conferido', [['801', 'completa', 100], ['802', 'parcial', 20]], 120, 160, 75, [['211-899', 7]]]);
    igual('sub-aba ACABAMENTO aparece e mostra o plano e a conferência', await p.evaluate(() => {
      abrirAba(null, 'aba-plano-costura'); abrirSubabaPlano('acabamento');
      const v = [getComputedStyle($('subaba-plano-acabamento')).display !== 'none', getComputedStyle($('subaba-plano-costura')).display === 'none', /801/.test($('planoAcabLista').innerText), /75% cumprido/.test($('planoAcabConferencia').innerText), $('planoCosturaLista').innerText.includes('801')];
      abrirSubabaPlano('costura'); return v.concat([getComputedStyle($('subaba-plano-costura')).display !== 'none']);
    }), [true, true, true, true, false, true]);
    igual('plano do acabamento: sobe e desce da nuvem com o id acab-AAAA-MM-DD sem misturar com o da costura', await p.evaluate(async () => {
      const velho = supabaseClient, velhaS = sessaoAdminAtual; const gravado = {}; const dia = hojeISOLocalPlanoCostura();
      supabaseClient = { from: () => ({ upsert: row => { gravado[row.id] = row.dados; return Promise.resolve({ error: null }); }, select: () => ({ range: () => Promise.resolve({ data: [{ id: 'acab-2026-01-05', dados: { ops: [{ op: '9', ciclo: '211', grupo: 'Acabamento', qtd: 5, desc: 'x' }], salvoEm: '2026-01-05T10:00:00Z' } }, { id: '2026-01-06', dados: { ops: [{ op: '8', ciclo: '211', grupo: 'Calça', qtd: 4, desc: 'y' }], salvoEm: '2026-01-06T10:00:00Z' } }], error: null }) }) }) };
      sessaoAdminAtual = { user: { email: 'a@x.com' } };
      await publicarPlanoCosturaNuvem(dia, 'acabamento'); await carregarPlanosCosturaDaNuvem();
      const r = [Object.keys(gravado)[0] === 'acab-' + dia, !!obterPlanosCostura('acabamento')['2026-01-05'], !!obterPlanosCostura()['2026-01-05'], !!obterPlanosCostura()['2026-01-06'], !!obterPlanosCostura('acabamento')['2026-01-06']];
      supabaseClient = velho; sessaoAdminAtual = velhaS; return r;
    }), [true, true, false, true, false]);
    igual('exportar planejado x realizado do acabamento: linhas por OP, fora do plano e resumo do dia', await p.evaluate(() => {
      const m = montarPlanoXRealizado('acabamento'); const dia = formatarChaveDataBR(hojeISOLocalPlanoCostura());
      const l = m.detalhe.filter(r => r[0] === dia).map(r => [r[2], r[6], r[7], r[8], r[9], r[10]]);
      return [l, m.resumo.find(r => r[0] === dia).slice(1, 10), !!document.getElementById('btnExportarPlanoAcab'), !!document.getElementById('btnExportarPlanoCostura')];
    }), [[['801', 100, 100, 0, 100, 'SAIU POR COMPLETO'], ['802', 60, 20, 40, 33, 'SAIU PARCIAL'], ['899', 0, 7, '', '', 'SAIU SEM ESTAR NO PLANO']], [2, 160, 120, 75, 1, 1, 0, 1, 7], true, true]);
    igual('exportar plano: a observação sai no Excel; botão EXCEL baixa só o dia; De/Até filtra o período; vazio traz tudo', await p.evaluate(() => {
      const hoje = hojeISOLocalPlanoCostura(), bak = localStorage.getItem('planoAcabamento'), pl = obterPlanosCostura('acabamento');
      pl[hoje].obs = { '211-802': 'faltou linha' };
      pl['2026-01-05'] = { ops: [{ op: '9', ciclo: '211', grupo: 'Acabamento', qtd: 5, desc: 'x' }], obs: { '211-9': 'antiga' }, salvoEm: '2026-01-05T10:00:00Z' };
      pl['2026-01-07'] = { ops: [{ op: '10', ciclo: '211', grupo: 'Acabamento', qtd: 6, desc: 'y' }], salvoEm: '2026-01-07T10:00:00Z' };
      salvarPlanosCostura(pl, 'acabamento'); renderizarPlanoCostura();
      const velho = XLSX.writeFile, saidas = [];
      XLSX.writeFile = (wb, nome) => { const l = XLSX.utils.sheet_to_json(wb.Sheets['PLANEJADO x REALIZADO'], { header: 1, defval: '' }); saidas.push([nome.replace(/^.*realizado_/, '').replace(hoje, 'HOJE'), wb.Sheets['RESUMO POR DIA'] ? XLSX.utils.sheet_to_json(wb.Sheets['RESUMO POR DIA'], { header: 1 }).length - 1 : 0, l[0][11], l.slice(1).filter(r => r[11]).map(r => r[2] + ':' + r[11]).join()]); };
      try {
        const caixa = document.querySelector('.plano-exp-periodo[data-tipo="acabamento"]'), de = caixa.querySelector('.plano-exp-de'), ate = caixa.querySelector('.plano-exp-ate');
        [...$('planoAcabConferencia').querySelectorAll('button')].find(b => b.textContent.trim() === 'EXCEL').click();   // linha do dia mais recente = hoje
        de.value = '2026-01-05'; de.dispatchEvent(new Event('change')); $('btnExportarPlanoAcab').click();   // só De: o Até acompanha
        ate.value = '2026-01-07'; $('btnExportarPlanoAcab').click();
        de.value = ate.value = ''; $('btnExportarPlanoAcab').click();
      } finally { XLSX.writeFile = velho; localStorage.setItem('planoAcabamento', bak); renderizarPlanoCostura(); }
      const T = 'OBSERVAÇÃO / JUSTIFICATIVA', total = saidas[3][1];
      return [saidas.slice(0, 3), saidas[3][0], total >= 3, saidas[3][3], T];
    }), [[['HOJE.xlsx', 1, 'OBSERVAÇÃO / JUSTIFICATIVA', '802:faltou linha'], ['2026-01-05.xlsx', 1, 'OBSERVAÇÃO / JUSTIFICATIVA', '9:antiga'], ['2026-01-05_a_2026-01-07.xlsx', 2, 'OBSERVAÇÃO / JUSTIFICATIVA', '9:antiga']], 'HOJE.xlsx', true, '9:antiga,802:faltou linha', 'OBSERVAÇÃO / JUSTIFICATIVA']);
    igual('papel "sequencia" abre o PLANO e a conferência recebe da nuvem a costura E o acabamento importados por outra pessoa (e o Excel sai preenchido)', await p.evaluate(async () => {
      const chaves = ['planoCostura', 'planoAcabamento', 'eficienciaCostura', 'eficienciaAcabamento', 'eficienciaCosturaPendentes', 'eficienciaAcabamentoPend'], bak = chaves.map(k => localStorage.getItem(k));
      const velho = supabaseClient, velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual, dia = '2099-01-05';
      chaves.forEach(k => localStorage.removeItem(k));
      const plano = (op, grupo) => ({ ops: [{ op, ciclo: '211', grupo, qtd: 10, desc: 'x' }], salvoEm: '2099-01-05T10:00:00Z' });
      const T = { plano_costura: [{ id: dia, dados: plano('1', 'Camisa') }, { id: 'acab-' + dia, dados: plano('2', 'Acabamento') }],
        eficiencia_costura_dias: [{ id: dia, dados: { locais: { L: { pecas: 10, minutos: 1 } }, opsTotal: 1, opsMov: { '211-1': { q: 10, l: ['L'] } }, pessoasLocal: {} } }],
        destino_producao: { dados: { dias: { [dia]: { pecas: 4, minutos: 1, ops: 1, opsMov: { '211-2': { q: 4 } }, semTempo: 0, pessoas: 0 } } } } };
      const lento = (v, ms) => new Promise(r => setTimeout(() => r(v), ms));   // o KPI chega DEPOIS do plano
      supabaseClient = { from: t => ({ upsert: () => Promise.resolve({ error: null }), select: () => { const q = lento({ data: T[t] || [], error: null }, 60); q.range = () => Promise.resolve({ data: T[t] || [], error: null }); q.in = () => Promise.resolve({ data: [], error: null }); q.eq = () => ({ maybeSingle: () => lento({ data: T[t] || null, error: null }, 60) }); return q; } }) };
      sessaoAdminAtual = { user: { email: 'luis@x.com' } }; papelUsuarioAtual = 'sequencia';
      try {
        $('abrirAba-aba-plano-costura').click(); await lento(0, 400);
        const cc = $('planoCosturaConferencia').textContent, ca = $('planoAcabConferencia').textContent;
        return [/100% cumprido/.test(cc), /40% cumprido/.test(ca), montarPlanoXRealizado('costura', dia, dia).detalhe[1][7], montarPlanoXRealizado('acabamento', dia, dia).detalhe[1][7]];
      } finally {
        supabaseClient = velho; sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP;
        chaves.forEach((k, i) => bak[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, bak[i])); renderizarPlanoCostura();
      }
    }), [true, true, 10, 4]);
    igual('PREPARAÇÃO: observação e urgente acompanham a OP quando ela muda de local (e a urgente entra no topo mesmo com ordem manual)', await p.evaluate(async () => {
      const ks = ['porOPPreparacao', 'urgentesPreparacao', 'obsPreparacao', 'ordemPreparacao', 'urgentesPrepPend', 'obsPrepPend', 'urgentesNuvemEm', 'obsNuvemEm', 'ordemPrepNuvemEm'], bak = ks.map(k => localStorage.getItem(k));
      const velho = supabaseClient, velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual, espera = ms => new Promise(r => setTimeout(r, ms));
      ks.forEach(k => localStorage.removeItem(k)); papelUsuarioAtual = 'usuario'; sessaoAdminAtual = { user: { email: 'raquel@x.com' } };
      const T = { obs_preparacao: { dados: { obs: { '900-9|PNP PREP PARTES SUP|I': 'antiga 17/11', '900-9|PNP SEPARAR PECAS / UNIR CORPO E PTS|I': 'antiga oficina' } }, atualizado_em: 'a' }, urgentes_preparacao: { dados: { chaves: ['900-5'] }, atualizado_em: 'a' } };
      let falhar = false;
      supabaseClient = { from: () => ({ upsert: async l => { await espera(15); if (falhar) return { error: { message: 'sem rede' } }; T[l.id] = JSON.parse(JSON.stringify(l)); return { error: null }; }, select: () => ({ eq: (_, id) => ({ maybeSingle: async () => { await espera(15); return { data: T[id] ? JSON.parse(JSON.stringify(T[id])) : null, error: null }; } }) }) }) };
      const mk = (op, local, parte) => ({ op, ciclo: '900', local, parte: !!parte, ref: 'R', descRef: 'X', cor: '', qtd: 5, tipo: '', localProd: '', fin: null, dias: 1 });
      const poe = l => localStorage.setItem('porOPPreparacao', JSON.stringify(l)), SUP = 'PNP PREP PARTES SUP', UNIR = 'PNP SEPARAR PECAS / UNIR CORPO E PTS';
      const tela = sub => { abrirSubabaPreparacao(sub); return [...$('preparacaoConteudo').querySelectorAll('tr[data-prep-linha]')].map(tr => [tr.dataset.prepLinha.split('|')[0], tr.querySelector('.prep-obs').value, tr.querySelector('.prep-urg').classList.contains('ativa')].join('/')); };
      try {
        poe([mk('1', SUP), mk('2', SUP), mk('7', UNIR), mk('8', UNIR), mk('9', UNIR)]);
        await carregarUrgentesPreparacaoDaNuvem();
        localStorage.setItem('ordemPreparacao', JSON.stringify({ [UNIR]: ['900-7|' + UNIR + '|I', '900-8|' + UNIR + '|I'] }));
        abrirSubabaPreparacao('SUP');
        const inp = [...document.querySelectorAll('.prep-obs')]; inp.find(i => i.dataset.op === '900-1').value = 'vai para MS'; inp.find(i => i.dataset.op === '900-1').dispatchEvent(new Event('change'));
        inp.find(i => i.dataset.op === '900-2').value = 'sem patch'; inp.find(i => i.dataset.op === '900-2').dispatchEvent(new Event('change'));   // as duas gravações se cruzam
        await alternarUrgentePreparacao('900-1'); await filaPrepNuvem;
        const nuvem = [T.obs_preparacao.dados.obs['900-1'], T.obs_preparacao.dados.obs['900-2'], T.urgentes_preparacao.dados.chaves.join()];
        // a OP 1 anda para "Separar peças" (inteira) e deixa uma parte na outra janela
        poe([mk('1', UNIR), mk('1', SUP, true), mk('2', SUP), mk('7', UNIR), mk('8', UNIR), mk('9', UNIR)]);
        const depois = tela('UNIR'), parte = tela('SUP').find(x => x.startsWith('900-1'));
        // sem rede: fica pendente, não é apagada pela nuvem e sobe depois
        falhar = true; await salvarObsPreparacao('900-7', 'offline'); const naNuvem = T.obs_preparacao.dados.obs['900-7'];
        falhar = false; T.obs_preparacao.atualizado_em = 'outra pessoa'; T.obs_preparacao.dados.obs['900-8'] = 'da outra pessoa'; await carregarUrgentesPreparacaoDaNuvem();
        const o = obterObsPreparacao(); await salvarObsPreparacao('900-9', '');   // limpar tira também as antigas por local
        return [nuvem, depois, parte, naNuvem === undefined, o['900-7'], o['900-8'], T.obs_preparacao.dados.obs['900-7'], tela('UNIR').find(x => x.startsWith('900-9'))];
      } finally { supabaseClient = velho; sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP; ks.forEach((k, i) => bak[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, bak[i])); renderizarPreparacao(); }
    }), [['vai para MS', 'sem patch', '900-5,900-1'], ['900-1/vai para MS/true', '900-7//false', '900-8//false', '900-9/antiga oficina/false'], '900-1/vai para MS/true', true, 'offline', 'da outra pessoa', 'offline', '900-9//false']);
    igual('excluir plano: some do navegador, grava marca na nuvem, e navegador antigo também remove ao abrir (sem reenviar)', await p.evaluate(async () => {
      const velho = supabaseClient, velhaS = sessaoAdminAtual, velhoC = window.confirm, velhoP = papelUsuarioAtual; const nuvem = {};
      supabaseClient = { from: () => ({ upsert: row => { nuvem[row.id] = row; return Promise.resolve({ error: null }); }, select: () => ({ range: () => Promise.resolve({ data: Object.values(nuvem).map(r => ({ id: r.id, dados: r.dados })), error: null }) }) }) };
      sessaoAdminAtual = { user: { email: 'luis@x.com' } }; papelUsuarioAtual = 'sequencia'; window.confirm = () => true;
      const pl = obterPlanosCostura(); pl['2026-11-14'] = { ops: [{ op: '4856', ciclo: '211', grupo: 'Camisa', qtd: 54, desc: 'x' }], salvoEm: '2026-11-14T13:24:28.676Z' }; salvarPlanosCostura(pl);
      await excluirPlanoCostura('2026-11-14');
      const r = [!obterPlanosCostura()['2026-11-14'], nuvem['2026-11-14'].dados.apagado === true];
      // outro navegador ainda com o plano antigo
      const pl2 = obterPlanosCostura(); pl2['2026-11-14'] = { ops: [{ op: '4856', ciclo: '211', grupo: 'Camisa', qtd: 54, desc: 'x' }], salvoEm: '2026-11-14T13:24:28.676Z' }; salvarPlanosCostura(pl2);
      await carregarPlanosCosturaDaNuvem();
      r.push(!obterPlanosCostura()['2026-11-14'], nuvem['2026-11-14'].dados.apagado === true);
      // alguém salva o dia de novo DEPOIS da exclusão: vale o novo
      const pl3 = obterPlanosCostura(); pl3['2026-11-14'] = { ops: [{ op: '1', ciclo: '211', grupo: 'Camisa', qtd: 5, desc: 'y' }], salvoEm: new Date(Date.now() + 60000).toISOString() }; salvarPlanosCostura(pl3);
      await carregarPlanosCosturaDaNuvem(); r.push(!!obterPlanosCostura()['2026-11-14']);
      const pl4 = obterPlanosCostura(); delete pl4['2026-11-14']; salvarPlanosCostura(pl4);
      supabaseClient = velho; sessaoAdminAtual = velhaS; window.confirm = velhoC; papelUsuarioAtual = velhoP; return r;
    }), [true, true, true, true, true]);
    await p.evaluate(async () => { await tirarOPDoPlanoCostura('801', '211', 'acabamento'); });
    igual('TIRAR no plano do acabamento tira só dele', await p.evaluate(() => obterPlanosCostura('acabamento')[hojeISOLocalPlanoCostura()].ops.map(o => o.op)), ['802']);
    await p.evaluate(() => { if (window.__bakPOC) localStorage.setItem('porOPCosturaDetalhado', window.__bakPOC); else localStorage.removeItem('porOPCosturaDetalhado'); localStorage.removeItem('planoAcabamento'); $('seqCostGrupo').value = 'CALCA'; });
  }

  // ---------- 10e. Selos de "dado de quando" (POR_OP e KPI) ----------
  igual('selo de data: hoje fica normal, antigo fica laranja, sem data avisa', await p.evaluate(() => {
    const hoje = new Date().toISOString(), velho = new Date(Date.now() - 5 * 86400000).toISOString();
    const h = htmlSeloDataDado('POR_OP', hoje, 0, true, 'LUIS'), v = htmlSeloDataDado('POR_OP', velho, 0, true), sem = htmlSeloDataDado('POR_OP', '', 0, true);
    return [/selo-data-velho/.test(h), /hoje/.test(h), /LUIS/.test(h), /selo-data-velho/.test(v), /há 5 dias/.test(v), /sem data/.test(sem)];
  }), [false, true, true, true, true, true]);
  igual('Sequência: OPs marcadas continuam marcadas quando a tabela é redesenhada (recarga a cada 3 min)', await p.evaluate(() => {
    const bak = localStorage.getItem('porOPCosturaDetalhado'), grupoBak = $('seqCostGrupo').value;
    const base = { local: 'PNP COST INF CALCA', ref: '', descRef: 'CALCA TESTE', cor: '', tempoPecaCostura: 1, diasLocal: 1, tipoProduto: '', prioridade: 99, minutosCostura: 10, minutosAcabamento: 0, dataFinalizacao: null };
    localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ ...base, op: '9401', ciclo: '211', qtd: 10 }, { ...base, op: '9402', ciclo: '211', qtd: 20 }, { ...base, op: '9403', ciclo: '211', qtd: 30 }]));
    abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'CALCA'; renderizarSequenciamentoCostura();
    const cs = [...document.querySelectorAll('#seqCostListaOPs .check-imprimir-seq')]; if (cs.length < 2) return 'sem OPs na Sequência: ' + cs.length;
    cs[1].checked = true; const id = cs[1].dataset.id;
    renderizarSequenciamentoCostura(); renderizarSequenciamentoCostura();
    const depois = [...document.querySelectorAll('#seqCostListaOPs .check-imprimir-seq:checked')].map(c => c.dataset.id);
    document.querySelectorAll('#seqCostListaOPs .check-imprimir-seq').forEach(c => c.checked = false); renderizarSequenciamentoCostura();
    const limpo = document.querySelectorAll('#seqCostListaOPs .check-imprimir-seq:checked').length;
    if (bak) localStorage.setItem('porOPCosturaDetalhado', bak); else localStorage.removeItem('porOPCosturaDetalhado'); $('seqCostGrupo').value = grupoBak; renderizarSequenciamentoCostura();
    return [depois.length === 1 && depois[0] === id, limpo];
  }), [true, 0]);
  igual('Sequência mostra de quando é o POR_OP (carimbo gravado na importação)', await p.evaluate(() => {
    const bakE = localStorage.getItem('porOPCosturaEm');
    localStorage.setItem('porOPCosturaEm', JSON.stringify({ em: new Date(Date.now() - 3 * 86400000).toISOString(), por: 'ADMIN' }));
    const orig = window.obterPorOPCosturaDetalhado; window.obterPorOPCosturaDetalhado = () => [{ op: '1', ciclo: '211' }];
    abrirAba(null, 'aba-seq-costura'); try { renderizarSequenciamentoCostura(); } catch (e) {}
    window.obterPorOPCosturaDetalhado = orig;
    const t = $('seqCostDataPorOP').innerHTML, r = [/POR_OP/.test(t), /selo-data-velho/.test(t), /há 3 dias/.test(t)];
    if (bakE) localStorage.setItem('porOPCosturaEm', bakE); else localStorage.removeItem('porOPCosturaEm'); return r;
  }), [true, true, true]);
  igual('KPI avisa quando a última movimentação importada é antiga (lista os setores parados)', await p.evaluate(() => {
    const bak = localStorage.getItem('movimentacoesPorSetorKPI'), hoje = new Date().toISOString().slice(0, 10);
    localStorage.setItem('movimentacoesPorSetorKPI', JSON.stringify({ ENFESTO: { a: { op: '1', ciclo: '211', data: '2026-11-30', qtd: 5 } }, CORTE: { b: { op: '2', ciclo: '211', data: hoje, qtd: 5 } } }));
    renderizarAvisoDefasagemKPI(['ENFESTO', 'CORTE']); const todos = $('avisoDefasagemKPI').innerText;
    renderizarAvisoDefasagemKPI(['CORTE']); const soCorte = $('avisoDefasagemKPI').innerHTML;
    if (bak) localStorage.setItem('movimentacoesPorSetorKPI', bak); else localStorage.removeItem('movimentacoesPorSetorKPI');
    return [/Setores parados: ENFESTO \(30\/11\/2026\)/.test(todos), /selo-data-velho/.test(soCorte)];
  }), [true, false]);

  // ---------- 10d. Plano do ENFESTO: planejado (Sequência, grupo ENFESTO) x realizado (saída do PNP ENFESTO no KPI) ----------
  {
    await p.evaluate(() => {
      window.__bakPOC = localStorage.getItem('porOPCosturaDetalhado'); window.__bakMov = localStorage.getItem('movimentacoesPorSetorKPI'); localStorage.removeItem('planoEnfesto');
      const base = { local: 'PNP ENFESTO', ref: '', descRef: 'CALCA TESTE', cor: '', tempoPecaCostura: 1, diasLocal: 1, tipoProduto: '', prioridade: 99, minutosCostura: 0, dataFinalizacao: '2026-10-30T12:00:00.000Z' };
      localStorage.setItem('porOPCosturaDetalhado', JSON.stringify([{ ...base, op: '901', ciclo: '211', qtd: 100 }, { ...base, op: '902', ciclo: '211', qtd: 60 }, { ...base, op: '903', ciclo: '211', qtd: 30 }]));
      papelUsuarioAtual = 'admin'; sessaoAdminAtual = sessaoAdminAtual || { user: { email: 'admin@x.com' } };
      abrirAba(null, 'aba-seq-costura'); $('seqCostGrupo').value = 'ENFESTO'; renderizarSequenciamentoCostura();
    });
    const antes = await p.evaluate(() => JSON.stringify([obterPlanosCostura(), obterPlanosCostura('acabamento')]));
    await p.evaluate(async () => { document.querySelectorAll('.check-imprimir-seq').forEach(c => { c.checked = true; }); await adicionarMarcadasAoPlanoCostura(); });
    igual('plano do enfesto: OPs marcadas com o grupo ENFESTO vão pro plano do enfesto (sem capacidade) e não pros outros', await p.evaluate(() => { const pl = obterPlanosCostura('enfesto')[hojeISOLocalPlanoCostura()]; return [pl.ops.map(o => o.op).sort(), pl.ops[0].grupo, 'cap' in pl, opEstaNoPlanoCostura('901', '211'), compararPlanoCostura(hojeISOLocalPlanoCostura(), 'enfesto').estado]; }), [['901', '902', '903'], 'Enfesto', false, true, 'aguardando']);
    igual('planos da costura e do acabamento não foram mexidos', await p.evaluate(() => JSON.stringify([obterPlanosCostura(), obterPlanosCostura('acabamento')])), antes);
    igual('plano do enfesto: conferido com a saída do PNP ENFESTO do dia no KPI (outro dia e outro setor não contam)', await p.evaluate(() => {
      const d = hojeISOLocalPlanoCostura(), ontem = '2020-01-01';
      localStorage.setItem('movimentacoesPorSetorKPI', JSON.stringify({
        ENFESTO: { a: { op: '901', ciclo: '211', data: d + 'T03:00:00.000Z', qtd: 60 }, b: { op: '901', ciclo: '211', data: d, qtd: 40 }, c: { op: '902', ciclo: '211', data: d, qtd: 20 }, e: { op: '903', ciclo: '211', data: ontem, qtd: 30 }, f: { op: '999', ciclo: '211', data: d, qtd: 12 } },
        CORTE: { g: { op: '903', ciclo: '211', data: d, qtd: 30 } },
      }));
      const r = compararPlanoCostura(d, 'enfesto');
      abrirAba(null, 'aba-plano-costura'); abrirSubabaPlano('enfesto'); renderizarPlanoCostura();
      const quadro = document.querySelector('#planoEnfConferencia .plano-total-dia'), txt = quadro ? quadro.textContent.replace(/\s+/g, ' ') : '';
      return [r.estado, r.itens.map(x => [x.op, x.status, x.saiu]).sort(), r.pct, r.extras.map(x => [x.chave, x.saiu]), r.pecasSaiuPlano + r.pecasExtras, /120 do plano \+ 12 fora do plano/.test(txt) && /132 peças/.test(txt)];
    }), ['conferido', [['901', 'completa', 100], ['902', 'parcial', 20], ['903', 'nao', 0]], 63, [['211-999', 12]], 132, true]);
    igual('conferência do plano: campo OBSERVAÇÃO/JUSTIFICATIVA por OP, salvo no plano do dia e mantido ao redesenhar', await p.evaluate(async () => {
      const d = hojeISOLocalPlanoCostura(), velS = [sessaoAdminAtual, papelUsuarioAtual, supabaseClient];
      sessaoAdminAtual = sessaoAdminAtual || { user: { email: 'x@x' } }; papelUsuarioAtual = 'sequencia'; supabaseClient = null;
      abrirAba(null, 'aba-plano-costura'); abrirSubabaPlano('enfesto'); renderizarPlanoCostura();
      const cab = [...document.querySelectorAll('#planoEnfConferencia thead th')].map(th => th.textContent.trim()).pop();
      const inp = [...document.querySelectorAll('#planoEnfConferencia .plano-obs')].find(i => /justificativa/.test(i.placeholder));
      if (!inp) { [sessaoAdminAtual, papelUsuarioAtual, supabaseClient] = velS; return 'sem campo'; }
      inp.value = 'Faltou tecido'; inp.dispatchEvent(new Event('change')); await new Promise(ok => setTimeout(ok, 30));
      const obs = obterPlanosCostura('enfesto')[d].obs || {}, chave = Object.keys(obs)[0];
      renderizarPlanoCostura();
      const depois = [...document.querySelectorAll('#planoEnfConferencia .plano-obs')].some(i => i.value === 'Faltou tecido');
      papelUsuarioAtual = 'tv'; renderizarPlanoCostura();
      const soLeitura = !document.querySelector('#planoEnfConferencia .plano-obs') && /Faltou tecido/.test(document.getElementById('planoEnfConferencia').textContent);
      const pl = obterPlanosCostura('enfesto'); delete pl[d].obs; salvarPlanosCostura(pl, 'enfesto');
      [sessaoAdminAtual, papelUsuarioAtual, supabaseClient] = velS; renderizarPlanoCostura();
      return [cab, obs[chave], /^211-90[123]$/.test(chave), depois, soLeitura];
    }), ['OBSERVAÇÃO / JUSTIFICATIVA', 'Faltou tecido', true, true, true]);
    igual('sub-aba ENFESTO mostra o plano e a conferência; id na nuvem enf-AAAA-MM-DD sem misturar', await p.evaluate(async () => {
      abrirAba(null, 'aba-plano-costura'); abrirSubabaPlano('enfesto');
      const v = [getComputedStyle($('subaba-plano-enfesto')).display !== 'none', getComputedStyle($('subaba-plano-acabamento')).display === 'none', /901/.test($('planoEnfLista').innerText), /63% cumprido/.test($('planoEnfConferencia').innerText)];
      const velho = supabaseClient, velhaS = sessaoAdminAtual; const gravado = {};
      supabaseClient = { from: () => ({ upsert: row => { gravado[row.id] = row.dados; return Promise.resolve({ error: null }); }, select: () => ({ range: () => Promise.resolve({ data: [{ id: 'enf-2026-01-07', dados: { ops: [{ op: '7', ciclo: '211', grupo: 'Enfesto', qtd: 5, desc: 'x' }], salvoEm: '2026-01-07T10:00:00Z' } }], error: null }) }) }) };
      sessaoAdminAtual = { user: { email: 'a@x.com' } };
      await publicarPlanoCosturaNuvem(hojeISOLocalPlanoCostura(), 'enfesto'); await carregarPlanosCosturaDaNuvem();
      v.push(Object.keys(gravado).includes('enf-' + hojeISOLocalPlanoCostura()), !!obterPlanosCostura('enfesto')['2026-01-07'], !!obterPlanosCostura()['2026-01-07'], !!obterPlanosCostura()['enf-2026-01-07']);
      supabaseClient = velho; sessaoAdminAtual = velhaS; abrirSubabaPlano('costura'); return v;
    }), [true, true, true, true, true, true, false, false]);
    await p.evaluate(() => {
      if (window.__bakPOC) localStorage.setItem('porOPCosturaDetalhado', window.__bakPOC); else localStorage.removeItem('porOPCosturaDetalhado');
      if (window.__bakMov) localStorage.setItem('movimentacoesPorSetorKPI', window.__bakMov); else localStorage.removeItem('movimentacoesPorSetorKPI');
      localStorage.removeItem('planoEnfesto'); $('seqCostGrupo').value = 'CALCA';
    });
  }

  // ---------- 10b. Texto da planilha com aspas/< não quebra o HTML ----------
  igual('escHtml escapa aspas e tags', await p.evaluate(() => escHtml('TECIDO 1,50" <LISO> & \'X\'')), 'TECIDO 1,50&quot; &lt;LISO&gt; &amp; &#39;X&#39;');
  igual('escHtml com vazio/null', await p.evaluate(() => [escHtml(null), escHtml(undefined), escHtml(0)]), ['', '', '0']);

  // ---------- 10c. Estabilidade: dado corrompido e espaço cheio ----------
  igual('lerJSONLocal: corrompido devolve o padrão e NÃO apaga o valor', await p.evaluate(() => {
    localStorage.setItem('__testeCorrompido', '{quebrado'); const v = lerJSONLocal('__testeCorrompido', []);
    const r = [v, localStorage.getItem('__testeCorrompido'), lerJSONLocal('__naoExiste', { a: 1 }), lerJSONLocal('__testeCorrompido2', 5)];
    localStorage.removeItem('__testeCorrompido'); return r;
  }), [[], '{quebrado', { a: 1 }, 5]);
  igual('espaço cheio: avisa na tela e continua lançando o erro', await p.evaluate(() => {
    const orig = Object.getPrototypeOf(localStorage).setItem; let avisou = false; const velhoToast = showToast;
    showToast = (h, err) => { avisou = /cheio/i.test(h) && err; }; ultimoAvisoEspacoCheio = 0;
    let lancou = false;
    try { localStorage.setItem('__grande', 'x'.repeat(12 * 1024 * 1024)); } catch (e) { lancou = ehErroDeEspacoCheio(e); }
    showToast = velhoToast; localStorage.removeItem('__grande'); return [lancou, avisou, Object.getPrototypeOf(localStorage).setItem === orig];
  }), [true, true, true]);
  igual('ExcelJS sob demanda: já carregado devolve true', await p.evaluate(() => garantirExcelJS()), true);

  // ---------- 10e. Análise de pedidos (falta de estoque × OPs) ----------
  {
    const ExcelJSnode = require('exceljs'); const wb = new ExcelJSnode.Workbook();
    const d = (dia, mes) => new Date(Date.UTC(2026, mes - 1, dia));
    const wp = wb.addWorksheet('BASE PEDIDOS');
    wp.addRow(['Cliente', 'Nome', 'Emp', 'Pedido', 'Situação', 'Bandeira', 'Prior', 'Inclusão', 'Chegada', 'Prev. Fat.', 'NECESSIDADE FAT.', 'Estimativa Fat.', 'Referência', 'Descrição', 'Produto', 'Cor', 'Tam', 'R$ Pendente', 'Pendente', 'Fecha Fisico', '% Fecha', 'Status', 'Falta Estoque', '% Falta Estoque', 'Fecha OP', '% Fecha OP', 'Falta OP', '% Falta OP', 'OPs Fecha', 'Finalizacao OP Origem', 'OPs do Pedido', 'Coligador', 'RESTRICAO DE FATURAMENTO']);
    const ped = (p, sit, prev, nec, ref, tam, pend, fis, falta, cli) => wp.addRow(['1', cli, '2', p, sit, '', 0, d(1, 7), d(1, 7), prev, nec, '', ref, 'DESC ' + ref, '9', 'AZ', tam, pend * 10, pend, fis, '', '', falta, '', '', '', '', '', '', '', '', cli, '']);
    ped('900001', 'Em andamento', d(1, 10), null, 'REFA', 'M', 5, 0, 5, 'CLIENTE UM');
    ped('900002', 'Em andamento', d(1, 11), '15/09/2026', 'REFA', 'M', 4, 0, 4, 'CLIENTE DOIS');   // Necessidade Fat. (texto) vale mais que a Prev. Fat.
    ped('900003', 'Bloqueado', d(1, 8), null, 'REFA', 'M', 3, 0, 3, 'CLIENTE TRES');
    ped('900004', 'Em andamento', d(1, 9), null, 'REFB', 'G', 2, 0, 2, 'CLIENTE UM');
    const wo = wb.addWorksheet('BASE OCUPAÇÃO');
    wo.addRow(['Empresa', 'Ciclo', 'OP', 'Inclusão', 'Situacao', 'Prioridade', 'Referência', 'Descrição Referência', 'Produto', 'Cor', 'Tam', 'Unid', 'Qt OP Local', 'Entrada', 'Local', 'Descrição Local', 'Dias Local', 'Tipo Produto']);
    const op = (cic, n, qtd, loc) => wo.addRow(['1', cic, n, d(1, 6), 'Em Andamento', '99', 'REFA', 'DESC REFA', '9', 'AZ', 'M', 'UNI', qtd, d(1, 9), '1', loc, 3, 'CAMISA']);
    op('211', '100', 6, 'PNP CORTE');              // etapa 10
    op('211', '200', 4, 'PNP ACABAMENTO');         // etapa 18 → gasta primeiro
    op('110', '300', 50, 'PNP PPCP - PROGRAMACAO'); // ciclo 110 + local da lista → não alocável
    op('611', '400', 50, 'PNP AGUARD FINALIZACAO'); // ciclo excluído
    const arqAP = path.join(os.tmpdir(), 'corte-pro-analise-pedidos.xlsx'); await wb.xlsx.writeFile(arqAP);
    await p.evaluate(() => { localStorage.removeItem('configAnalisePedidos'); $('abrirAba-aba-analise-pedidos').click(); });
    await p.waitForTimeout(400);
    await p.setInputFiles('#inputAnalisePedidos', arqAP);
    await p.waitForFunction(() => estadoAP.resultado && estadoAP.resultado.alocacao.length === 4, null, { timeout: 15000 });
    const resumoAP = () => p.evaluate(() => { const R = estadoAP.resultado; return { linhas: R.alocacao.map(a => [a.pedido, a.alocado, a.status, a.opsUsadas]), ind: [R.indicadores.pecasEmFalta, R.indicadores.pecasCobertas, R.indicadores.pecasDescobertas], faltas: R.faltasSemOP.map(f => [f.ref, f.descoberto, f.situacao]), ops: R.opsAProgramar.map(o => [o.op, o.alocado, o.pedidos]) }; });
    igual('análise de pedidos: fila pela data, etapa mais avançada primeiro, sem contar peça duas vezes', await resumoAP(), {
      linhas: [['900003', 3, 'Coberto', '211-200-3'], ['900004', 0, 'Sem OP', ''], ['900002', 4, 'Coberto', '211-200-1, 211-100-3'], ['900001', 3, 'Parcial', '211-100-3']],
      ind: [14, 10, 4], faltas: [['REFA', 2, 'OP insuficiente'], ['REFB', 2, 'Sem nenhuma OP']], ops: [['200', 4, '900003, 900002'], ['100', 6, '900002, 900001']] });
    await p.evaluate(() => { const c = obterConfigAnalisePedidos(); c.incluirBloqueados = false; salvarConfigAnalisePedidos(c); recalcularAnalisePedidos(); });
    igual('análise de pedidos: sem os bloqueados, as OPs vão pros liberados', (await resumoAP()).linhas, [['900004', 0, 'Sem OP', ''], ['900002', 4, 'Coberto', '211-200-4'], ['900001', 5, 'Coberto', '211-100-5']]);
    igual('CONSULTA PEDIDO usa a mesma conta da Alocação: estoque + OP reservada fecha; OP de pedido na frente não conta; 100% estoque mostra a grade', await p.evaluate(() => {
      const L = (pedido, tam, pend, est, nec) => ({ pedido, nome: 'CLI', coligador: 'CLI', situacao: 'Em andamento', ref: 'R1', desc: 'CAMISA', produto: 'P' + tam, cor: 'AZ', tam, pendente: pend, fechaFisico: est, faltaEstoque: pend - est, rsPendente: pend * 10, necFat: nec });
      const ped = [L('777', 'M', 4, 4, 46000), L('777', 'G', 2, 2, 46000), L('778', 'M', 5, 3, 46000), L('778', 'GG', 6, 0, 46000), L('779', 'GG', 6, 0, 46050)];
      const O = (op, tam, qtd, local) => ({ empresa: '1', ciclo: '211', op, ref: 'R1', cor: 'AZ', tam, qtd, local, situacao: 'Em Andamento' });
      const oc = [O('50', 'M', 2, 'PNP CORTE'), O('51', 'GG', 8, 'PNP ENFESTO')];
      const chaves = ['pedidos', 'pedidosEfetivos', 'ocupacao', 'saldo', 'visao', 'consulta', 'resultado', 'mapaDias'], vel = chaves.map(k => estadoAP[k]);
      estadoAP.pedidos = estadoAP.pedidosEfetivos = ped; estadoAP.ocupacao = oc; estadoAP.saldo = null; recalcularAnalisePedidos();
      estadoAP.visao = 'consulta';
      const ver = n => { estadoAP.consulta = { pedido: n, filtro: 'todas' }; renderizarAnalisePedidos(); const h = $('apConteudo').textContent;
        return [(h.match(/FECHA 100% COM ESTOQUE \+ OPs|FECHA 100% COM O ESTOQUE|NÃO FECHA — FALTAM \d+/) || [''])[0], tabelasAP.cGrade.linhas.map(g => [g.tam, g.doEstoque, g.dasOPs, g.falta, g.status].join('/')), tabelasAP.cOps.linhas.map(o => o.rotulo + ':' + o.pecas)]; };
      const a = ver('777'), b = ver('778'), c = ver('779'), motivo = /as outras 6 peças em OP são de pedidos na frente/.test($('apConteudo').textContent);
      estadoAP.consulta = { pedido: '778', filtro: 'todas' }; renderizarAnalisePedidos(); const segura = tabelasAP.cOps.linhas[0].rotulo;
      document.querySelector('[data-cfiltro="op"]').click(); const soOP = tabelasAP.cGrade.linhas.length, falta0 = document.querySelector('[data-cfiltro="falta"]').disabled;
      chaves.forEach((k, i) => { estadoAP[k] = vel[i]; }); recalcularAnalisePedidos(); renderizarAnalisePedidos();
      return [a, b, c, motivo, segura, soOP, falta0];
    }), [['FECHA 100% COM O ESTOQUE', ['M/4/0/0/No estoque', 'G/2/0/0/No estoque'], []],
      ['FECHA 100% COM ESTOQUE + OPs', ['M/3/2/0/Estoque + OP', 'GG/0/6/0/Vem de OP'], ['211-51:6', '211-50:2']],
      ['NÃO FECHA — FALTAM 4', ['GG/0/2/4/Falta parte'], ['211-51:2']], true, '211-51', 2, true]);
    igual('análise de pedidos: consulta mostra todas as OPs do item; as bloqueadas aparecem marcadas e não somam', await p.evaluate(() => { const r = MotorAnalisePedidos.consultarPedido(estadoAP.pedidos, estadoAP.ocupacao, '900001', '211 811'); return [r.encontrado, r.cliente, r.itens[0].emOPs, r.itens[0].status, r.resumo.map(x => x.op), r.ops.map(o => o.op + ':' + (o.naoConta || 'conta'))]; }),
      [true, 'CLIENTE UM', 10, 'Fecha', ['100', '200', '300', '400'], ['100:conta', '200:conta', '300:ciclo 110 bloqueado neste local', '400:ciclo 611 excluído']]);   // OPs bloqueadas aparecem, mas não somam
    await p.evaluate(() => { localStorage.removeItem('configAnalisePedidos'); for (const v of ['painel', 'alocacao', 'faltas', 'ops', 'consulta', 'config']) { estadoAP.visao = v; renderizarAnalisePedidos(); } estadoAP.visao = 'painel'; });
    igual('simulação: saldo físico vai primeiro pro mais urgente (Nec. Fat.), não pra quem chegou antes', await p.evaluate(() => {
      const s = d => Math.round((Date.UTC(2026, d[1] - 1, d[0]) - Date.UTC(1899, 11, 30)) / 864e5);
      const L = (pedido, produto, pend, fecha, prev, nec, cheg, sit) => ({ pedido, produto, ref: 'R' + produto, cor: 'AZ', tam: 'M', pendente: pend, fechaFisico: fecha, faltaEstoque: pend - fecha, prevFat: s(prev), necFat: nec, chegada: s(cheg), inclusao: s(cheg), prior: 99, situacao: sit || 'Em andamento', coligador: 'C' + pedido, rsPendente: pend * 10 });
      const peds = [L('1', 'S1', 5, 5, [10, 12], null, [1, 9]), L('2', 'S1', 4, 0, [20, 12], '15/11/2026', [1, 10]), L('3', 'S2', 3, 2, [1, 12], null, [1, 9], 'Bloqueado'), L('4', 'S1', 2, 0, [30, 12], null, [2, 10])];
      const r = MotorAnalisePedidos.simularEstoque(peds, [{ produto: 'S1', estoque: 6 }], {});
      return { linhas: r.pedidos.map(l => [l.pedido, l.fechaFisico, l.faltaEstoque, l.erpFecha]), mudancas: r.comparacao.map(c => [c.pedido, c.mudanca]), estimados: r.estimados, usado: r.resumo.fechaSim };
    }), { linhas: [['1', 2, 3, 5], ['2', 4, 0, 0], ['3', 2, 1, 2], ['4', 0, 2, 0]], mudancas: [['1', 'Deixa de fechar'], ['2', 'Passa a fechar'], ['3', 'Igual'], ['4', 'Igual']], estimados: ['S2'], usado: 8 });
    {
      const wbS = new ExcelJSnode.Workbook(), ws = wbS.addWorksheet('Export');
      ws.addRow(['Referência', 'Produto', 'Descrição', 'Qt Vendas', '% Partic', 'Média Vendas', 'Estoque Minimo', 'Estoque Físico']);
      ws.addRow(['REFA', '9', 'DESC REFA', 10, 0.1, 1, 20, 7]); ws.addRow(['REFB', '8', 'DESC REFB', 5, 0.1, 1, 0, 1]); ws.addRow(['Total', '', '', 15, 1, 2, 0, 8]); ws.addRow([]); ws.addRow(['Filtros aplicados:\nTipo Saldo é 1 - FISICO']);
      const arqS = path.join(os.tmpdir(), 'corte-pro-saldo.xlsx'); await wbS.xlsx.writeFile(arqS);
      await p.setInputFiles('#inputAnalisePedidos', arqS);
      await p.waitForFunction(() => estadoAP.simulacao, null, { timeout: 15000 });
      igual('simulação: importa o saldo (sem a linha Total/filtros) e liga a simulação sozinho', await p.evaluate(() => [estadoAP.saldo.map(s => [s.produto, s.estoque]), modoEfetivoAP(), getComputedStyle($('apNavComparacao')).display !== 'none']), [[['9', 7], ['8', 1]], 'simulacao', true]);
      await p.evaluate(() => { estadoAP.visao = 'comparacao'; renderizarAnalisePedidos(); $('apModo').querySelector('[data-modo=erp]').click(); });
      igual('saldo: importa também Estoque Mínimo e Média de Vendas (alimentam o ABASTECIMENTO)', await p.evaluate(() => estadoAP.saldo.map(x => [x.produto, x.media, x.minimo])), [['9', 1, 20], ['8', 1, 0]]);
      {
        const wbR = new ExcelJSnode.Workbook(), wr = wbR.addWorksheet('Export');
        wr.addRow(['Referência', 'Descrição', 'Qt Vendas', 'Estoque Físico', 'Pendente Pedido', 'Estoque - Pendente', 'Qt OP Local', 'Média Vendas', 'Estoque Minimo']);
        wr.addRow(['REFA', 'DESC REFA', 10, 7, 12, -5, 0, 30, 20]); wr.addRow(['REFZ', 'SO NO RELATORIO', 1, 3, 0, 3, 0, 30, 10]); wr.addRow(['Total', '', 11, 10]);
        const arqR = path.join(os.tmpdir(), 'corte-pro-saldoref.xlsx'); await wbR.xlsx.writeFile(arqR);
        await p.setInputFiles('#inputAnalisePedidos', arqR); await p.waitForFunction(() => estadoAP.saldoRef, null, { timeout: 15000 });
        igual('saldo por referência: importa o relatório (sem Total) numa base própria, sem mexer no saldo por produto', await p.evaluate(() => [estadoAP.saldoRef.map(x => [x.ref, x.estoque, x.media, x.minimo]), estadoAP.saldo.length]), [[['REFA', 7, 30, 20], ['REFZ', 3, 30, 10]], 2]);
        igual('abastecimento por referência usa estoque/mínimo/média do relatório e pendente/OPs da análise', await p.evaluate(() => {
          const R = MotorAnalisePedidos.necessidadeAbastecimento(estadoAP.pedidos, estadoAP.saldo, estadoAP.ocupacao, configAP(), hojeSerialAP(), estadoAP.saldoRef);
          return R.refs.filter(x => ['REFA', 'REFZ'].includes(x.ref)).sort((a, b) => a.ref.localeCompare(b.ref)).map(x => [x.ref, x.estoque, x.minimo, x.demanda, x.ops, x.tier, x.sugestao]);
        }), [['REFA', 7, 20, 12, 10, 3, 15], ['REFZ', 3, 10, 0, 0, 3, 7]]);
      }
      igual('simulação: voltar pro modo ERP esconde a comparação e usa a falta do ERP', await p.evaluate(() => [modoEfetivoAP(), estadoAP.visao, estadoAP.resultado.indicadores.pecasEmFalta]), ['erp', 'painel', 14]);
      await p.evaluate(() => { estadoAP.modo = null; recalcularAnalisePedidos(); });
      igual('pedidos 100%: separa quem fecha com estoque, com estoque + OPs e quem não fecha', await p.evaluate(() => {
        const S = MotorAnalisePedidos.situacaoPedidos(estadoAP.pedidosEfetivos, estadoAP.resultado);
        estadoAP.visao = 'fechados'; renderizarAnalisePedidos(); document.querySelector('[data-filtro-fechados=ops]').click();
        return [S.map(x => [x.pedido, x.status, x.doEstoque, x.dasOPs, x.ops]), tabelasAP.fechados.linhas.map(x => x.pedido)];
      }), [[['900001', 'Fecha com estoque + OPs', 0, 5, '211-200, 211-100'], ['900002', 'Fecha com estoque + OPs', 2, 2, '211-200'], ['900003', 'Fecha com estoque', 3, 0, ''], ['900004', 'Fecha com estoque', 2, 0, '']],
          ['900002', '900001']]);   // estoque 7 do SKU 9 pela Nec. Fat.: 900003 (3) → 900004 (2) → 900002 (2 de 4); o resto vem das OPs (200 primeiro, etapa 18)
      await p.evaluate(() => { estadoAP.visao = 'painel'; estadoAP.filtroFechados = 'todos'; });
      igual('ordem de fechamento: prontos primeiro, depois quem tem a OP mais atrasada mais avançada (gargalo)', await p.evaluate(() =>
        MotorAnalisePedidos.ordemFechamento(estadoAP.pedidosEfetivos, estadoAP.resultado, estadoAP.ocupacao).map(x => [x.posicao, x.pedido, x.etapaGargalo === 20 ? 'pronto' : x.opGargalo + ' E' + x.etapaGargalo, x.diasGargalo])),
        [[1, '900003', 'pronto', ''], [2, '900004', 'pronto', ''], [3, '900002', '211-200 E18', 3], [4, '900001', '211-100 E10', 3]]);   // 900001 tem OP no acabamento (E18) e no corte (E10): manda a do corte
      igual('gargalo por local: % dos pedidos que dependem de OP presos em cada local (soma 100%)', await p.evaluate(() => {
        const O = MotorAnalisePedidos.ordemFechamento(estadoAP.pedidosEfetivos, estadoAP.resultado, estadoAP.ocupacao), G = MotorAnalisePedidos.gargaloPorLocal(O);
        return [G.map(x => [x.local, x.pedidos, Math.round(x.pct * 100), Math.round(x.pctAcum * 100)]), Math.round(G.reduce((s, x) => s + x.pct, 0) * 100)];
      }), [[['PNP CORTE', 1, 50, 50], ['PNP ACABAMENTO', 1, 50, 100]], 100]);   // 900001 depende da OP do corte (a mais atrasada), 900002 da do acabamento; empate de pedidos desempata pelo R$ maior
      igual('gargalo por local: botão próprio; a ORDEM DE FECHAMENTO fica só com o ranking', await p.evaluate(() => {
        const r = [];
        estadoAP.visao = 'ordem'; renderizarAnalisePedidos(); r.push(!!$('apTab-ordem'), !!$('apTab-gargaloLocal'));
        document.querySelector('.ap-nav [data-visao=gargalo]').click(); r.push(estadoAP.visao, !!$('apTab-gargaloLocal'), !!$('apTab-ordem'), tabelasAP.gargaloLocal.linhas.length);
        estadoAP.visao = 'painel'; renderizarAnalisePedidos(); return r;
      }), [true, false, 'gargalo', true, false, 2]);
      igual('quase fechando: pedido a 1 peça mostra a OP, o local e a etapa onde a peça está (ou sem OP)', await p.evaluate(() => {
        const L = MotorAnalisePedidos.quaseFechados(estadoAP.pedidosEfetivos, estadoAP.resultado, 2, estadoAP.ocupacao);
        estadoAP.visao = 'quase'; estadoAP.maxFaltaQuase = 2; renderizarAnalisePedidos();
        const tela = [...document.querySelectorAll('#apTab-quase tbody tr')].map(tr => tr.querySelector('.ap-op-local') ? tr.querySelector('.ap-op-local').textContent : tr.querySelector('.ap-op-vazio').textContent.slice(0, 13));
        estadoAP.visao = 'painel'; estadoAP.maxFaltaQuase = 1;
        return [L.map(x => [x.pedido, x.faltaPedido, x.faltaItem, x.onde, x.opsUsadas, x.diasLocal]), tela];
      }), [[['900002', 2, 2, 'Em OP', '211-200-2', 3]], ['PNP ACABAMENTO']]);
    }
    igual('análise de pedidos: só admin e quem tem a liberação individual veem a aba', await p.evaluate(() => {
      const r = [], velhoP = papelUsuarioAtual, velhoV = veAnalisePedidosAtual;
      for (const [papel, libera] of [['admin', false], ['usuario', true], ['usuario', false], ['sequencia', true], ['sequencia', false], ['tv', true]]) { papelUsuarioAtual = papel; veAnalisePedidosAtual = papel === 'admin' || libera; r.push(abaLiberadaAgora('aba-analise-pedidos')); }
      papelUsuarioAtual = velhoP; veAnalisePedidosAtual = velhoV; return r;
    }), [true, true, false, true, false, false]);
    igual('análise de pedidos: admin publica, quem só vê baixa da nuvem e chega no mesmo resultado', await p.evaluate(async () => {
      const velho = supabaseClient, velhaS = sessaoAdminAtual, velhoP = papelUsuarioAtual; let guardado = null;
      const consulta = cols => ({ eq: () => ({ maybeSingle: async () => ({ data: guardado && { ...guardado }, error: null }), single: async () => ({ data: guardado && { ...guardado }, error: null }) }) });
      supabaseClient = { from: () => ({ upsert: async l => { guardado = { ...l }; return { error: null }; }, update: v => ({ eq: async () => { Object.assign(guardado, v); return { error: null }; } }), select: consulta }) };
      sessaoAdminAtual = { user: { email: 'admin@x.com' } }; papelUsuarioAtual = 'admin';
      localStorage.removeItem('configAnalisePedidos'); recalcularAnalisePedidos();
      const esperado = JSON.stringify(estadoAP.resultado.alocacao);
      estadoAP.meta.basesEm = new Date().toISOString();
      await publicarAnalisePedidosAP('tudo');
      const publicado = [estadoAP.nuvem, guardado.pedidos.startsWith('gz:'), guardado.publicado_por, !!guardado.meta.basesEm];
      // quem só vê, num computador sem nada salvo
      papelUsuarioAtual = 'usuario'; estadoAP.pedidos = null; estadoAP.ocupacao = null; estadoAP.meta = {}; estadoAP.configNuvem = null;
      await atualizarAnalisePedidosDaNuvem();
      const igualAoAdmin = JSON.stringify(estadoAP.resultado.alocacao) === esperado;
      const computadorDoUsuario = { pedidos: estadoAP.pedidos, ocupacao: estadoAP.ocupacao, meta: estadoAP.meta, configNuvem: estadoAP.configNuvem };
      // admin muda a config e publica só a config: quem vê recalcula sem baixar as bases de novo
      papelUsuarioAtual = 'admin'; const c = obterConfigAnalisePedidos(); c.incluirBloqueados = false; salvarConfigAnalisePedidos(c);
      await new Promise(r => setTimeout(r, 5)); await publicarAnalisePedidosAP('config');
      recalcularAnalisePedidos(); const doAdmin = JSON.stringify(estadoAP.resultado.alocacao);
      papelUsuarioAtual = 'usuario'; Object.assign(estadoAP, computadorDoUsuario); const basesAntes = estadoAP.pedidos; await atualizarAnalisePedidosDaNuvem();
      const r = [publicado, igualAoAdmin, estadoAP.pedidos === basesAntes, JSON.stringify(estadoAP.resultado.alocacao) === doAdmin && !!(estadoAP.saldo && estadoAP.saldo.length) && modoEfetivoAP() === 'simulacao'];
      localStorage.removeItem('configAnalisePedidos'); supabaseClient = velho; sessaoAdminAtual = velhaS; papelUsuarioAtual = velhoP; return r;
    }), [['ok', true, 'admin', true], true, true, true]);
  }

  // ---------- 10f. Tráfego da nuvem: só baixa de novo o que mudou ----------
  igual('nuvem: a cada 3 min só confere o carimbo; baixa as tabelas grandes só quando o admin publica', await p.evaluate(async () => {
    const velho = supabaseClient, versoes = { global: '2026-11-26T10:00:00Z', kpi: null }, chamadas = [];
    const pesadas = ['carregarOPsDaNuvemParaVisitante', 'carregarGradeDaNuvemParaVisitante', 'carregarTodosPedidosDaNuvemParaVisitante', 'carregarMovimentacoesKPIDaNuvemParaVisitante'];
    const leves = ['carregarDestinoDaNuvem', 'carregarUrgentesPreparacaoDaNuvem', 'carregarCalendarioProducaoDaNuvem', 'carregarPedidosDaNuvemParaVisitante', 'carregarPrioridadeClientesDaNuvemParaVisitante', 'carregarLocalizacaoCompletaDaNuvemParaVisitante', 'carregarOpsManuaisDaNuvemParaVisitante', 'carregarLocalProducaoDaNuvemParaVisitante', 'carregarPorOPCosturaDaNuvemParaVisitante', 'atualizarIndicadorUltimaPublicacao'];
    const guardadas = {}; [...pesadas, ...leves].forEach(n => { guardadas[n] = window[n]; window[n] = async () => { if (pesadas.includes(n)) chamadas.push(n.replace(/carregar|DaNuvemParaVisitante/g, '')); }; });
    supabaseClient = { from: () => ({ select: () => ({ in: async () => ({ data: Object.entries(versoes).map(([id, u]) => ({ id, ultima_publicacao: u })), error: null }) }) }) };
    versaoNuvemBaixada.global = undefined; versaoNuvemBaixada.kpi = undefined;
    const ciclo = async () => { chamadas.length = 0; await carregarTudoDaNuvemParaVisitante(); return [...chamadas]; };
    const r = [await ciclo(), await ciclo()];
    versoes.kpi = '2026-11-26T11:00:00Z'; r.push(await ciclo());
    versoes.global = '2026-11-26T12:00:00Z'; r.push(await ciclo(), await ciclo());
    Object.assign(window, guardadas); supabaseClient = velho; return r;
  }), [['OPs', 'Grade', 'TodosPedidos', 'MovimentacoesKPI'], [], ['MovimentacoesKPI'], ['OPs', 'Grade', 'TodosPedidos', 'MovimentacoesKPI'], []]);

  igual('tabelas: o cabeçalho soma R$ e peças do que está filtrado (R$ do pedido uma vez só quando a tabela é por item)', await p.evaluate(() => {
    const cols = [{ t: 'Pedido', v: r => r.p }, { t: 'Peças', v: r => r.q, f: 'n', soma: 1 }, { t: 'R$ pendente', v: r => r.rs, f: 'rs', soma: r => r.p }];
    const L = [{ p: 'A', q: 1, rs: 100 }, { p: 'A', q: 2, rs: 100 }, { p: 'B', q: 3, rs: 50.5 }];
    registrarTabelaAP('__t', cols, L, 'teste'); estadoAP.busca.__t = '';
    const d = document.createElement('div'); d.innerHTML = blocoTabelaAP('__t', 'T', cols, L); document.body.appendChild(d);
    desenharTabelaAP('__t'); const todos = $('apCont-__t').textContent;
    estadoAP.busca.__t = 'A'; desenharTabelaAP('__t'); const filtrado = $('apCont-__t').textContent;
    d.remove(); delete tabelasAP.__t; delete estadoAP.busca.__t; return [todos, filtrado];
  }), ['Peças: 6R$ pendente: R$ 150,503 linhas', 'Peças: 3R$ pendente: R$ 100,002 de 3 linhas']);
  igual('remessa 611: a parte que repete a 211 ainda aberta não conta; o que a 611 tem a mais conta; 611 sem a original conta', await p.evaluate(() => {
    const oc = (cic, op, ref, tam, qtd, local) => ({ empresa: cic === '611' ? '2' : '1', ciclo: cic, op, situacao: 'Em Andamento', ref, cor: 'VD', tam, qtd, entrada: 46000, local });
    const ocup = [oc('211', '5659', 'ATAC085', 'M', 8, 'PNP COST SUP MALHA'), oc('211', '5659', 'ATAC085', 'G', 5, 'PNP COST SUP MALHA'),
      oc('611', '5826', 'ATAC085', 'M', 8, 'SLV RECEB PENAPOLIS'), oc('611', '5826', 'ATAC085', 'G', 5, 'SLV RECEB PENAPOLIS'),     // cópia do que ainda está na 211-5659
      oc('611', '5826', 'ATAC085', 'M', 2, 'SLV AGUARD FINALIZACAO'), oc('611', '5826', 'ATAC085', 'EG', 4, 'SLV AGUARD FINALIZACAO'), // a mais: já saiu da 211 (EG ela nem tem)
      oc('611', '5900', 'REFY', 'M', 5, 'SLV AGUARD FINALIZACAO')];                                                                   // 211 original já finalizou
    const ped = (pedido, ref, tam, falta) => ({ pedido, situacao: 'Em andamento', ref, cor: 'VD', tam, pendente: falta, fechaFisico: 0, faltaEstoque: falta, prevFat: 46300, coligador: 'C' });
    const cfg = { ciclosExcluidos: '', ciclosPreferenciais: '211 611' };
    const peds = [ped('154115', 'ATAC085', 'M', 9), ped('155853', 'ATAC085', 'EG', 3), ped('2', 'REFY', 'M', 3)];
    const R = MotorAnalisePedidos.calcular(peds, ocup, cfg, 46350);
    const C = MotorAnalisePedidos.consultarPedido(peds, ocup, '155853', '211 611', cfg);
    const sobra = MotorAnalisePedidos.ocupacaoComRemessa(ocup, cfg).filter(o => o.remessaDe).map(o => o.tam + ':' + o.qtd + '/' + o.qtdLinha + '@' + o.local.split(' ').pop());
    return [R.paresRemessa.map(x => x.remessa + '=' + x.original), sobra, R.alocacao.map(a => [a.pedido, a.opsUsadas]), C.itens.map(i => i.status + ' ' + i.emOPs)];
  }), [['611-5826=211-5659'], ['M:0/8@PENAPOLIS', 'G:0/5@PENAPOLIS', 'M:2/2@FINALIZACAO', 'EG:4/4@FINALIZACAO'],
       [['154115', '611-5826-2, 211-5659-7'], ['155853', '611-5826-3'], ['2', '611-5900-3']], ['Fecha 4']]);

  igual('papel remessa: só a aba Análise de Pedidos, só a lista de remessas, sem busca global e sem baixar os dados gerais', await p.evaluate(() => {
    const vel = [papelUsuarioAtual, veAnalisePedidosAtual, estadoAP.visao]; papelUsuarioAtual = 'remessa'; veAnalisePedidosAtual = true;
    const abas = ['aba-kpi', 'aba-prioridades', 'aba-seq-costura', 'aba-fila', 'aba-analise-pedidos'].filter(abaLiberadaAgora);
    estadoAP.visao = 'painel'; renderizarAnalisePedidos(); const visao = estadoAP.visao;
    $('omniSearchOverlay').style.display = 'none'; abrirBuscaGlobal(); const busca = $('omniSearchOverlay').style.display;
    const dados = precisaDadosGeraisNuvem();
    [papelUsuarioAtual, veAnalisePedidosAtual, estadoAP.visao] = vel; renderizarAnalisePedidos(); return [abas, visao, busca, dados];
  }), [['aba-analise-pedidos'], 'remessas', 'none', false]);

  igual('console de depuração: some da lateral, abre pelo menu SISTEMA, mostra o contador de erros e fecha no X/Esc', await p.evaluate(async () => {
    const painel = $('painelConsoleDebug'), vis = () => getComputedStyle(painel).display !== 'none', r = [];
    r.push(!!$('alcaConsoleDebug'), vis());                                     // sem a alça lateral e escondido
    $('btnMenuSistema').click(); $('abrirConsoleDebug').click(); r.push(vis()); // abre pelo item do menu
    $('btnFecharConsoleDebug').click(); r.push(vis());                          // fecha no X
    toggleConsoleDebug(true); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); r.push(vis());   // fecha no Esc
    const antes = logsConsoleDebug.length; registrarLogDebug('error', ['teste do contador']); atualizarBadgeConsoleDebug();
    r.push($('badgeConsoleSistema').style.display !== 'none', $('badgeConsoleDebug').style.display !== 'none');
    logsConsoleDebug.length = antes; atualizarBadgeConsoleDebug(); return r;
  }), [false, false, true, false, false, true, true]);

  igual('nome no topo: papel remessa mostra só o nome (sem o rótulo do papel)', await p.evaluate(() => {
    const vel = [papelUsuarioAtual, sessaoAdminAtual]; sessaoAdminAtual = { user: { email: 'franciele@unifardas.com' } }; const r = [];
    for (const papel of ['remessa', 'sequencia', 'usuario']) { papelUsuarioAtual = papel; atualizarIndicadorLogin(); r.push($('txtLoginAdmin').innerText); }
    [papelUsuarioAtual, sessaoAdminAtual] = vel; return r;   // (não rechama atualizarIndicadorLogin: a sessão de teste dos outros blocos não tem e-mail)
  }), ['FRANCIELE', 'FRANCIELE (SEQUÊNCIA)', 'FRANCIELE (USUÁRIO)']);

  igual('papel analise: só a aba Análise de Pedidos, com todas as visões (diferente do remessa), sem busca global e sem baixar os dados gerais', await p.evaluate(() => {
    const vel = [papelUsuarioAtual, veAnalisePedidosAtual, estadoAP.visao]; papelUsuarioAtual = 'analise'; veAnalisePedidosAtual = true;
    const abas = ['aba-kpi', 'aba-prioridades', 'aba-seq-costura', 'aba-fila', 'aba-analise-pedidos'].filter(abaLiberadaAgora);
    estadoAP.visao = 'ordem'; renderizarAnalisePedidos(); const visao = estadoAP.visao;      // não é forçada para 'remessas'
    $('omniSearchOverlay').style.display = 'none'; abrirBuscaGlobal(); const busca = $('omniSearchOverlay').style.display;
    const dados = precisaDadosGeraisNuvem(), inicial = abaInicialDoPapel();
    [papelUsuarioAtual, veAnalisePedidosAtual, estadoAP.visao] = vel; renderizarAnalisePedidos(); return [abas, visao, busca, dados, inicial];
  }), [['aba-analise-pedidos'], 'ordem', 'none', false, 'aba-analise-pedidos']);

  igual('abastecimento: pedido sem cobertura > OP parcial > abaixo do mínimo > cobertura curta; OP bloqueada não conta', await p.evaluate(() => {
    const ped = (pedido, produto, ref, pend, fis) => ({ pedido, situacao: 'Em andamento', produto, ref, cor: 'AZ', tam: 'M', pendente: pend, fechaFisico: fis, prevFat: 46300, coligador: 'C' });
    const sd = (produto, ref, estoque, minimo, media) => ({ produto, ref, desc: 'D' + ref, estoque, minimo, media });
    const op = (empresa, ciclo, op, produto, ref, qtd, local) => ({ empresa, ciclo, op, situacao: 'Em Andamento', produto, ref, cor: 'AZ', tam: 'M', qtd, local });
    const R = MotorAnalisePedidos.necessidadeAbastecimento(
      [ped('1', 'A1', 'RA', 10, 4), ped('2', 'B1', 'RB', 5, 0)],
      [sd('A1', 'RA', 4, 0, 0), sd('B1', 'RB', 0, 0, 0), sd('C1', 'RC', 4, 10, 0), sd('D1', 'RD', 5, 0, 30), sd('E1', 'RE', 100, 10, 30)],
      [op('2', '211', '1', 'A1', 'RA', 3, 'PNP CORTE'), op('1', '111', '2', 'B1', 'RB', 50, 'PNP CORTE')],   // a 2ª é empresa 1 + ciclo 111 (bloqueada): não cobre o pedido B1
      {}, 46350);
    return [R.skus.map(x => [x.produto, x.tier, x.faltaPedidos, x.sugestao, x.ops, x.cobDias]), R.refs.length, R.skus[1].opsUsadas, R.skus[1].locaisOps];
  }), [[['B1', 1, 5, 5, 0, ''], ['A1', 2, 3, 3, 3, ''], ['C1', 3, 0, 6, 0, ''], ['D1', 4, 0, 0, 0, 5]], 4, '211-1-3', '211-1: PNP CORTE [E10]']);
  igual('abastecimento: OP 211 com código de produto diferente do pedido (mesma ref+tam) cobre o pedido; o saldo entra pelo código do pedido', await p.evaluate(() => {
    const R = MotorAnalisePedidos.necessidadeAbastecimento(
      [{ pedido: '1', situacao: 'Em andamento', produto: '83783', ref: 'HST', cor: 'AZ M', tam: 'PP', pendente: 25, fechaFisico: 0, prevFat: 46300 }],
      [{ produto: '83783', ref: 'HST', estoque: 2, minimo: 0, media: 0 }],
      [{ empresa: '1', ciclo: '211', op: '5996', situacao: 'Em Andamento', produto: '1061262', ref: 'HST', cor: 'AZ M', tam: 'PP', qtd: 16, local: 'PNP CORTE' }], {}, 46350);
    return R.skus.map(x => [x.tam, x.estoque, x.demanda, x.ops, x.faltaPedidos, x.tier, x.opsUsadas]);
  }), [['PP', 2, 25, 16, 7, 2, '211-5996-16']]);
  igual('atrasados × OPs: pedido vencido vira referência com situação (sem OP / OP cobre / estoque cobre) e as OPs que contam', await p.evaluate(() => {
    const ped = (pedido, ref, pend, fis, prev) => ({ pedido, situacao: 'Em andamento', produto: ref + '1', ref, cor: 'AZ', tam: 'M', pendente: pend, fechaFisico: fis, prevFat: prev, coligador: 'CLI ' + pedido });
    const op = (empresa, ciclo, op, ref, qtd, local) => ({ empresa, ciclo, op, situacao: 'Em Andamento', produto: 'X' + ref, ref, cor: 'AZ', tam: 'M', qtd, local, diasLocal: 7 });
    const R = MotorAnalisePedidos.atrasadosComOPs(
      [ped('1', 'RA', 10, 0, 46300), ped('2', 'RB', 5, 5, 46330), ped('3', 'RC', 8, 0, 46340), ped('4', 'RD', 9, 0, 47000)],
      [op('2', '211', '1', 'RC', 8, 'PNP CORTE'), op('1', '111', '2', 'RA', 50, 'PNP CORTE')], {}, 46350);
    return [R.refs.map(x => [x.ref, x.atrasoMax, x.faltaAtr, x.ops, x.status]), R.ops.map(x => [x.op, x.ref, x.q, x.dias]), R.resumo.pedidos];
  }), [[['RA', 50, 10, 0, 'Sem OP'], ['RB', 20, 0, 0, 'Estoque cobre'], ['RC', 10, 8, 8, 'OP cobre']], [['211-1', 'RC', 8, 7]], 3]);
  igual('atrasados × OPs: a tela abre e troca entre referência e OP', await p.evaluate(() => {
    estadoAP.visao = 'atrasados'; estadoAP.nivelAtr = 'ref'; estadoAP.diasAtr = 0; estadoAP.statusAtr = 'todos'; renderizarAnalisePedidos();
    const r = [!!document.querySelector('.ap-nav [data-visao=atrasados]'), !!$('apTab-atras')];
    estadoAP.nivelAtr = 'op'; renderizarAnalisePedidos(); r.push(tabelasAP.atras.cols.some(c => c.t === 'OP (ciclo-OP)'));
    estadoAP.visao = 'painel'; estadoAP.nivelAtr = 'ref'; renderizarAnalisePedidos(); return r;
  }), [true, true, true]);
  igual('filtro global: cliente e mês limitam o que aparece em todas as visões, sem mudar a alocação', await p.evaluate(() => {
    const E = MotorAnalisePedidos.escopoPedidos(estadoAP.pedidos, { cliente: estadoAP.pedidos[0].coligador });
    const R = estadoAP.resultado, Re = MotorAnalisePedidos.calcular(estadoAP.pedidosEfetivos, estadoAP.ocupacao, estadoAP.cfgCalc, hojeSerialAP(), E);
    const soma = a => a.reduce((s, x) => s + x, 0), noE = x => E.has(String(x.pedido).toUpperCase());
    return [E.size > 0, Re.alocacao.length === R.alocacao.filter(noE).length, soma(Re.alocacao.map(x => x.alocado)) === soma(R.alocacao.filter(noE).map(x => x.alocado)),
      Re.painel.length === R.painel.filter(noE).length, Re.indicadores.pecasCobertas === soma(Re.alocacao.map(x => x.alocado)), MotorAnalisePedidos.escopoPedidos(estadoAP.pedidos, {}) === null];
  }), [true, true, true, true, true, true]);
  igual('filtro global: a barra aparece em todas as visões de pedidos, filtra a tabela e o LIMPAR volta ao total', await p.evaluate(() => {
    const cliente = estadoAP.pedidos[0].coligador, r = [];
    for (const v of ['painel', 'alocacao', 'faltas', 'ops', 'fechados', 'quase', 'ordem', 'gargalo', 'abastecer', 'atrasados']) {
      estadoAP.filtroGlobal = { cliente: '', meses: [] }; invalidarEscopoAP(); estadoAP.visao = v; renderizarAnalisePedidos();
      const tem = !!$('apFiltroClientes') && !!$('apFiltroMeses'), total = Object.values(tabelasAP).length ? null : null;
      r.push(tem);
    }
    estadoAP.visao = 'fechados'; estadoAP.filtroFechados = 'todos'; renderizarAnalisePedidos(); const todos = tabelasAP.fechados.linhas.length;
    estadoAP.filtroGlobal = { cliente, meses: [] }; invalidarEscopoAP(); renderizarAnalisePedidos();
    r.push(tabelasAP.fechados.linhas.length <= todos && tabelasAP.fechados.linhas.every(x => x.cliente === cliente));
    document.getElementById('apFiltroLimpar').click(); r.push(tabelasAP.fechados.linhas.length === todos, !document.getElementById('apFiltroLimpar'));
    estadoAP.visao = 'consulta'; renderizarAnalisePedidos(); r.push(!$('apFiltroClientes')); estadoAP.visao = 'painel'; renderizarAnalisePedidos(); return r;
  }), Array(14).fill(true));
  igual('filtro de meses: marcando 2 meses só ficam os pedidos desses meses (e não os do meio)', await p.evaluate(() => {
    const ms = new Map(); for (const l of estadoAP.pedidos) { if (!(Number(l.pendente) > 0)) continue; const m = MotorAnalisePedidos.mesDoSerial(MotorAnalisePedidos.dataDoPedido(l)); if (m) ms.set(m, (ms.get(m) || new Set()).add(String(l.pedido).toUpperCase())); }
    const lista = [...ms.keys()].sort(); if (lista.length < 3) return 'poucos meses: ' + lista.length;
    const esc = [lista[0], lista[lista.length - 1]], E = MotorAnalisePedidos.escopoPedidos(estadoAP.pedidos, { meses: esc });
    const doMeio = [...ms.get(lista[1])].some(k => E.has(k)), todosDentro = [...E].every(k => esc.some(m => ms.get(m) && ms.get(m).has(k)));
    estadoAP.visao = 'painel'; estadoAP.filtroGlobal = { cliente: '', meses: [] }; invalidarEscopoAP(); renderizarAnalisePedidos();
    const caixas = [...document.querySelectorAll('.ap-filtro-mes')]; for (const m of esc) { const c = document.querySelector(`.ap-filtro-mes[value="${m}"]`); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }
    const ui = JSON.stringify(estadoAP.filtroGlobal.meses), aberto = !!$('apFiltroMeses') && $('apFiltroMeses').open, rot = $('apFiltroMeses').querySelector('summary').textContent;
    document.getElementById('apFiltroLimpar').click();
    return [E.size > 0, doMeio, todosDentro, caixas.length === lista.length, ui === JSON.stringify(esc), aberto, rot === esc.map(nomeMesAP).join(', ')];
  }), [true, false, true, true, true, true, true]);
  igual('filtro "Esconder bloqueados": tira os bloqueados das visões (só a tela; a alocação não muda) e o LIMPAR desliga', await p.evaluate(() => {
    const ped = estadoAP.pedidos, alvo = String(ped.find(l => Number(l.pendente) > 0).pedido), sitBak = ped.filter(l => String(l.pedido) === alvo).map(l => l.situacao);
    ped.filter(l => String(l.pedido) === alvo).forEach(l => { l.situacao = 'Bloqueado'; });
    recalcularAnalisePedidos(); const alocAntes = JSON.stringify(estadoAP.resultado.alocacao.map(x => x.alocado));
    estadoAP.visao = 'fechados'; estadoAP.filtroFechados = 'todos'; estadoAP.filtroGlobal = { cliente: '', meses: [], semBloqueados: false }; invalidarEscopoAP(); renderizarAnalisePedidos();
    const comBloq = tabelasAP.fechados.linhas.some(x => String(x.pedido) === alvo);
    $('apFiltroSemBloq').checked = true; $('apFiltroSemBloq').dispatchEvent(new Event('change', { bubbles: true }));
    const semBloq = !tabelasAP.fechados.linhas.some(x => String(x.pedido) === alvo), ligado = !!estadoAP.filtroGlobal.semBloqueados && /SEM BLOQUEADOS/.test(tituloEscopoAP());
    const alocIgual = JSON.stringify(estadoAP.resultado.alocacao.map(x => x.alocado)) === alocAntes;   // a alocação geral não muda
    document.getElementById('apFiltroLimpar').click(); const desligou = !estadoAP.filtroGlobal.semBloqueados && tabelasAP.fechados.linhas.some(x => String(x.pedido) === alvo);
    ped.filter(l => String(l.pedido) === alvo).forEach((l, i) => { l.situacao = sitBak[i]; }); recalcularAnalisePedidos(); estadoAP.visao = 'painel'; renderizarAnalisePedidos();
    return [comBloq, semBloq, ligado, alocIgual, desligou];
  }), [true, true, true, true, true]);
  igual('SEQUÊNCIA ATRASO: maior atraso primeiro, CORTE fora, capacidade por dia, laser fora da capacidade, prazo da etapa e dia fixo', await p.evaluate(() => {
    const ops = [
      { id: '1', ciclo: '211', etapa: 6, qtd: 2000, desc: 'A', dataFinalizacao: '2026-12-10' },
      { id: '2', ciclo: '211', etapa: 3, qtd: 1500, desc: 'B', dataFinalizacao: '2026-12-01' },
      { id: '3', ciclo: '211', etapa: 6, qtd: 900, desc: 'C', laser: true },
      { id: '4', ciclo: '211', etapa: 7, qtd: 100, desc: 'JÁ NO CORTE' },
      { id: '5', ciclo: '211', etapa: 0, qtd: 300, desc: 'PROGRAMAÇÃO' },
      { id: '6', ciclo: '211', etapa: 6, qtd: 50, desc: 'SEM PEDIDO' },
      { id: '7', ciclo: '211', etapa: 6, qtd: 400, desc: 'FIXA' }];
    const atr = { '211-1': 30, '211-2': 30, '211-3': 10, '211-4': 50, '211-5': 40, '211-7': -5 };
    const cfg = { inicio: '2027-01-04', capacidade: 3200, tolerancia: 100, laserNaCapacidade: false, soComPedido: true, diasEtapa: [2, 0, 0, 0, 0, 0, 0], fixos: '211-7 06/01' };
    const R = montarSequenciaAtraso(ops, cfg, { diasAtraso: o => atr[montarChaveOP(o.ciclo, o.id)] ?? null, feriados: [], extras: [] });
    return R.dias.map(d => d.iso + ':' + d.ops.map(x => x.op.id).join('|') + ':' + d.pecasCap);
  }), ['2027-01-04:2:1500', '2027-01-05:1|3:2000', '2027-01-06:5|7:700']);
  igual('sincronização lê o Local de produção da coluna "Local Obs." da aba BASE (vale mais que a Fila de Corte)', await p.evaluate(async () => {
    const vel = [JSON.stringify(bancoDadosOPs), localStorage.getItem('localProducaoSinc'), localStorage.getItem('filaCorteOPs')];
    localStorage.setItem('filaCorteOPs', JSON.stringify([{ op: '7201', obs: 'ANTIGO' }]));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['CHAVE', 'DESCRIÇÃO', 'Ciclo', 'Num. Op', 'Qtde Peças', 'Local atual'], ['211-7201', 'CAMISA', '211', '7201', 10, 'PNP ENFESTO'], ['211-7202', 'CALCA', '211', '7202', 20, 'PNP CAD']]), 'Medidas');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Emp', 'Local', 'Ciclo', 'OP', 'Local Obs.', 'Finalização'], ['2', 'x', '211', '7201', 'INT-LASER', ''], ['2', 'x', '211', '7202', 'LINDALVA', '']]), 'BASE');
    const dt = new DataTransfer(); dt.items.add(new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], 'sinc.xlsx')); $('inputExcel').files = dt.files;
    processarExcel(); await new Promise(r => setTimeout(r, 800));
    const m = obterLocalProducaoPorOP(), out = [m.get('7201'), m.get('7202')];
    bancoDadosOPs = JSON.parse(vel[0]); localStorage.setItem('bancoOPs', vel[0]);
    [['localProducaoSinc', vel[1]], ['filaCorteOPs', vel[2]]].forEach(([k, v]) => v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
    fecharModais();
    return out;
  }), ['INT-LASER', 'LINDALVA']);
  igual('SEQUÊNCIA ATRASO: filtro por Local de produção tira as OPs do corte (sem ocupar capacidade); dia fixo entra sempre', await p.evaluate(() => {
    const ops = [{ id: '1', ciclo: '211', etapa: 6, qtd: 3000 }, { id: '2', ciclo: '211', etapa: 6, qtd: 500 }, { id: '3', ciclo: '211', etapa: 6, qtd: 100 }, { id: '4', ciclo: '211', etapa: 6, qtd: 50 }];
    const lp = { '1': 'MS', '2': 'INT', '3': '', '4': 'MS' }, atr = { '1': 30, '2': 20, '3': 10, '4': 5 };
    const cfg = fora => ({ inicio: '2027-01-04', capacidade: 3200, tolerancia: 100, soComPedido: true, diasEtapa: [0, 0, 0, 0, 0, 0, 0], fixos: '211-4 04/01', locaisFora: fora });
    const roda = fora => { const R = montarSequenciaAtraso(ops, cfg(fora), { diasAtraso: o => atr[o.id], localProducao: o => lp[o.id], feriados: [], extras: [] });
      return [R.dias.map(d => d.iso.slice(8) + ':' + d.ops.map(x => x.op.id).join('|')).join(' '), R.excluidas.n, [...R.locais.keys()].sort().join()]; };
    return [roda([]), roda(['ms'])];
  }), [['04:1|4 05:2|3', 0, '(SEM LOCAL),INT,MS'], ['04:2|3|4', 1, '(SEM LOCAL),INT,MS']]);
  igual('SEQUÊNCIA ATRASO: desmarcar um local na tela grava e tira da fila', await p.evaluate(() => {
    const vel = [bancoDadosOPs, localStorage.getItem('seqAtrasoCfg'), localStorage.getItem('localProducaoSinc')];
    bancoDadosOPs = [{ id: '9101', ciclo: '211', etapa: 6, qtd: 10, diasAtraso: 3 }, { id: '9102', ciclo: '211', etapa: 6, qtd: 20, diasAtraso: 2 }];
    localStorage.setItem('localProducaoSinc', JSON.stringify({ '9101': 'NEGOCIANDO EXTERNO', '9102': 'INT' }));
    const velA = localStorage.getItem('atrasoPorOP'); localStorage.removeItem('atrasoPorOP'); localStorage.removeItem('seqAtrasoCfg');
    renderizarAbaPrioridades();
    const cb = [...document.querySelectorAll('.seqAtrasoLocal')].find(c => c.value === 'NEGOCIANDO EXTERNO'); cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true }));
    const txt = $('seqAtrasoConteudo').innerText, gravado = obterCfgSeqAtraso().locaisFora;
    bancoDadosOPs = vel[0]; [['seqAtrasoCfg', vel[1]], ['localProducaoSinc', vel[2]], ['atrasoPorOP', velA]].forEach(([k, v]) => v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
    renderizarAbaPrioridades();
    return [gravado, /211-9101/.test(txt), /211-9102/.test(txt), /1 fora do corte/.test(txt)];
  }), [['NEGOCIANDO EXTERNO'], false, true, true]);
  igual('SEQUÊNCIA ATRASO: a aba (no lugar de PRIORIDADES) desenha a fila com o resumo por dia', await p.evaluate(() => {
    const vel = bancoDadosOPs; bancoDadosOPs = [{ id: '9001', ciclo: '211', etapa: 6, qtd: 120, desc: 'CAMISA', diasAtraso: 12 }, { id: '9002', ciclo: '211', etapa: 7, qtd: 50, desc: 'X' }];
    const velA = localStorage.getItem('atrasoPorOP'); localStorage.removeItem('atrasoPorOP');
    renderizarAbaPrioridades();
    const txt = $('seqAtrasoConteudo').innerText, botao = $('abrirAba-aba-prioridades').textContent.trim();
    bancoDadosOPs = vel; if (velA) localStorage.setItem('atrasoPorOP', velA); renderizarAbaPrioridades();
    return [botao, /211-9001/.test(txt), /211-9002/.test(txt), $('contSeqAtraso') ? true : false];
  }), ['SEQUÊNCIA ATRASO', true, false, true]);
  igual('ESTADOS: lê o relatório PEDIDOS DE VENDA A FATURAR (Pedido + Estado) como base própria, sem confundir com a BASE PEDIDOS', await p.evaluate(async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Código', 'Coligador', 'Emp', 'Pedido', 'Situação', 'Estado', 'R$ Pendente', 'Pendente', 'Falta Estoque'], ['1', 'X', '2', '9001', 'Em andamento', 'Bahia', 10, 5, 0], ['1', 'Y', '2', '9002', 'Em andamento', 'SAO PAULO', 10, 5, 0], ['1', 'Y', '2', '9002', 'Em andamento', 'SAO PAULO', 10, 5, 0]]), 'Export');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const r = await lerArquivoAnalisePedidosAP(new File([buf], 'PEDIDOS_DE_VENDA_A_FATURAR.xlsx'));
    return [!!r.pedidos, !!r.ocupacao, (r.estados || []).map(e => e.pedido + ':' + e.estado)];
  }), [false, false, ['9001:BAHIA', '9002:SAO PAULO']]);
  igual('prioridade por estado: o estado prioritário pega o estoque (simulação) e as OPs antes dos outros, mesmo com Nec. Fat. mais distante', await p.evaluate(() => {
    const ped = [
      { pedido: 'A', situacao: 'Em andamento', ref: 'R1', cor: 'AZ', tam: 'M', produto: 'P1', pendente: 5, fechaFisico: 5, faltaEstoque: 0, necFat: 46000, estado: 'SAO PAULO' },
      { pedido: 'B', situacao: 'Em andamento', ref: 'R1', cor: 'AZ', tam: 'M', produto: 'P1', pendente: 5, fechaFisico: 0, faltaEstoque: 5, necFat: 46030, estado: 'RIO DE JANEIRO' }];
    const oc = [{ empresa: '1', ciclo: '211', op: '1', ref: 'R1', cor: 'AZ', tam: 'M', qtd: 5, local: 'PNP CORTE', situacao: 'Em Andamento' }];
    const sal = [{ produto: 'P1', estoque: 5 }];
    const cfg = pri => ({ ...MotorAnalisePedidos.CONFIG_PADRAO, prioridadeEstados: pri });
    const quemTemEstoque = pri => MotorAnalisePedidos.simularEstoque(ped, sal, cfg(pri)).pedidos.filter(l => l.fechaFisico > 0).map(l => l.pedido).join();
    const ped2 = ped.map(l => ({ ...l, fechaFisico: 0, faltaEstoque: 5 }));   // os dois sem estoque: quem pega a OP?
    const quemPegaOP = pri => MotorAnalisePedidos.calcular(ped2, oc, cfg(pri), 46050).alocacao.filter(x => x.alocado > 0).map(x => x.pedido).join();
    return [quemTemEstoque([]), quemTemEstoque(['RIO DE JANEIRO']), quemPegaOP([]), quemPegaOP(['RIO DE JANEIRO'])];
  }), ['A', 'B', 'A', 'B']);
  igual('estado FORA DO CÁLCULO: os pedidos dele não pegam estoque nem OP, e as peças ficam para os outros estados', await p.evaluate(() => {
    const ped = [
      { pedido: 'A', situacao: 'Em andamento', ref: 'R1', cor: 'AZ', tam: 'M', produto: 'P1', pendente: 5, fechaFisico: 0, faltaEstoque: 5, necFat: 46000, estado: 'SAO PAULO' },
      { pedido: 'B', situacao: 'Em andamento', ref: 'R1', cor: 'AZ', tam: 'M', produto: 'P1', pendente: 5, fechaFisico: 0, faltaEstoque: 5, necFat: 46030, estado: 'BAHIA' },
      { pedido: 'C', situacao: 'Em andamento', ref: 'R1', cor: 'AZ', tam: 'M', produto: 'P1', pendente: 5, fechaFisico: 0, faltaEstoque: 5, necFat: 46040, estado: 'BAHIA' }];
    const oc = [{ empresa: '1', ciclo: '211', op: '1', ref: 'R1', cor: 'AZ', tam: 'M', qtd: 5, local: 'PNP CORTE', situacao: 'Em Andamento' }];
    const cfg = fora => ({ ...MotorAnalisePedidos.CONFIG_PADRAO, estadosForaDoCalculo: fora });
    const roda = fora => { const P = MotorAnalisePedidos.simularEstoque(ped, [{ produto: 'P1', estoque: 5 }], cfg(fora)).pedidos; const R = MotorAnalisePedidos.calcular(P, oc, { ...cfg(fora), desempateERP: true }, 46050);
      return P.filter(l => l.fechaFisico > 0).map(l => 'est:' + l.pedido).concat(R.alocacao.filter(x => x.alocado > 0).map(x => 'op:' + x.pedido)).join(); };
    // na tela: a caixinha "Fora do cálculo" da CONFIGURAÇÃO vira estadosForaDoCalculo
    const vel = [estadoAP.estados, papelUsuarioAtual, estadoAP.visao];
    estadoAP.estados = [...new Set(estadoAP.pedidos.filter(l => Number(l.pendente) > 0).map(l => String(l.pedido)))].map((p, i) => ({ pedido: p, estado: i % 2 ? 'BAHIA' : 'SAO PAULO' }));
    papelUsuarioAtual = 'admin'; recalcularAnalisePedidos(); estadoAP.visao = 'config'; renderizarAnalisePedidos();
    const cb = [...document.querySelectorAll('.ap-est-fora')].find(i => i.dataset.estado === 'SAO PAULO'); cb.checked = true;
    const lido = lerFormConfigAP().estadosForaDoCalculo;
    estadoAP.estados = vel[0]; papelUsuarioAtual = vel[1]; estadoAP.visao = vel[2]; recalcularAnalisePedidos(); renderizarAnalisePedidos();
    return [roda([]), roda(['SAO PAULO']), lido];
  }), ['est:A,op:B', 'est:B,op:C', ['SAO PAULO']]);
  igual('filtro global: escolher VÁRIOS clientes (caixinhas, com busca) junta os pedidos deles', await p.evaluate(() => {
    estadoAP.visao = 'fechados'; estadoAP.filtroGlobal = { cliente: '', clientes: [], meses: [], semBloqueados: false, estado: '' }; invalidarEscopoAP(); renderizarAnalisePedidos();
    const caixas = [...document.querySelectorAll('.ap-filtro-cli')]; if (caixas.length < 2) return 'poucos clientes: ' + caixas.length;
    const [a, b] = caixas.map(c => c.value);
    const pedsDe = c => new Set(estadoAP.pedidos.filter(l => l.coligador === c).map(l => String(l.pedido).toUpperCase()));
    caixas[0].checked = true; caixas[0].dispatchEvent(new Event('change', { bubbles: true }));
    const um = escopoAP().size, aberto = $('apFiltroClientes').open;
    const c2 = [...document.querySelectorAll('.ap-filtro-cli')].find(c => c.value === b); c2.checked = true; c2.dispatchEvent(new Event('change', { bubbles: true }));
    const dois = escopoAP(), esperado = new Set([...pedsDe(a), ...pedsDe(b)]);
    const busca = $('apFiltroCliBusca'); busca.value = b; busca.dispatchEvent(new Event('input', { bubbles: true }));
    const visiveis = [...document.querySelectorAll('#apFiltroClientes label[data-nome]')].filter(l => l.style.display !== 'none').length;
    const rotulo = $('apFiltroClientes').querySelector('summary').textContent;
    $('apFiltroLimpar').click(); const limpo = escopoAP() === null;
    estadoAP.visao = 'painel'; renderizarAnalisePedidos();
    return [um === pedsDe(a).size, aberto, dois.size === esperado.size && [...esperado].every(k => dois.has(k)), visiveis >= 1 && visiveis < caixas.length, rotulo, limpo];
  }), [true, true, true, true, '2 clientes', true]);
  igual('ESTADOS na tela: filtro por estado, visão ESTADOS (com × sem prioridade) e a prioridade na CONFIGURAÇÃO', await p.evaluate(() => {
    const vel = [estadoAP.estados, papelUsuarioAtual, localStorage.getItem('configAnalisePedidos')];
    const pedidos = [...new Set(estadoAP.pedidos.filter(l => Number(l.pendente) > 0).map(l => String(l.pedido)))];
    estadoAP.estados = pedidos.map((p, i) => ({ pedido: p, estado: i % 2 ? 'BAHIA' : 'SAO PAULO' }));
    papelUsuarioAtual = 'admin'; recalcularAnalisePedidos();
    estadoAP.visao = 'estados'; estadoAP.filtroGlobal = { cliente: '', meses: [], semBloqueados: false, estado: '' }; invalidarEscopoAP(); renderizarAnalisePedidos();
    const ufs = tabelasAP.estados.linhas.map(a => a.uf).sort().join(), temFiltro = !!$('apFiltroEstado');
    $('apFiltroEstado').value = 'BAHIA'; $('apFiltroEstado').dispatchEvent(new Event('change', { bubbles: true }));
    const soBahia = tabelasAP.estados.linhas.map(a => a.uf).join();
    document.getElementById('apFiltroLimpar').click();
    estadoAP.visao = 'config'; renderizarAnalisePedidos();
    const inp = [...document.querySelectorAll('.ap-est-pri')].find(i => i.dataset.estado === 'BAHIA'); inp.value = '1';
    const cfgLida = lerFormConfigAP().prioridadeEstados;
    salvarConfigAnalisePedidos({ ...obterConfigAnalisePedidos(), prioridadeEstados: ['BAHIA'] }); recalcularAnalisePedidos();
    estadoAP.visao = 'estados'; renderizarAnalisePedidos();
    const comparando = tabelasAP.estados.cols.some(c => /cálculo normal/.test(c.t)) && tabelasAP.estados.linhas[0].uf === 'BAHIA' && tabelasAP.estados.linhas[0].prioridade === 1;
    estadoAP.estados = vel[0]; papelUsuarioAtual = vel[1]; if (vel[2]) localStorage.setItem('configAnalisePedidos', vel[2]); else localStorage.removeItem('configAnalisePedidos');
    recalcularAnalisePedidos(); estadoAP.visao = 'painel'; renderizarAnalisePedidos();
    return [ufs, temFiltro, soBahia, cfgLida, comparando];
  }), ['BAHIA,SAO PAULO', true, 'BAHIA', ['BAHIA'], true]);
  igual('abastecimento: tela abre, tem as OPs/pedidos ligados e o link da referência leva ao nível de produto', await p.evaluate(() => {
    estadoAP.visao = 'abastecer'; estadoAP.nivelAbast = 'ref'; estadoAP.filtroAbast = 'todos'; estadoAP.busca.abast = ''; renderizarAnalisePedidos();
    const r = [!!document.querySelector('.ap-nav [data-visao=abastecer]'), !!$('apTab-abast'), tabelasAP.abast.cols.some(c => /OPs abertas/.test(c.t)), tabelasAP.abast.cols.some(c => /Pedidos pendentes \(nº/.test(c.t))];
    const lk = document.querySelector('#apTab-abast .ap-link-ref'); if (lk) lk.click(); r.push(estadoAP.visao, estadoAP.nivelAbast, lk ? estadoAP.busca.abast === lk.dataset.ref : false);
    estadoAP.visao = 'painel'; estadoAP.nivelAbast = 'ref'; estadoAP.busca.abast = ''; renderizarAnalisePedidos(); return r;
  }), [true, true, true, true, 'abastecer', 'sku', true]);

  igual('KPI: papel sequencia vê só a eficiência; com a liberação ve_kpi_completo vê também o KPI POR SETOR', await p.evaluate(() => {
    const vel = [papelUsuarioAtual, veKpiCompletoAtual], blocos = () => [...document.querySelectorAll('#aba-kpi > .secao')].filter(e => getComputedStyle(e).display !== 'none').length;
    document.body.classList.remove('modo-visitante', 'modo-usuario'); papelUsuarioAtual = 'sequencia'; sessaoAdminAtual = sessaoAdminAtual || {};
    const r = [];
    for (const lib of [false, true]) { veKpiCompletoAtual = lib; document.body.classList.toggle('modo-sequencia', true); document.body.classList.toggle('ve-kpi-completo', lib); r.push(blocos()); }
    [papelUsuarioAtual, veKpiCompletoAtual] = vel; document.body.classList.remove('modo-sequencia', 've-kpi-completo'); return r;
  }), [2, 3]);

  // ---------- 10d. Login obrigatório e papel TV ----------
  {
    const p2 = await b.newPage({ viewport: { width: 1400, height: 1000 } });
    await semInternet(p2);
    await p2.goto('file://' + path.join(RAIZ, 'index.html')); await p2.waitForTimeout(1200);
    igual('sem login: só a tela de login aparece, nenhuma aba liberada', await p2.evaluate(() => [
      document.body.classList.contains('sem-login'), getComputedStyle($('telaLogin')).display, getComputedStyle(document.querySelector('.header-main')).display,
      abaLiberadaAgora('aba-prioridades'), abaLiberadaAgora('aba-fila')]), [true, 'flex', 'none', false, false]);
    verdade('sem a biblioteca da nuvem, a tela de login explica o problema', await p2.evaluate(() => /conectar/i.test($('telaLoginErro').textContent)));
    await p2.close();
  }
  igual('papel vem da tabela; sem cadastro ou com erro vira TV (antes virava admin)', await p.evaluate(async () => {
    const velho = supabaseClient, velhaS = sessaoAdminAtual, r = [];
    const fake = resp => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => resp }) }) }) });
    sessaoAdminAtual = { user: { email: 'x@y.com' } };
    for (const resp of [{ data: { papel: 'admin' } }, { data: { papel: 'usuario' } }, { data: null }, { data: { papel: 'qualquer' } }, { error: { message: 'falhou' } }]) {
      supabaseClient = fake(resp); try { await verificarPapelUsuario(); } catch (e) { /* loaders da nuvem não existem no fake */ } r.push(papelUsuarioAtual);
    }
    supabaseClient = velho; sessaoAdminAtual = velhaS; papelUsuarioAtual = 'admin'; return r;
  }), ['admin', 'usuario', 'tv', 'tv', 'tv']);
  igual('papel TV: entra direto no modo TV fixo e não abre outras abas', await p.evaluate(() => {
    papelUsuarioAtual = 'tv'; aplicarRestricaoDeAbaVisitante(); aplicarTelaDeLogin();
    abrirAba(null, 'aba-kpi');
    const r = [document.body.classList.contains('modo-tv'), document.body.classList.contains('modo-tv-fixo'), document.querySelector('.aba-conteudo.ativa').id,
      getComputedStyle($('controles-tv')).display, abaLiberadaAgora('aba-prioridades')];
    clearInterval(scInt); clearInterval(relogioTVInt); document.body.classList.remove('modo-tv', 'modo-tv-fixo');
    papelUsuarioAtual = 'admin'; aplicarRestricaoDeAbaVisitante(); return r;
  }), [true, true, 'aba-fila', 'flex', false]);

  // ---------- 10b. Reposição de estoque → fila de corte ----------
  const rep = await p.evaluate(() => {
    const linhas = [
      ['Referência', 'Descrição', 'Qt Vendas', 'Estoque Físico', 'Pendente Pedido', 'Estoque - Pendente', 'Qt OP Local', 'Média Vendas', 'Estoque Minimo', 'Meses', 'Status Saldo Estoque Meses'],
      ['AAA001', 'CAMISA QUE SAI MUITO AAA001', 12000, 100, 0, 100, 0, 1000, null, null, null],     // 0,1 mês → crítico, cortar 1900
      ['BBB002', 'CALCA EM RUPTURA BBB002', 600, 0, 300, -300, 100, 50, null, null, null],          // disponível -200 → ruptura
      ['CCC003', 'JAQUETA SOBRANDO CCC003', 1200, 5000, 0, 5000, 0, 100, null, null, null],          // 50 meses → fora
      ['DDD004', 'CORTE CALCA FEM DDD004', 9000, 0, 0, 0, 0, 750, 596, null, null],                  // começa com CORTE → ignorada
      ['EEE005', 'SHORT CORTE V', 2400, 0, 0, 0, 0, 200, null, null, null],                          // CORTE no meio → entra
      ['Total', null, 1, 1, 1, 1, 1, 1, 1, 1, null],
      ['Filtros aplicados:\nDt Calendario 09/12/2025 - 08/12/2026', null]
    ];
    const r = lerLinhasReposicao(linhas), cfg = { alvoMeses: 2, mediaMin: 10, arredondar: 10, ordem: 'prioridade' };
    const calc = calcularReposicao(r.itens, cfg), porRef = Object.fromEntries(calc.map(i => [i.ref, i]));
    return { refs: r.itens.map(i => i.ref), ign: r.ignoradosCorte, periodo: r.periodo,
      ranking: rankingReposicao(calc, cfg).map(i => i.ref), aaa: [porRef.AAA001.nivel, porRef.AAA001.aCortar], bbb: [porRef.BBB002.disponivel, porRef.BBB002.nivel, porRef.BBB002.aCortar] };
  });
  igual('reposição: descrição começando com CORTE fica de fora (no meio da descrição não)', [rep.refs, rep.ign], [['AAA001', 'BBB002', 'CCC003', 'EEE005'], ['DDD004']]);
  igual('reposição: período lido dos filtros', rep.periodo, '09/12/2025 - 08/12/2026');
  igual('reposição: crítico com 0,1 mês corta até 2 meses (2000 − 100)', rep.aaa, [1, 1900]);
  igual('reposição: disponível = estoque − pendente + OP; negativo é ruptura', rep.bbb, [-200, 0, 300]);
  igual('reposição: ordem prioridade (falta + giro), sobrando fica de fora', rep.ranking, ['AAA001', 'EEE005', 'BBB002']);
  igual('reposição: fila — adicionar, subir e marcar cortado', await p.evaluate(() => {
    definirBaseReposicao({ importadoEm: new Date().toISOString(), itens: lerLinhasReposicao([['Referência', 'Descrição', 'Qt Vendas', 'Estoque Físico', 'Média Vendas'], ['X1', 'A', 100, 0, 50], ['X2', 'B', 100, 0, 20]]).itens });
    localStorage.removeItem('reposicaoFilaCorte');
    adicionarNaFilaReposicao(['X1', 'X2']); moverNaFilaReposicao(1, -1); removerDaFilaReposicao(1, true);
    const f = obterFilaReposicao().map(x => x.ref + ':' + x.qtd);
    ['reposicaoFilaCorte', 'reposicaoFilaCortados'].forEach(k => localStorage.removeItem(k)); definirBaseReposicao(null);
    return f;
  }), ['X2:40']);

  igual('reposição: aba liberada para admin e para quem tem ve_reposicao; o resto não vê', await p.evaluate(() => {
    const vel = [sessaoAdminAtual, papelUsuarioAtual, veReposicaoAtual, veAnalisePedidosAtual], r = [];
    sessaoAdminAtual = sessaoAdminAtual || { user: { email: 'x@x' } };
    for (const [papel, lib] of [['admin', true], ['analise', true], ['analise', false], ['usuario', false], ['sequencia', true], ['tv', true]]) { papelUsuarioAtual = papel; veReposicaoAtual = lib; veAnalisePedidosAtual = papel === 'analise'; r.push(papel + ':' + abaLiberadaAgora('aba-reposicao') + ':' + abaLiberadaAgora('aba-analise-pedidos')); }
    [sessaoAdminAtual, papelUsuarioAtual, veReposicaoAtual, veAnalisePedidosAtual] = vel; return r;
  }), ['admin:true:true', 'analise:true:true', 'analise:false:true', 'usuario:false:false', 'sequencia:true:false', 'tv:false:false']);
  igual('reposição: admin publica saldo e fila na nuvem; quem só consulta vê a mesma fila, sem botões de mexer', await p.evaluate(async () => {
    const vel = [sessaoAdminAtual, papelUsuarioAtual, veReposicaoAtual, supabaseClient, bancoDadosOPs];
    const nuvem = {}, upserts = [];
    const fake = { from: t => ({
      upsert: l => { upserts.push(l.id); nuvem[l.id] = JSON.parse(JSON.stringify(l)); return Promise.resolve({ error: null }); },
      select: cols => {
        const linhas = () => Object.values(nuvem);
        const q = { eq: (c, v) => ({ maybeSingle: () => Promise.resolve({ data: nuvem[v] || null, error: null }), single: () => Promise.resolve({ data: nuvem[v], error: null }) }),
          then: (ok, er) => Promise.resolve({ data: linhas(), error: null }).then(ok, er), range: () => Promise.resolve({ data: [], error: null }) };
        return q;
      } }) };
    supabaseClient = fake; sessaoAdminAtual = { user: { email: 'chefe@x' } }; papelUsuarioAtual = 'admin'; veReposicaoAtual = true;
    ['reposicaoFilaCorte', 'reposicaoEstoqueConfig'].forEach(k => localStorage.removeItem(k));
    definirBaseReposicao({ importadoEm: '2026-12-22T10:00:00.000Z', arquivo: 'saldo.xlsx', itens: lerLinhasReposicao([['Referência', 'Descrição', 'Qt Vendas', 'Estoque Físico', 'Média Vendas'], ['X1', 'A', 100, 0, 50], ['X2', 'B', 100, 0, 20]]).itens });
    reposicaoSincronizada = false; await sincronizarReposicaoComNuvem();
    adicionarNaFilaReposicao(['X2', 'X1']); await new Promise(ok => setTimeout(ok, 1700));
    const publicouFila = nuvem.fila && nuvem.fila.dados.fila.map(f => f.ref).join(','), porAdmin = nuvem.fila && nuvem.fila.atualizado_por;
    // agora a Luana (papel analise + ve_reposicao), em outro navegador: nada local
    const filaAdmin = localStorage.getItem('reposicaoFilaCorte'); localStorage.removeItem('reposicaoFilaCorte');
    definirBaseReposicao(null); papelUsuarioAtual = 'analise'; sessaoAdminAtual = { user: { email: 'luana@x' } }; bancoDadosOPs = [];
    await carregarBaseReposicao(); abrirAba(null, 'aba-reposicao'); renderizarReposicao();
    const raiz = document.getElementById('reposicaoConteudo');
    const viu = obterFilaReposicao().map(f => f.ref).join(','), base = (obterBaseReposicao() || { itens: [] }).itens.length;
    const semBotoes = !raiz.querySelector('[data-rep-add], [data-rep-mover], [data-rep-qtd], #btnRepAuto, #btnRepLimpar'), cfgTravada = document.getElementById('repAlvo').disabled;
    const info = document.getElementById('reposicaoInfo').textContent;
    adicionarNaFilaReposicao(['X1']); const naoMexeu = obterFilaReposicao().length;   // exigirAdmin barra
    [sessaoAdminAtual, papelUsuarioAtual, veReposicaoAtual, supabaseClient, bancoDadosOPs] = vel;
    definirBaseReposicao(null); reposicaoNuvem.fila = null; reposicaoNuvem.config = null; ['reposicaoFilaCorte', 'reposicaoEstoqueConfig', 'reposicaoFilaCortados'].forEach(k => localStorage.removeItem(k));
    return [upserts.includes('base'), publicouFila, porAdmin, viu, base, semBotoes, cfgTravada, /só consulta/.test(info) && /CHEFE/.test(info), naoMexeu];
  }), [true, 'X2,X1', 'CHEFE', 'X2,X1', 2, true, true, true, 2]);

  // ---------- 11. Fumaça: todas as abas abrem sem erro ----------
  const abas = await p.evaluate(() => [...document.querySelectorAll('[id^=aba-]')].map(e => e.id));
  for (const a of abas) { try { await p.evaluate(id => abrirAba(null, id), a); } catch (e) { falhas.push('abrir aba ' + a + ': ' + e.message.slice(0, 100)); } }
  verdade('todas as abas abrem', abas.length >= 8, 'abas encontradas: ' + abas.length);
  igual('nenhum erro de JavaScript na página', errosPagina, []);

  await b.close();
  console.log(`\n${ok} verificações passaram, ${falhas.length} falharam.`);
  if (falhas.length) { console.log('\nFALHAS:\n- ' + falhas.join('\n- ')); process.exit(1); }
})().catch(e => { console.error('Erro ao rodar os testes:', e); process.exit(2); });
