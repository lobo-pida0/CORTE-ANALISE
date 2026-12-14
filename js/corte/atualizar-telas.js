// =========================================================================
// 🔄 ATUALIZAR TELAS — recalcula a urgência de cada OP (FIFO / prazo / atraso /
// vínculo com pedido pendente) e redesenha as telas que dependem disso: Fila
// Geral, Prioridades, contador de prioridades e o painel de resumo.
// (Antes morava junto com a aba PROGRAMAÇÃO — Programar Lote e Máquinas de
// Enfesto —, que foi removida do sistema em 12/2026 por não ser mais usada.)
// =========================================================================
function renderizarTudoImediato() {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const fDados = [];

    // Agrupa os pedidos pendentes por referência, pra achar rápido se alguma OP
    // está ligada a uma necessidade real de cliente ainda em aberto.
    const pendentesPorReferencia = obterPendentesPorReferencia();
    // Pedido mais urgente de cada referência — calculado 1 vez por referência
    const pedidoMaisUrgentePorRef = new Map();
    const pedidoMaisUrgente = ref => {
        if (!pedidoMaisUrgentePorRef.has(ref)) pedidoMaisUrgentePorRef.set(ref, [...pendentesPorReferencia.get(ref)].sort(compararUrgenciaPedidos)[0]);
        return pedidoMaisUrgentePorRef.get(ref);
    };

    const filtrados = [...bancoDadosOPs].sort((a, b) => (b.prioridade === true) - (a.prioridade === true));

    nomesEtapas.forEach((nome, idx) => {
        const opsE = filtrados.filter(o => o.etapa === idx);
        opsE.forEach(op => {
            let dM = null, mTxt = `${idx >= 7 ? "FIM" : (idx === 4 && !op.temDublado ? nomesEtapas[6] : nomesEtapas[idx + 1]).substring(0, 8)} (FIFO)`, sC = "pill-fifo", sT = "FIFO", p = 2;
            if (op.dataCorte) { dM = new Date(op.dataCorte); let passos = 0; for (let i = idx + 1; i <= 7; i++) { if (!etapaEhAplicavel(i, op)) continue; passos++; } dM.setDate(dM.getDate() - (passos * DIAS_POR_ETAPA_PADRAO)); mTxt = mTxt.split(' ')[0] + ` (${dM.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})`; if (dM < hoje) { p = 1; sT = "ATRASO"; sC = "pill-atraso"; } else { p = 3; sT = "PRAZO"; sC = "pill-ok"; } }

            // Se essa OP é da mesma referência de um pedido ainda sem produção suficiente,
            // a urgência do pedido MANDA — substitui a estimativa interna (ATRASO/PRAZO),
            // porque reflete uma necessidade real de cliente, não uma projeção.
            const pendentesRef = op.referencia ? pendentesPorReferencia.get(op.referencia) : null;
            if (pendentesRef && pendentesRef.length) {
                const pedidoVinculado = pedidoMaisUrgente(op.referencia);
                const especial = pedidoVinculado.prior !== 99;
                const dataChegada = pedidoVinculado.chegada ? new Date(pedidoVinculado.chegada) : null;
                const vencido = dataChegada && dataChegada < hoje;
                if (especial) { p = 0; sT = "PEDIDO URG."; sC = "pill-pedido"; }
                else if (vencido) { p = 1; sT = "PEDIDO ATRASADO"; sC = "pill-atraso"; }
                else { p = 1.5; sT = "PEDIDO"; sC = "pill-pedido"; }
                if (dataChegada) mTxt = dataChegada.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + " (cliente)";
            }

            fDados.push({ op, metaTxt: mTxt, sTxt: sT, sCls: sC, peso: p, dMeta: dM });
        });
    });

    filaGeralDadosGlobais = fDados; renderizarTabelaFilaGeral();
    if ($('contTotal')) $('contTotal').innerText = filtrados.length + " OPs";

    renderizarSidebarPrioridades();
    renderizarAbaPrioridades();
    renderizarResumoGeral(pendentesPorReferencia);
}
const renderizarTudo = debounce(renderizarTudoImediato, 250);
