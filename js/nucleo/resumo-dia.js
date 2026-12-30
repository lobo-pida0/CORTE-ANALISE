// 📋 RESUMO DO DIA — tela de entrada do admin: o que precisa de atenção hoje: um quadro por setor (com as OPs mais
// atrasadas) e os de planilhas, planos e pedidos. Não calcula nada próprio: cada
// quadro lê o mesmo resultado da tela dele (Sequência Atraso, Plano, Preparação, Análise de Pedidos) e o clique abre essa tela.
// Cada pessoa vê só os quadros das telas que já pode abrir (abaLiberadaAgora).
const isoResumo = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtResumo = v => Math.round(Number(v) || 0).toLocaleString('pt-BR');
const reaisResumo = v => 'R$\u00a0' + fmtResumo(v);
const diaMesResumo = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
function diaUtilAnteriorResumo(iso) {   // pula fim de semana e feriado cadastrado; dia extra conta
    const d = new Date(iso + 'T12:00:00'), feriados = new Set(obterFeriados()), extras = new Set(obterDiasExtras());
    do { d.setDate(d.getDate() - 1); } while (!extras.has(isoResumo(d)) && (d.getDay() === 0 || d.getDay() === 6 || feriados.has(isoResumo(d))));
    return isoResumo(d);
}

// ---- 1. PLANILHAS: de quando é cada base. ok = de hoje (o KPI é sempre do dia útil anterior: o relatório sai depois)
function planilhasResumo(hoje) {
    const linhas = [], ontem = diaUtilAnteriorResumo(hoje);
    const poe = (aba, nome, iso) => {
        if (!abaLiberadaAgora(aba)) return;
        const d = iso ? new Date(iso) : null, ok = !!d && !isNaN(d) && isoResumo(d) === hoje;
        linhas.push({ aba, nome, ok, txt: !d || isNaN(d) ? 'sem data' : `${isoResumo(d) === hoje ? 'hoje' : diaMesResumo(isoResumo(d))} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` });
    };
    const poeKPI = (nome, dia) => { if (abaLiberadaAgora('aba-kpi')) linhas.push({ aba: 'aba-kpi', nome, ok: !!dia && dia >= ontem, txt: dia ? 'dados até ' + diaMesResumo(dia) : 'sem dados' }); };
    const ultimo = lista => lista.sort().pop() || '';
    poe('aba-prioridades', 'Sincronização das OPs', papelUsuarioAtual === 'admin' ? obterUltimaAtualizacao('bancoOPs') : versaoNuvemBaixada.global);
    poe('aba-analise-pedidos', 'Análise de Pedidos', (estadoAP.meta || {}).basesEm || (estadoAP.meta || {}).publicadoEm);
    poe('aba-seq-costura', 'POR_OP da Sequência', obterPorOPCosturaEm().em);
    poe('aba-preparacao', 'POR_OP da Preparação', localStorage.getItem('porOPPreparacaoEm'));
    poeKPI('KPI da costura', ultimo(Object.keys(obterEficienciaCostura())));
    poeKPI('KPI do acabamento', ultimo(Object.keys(obterEfAcab())));
    return linhas;
}
// ---- 2. CORTE: a mesma fila da Sequência Atraso, com a configuração dela
function corteResumo(hoje) {
    const cfg = obterCfgSeqAtraso(), localProd = obterLocalProducaoPorOP();
    const R = montarSequenciaAtraso(bancoDadosOPs || [], cfg, { diasAtraso: o => diasAtrasoDaOP(o.id, o.ciclo), feriados: obterFeriados(), extras: obterDiasExtras(), localProducao: o => localProd.get(o.id) || '' });
    const fila = R.dias.flatMap(d => d.ops.map(x => ({ x, dia: d.iso })));
    return { total: R.total, atrasadas: R.atrasadas, hoje: R.dias.find(d => d.iso === hoje) || null, capacidade: Number(cfg.capacidade) || 0,
        piores: fila.filter(a => a.x.atraso > 0).sort((a, b) => b.x.atraso - a.x.atraso).slice(0, 5) };
}
// ---- 3 e 4. PLANO de um dia, por tipo
function planoResumo(dia) {
    return TIPOS_PLANO.map(tipo => {
        const planos = obterPlanosCostura(tipo), plano = planos[dia];
        // só cobra plano de quem costuma ter (algum nos 15 dias antes); senão seria um aviso vermelho todo dia à toa
        if (!plano) { const lim = new Date(dia + 'T12:00:00'); lim.setDate(lim.getDate() - 15); const de = isoResumo(lim); return { tipo, plano: null, costuma: Object.keys(planos).some(d => d >= de && d < dia) }; }
        const r = compararPlanoCostura(dia, tipo), pecas = plano.ops.reduce((t, o) => t + (o.qtd || 0), 0), base = { tipo, plano, ops: plano.ops.length, pecas };
        if (r.estado !== 'conferido') return { ...base, conferido: false };
        const obs = plano.obs || {};
        return { ...base, conferido: true, pct: r.pct, naoSairam: r.qtdNao, semJustificativa: r.itens.filter(x => x.status === 'nao' && !obs[chaveOPPlanoCostura(x)]).length };
    });
}
// ---- COSTURA e ACABAMENTO: a mesma fila da aba Sequência (dias de atraso da Análise de Pedidos)
const piorPrimeiroResumo = lista => {   // 5 OPs mais atrasadas, sem repetir a OP que está em dois locais
    const vistas = new Set(); return lista.filter(a => a.dias > 0).sort((a, b) => b.dias - a.dias).filter(a => !vistas.has(a.chave) && vistas.add(a.chave)).slice(0, 5);
};
function sequenciaResumo(grupos) {
    const itens = grupos.flatMap(g => montarFilaSequenciamentoCostura(g).map(o => ({ chave: montarChaveOP(o.ciclo, o.op), linha: chaveOPCostura(o.op, o.ciclo), grupo: g, onde: g === 'ACABAMENTO' ? (/TERCEIRO/i.test(o.local || '') ? 'terceiros' : 'interno') : GRUPOS_SEQUENCIAMENTO_COSTURA[g].rotulo, desc: o.descRef || o.ref || '', dias: Number(o.diasAtraso) || 0, qtd: Number(o.qtd) || 0, andamento: o.situacaoCostura === 'Em andamento' })));
    const unicas = f => new Set(itens.filter(f).map(i => i.chave)).size, pecas = f => itens.filter(f).reduce((t, i) => t + i.qtd, 0);
    return { total: unicas(() => true), atrasadas: unicas(i => i.dias > 0), pecas: pecas(() => true), pecasAndamento: pecas(i => i.andamento), piores: piorPrimeiroResumo(itens) };
}
// ---- MATÉRIA-PRIMA: OPs paradas nesses 3 locais (ocupação da Análise de Pedidos — a Sincronização não traz os três juntos)
const LOCAIS_MP_RESUMO = [['PNP AGUARD MATERIA PRIMA', 'aguardando'], ['PNP AGUARD PROGRAMACAO-MAT PRIMA ESTOQUE', 'MP estoque'], ['PNP ANALISE DE MATERIA PRIMA', 'em análise']];
function materiaPrimaResumo() {
    if (!estadoAP.ocupacao) return null;
    const nomes = new Map(LOCAIS_MP_RESUMO), porOP = new Map();
    for (const o of estadoAP.ocupacao) {   // uma linha por tamanho → uma por OP + local
        const local = String(o.local || '').trim().toUpperCase(); if (!nomes.has(local)) continue;
        const chave = montarChaveOP(o.ciclo, o.op), k = chave + '|' + local; let a = porOP.get(k);
        if (!a) { a = { chave, op: String(o.op), ciclo: String(o.ciclo || ''), local, onde: nomes.get(local), desc: o.descRef || o.ref || '', qtd: 0, dias: Number(diasAtrasoDaOP(o.op, o.ciclo)) || 0 }; porOP.set(k, a); }
        a.qtd += Number(o.qtd) || 0;
    }
    const itens = [...porOP.values()], conta = f => new Set(itens.filter(f).map(i => i.chave)).size, pecas = f => itens.filter(f).reduce((t, i) => t + i.qtd, 0);
    return { total: conta(() => true), pecas: pecas(() => true), atrasadas: conta(i => i.dias > 0), piores: piorPrimeiroResumo(itens), locais: LOCAIS_MP_RESUMO.map(([l, nome]) => ({ nome, ops: conta(i => i.local === l), pecas: pecas(i => i.local === l) })) };
}
const GRUPOS_COSTURA_RESUMO = ['CALCA', 'CAMISA', 'MALHA', 'JAQUETA_GANDOLA_PARKA', 'HIBRIDA'];
// ---- 5. PREPARAÇÃO
function preparacaoResumo(hoje) {
    const ops = obterOPsPreparacao(), urg = obterUrgentesPreparacao(), distintas = f => new Set(ops.filter(f).map(chaveOPPrep)).size;
    return { total: distintas(() => true), urgentes: distintas(o => urg.has(chaveOPPrep(o))), vencidas: distintas(o => o.fin && o.fin < hoje), paradas: distintas(o => (o.dias || 0) >= 15), atrasadas: distintas(o => diasAtrasoDaOP(o.op, o.ciclo) > 0),
        piores: piorPrimeiroResumo(ops.map(o => {
            const g = GRUPOS_PREPARACAO.find(x => x.janelas.some(j => normLocalPrep(j.local) === o.local)), ij = g ? g.janelas.findIndex(j => normLocalPrep(j.local) === o.local) : -1;
            return { chave: chaveOPPrep(o), linha: chaveLinhaPrep(o), grupo: g ? g.chave : '', ij, onde: g ? g.janelas[ij].rotulo : o.local, desc: o.descRef || o.ref || '', dias: Number(diasAtrasoDaOP(o.op, o.ciclo)) || 0 };
        })) };
}
// ---- 6. PEDIDOS
function pedidosResumo() {
    const R = estadoAP.resultado; if (!R) return null;
    const fecham = MotorAnalisePedidos.situacaoPedidos(estadoAP.pedidosEfetivos || estadoAP.pedidos, R).filter(p => p.status === 'Fecha com estoque'), rs = l => l.reduce((t, p) => t + (Number(p.rsPendente) || 0), 0);
    const bloq = fecham.filter(p => /bloq/i.test(p.situacao || ''));
    return { atrasados: R.indicadoresPainel.atrasados, rsFalta: R.indicadoresPainel.rsFaltaAtrasado, fecham: fecham.length, rsFecham: rs(fecham), bloqueados: bloq.length, rsBloqueados: rs(bloq) };
}

function irParaResumo(aba, extra) {
    const b = $('abrirAba-' + aba); if (b) b.click(); else abrirAba(null, aba);
    if (extra && extra.op && $('seqAtrasoBusca')) { $('seqAtrasoBusca').value = extra.op; buscarOPSeqAtraso(1); }
    if (extra && extra.linha && aba === 'aba-seq-costura') irParaOPNaSequenciaCostura(extra.grupo, extra.linha);
    else if (extra && extra.grupo && aba === 'aba-seq-costura') { $('seqCostGrupo').value = extra.grupo; renderizarSequenciamentoCostura(); }
    if (extra && extra.linha && aba === 'aba-preparacao') irParaOPNaPreparacao(extra.grupo, Number(extra.ij), extra.linha);
    if (extra && extra.tipo) { abrirSubabaPlano(extra.tipo); const dt = $(cfgPlano(extra.tipo).data); if (dt) { dt.value = extra.dia; renderizarPlanoCostura(); } }
    if (extra && extra.visao) { estadoAP.visao = extra.visao; if (extra.busca) estadoAP.busca[extra.visao] = extra.busca; renderizarAnalisePedidos(); }
}
let resumoCarregandoPedidos = false;
function renderizarResumoDia() {
    const el = $('resumoDiaConteudo'); if (!el || !sessaoAdminAtual) return;
    const agora = new Date(), hoje = isoResumo(agora), ontem = diaUtilAnteriorResumo(hoje), nomeTipo = { costura: 'Costura', acabamento: 'Acabamento', enfesto: 'Enfesto' };
    const alerta = t => `<span class="rd-alerta">${t}</span>`, num = (v, rotulo, ruim) => `<div class="rd-num${ruim ? ' ruim' : ''}"><strong>${v}</strong><span>${rotulo}</span></div>`;
    // um quadro com erro não derruba os outros
    const quadro = (aba, icone, titulo, montar, grupo, attrsAbrir) => {
        if (aba && !abaLiberadaAgora(aba)) return '';
        let q; try { q = montar(); } catch (e) { registrarLogDebug('error', [`Resumo do dia, quadro "${titulo}": ` + e.message]); q = { corpo: '<div class="rd-vazio">Não consegui montar este quadro. Abra a tela dele para ver os dados.</div>' }; }
        return `<div class="secao rd-quadro"><div class="secao-header${q.tom ? ' tom-' + q.tom : ''}"><span><i class="fas ${icone}"></i> ${titulo}</span>${aba ? `<button type="button" class="rd-abrir" data-aba="${aba}"${grupo ? ` data-grupo="${grupo}"` : ''}${attrsAbrir || ''}>ABRIR <i class="fas fa-arrow-right"></i></button>` : ''}</div><div class="rd-corpo">${q.corpo}</div></div>`;
    };
    const linhaPlano = (p, dia, direita) => `<button type="button" class="rd-linha" data-aba="aba-plano-costura" data-tipo="${p.tipo}" data-dia="${dia}"><span>${nomeTipo[p.tipo]}</span>${direita}</button>`;
    const linhaOP = (a, aba, attrs, fim) => `<button type="button" class="rd-linha" data-aba="${aba}" ${attrs} title="${escHtml(a.chave)} ${escHtml(a.desc)} — clique para ver"><span class="rd-corta"><strong>${escHtml(a.chave)}</strong> ${escHtml(a.desc)}</span><span>${alerta(fmtResumo(a.dias) + (a.dias === 1 ? ' dia' : ' dias'))} · ${escHtml(fim)}</span></button>`;
    const listaPiores = (piores, aba) => '<div class="rd-sub">Mais atrasadas</div>' + (piores.length ? piores.map(a => linhaOP(a, aba, `data-grupo="${a.grupo}" data-linha="${escHtml(a.linha)}"${a.ij === undefined ? '' : ` data-ij="${a.ij}"`}`, a.onde)).join('') : '<div class="rd-vazio">Nenhuma OP atrasada.</div>');
    const quadroSequencia = (icone, titulo, grupos, grupoAbrir) => quadro('aba-seq-costura', icone, titulo, () => {
        const q = sequenciaResumo(grupos); if (!q.total) return { corpo: '<div class="rd-vazio">Nenhuma OP nesta fila. Confira a POR_OP da Sequência.</div>' };
        return { tom: q.atrasadas ? 'alerta' : 'ok', corpo: `<div class="rd-nums">${num(fmtResumo(q.atrasadas), `atrasadas de ${fmtResumo(q.total)} OPs`, q.atrasadas > 0)}${num(fmtResumo(q.pecasAndamento), 'peças em andamento' + (q.pecas > q.pecasAndamento ? ` · ${fmtResumo(q.pecas - q.pecasAndamento)} aguardando` : ''))}</div>` + listaPiores(q.piores, 'aba-seq-costura') };
    }, grupoAbrir);
    const setores = [
        quadro('aba-analise-pedidos', 'fa-scroll', 'MATÉRIA-PRIMA', () => {
            const m = materiaPrimaResumo(); if (!m) return { corpo: `<div class="rd-vazio">${resumoCarregandoPedidos ? '<i class="fas fa-spinner fa-spin"></i> Carregando…' : 'A ocupação da Análise de Pedidos ainda não foi importada.'}</div>` };
            return { tom: m.atrasadas ? 'alerta' : 'ok', corpo: `<div class="rd-nums">${m.locais.map(l => num(fmtResumo(l.ops), `${l.nome}<br>${fmtResumo(l.pecas)} peças`)).join('')}</div><div class="rd-sub">Mais atrasadas (${fmtResumo(m.atrasadas)} de ${fmtResumo(m.total)} OPs)</div>`
                + (m.piores.length ? m.piores.map(a => `<button type="button" class="rd-linha" data-pedidos-op="${escHtml(a.op)}" data-ciclo="${escHtml(a.ciclo)}" title="${escHtml(a.chave)} ${escHtml(a.desc)} — clique para ver os pedidos que ela atende"><span class="rd-corta"><strong>${escHtml(a.chave)}</strong> ${escHtml(a.desc)}</span><span>${alerta(fmtResumo(a.dias) + (a.dias === 1 ? ' dia' : ' dias'))} · ${a.onde}</span></button>`).join('') : '<div class="rd-vazio">Nenhuma OP atrasada.</div>') };
        }, '', ' data-visao="ops" data-busca="PRIMA" title="OPs a programar que estão nos locais de matéria-prima"'),
        quadro('aba-prioridades', 'fa-scissors', 'CORTE', () => {
            const c = corteResumo(hoje); if (!c.total) return { corpo: '<div class="rd-vazio">Nenhuma OP na fila de corte. Sincronize a planilha de OPs.</div>' };
            return { tom: c.atrasadas ? 'alerta' : 'ok', corpo: `<div class="rd-nums">${num(fmtResumo(c.atrasadas), `atrasadas de ${fmtResumo(c.total)} OPs`, c.atrasadas > 0)}${num(c.hoje ? fmtResumo(c.hoje.pecasCap) : '0', `peças previstas hoje${c.capacidade ? ` (capacidade ${fmtResumo(c.capacidade)})` : ''}`)}</div>`
                + (c.piores.length ? '<div class="rd-sub">Mais atrasadas</div>' + c.piores.map(a => `<button type="button" class="rd-linha" data-aba="aba-prioridades" data-op="${escHtml(a.x.chave)}" title="Ver na sequência"><span class="rd-corta"><strong>${escHtml(a.x.chave)}</strong> ${escHtml(a.x.op.desc || '')}</span><span>${alerta(a.x.atraso + ' dias')} · corta ${diaMesResumo(a.dia)}</span></button>`).join('') : '') };
        }),
        quadro('aba-preparacao', 'fa-boxes-packing', 'PREPARAÇÃO', () => {
            const p = preparacaoResumo(hoje); if (!p.total) return { corpo: '<div class="rd-vazio">A planilha POR_OP da preparação ainda não chegou.</div>' };
            return { tom: p.urgentes || p.vencidas || p.atrasadas ? 'alerta' : 'ok', corpo: `<div class="rd-nums">${num(fmtResumo(p.urgentes), `urgentes de ${fmtResumo(p.total)} OPs`, p.urgentes > 0)}${num(fmtResumo(p.vencidas), 'com finalização vencida', p.vencidas > 0)}${num(fmtResumo(p.paradas), 'há 15+ dias no local', p.paradas > 0)}</div>` + listaPiores(p.piores, 'aba-preparacao') };
        }),
        quadroSequencia('fa-shirt', 'COSTURA', GRUPOS_COSTURA_RESUMO),
        quadroSequencia('fa-box-open', 'ACABAMENTO', ['ACABAMENTO'], 'ACABAMENTO'),
    ].join('');
    const gerais = [
        quadro('', 'fa-file-import', 'PLANILHAS', () => {
            const l = planilhasResumo(hoje), velhas = l.filter(x => !x.ok).length;
            return { tom: velhas ? 'alerta' : 'ok', corpo: l.map(x => `<button type="button" class="rd-linha" data-aba="${x.aba}"><span>${x.nome}</span><span>${x.ok ? `<i class="fas fa-circle-check rd-ok"></i> ${x.txt}` : alerta(`<i class="fas fa-triangle-exclamation"></i> ${x.txt}`)}</span></button>`).join('') };
        }),
        quadro('aba-plano-costura', 'fa-list-check', `PLANO DE ${diaMesResumo(ontem)} (DIA ANTERIOR)`, () => {
            const ps = planoResumo(ontem), ruim = ps.some(p => p.conferido && p.pct < 80);
            return { tom: ruim ? 'alerta' : (ps.some(p => p.conferido) ? 'ok' : ''), corpo: ps.map(p => linhaPlano(p, ontem, !p.plano ? '<span class="rd-fraco">sem plano</span>' : !p.conferido ? '<span class="rd-fraco">aguardando o relatório</span>'
                : `<span><strong class="${p.pct < 80 ? 'rd-ruim' : 'rd-ok'}">${p.pct}%</strong> cumprido${p.naoSairam ? ` · ${p.naoSairam} não saíram` : ''}${p.semJustificativa ? ` · ${alerta(p.semJustificativa + ' sem justificativa')}` : ''}</span>`)).join('') };
        }),
        quadro('aba-plano-costura', 'fa-clipboard-check', 'PLANO DE HOJE', () => {
            const ps = planoResumo(hoje);
            return { tom: ps.some(p => !p.plano && p.costuma) ? 'alerta' : '', corpo: ps.map(p => linhaPlano(p, hoje, p.plano ? `<span><strong>${fmtResumo(p.ops)}</strong> OPs · <strong>${fmtResumo(p.pecas)}</strong> peças</span>` : p.costuma ? alerta('ainda sem plano') : '<span class="rd-fraco">sem plano</span>')).join('') };
        }),
        quadro('aba-analise-pedidos', 'fa-cubes', 'PEDIDOS', () => {
            const p = pedidosResumo(); if (!p) return { corpo: `<div class="rd-vazio">${resumoCarregandoPedidos ? '<i class="fas fa-spinner fa-spin"></i> Calculando os pedidos…' : 'As bases da Análise de Pedidos ainda não foram importadas.'}</div>` };
            return { tom: p.atrasados ? 'alerta' : 'ok', corpo: `<div class="rd-nums">${num(fmtResumo(p.atrasados), `atrasados · faltam ${reaisResumo(p.rsFalta)}`, p.atrasados > 0)}${num(fmtResumo(p.fecham), `fecham 100% com o estoque · ${reaisResumo(p.rsFecham)}`)}</div>
                ${p.bloqueados ? `<button type="button" class="rd-linha" data-aba="aba-analise-pedidos" data-visao="fechados"><span>Desses, estão bloqueados</span><span><strong>${fmtResumo(p.bloqueados)}</strong> · ${reaisResumo(p.rsBloqueados)}</span></button>` : ''}` };
        })
    ].join('');
    el.innerHTML = `<div class="rd-titulo">${escHtml(agora.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }))}</div><div class="rd-grade">${setores}</div><div class="rd-grade rd-gerais">${gerais}</div>`;
}
// Abre com o que já tem neste computador e completa com a nuvem. A Análise de Pedidos (mais pesada) é calculada uma vez, por último.
async function abrirResumoDia() {
    const precisaPedidos = abaLiberadaAgora('aba-analise-pedidos') && !estadoAP.resultado;
    if (precisaPedidos) resumoCarregandoPedidos = true;
    renderizarResumoDia();
    const redesenha = () => { const a = $('aba-resumo'); if (a && a.classList.contains('ativa')) renderizarResumoDia(); };
    const tarefas = [];
    if (abaLiberadaAgora('aba-plano-costura') || abaLiberadaAgora('aba-kpi')) tarefas.push(atualizarPlanoDaNuvem());
    if (abaLiberadaAgora('aba-preparacao')) tarefas.push(carregarUrgentesPreparacaoDaNuvem());
    await Promise.allSettled(tarefas); redesenha();
    if (precisaPedidos) {
        await new Promise(r => setTimeout(r, 50));   // deixa a tela aparecer antes do cálculo
        try { await abrirAbaAnalisePedidos(); } catch (e) { registrarLogDebug('error', ['Resumo do dia: falha ao calcular os pedidos: ' + e.message]); }
        resumoCarregandoPedidos = false; redesenha();
    }
}
function ligarEventosResumoDia() {
    const raiz = $('resumoDiaConteudo'); if (!raiz) return;
    raiz.addEventListener('click', e => {
        const ped = e.target.closest('[data-pedidos-op]'); if (ped) { abrirPedidosDaOPSequencia(ped.dataset.pedidosOp, ped.dataset.ciclo); return; }   // matéria-prima não tem tela própria: mostra os pedidos da OP
        const b = e.target.closest('[data-aba]'); if (!b) return;
        irParaResumo(b.dataset.aba, { op: b.dataset.op, tipo: b.dataset.tipo, dia: b.dataset.dia, visao: b.dataset.visao, busca: b.dataset.busca, grupo: b.dataset.grupo, ij: b.dataset.ij, linha: b.dataset.linha });
    });
}
