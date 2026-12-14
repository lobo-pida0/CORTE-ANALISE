// =========================================================================
// 📌 COLUNAS FIXAS — nas tabelas largas (Sequência da costura) as primeiras colunas (marcar / OP) ficam coladas à esquerda
// quando se rola pro lado. O cabeçalho já era fixo em cima. Só liga em tela
// larga (>= 1100px); em tela estreita a tabela rola normal. As posições
// (left) são medidas pela largura real de cada coluna e refeitas sempre que
// a tabela é redesenhada.
// =========================================================================
const CONFIG_COLUNAS_FIXAS = [
    { tbody: 'seqCostListaOPs', fixas: 2 },     // marcar, OP
];
function ajustarColunasFixas() {
    const larga = window.innerWidth >= 1100;
    CONFIG_COLUNAS_FIXAS.forEach(cfg => {
        const tbody = $(cfg.tbody); if (!tbody) return;
        const tabela = tbody.closest('table'); if (!tabela) return;
        tabela.classList.toggle('tabela-fixa-colunas', larga);
        const ths = [...tabela.querySelectorAll('thead th')].slice(0, cfg.fixas);
        const limpar = el => { el.classList.remove('col-fixa', 'col-fixa-ultima'); el.style.removeProperty('--esq'); };
        if (!larga || tabela.offsetParent === null || ths.length < cfg.fixas) {   // tela estreita ou tabela escondida (largura 0): desliga
            tabela.querySelectorAll('.col-fixa').forEach(limpar); return;
        }
        const esq = []; let acc = 0;
        ths.forEach(th => { esq.push(acc); acc += th.getBoundingClientRect().width; });
        const marcar = (el, i) => { el.classList.add('col-fixa'); el.classList.toggle('col-fixa-ultima', i === cfg.fixas - 1); el.style.setProperty('--esq', esq[i] + 'px'); };
        ths.forEach(marcar);
        tbody.querySelectorAll('tr').forEach(tr => {
            if (tr.children.length < cfg.fixas || tr.querySelector('td[colspan]')) return;   // barra de lote / separador não entra
            for (let i = 0; i < cfg.fixas; i++) marcar(tr.children[i], i);
        });
    });
}
function iniciarColunasFixas() {
    let agendado = false;
    const agendar = () => { if (agendado) return; agendado = true; requestAnimationFrame(() => { agendado = false; try { ajustarColunasFixas(); } catch (e) { console.error('colunas fixas:', e); } }); };
    CONFIG_COLUNAS_FIXAS.forEach(cfg => { const tb = $(cfg.tbody); if (tb) new MutationObserver(agendar).observe(tb, { childList: true }); });
    window.addEventListener('resize', agendar);
    document.addEventListener('click', () => setTimeout(agendar, 30));   // trocar de aba/sub-aba mostra a tabela (antes escondida)
    agendar();
}

function toggleDensidadeTabelas() { document.body.classList.toggle('tabelas-densas'); try { localStorage.setItem('tabelasDensas', document.body.classList.contains('tabelas-densas') ? '1' : '0'); } catch (e) {} setTimeout(ajustarColunasFixas, 50); }
function toggleTema() { document.body.classList.toggle('dark-mode'); localStorage.setItem('temaEscuro', document.body.classList.contains('dark-mode')); try { renderizarEficienciaCostura(); } catch (e) {} }
function exportarBackup() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(localStorage)], { type: "application/json" })); a.download = `Backup_${new Date().getDate()}.json`; a.click(); }

// Imprime só UMA seção da tela, isolando ela do resto — genérico, dá pra
// usar em qualquer aba futura, só passando o id do elemento (não precisa
// de uma função nova nem de CSS novo pra cada caso).
// Qual seção clonar pra área de impressão — setado por imprimirSecao(id) e
// lido dentro do 'beforeprint' (depois de esconder as linhas não marcadas).
let idSecaoParaImprimir = null;
function imprimirSecao(idElemento) {
    idSecaoParaImprimir = idElemento;
    window.print();
}

window.addEventListener('beforeprint', () => {
    // Sequência da Produção: se alguma OP estiver marcada, só ela(s) saem na
    // impressão; se nenhuma estiver marcada, imprime a fila inteira (não faz sentido uma folha
    // em branco só porque ninguém marcou nada).
    const linhasSeq = $$('#secaoImprimirSeqCostura .tabela-dados tbody tr');
    const temSelecaoSeq = [...linhasSeq].some(tr => tr.querySelector('.check-imprimir-seq:checked'));
    linhasSeq.forEach(tr => {
        const checkbox = tr.querySelector('.check-imprimir-seq');
        if (checkbox) tr.classList.toggle('imprimir-esconder', temSelecaoSeq && !checkbox.checked);
    });

    // Clona a seção pedida (já com a filtragem de linhas acima aplicada,
    // já que isso roda primeiro nesse mesmo evento) pra dentro da área
    // dedicada de impressão — ver comentário longo no css/style.css sobre por
    // que isso é mais robusto que o esquema antigo de visibility+position.
    if (idSecaoParaImprimir) {
        const el = document.getElementById(idSecaoParaImprimir);
        const area = document.getElementById('areaImpressaoGenerica');
        if (el && area) {
            area.innerHTML = el.outerHTML;
            document.body.classList.add('modo-impressao-generica');
        }
    }
});

window.addEventListener('afterprint', () => {
    $$('.imprimir-esconder').forEach(el => el.classList.remove('imprimir-esconder'));
    // Cobre tanto imprimir de verdade quanto cancelar a caixa de diálogo —
    // os dois disparam esse evento.
    const area = document.getElementById('areaImpressaoGenerica');
    if (area) area.innerHTML = '';
    document.body.classList.remove('modo-impressao-generica');
    idSecaoParaImprimir = null;
});

function importarBackup(e) {
    if (!exigirAdmin('restaurar um backup')) { if (e && e.target) e.target.value = ''; return; }
    const input = e.target; if (!input.files[0] || !confirm("Substituir dados pelo backup?")) { if (input) input.value = ''; return; }
    const r = new FileReader();
    r.onload = function (ev) {
        try {
            const d = JSON.parse(ev.target.result);

            // Guarda uma cópia do que já está salvo, pra poder devolver se a
            // restauração falhar no meio do caminho — evita perder os dados
            // atuais numa tentativa de backup que dá erro (por falta de
            // espaço, por exemplo), que era exatamente o risco antes daqui.
            const copiaAtual = {};
            for (let k in localStorage) { if (localStorage.hasOwnProperty(k)) copiaAtual[k] = localStorage.getItem(k); }

            try {
                localStorage.clear();
                for (let k in d) localStorage.setItem(k, d[k]);
            } catch (errEscrita) {
                localStorage.clear();
                for (let k in copiaAtual) localStorage.setItem(k, copiaAtual[k]);
                throw errEscrita;
            }

            alert("Restaurado.");
            location.reload();
        } catch (err) {
            console.error('Erro ao importar backup:', err);
            const ehQuota = err.name === 'QuotaExceededError' || /quota/i.test(err.message);
            if (ehQuota) {
                alert("❌ Não deu pra restaurar o backup: o navegador desse aparelho não reserva espaço suficiente pra guardar todos esses dados (é comum em celular — o limite de armazenamento local costuma ser bem menor que no computador).\n\nOs dados que já estavam salvos aqui foram mantidos, nada foi perdido.\n\nDetalhe técnico: " + err.message);
            } else {
                alert("❌ Erro ao importar backup: o arquivo não é um backup válido (JSON corrompido ou de outro sistema).\n\nDetalhe técnico: " + err.message);
            }
        }
    };
    r.readAsText(input.files[0]);
    if (input) input.value = '';
}

const ABAS_DENTRO_DO_MENU_MAIS = ['aba-fila', 'aba-pedidos', 'aba-filacorte', 'aba-sequenciamento', 'aba-necessidade', 'aba-plano-costura', 'aba-producao-grupo'];
function abrirAba(ev, id) {
    if (!abaLiberadaAgora(id)) { if (!sessaoAdminAtual) return; id = abaInicialDoPapel(); ev = null; }
    $$('.aba-conteudo').forEach(a => a.classList.remove('ativa'));
    $$('.tab-btn').forEach(b => b.classList.remove('ativo'));
    $(id).classList.add('ativa');
    if (ev) ev.currentTarget.classList.add('ativo');
    else $('abrirAba-' + id)?.classList.add('ativo');
    // A aba pode estar escondida dentro do menu "MAIS" — nesse caso, quem
    // fica destacado na barra é o próprio botão "MAIS", senão não sobra
    // nenhuma indicação visual de qual aba está aberta.
    if (ABAS_DENTRO_DO_MENU_MAIS.includes(id) && $('btnMenuMaisAbas')) $('btnMenuMaisAbas').classList.add('ativo');
    $$('.dropdown-menu.aberto').forEach(m => m.classList.remove('aberto'));
}
// Abre/fecha um dropdown de filtro (multi-select), calculando a posição na
// tela na hora de abrir — usado por TODOS os filtros desse tipo no sistema
// (Etapa, Local, Data de Corte, Mês Destino, Local/Tipo de Produção, Setor e
// Mês de Prioridades). Precisa disso porque o dropdown é position:fixed (ver
// comentário no CSS — o container pai corta ele se for position:absolute).
function abrirFecharMultiSelect(idGatilho, idLista, event) {
    if (event) event.stopPropagation(); // abrir o filtro nunca deve contar como "clique fora" pro handler global
    const lista = $(idLista);
    if (!lista) return;
    // Move o dropdown pra ser filho direto do <body>, na primeira vez que
    // abre — assim ele escapa de qualquer propriedade CSS de um ancestral
    // que atrapalhe position:fixed (overflow:hidden, transform, filter,
    // backdrop-filter...). Só move uma vez (marca com data-attribute),
    // continua funcionando pelo mesmo id depois disso.
    if (!lista.dataset.movidoParaBody) {
        document.body.appendChild(lista);
        lista.dataset.movidoParaBody = '1';
    }
    const jaAberta = lista.style.display === 'block';
    $$('.multi-select-options').forEach(o => { o.style.display = 'none'; });
    if (jaAberta) return;
    const gatilho = $(idGatilho);
    if (gatilho) {
        const rect = gatilho.getBoundingClientRect();
        lista.style.left = Math.round(rect.left) + 'px';
        lista.style.top = Math.round(rect.bottom + 5) + 'px';
        lista.style.minWidth = Math.round(rect.width) + 'px';
    }
    lista.style.display = 'block';
}

function zerarTudo() { if (!exigirAdmin('limpar os dados')) return; if (confirm("⚠️ Isso vai apagar TODOS os dados salvos neste navegador (OPs, histórico, filtros) e não pode ser desfeito.\n\nTem certeza que deseja continuar?")) { localStorage.clear(); location.reload(); } }

