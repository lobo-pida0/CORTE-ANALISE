// =========================================================
// 🔌 WIRING DE EVENTOS (substitui os antigos onclick/onchange inline do HTML)
// =========================================================
// Conecta um evento com segurança — se o elemento não existir por qualquer
// motivo (ex: navegador que renderiza algo de forma diferente), avisa no
// console de depuração em vez de travar a conexão de TODOS os botões que
// viriam depois dele no código.
function wireEvento(id, evento, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener(evento, handler);
    else console.warn(`Wiring: elemento #${id} não encontrado — esse botão/campo não vai funcionar.`);
}

function inicializarEventosUI() {
        wireEvento('toggleSidebarPrioridades-2', 'click', () => { abrirAba(null, 'aba-prioridades'); });
        wireEvento('abrirPrioridadeClientes', 'click', () => { abrirModalPrioridadeClientes(); });
        wireEvento('inputGrades', 'change', () => { processarGrades(); });
        wireEvento('inputPedidos', 'change', () => { processarPedidos(); });
        wireEvento('inputDestino', 'change', () => { processarDestino(); });
        wireEvento('abrirSequenciamentoFifo', 'click', () => { abrirModalSequenciamentoFifo(); });
        wireEvento('abrirAgrupamentoReferencia', 'click', () => { abrirAgrupamentoReferencia(); });
        wireEvento('abrirModalPrioridadeManual', 'click', () => { abrirModalPrioridadeManual(); });
        wireEvento('abrirConsoleDebug', 'click', () => { toggleConsoleDebug(); $$('.dropdown-menu.aberto').forEach(m => m.classList.remove('aberto')); });
        wireEvento('btnFecharConsoleDebug', 'click', () => { toggleConsoleDebug(false); });
        wireEvento('btnCopiarConsoleDebug', 'click', () => { copiarLogsConsoleDebug(); });
        wireEvento('btnLimparConsoleDebug', 'click', () => { limparLogsConsoleDebug(); });
        wireEvento('btnEspacoConsoleDebug', 'click', () => { relatarEspacoNavegador(); });
        wireEvento('ordenarPedidosPendentes-chegada', 'click', () => { ordenarPedidosPendentesPorData(); });
        wireEvento('btnPesquisarPedido', 'click', () => { pesquisarPedido(); });
        wireEvento('inputPesquisaPedido', 'keyup', (e) => { if (e.key === 'Enter') pesquisarPedido(); });
        wireEvento('fracSlider', 'input', () => { atualizarFracao(); });
        wireEvento('fecharModais', 'click', () => { fecharModais(); });
        wireEvento('confirmarFracionamento', 'click', () => { confirmarFracionamento(); });
        wireEvento('omniSearchOverlay', 'click', function(event){ if(event.target === this) fecharModais(); });
        wireEvento('omniInput', 'keyup', () => { pesquisaOmni(); });
        wireEvento('modalDetalheSetorKPI', 'click', function(event){ if(event.target === this) this.style.display='none'; });
        wireEvento('modalOficinasKPI', 'click', function(event){ if(event.target === this) this.style.display='none'; });
        wireEvento('modalGargalo', 'click', function(event){ if(event.target === this) this.style.display='none'; });
        wireEvento('ctxAcao-copiar', 'click', () => { ctxAcao('copiar'); });
        wireEvento('ctxAcao-prioridade', 'click', () => { ctxAcao('prioridade'); });
        wireEvento('ctxAcao-fracionar', 'click', () => { ctxAcao('fracionar'); });
        wireEvento('ctxAcao-avancar', 'click', () => { ctxAcao('avancar'); });
        wireEvento('btnMenuAnalise', 'click', () => { toggleDropdown('menuAnalise'); });
        wireEvento('btnMenuImportar', 'click', () => { toggleDropdown('menuImportar'); });
        wireEvento('btnMenuSistema', 'click', () => { toggleDropdown('menuSistema'); });
        wireEvento('btnMenuMaisAbas', 'click', () => { toggleDropdownFixo('btnMenuMaisAbas', 'menuMaisAbas'); });
        wireEvento('btnMenuMaisOpcoes', 'click', () => { toggleDropdown('menuMaisOpcoes'); });
        wireEvento('analisarGargalo', 'click', () => { analisarGargalo(); });
        wireEvento('verificarEspacoNuvemBtn', 'click', () => { verificarEspacoNuvem(true); });
        wireEvento('ativarModoTV', 'click', () => { ativarModoTV(false); });
        wireEvento('btnSairTV', 'click', () => { desativarModoTV(); });
        wireEvento('btnTelaCheiaTV', 'click', () => { alternarTelaCheiaTV(); });
        wireEvento('telaLoginForm', 'submit', (e) => { e.preventDefault(); enviarTelaLogin(); });
        wireEvento('toggleTema', 'click', () => { toggleTema(); });
        wireEvento('toggleDensidade', 'click', () => { toggleDensidadeTabelas(); });
        wireEvento('abrirBuscaGlobal', 'click', () => { abrirBuscaGlobal(); });
        wireEvento('abrirGuiaSistema', 'click', () => { abrirGuiaSistema(); });
        wireEvento('btnLoginAdmin', 'click', () => { abrirModalLoginAdmin(); });
        wireEvento('publicarSupabase', 'click', () => { publicarTudoNoSupabase(); });
        wireEvento('baixarBackupNuvem', 'click', () => { baixarBackupNuvem(); });
        wireEvento('abrirBackupsNuvem', 'click', () => { abrirBackupsNuvem(); });
        wireEvento('restaurarBackupNuvem', 'change', (e) => { restaurarBackupNuvem(e); });
        wireEvento('processarExcel', 'click', () => { processarExcel(); });
        wireEvento('zerarTudo', 'click', () => { zerarTudo(); });
        wireEvento('exportarBackup', 'click', () => { exportarBackup(); });
        wireEvento('importarBackup', 'change', (event) => { importarBackup(event); });
        wireEvento('abrirAba-aba-fila', 'click', (event) => { abrirAba(event, 'aba-fila'); });
        wireEvento('cardResumoPedidos', 'click', () => { abrirAba(null, 'aba-pedidos'); });
        wireEvento('cardResumoFilaCorte', 'click', () => { abrirAba(null, 'aba-filacorte'); });
        wireEvento('cardResumoGargalo', 'click', () => { analisarGargalo(); });
        wireEvento('abrirAba-aba-pedidos', 'click', (event) => { abrirAba(event, 'aba-pedidos'); });
        wireEvento('abrirAba-aba-filacorte', 'click', (event) => { abrirAba(event, 'aba-filacorte'); });
        wireEvento('abrirAba-aba-sequenciamento', 'click', (event) => { abrirAba(event, 'aba-sequenciamento'); });
        wireEvento('btnSequenciamentoPedido', 'click', () => { pesquisarSequenciamentoPedido(); });
        wireEvento('inputSequenciamentoPedido', 'keyup', (e) => { if (e.key === 'Enter') pesquisarSequenciamentoPedido(); });
        wireEvento('btnSequenciamentoOP', 'click', () => { pesquisarSequenciamentoOP(); });
        wireEvento('inputSequenciamentoOP', 'keyup', (e) => { if (e.key === 'Enter') pesquisarSequenciamentoOP(); });
        wireEvento('inputFilaCorte', 'change', () => { processarFilaCorte(); });
        wireEvento('baixarImagemFilaCorte', 'click', () => { baixarImagemFilaCorte(); });
        wireEvento('inputMediaCorteManual', 'change', (e) => {
            if (!exigirAdmin('definir a média de corte')) { e.target.value = obterMediaCorteManual() || ''; return; }
            const v = parseFloat(e.target.value);
            if (v > 0) localStorage.setItem('mediaCorteManual', v);
            else localStorage.removeItem('mediaCorteManual');
            renderizarFilaCorte();
            renderizarTudoImediato();
        });
        wireEvento('filtroSetorOPsFilaCorte', 'change', () => { renderizarListaOPsFilaCorte(); });
        wireEvento('buscaOPsFilaCorte', 'input', () => { renderizarListaOPsFilaCorte(); });
        wireEvento('listaFiltroLocalProd', 'change', (e) => {
            if (!e.target.classList.contains('chk-local-prod')) return;
            locaisProducaoExcluidos = Array.from($$('.chk-local-prod')).filter(c => !c.checked).map(c => c.value);
            salvarFiltrosFilaCorte();
            renderizarFilaCorte();
        });
        wireEvento('listaFiltroTipoProd', 'change', (e) => {
            if (!e.target.classList.contains('chk-tipo-prod')) return;
            tiposProdutoExcluidos = Array.from($$('.chk-tipo-prod')).filter(c => !c.checked).map(c => c.value);
            salvarFiltrosFilaCorte();
            renderizarFilaCorte();
        });
        wireEvento('toggleMultiSelectLocalProd', 'click', (event) => { abrirFecharMultiSelect('toggleMultiSelectLocalProd', 'listaFiltroLocalProd', event); });
        wireEvento('listaFiltroLocalProd', 'click', (event) => { event.stopPropagation(); });
        wireEvento('toggleMultiSelectTipoProd', 'click', (event) => { abrirFecharMultiSelect('toggleMultiSelectTipoProd', 'listaFiltroTipoProd', event); });
        wireEvento('listaFiltroTipoProd', 'click', (event) => { event.stopPropagation(); });
        wireEvento('marcarTodosLocalProd', 'click', () => { locaisProducaoExcluidos = []; salvarFiltrosFilaCorte(); renderizarFilaCorte(); });
        wireEvento('marcarTodosTipoProd', 'click', () => { tiposProdutoExcluidos = []; salvarFiltrosFilaCorte(); renderizarFilaCorte(); });
        wireEvento('abrirAba-aba-necessidade', 'click', (event) => { abrirAba(event, 'aba-necessidade'); renderizarNecessidadePorReferencia(); });
        wireEvento('abrirAba-aba-resumo', 'click', (event) => { abrirAba(event, 'aba-resumo'); abrirResumoDia(); });
        ligarEventosResumoDia();
        wireEvento('abrirAba-aba-prioridades', 'click', (event) => { abrirAba(event, 'aba-prioridades'); reconstruirFiltrosPrioridades(); renderizarAbaPrioridades(); });
        wireEvento('abrirAba-aba-analise-pedidos', 'click', (event) => { abrirAba(event, 'aba-analise-pedidos'); abrirAbaAnalisePedidos(); });
        wireEvento('abrirAba-aba-reposicao', 'click', (event) => { abrirAba(event, 'aba-reposicao'); renderizarReposicao(); carregarBaseReposicao().then(() => renderizarReposicao()); });
        wireEvento('inputSaldoReposicao', 'change', importarSaldoReposicao);
        executarSeguro('ligar eventos da análise de pedidos', ligarEventosAnalisePedidos);
        wireEvento('abrirAba-aba-kpi', 'click', (event) => { abrirAba(event, 'aba-kpi'); renderizarGraficoKPI(); carregarEfCosturaDaNuvem(); carregarEfAcabDaNuvem(); });
        wireEvento('abrirAba-aba-seq-costura', 'click', (event) => { abrirAba(event, 'aba-seq-costura'); renderizarSequenciamentoCostura(); carregarEfCosturaDaNuvem().then(() => atualizarEficienciaSeqCostura()); carregarCalendarioProducaoDaNuvem(); renderizarOpsRemovidasSeqCostura(); renderizarOpsOcultasSeqCostura(); carregarOpsRemovidasSeqCosturaDaNuvem(); carregarOrdemManualEnfestoDaNuvem(); if (typeof carregarAtrasoPorOPDaNuvem === 'function') carregarAtrasoPorOPDaNuvem(); if (typeof carregarPlanosCosturaDaNuvem === 'function') carregarPlanosCosturaDaNuvem().then(() => renderizarSequenciamentoCostura()); });
        wireEvento('abrirAba-aba-preparacao', 'click', (event) => { abrirAba(event, 'aba-preparacao'); renderizarPreparacao(); carregarUrgentesPreparacaoDaNuvem(); });
        wireEvento('inputPorOPPreparacao', 'change', () => { processarPorOPPreparacao(); });
        wireEvento('inputTemposPreparacao', 'change', () => { importarTemposPreparacao(); });
        wireEvento('prepBusca', 'input', () => { renderizarBuscaPreparacao(); });
        carregarTemposPreparacao();
        wireEvento('abrirAba-aba-producao-grupo', 'click', (event) => { abrirAba(event, 'aba-producao-grupo'); renderizarProducaoGrupo(); carregarEfCosturaDaNuvem().then(() => renderizarProducaoGrupo()); });
        wireEvento('abrirAba-aba-plano-costura', 'click', (event) => { abrirAba(event, 'aba-plano-costura'); renderizarPlanoCostura(); atualizarPlanoDaNuvem(); });
        wireEvento('planoCosturaData', 'change', () => { renderizarPlanoCostura(); });
        wireEvento('planoAcabData', 'change', () => { renderizarPlanoCostura(); });
        wireEvento('planoEnfData', 'change', () => { renderizarPlanoCostura(); });
        // limpeza única dos dados da antiga aba URGÊNCIAS (a aba foi esvaziada)
        try { ['implantacaoBase', 'implantacaoOPs', 'urgenciasAtualizadoEm', 'urgenciasMetaNuvem', 'urgenciasPendentePublicar', 'capTemposManuais', 'capParametros', 'temposPorReferenciaOperacao'].forEach(k => localStorage.removeItem(k)); } catch (e) { /* ignora */ }
        wireEvento('abrirAba-aba-urgencias', 'click', (event) => { abrirAba(event, 'aba-urgencias'); renderizarMetaCorte(); renderizarElaboracaoCostura(); });
        wireEvento('inputPorOPElaboracao', 'change', () => { processarPorOPElaboracao(); });
        wireEvento('inputPorOPCostura', 'change', () => { processarPorOPCostura(); });
        wireEvento('seqCostGrupo', 'change', () => { renderizarSequenciamentoCostura(); });
        wireEvento('seqCostBusca', 'input', () => { renderizarBuscaSequenciaCostura(); });
        wireEvento('btnGerenciarFeriados', 'click', () => { renderizarModalFeriados(); $('modalFeriados').style.display = 'flex'; });
        wireEvento('btnGerenciarDiasExtras', 'click', () => { renderizarModalDiasExtras(); $('modalDiasExtras').style.display = 'flex'; });
        wireEvento('checkTudoSeqCostura', 'change', (e) => { $$('#seqCostListaOPs tr:not(.seq-vem-ai) .check-imprimir-seq').forEach(cb => cb.checked = e.target.checked); atualizarBarraCapacidadeSeq(); });   // as do VEM AÍ marca uma a uma
        wireEvento('btnPlanoSeqCostura', 'click', () => { adicionarMarcadasAoPlanoCostura(); });
        wireEvento('seqCostListaOPs', 'change', (e) => { if (e.target.classList.contains('check-imprimir-seq')) atualizarBarraCapacidadeSeq(); });   // barra de capacidade
        wireEvento('seqCostDiaPlano', 'change', () => { atualizarBarraCapacidadeSeq(); });
        wireEvento('preparacaoConteudo', 'change', (e) => { if (e.target.classList.contains('check-prep')) atualizarBarraCapacidadePrep(); });   // barra de capacidade da Preparação
        wireEvento('seqCostListaOPs', 'click', (e) => {   // ⚠ da OP que estava em plano anterior → quando entrou no plano
            const b = e.target.closest('.alerta-plano-seq'); if (!b) return;
            const [op, ciclo] = b.dataset.planoOp.split('|'); abrirPlanosAnterioresDaOP(op, ciclo);
        });
        wireEvento('seqCostListaOPs', 'dblclick', (e) => {   // duplo clique na OP → pedidos que ela atende
            if (e.target.closest('button, input, a')) return;
            const tr = e.target.closest('tr[data-seq-chave]'); if (!tr) return;
            const [op, ciclo] = tr.dataset.seqChave.split('|'); abrirPedidosDaOPSequencia(op, ciclo);
        });
        wireEvento('btnImprimirSeqCostura', 'click', () => { imprimirSecao('secaoImprimirSeqCostura'); });
        wireEvento('btnOrdemAutomaticaEnfesto', 'click', () => { resetarOrdemAutomaticaEnfesto(); });
        if (ajustesAbertos('seqCostAjustes')) alternarAjustes('seqCostAjustes', $('btnAjustarSeqCost'));
        wireEvento('seqCostPessoas', 'input', () => { renderizarSequenciamentoCostura(); });
        wireEvento('seqCostHoras', 'input', () => { renderizarSequenciamentoCostura(); });
        wireEvento('seqCostEficiencia', 'input', () => { renderizarSequenciamentoCostura(); });
        wireEvento('seletorSetorKPI', 'change', () => { renderizarGraficoKPI(); });
        wireEvento('seletorMesKPI', 'change', () => { renderizarGraficoKPI(); });
        wireEvento('seletorParAcertividadeKPI', 'change', () => { renderizarGraficoAcertividadeKPI(); });
        wireEvento('inputMovimentacaoKPI', 'change', () => { processarMovimentacaoSetor(); });
        wireEvento('inputExternoAlmoxKPI', 'change', () => { processarExternoAlmox(); });
        wireEvento('inputEfCostura', 'change', () => { processarEficienciaCostura(); });
        wireEvento('seletorMesEfCostura', 'change', () => { renderizarEficienciaCostura(); });
        wireEvento('btnBaixarMesEfCostura', 'click', () => { baixarMesEfCosturaExcel(); });
        wireEvento('btnLimparMesEfCostura', 'click', () => { limparMesEfCostura(); });
        wireEvento('efCosturaMinPessoa', 'input', () => { renderizarEficienciaCostura(); });
        popularSeletorMesEfCostura(); renderizarEficienciaCostura();
        wireEvento('inputEfAcab', 'change', () => { processarEficienciaAcabamento(); });
        wireEvento('seletorMesEfAcab', 'change', () => { renderizarEficienciaAcabamento(); });
        wireEvento('btnBaixarMesEfAcab', 'click', () => { baixarMesEfAcabExcel(); });
        wireEvento('btnLimparMesEfAcab', 'click', () => { limparMesEfAcab(); });
        wireEvento('efAcabMinPessoa', 'input', () => { renderizarEficienciaAcabamento(); });
        popularSeletorMesEfAcab(); renderizarEficienciaAcabamento();
        wireEvento('btnLimparMovimentacoesKPI', 'click', () => { limparMovimentacoesKPI(); });
        wireEvento('btnBaixarMesKPI', 'click', () => { baixarMesKPIExcel(); });
        ['id', 'numeroPrioridade', 'desc', 'etapa', 'qtd', 'diasLocal', 'mesDestino'].forEach(campo => {
            wireEvento(`thOrdenarPrioridades-${campo}`, 'click', () => { ordenarPrioridadesPor(campo); });
        });
        wireEvento('btnAtualizarNecessidade', 'click', () => { renderizarNecessidadePorReferencia(); });
        wireEvento('btnModoNecessidade', 'click', () => { alternarModoLevantamentoNecessidade(); });
        wireEvento('buscaNecessidade', 'input', () => { renderizarNecessidadePorReferencia(); });
        wireEvento('toggleMultiSelectSetorPrioridades', 'click', (event) => { abrirFecharMultiSelect('toggleMultiSelectSetorPrioridades', 'listaFiltroSetorPrioridades', event); });
        wireEvento('listaFiltroSetorPrioridades', 'click', (event) => { event.stopPropagation(); });
        wireEvento('listaFiltroSetorPrioridades', 'change', (e) => {
            if (e.target.id === 'chkTodosSetoresPrioridades') {
                if (e.target.checked) setoresPrioridadesExcluidos.clear();
                else $$('.chk-setor-prioridades').forEach(c => setoresPrioridadesExcluidos.add(c.value));
            } else if (e.target.classList.contains('chk-setor-prioridades')) {
                if (e.target.checked) setoresPrioridadesExcluidos.delete(e.target.value);
                else setoresPrioridadesExcluidos.add(e.target.value);
            } else return;
            renderizarFiltroSetorPrioridades();
            renderizarAbaPrioridades();
        });
        wireEvento('toggleMultiSelectMesPrioridades', 'click', (event) => { abrirFecharMultiSelect('toggleMultiSelectMesPrioridades', 'listaFiltroMesPrioridades', event); });
        wireEvento('listaFiltroMesPrioridades', 'click', (event) => { event.stopPropagation(); });
        wireEvento('listaFiltroMesPrioridades', 'change', (e) => {
            if (e.target.id === 'chkTodosMesesPrioridades') {
                if (e.target.checked) mesesPrioridadesExcluidos.clear();
                else $$('.chk-mes-prioridades').forEach(c => mesesPrioridadesExcluidos.add(c.value));
            } else if (e.target.classList.contains('chk-mes-prioridades')) {
                if (e.target.checked) mesesPrioridadesExcluidos.delete(e.target.value);
                else mesesPrioridadesExcluidos.add(e.target.value);
            } else return;
            renderizarFiltroMesPrioridades();
            renderizarAbaPrioridades();
        });
        wireEvento('ordenarFilaGeral-ciclo', 'click', () => { ordenarFilaGeral('ciclo'); });
        wireEvento('ordenarFilaGeral-id', 'click', () => { ordenarFilaGeral('id'); });
        wireEvento('ordenarFilaGeral-localDestino', 'click', () => { ordenarFilaGeral('localDestino'); });
        wireEvento('ordenarFilaGeral-localExcel', 'click', () => { ordenarFilaGeral('localExcel'); });
        wireEvento('ordenarFilaGeral-temDublado', 'click', () => { ordenarFilaGeral('temDublado'); });
        wireEvento('ordenarFilaGeral-tempoCorte', 'click', () => { ordenarFilaGeral('tempoCorte'); });
        wireEvento('ordenarFilaGeral-dMeta', 'click', () => { ordenarFilaGeral('dMeta'); });
        wireEvento('ordenarFilaGeral-sTxt', 'click', () => { ordenarFilaGeral('sTxt'); });
}

window.onload = function () {
    // 0. Liga todos os botões/campos aos seus handlers (antes feito via onclick/onchange inline no HTML)
    inicializarEventosUI();

    if (localStorage.getItem('temaEscuro') === 'true') document.body.classList.add('dark-mode');
    try { if (localStorage.getItem('tabelasDensas') === '1') document.body.classList.add('tabelas-densas'); } catch (e) {}
    iniciarColunasFixas();

    // Restringe as abas já de cara (trata como visitante até confirmar login,
    // que é assíncrono) — evita mostrar todas as abas por um instante antes
    // de esconder de novo.
    aplicarRestricaoDeAbaVisitante();

    migrarPrioridadesParaChaveComposta();   // 1ª vez depois da mudança: converte prioridade/mês/estrela salvos só por número pro formato ciclo-OP

    // 1. Inicia o sistema normalmente
    reconstruirFiltrosPrioridades();

    carregarFiltrosFilaCorte();
    verificarBibliotecas();
    setTimeout(renderizarTudoImediato, 200);
    renderizarPedidosPendentes();
    renderizarFilaCorte();
    atualizarIndicadoresDeAtualizacao();
    // Confere se já tem sessão de admin salva (o Supabase lembra sozinho
    // entre visitas); se não tiver, carrega as OPs direto da nuvem pra quem
    // só visualiza — em vez de depender do que esse navegador já tinha salvo
    verificarSessaoSupabase().then(() => {
        if (!supabaseClient) { mostrarErroTelaLogin('Não foi possível conectar à nuvem (biblioteca não carregou). Confira a internet e recarregue a página (F5).'); return; }
        if (!sessaoAdminAtual) { aplicarTelaDeLogin(); }   // sem login: só a tela de login, nada é carregado da nuvem
        else if (precisaDadosGeraisNuvem()) carregarTudoDaNuvemParaVisitante();
        // Visitante atualiza sozinho a cada 3 minutos — sem precisar recarregar
        // a página na mão pra ver publicação nova. Admin não precisa disso (usa
        // o dado local, ao vivo).
        setInterval(() => { if (precisaDadosGeraisNuvem()) carregarTudoDaNuvemParaVisitante(); }, 3 * 60 * 1000);
        // aba PREPARAÇÃO aberta na tela: busca sozinha a lista, os urgentes e as observações que outra pessoa mandou
        setInterval(() => { const a = $('aba-preparacao'); if (sessaoAdminAtual && !document.hidden && a && a.classList.contains('ativa')) carregarUrgentesPreparacaoDaNuvem(); }, 3 * 60 * 1000);
        // aba RESUMO aberta na tela: atualiza os quadros com o que chegou
        setInterval(() => { const a = $('aba-resumo'); if (sessaoAdminAtual && !document.hidden && a && a.classList.contains('ativa')) abrirResumoDia(); }, 3 * 60 * 1000);
        // aba PLANO aberta na tela: busca sozinha o plano e os relatórios que outra pessoa mandou
        setInterval(() => { const a = $('aba-plano-costura'); if (sessaoAdminAtual && !document.hidden && a && a.classList.contains('ativa')) atualizarPlanoDaNuvem(); }, 3 * 60 * 1000);
        // Remoções do Seq. Costura são diferentes — precisam ficar iguais em
        // QUALQUER computador, admin incluído, já que o objetivo é o admin
        // conseguir ver o que outra pessoa removeu de outro lugar.
        if (sessaoAdminAtual) carregarOpsRemovidasSeqCosturaDaNuvem();
        setInterval(() => { if (sessaoAdminAtual) carregarOpsRemovidasSeqCosturaDaNuvem(); }, 3 * 60 * 1000);
        // Mesma lógica pra ordem manual do Enfesto — todo mundo carrega.
        if (sessaoAdminAtual) carregarOrdemManualEnfestoDaNuvem();
        setInterval(() => { if (sessaoAdminAtual) carregarOrdemManualEnfestoDaNuvem(); }, 3 * 60 * 1000);
    });
    atualizarBadgeConsoleDebug();
};
// =========================================================
// 🛡️ SISTEMA DE BACKUP AUTOMÁTICO (TODA SEXTA-FEIRA)
// =========================================================
function verificarBackupSexta() {
    const hoje = new Date();

    // getDay() retorna o dia da semana (0 = Domingo, 5 = Sexta-feira)
    if (hoje.getDay() === 5) {
        // Pega a data de hoje no formato YYYY-MM-DD (Ex: 2026-06-05)
        const dataHoje = hoje.toISOString().split('T')[0];
        const ultimoBackup = localStorage.getItem('ultimoBackupFeito');

        // Se a data do último backup for diferente de hoje, ele faz o download
        if (ultimoBackup !== dataHoje) {
            executarDownloadBackup(dataHoje);
            // Além do backup local de sempre, baixa também o da nuvem — só
            // dá pra fazer isso se a pessoa estiver logada como admin nesse
            // momento (senão não tem como ler os dados publicados)
            if (sessaoAdminAtual) baixarBackupNuvem();
        }
    }
}

function executarDownloadBackup(dataHoje) {
    // 1. Pega os dados vitais do seu sistema no localStorage
    const dadosBackup = {
        bancoOPs: lerJSONLocal('bancoOPs', [])
    };

    // 2. Transforma tudo num arquivo JSON legível
    const conteudoJSON = JSON.stringify(dadosBackup, null, 2);
    const blob = new Blob([conteudoJSON], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    // 3. Cria um botão invisível de download e "clica" nele automaticamente
    const linkDownload = document.createElement('a');
    linkDownload.href = url;
    linkDownload.download = `Backup_Sistema_Corte_${dataHoje}.json`; // Nome do arquivo
    document.body.appendChild(linkDownload);
    linkDownload.click();

    // 4. Limpa o botão invisível e salva que o backup de hoje já foi feito
    document.body.removeChild(linkDownload);
    URL.revokeObjectURL(url);

    localStorage.setItem('ultimoBackupFeito', dataHoje);
    console.log("✅ Backup automático de sexta-feira realizado com sucesso!");
}

// Dispara o verificador invisível assim que o sistema terminar de carregar a tela
// Download automático de sexta DESLIGADO: agora o backup é feito sozinho na nuvem (js/nuvem/backup-automatico.js). Os botões BAIXAR BACKUP / BAIXAR BACKUP DA NUVEM continuam no menu Sistema, pra baixar na mão quando quiser.
// setTimeout(verificarBackupSexta, 3000);
// =========================================================

// ==========================================
// 💾 BOTÃO FÍSICO PARA SALVAR MÊS ATIVO
// ==========================================
// As funções que desenham gráficos são as que mais estouram quando a
// biblioteca não carrega — envolvendo elas aqui, um erro delas aparece com a
// mensagem real no console de depuração em vez do genérico "Script error.",
// e o resto da tela continua funcionando.
['atualizarGrafico', 'atualizarGraficoOTD', 'mostrarTooltipOP'].forEach(nome => {
    const original = window[nome];
    if (typeof original === 'function') {
        window[nome] = function (...args) { return executarSeguro(nome, () => original.apply(this, args)); };
    }
});
