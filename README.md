# Corte Pro — Sistema Integrado

Sistema web (HTML + JavaScript puro, sem build) para acompanhar as OPs do **corte**, da **costura** e os **KPIs** da
fábrica. Os dados vêm das planilhas exportadas do sistema da empresa e ficam no navegador (`localStorage`), com
publicação na nuvem (Supabase) para todo mundo ver o mesmo.

Para usar: abra o `index.html` no navegador (ou publique a pasta como site estático — hoje é na Vercel).

## Organização das pastas

```
index.html              a página (todas as abas e modais)
vercel.json             cabeçalhos de segurança do site publicado
favicon.svg
css/style.css           todo o visual
js/lib/                 bibliotecas de terceiros guardadas no projeto (SheetJS para ler Excel)
js/nucleo/              base do sistema, usada por todas as telas
js/nuvem/               tudo que conversa com o Supabase
js/importacao/          leitura das planilhas principais (Sincronização, Grade, Pedidos, Destino)
js/corte/               telas e regras do corte (fila, enfesto, prioridades, pedidos...)
js/costura/             telas e regras da costura (sequência, plano, preparação, calendário...)
js/kpi/                 KPI por setor e eficiência da costura/acabamento
tests/                  testes automáticos (ver tests/README.md)
```

### js/nucleo
| arquivo | o que faz |
|---|---|
| `base.js` | atalhos `$`/`$$`, console de depuração, `escHtml`, datas BR, indicadores de "última atualização", `debounce` |
| `estado.js` | variáveis globais (`bancoDadosOPs`, seleções, undo/redo) e plugins do Chart.js |
| `interface.js` | desfazer/refazer, `showToast`, tooltip da OP, `fecharModais` |
| `menus-e-busca.js` | busca global, menu de contexto da OP, menus suspensos |
| `datas-e-excel.js` | datas do Excel, dias úteis, checagem da biblioteca de Excel |
| `chave-op.js` | identidade da OP = **ciclo + número** (`"211-4293"`) |
| `colunas-fixas.js` | colunas grudadas à esquerda nas tabelas largas |
| `init.js` | liga os botões/eventos e inicia o sistema — **tem que ser o último script** |

### js/nuvem
| arquivo | o que faz |
|---|---|
| `conexao.js` | cliente Supabase, sessão, papel do usuário (admin / usuario / sequencia), abas liberadas, login |
| `publicar-carregar.js` | publicar tudo (admin) e carregar da nuvem (visitante) |
| `permissoes.js` | `exigirAdmin`, `exigirAdminOuUsuario`, `exigirLogadoNaSequencia` |
| `backup-manual.js` | espaço usado, baixar e restaurar backup |
| `backup-automatico.js` | backup semanal guardado na própria nuvem |

### js/importacao
`sincronizacao.js` (OPs + balanço do que mudou), `grades.js` (grade P/M/G por OP), `pedidos-pendentes.js`,
`destino-producao.js` (prioridades/estrelas, mês e local, também na nuvem).

### js/corte
`fila-corte.js` (planilha POR_OP → fila por setor) e `fila-corte-tela.js` (tela/imagem da fila e ordem do Enfesto),
`atualizar-telas.js` (urgência das OPs → Fila Geral, Prioridades e resumo), `etapas-op.js` (avançar etapa, fracionar lote), `prioridade-clientes.js`, `prioridades-manual.js`,
`busca-pedido.js`, `sugestao-sequencia.js` (sequenciamento FIFO), `agrupamento-referencia.js`, `meta-corte.js`, `painel-grade.js`,
`ritmo-gargalo.js`.

### Aba REPOSIÇÃO (`js/corte/reposicao-estoque.js`, admin monta; liberados só consultam)
Importa o relatório **SALDO_ESTOQUE_POR_REFERENCIA** e mostra o que mais precisa repor, para montar a **fila de corte de
reposição**. Linhas com a descrição começando por **"CORTE"** ficam de fora.
- **Disponível** = Estoque Físico − Pendente Pedido + Qt OP Local · **Cobertura** = Disponível ÷ Média de vendas/mês.
- **Cortar** = (cobertura alvo × média) − disponível (ou o Estoque Mínimo, se marcado), arredondado para cima.
- **Nível:** RUPTURA (disponível negativo) → CRÍTICO (< 1 mês) → BAIXO (< alvo). Curva ABC pelas vendas.
- **Ordem padrão "Prioridade":** ruptura e crítico juntos no topo, de quem precisa de mais peças para quem precisa de menos
  (o que sai muito e está sem cobertura vem primeiro). Também dá para ordenar só por cobertura ou só por volume.
- O saldo importado fica no IndexedDB do navegador (banco `corte-pro-reposicao`; no localStorage não cabe). A fila (ordem, quantidade editável, ✔ cortado) fica no localStorage (`reposicaoFilaCorte`); mostra as OPs da referência que
  já estão no caminho do corte (da Sincronização). Exporta Excel e imprime.
- **Nuvem:** o admin publica o saldo (ao importar) e a fila + configuração (a cada ajuste) na tabela `reposicao_publicada`
  (`supabase/reposicao-publicada.sql`). Quem tem `ve_reposicao = true` em `papeis_usuario` vê a aba e a mesma fila, só
  para consulta (sem botões de mexer; filtros e Excel funcionam). A regra também está no banco (RLS).

### js/costura
`sequenciamento-costura.js`, `cronograma-costura.js`, `busca-sequencia-costura.js`, `calendario-producao.js`, `entrada-costura.js`
(feriados e dias extras), `plano-costura.js`, `preparacao.js`, `producao-grupo.js`, `elaboracao-costura.js`.

**Plano da costura** (`plano-costura.js`) tem três sub-abas: COSTURA, ACABAMENTO e ENFESTO. Em todas, o planejado
são as OPs marcadas na SEQUÊNCIA (grupo do setor) e salvas com SALVAR NO PLANO. O realizado é a saída do mesmo dia:
costura e acabamento pelo relatório da Eficiência; enfesto pelas movimentações do PNP ENFESTO importadas no KPI
(em peças, sem multiplicador de camadas). Na nuvem (`plano_costura`) os ids são `AAAA-MM-DD`, `acab-AAAA-MM-DD`
e `enf-AAAA-MM-DD`.

Na **SEQUÊNCIA → ENFESTO**, o tempo (coluna TEMPO (MIN), e MIN/PEÇA = tempo ÷ peças) vem da coluna "Tempo enfesto"
(hoje AI, [h]:mm, total da OP) da planilha da Sincronização (lido pelo título; nuvem: `ops.min_enfesto`). A coluna
DIAS ATRASO é calculada pelo sistema na Análise de Pedidos, igual à aba OPs A PROGRAMAR da planilha: o maior atraso da OP
(hoje − data do pedido mais antigo que ela atende). O admin publica só o número por OP na tabela `atraso_por_op`
(`supabase/atraso-por-op.sql`), para o papel sequência também ver. Sem análise, usa a coluna "Dias atraso" da Sincronização.
A coluna DIAS ATRASO aparece em todos os grupos da Sequência e na Preparação, no lugar do antigo MÊS DESTINO.
A Sequência de todos os grupos é ordenada pelos DIAS ATRASO (o mais atrasado primeiro, sem atraso no fim), com "Em
andamento" sempre antes de "Aguardando"; o empate segue a ordem antiga (data limite/finalização e prioridade).
Duplo clique na OP da Sequência abre os **pedidos que ela atende** (pedido, cliente, Nec. Fat., dias de atraso e peças
desta OP para cada um), o mais atrasado primeiro. A lista vem da Análise de Pedidos, junto com os dias de atraso
(coluna `pedidos` de `atraso_por_op`, `supabase/atraso-por-op-pedidos.sql`).
**O QUE VEM PARA A COSTURA INTERNA (PNP)** (`entrada-costura.js`, na aba Sequência): OPs da distribuição para trás
(etapas 9 a 15: enfesto, corte, etiquetação, preparação/bordado/silk, separar peças, aguard. distribuição, distribuição), por
grupo da costura e por etapa, com o que já está aguardando definição (16) ao lado. Locais e etapas vêm da ocupação da
Análise de Pedidos (só locais PNP; remessa 611 fora), publicados em `atraso_por_op.entrada_costura`
(`supabase/atraso-por-op-entrada-costura.sql`). Filtros: ciclos (pedido 211/811 ou estoque 111) e destino (o "local de
produção" da Fila de Corte: INT = interna; oficina, MS e distribuição externa só aparecem com "Todos").
Na tabela da Sequência (Calça, Camisa, Malha e Jaqueta/Gandola/Parka), embaixo das OPs do grupo, uma linha separadora
"VEM AÍ" lista as OPs do mesmo grupo que ainda vêm (com os filtros do quadro), da mais perto da costura para a mais longe.
Elas não entram na previsão e não saem na impressão, mas podem ser **marcadas e salvas no plano** (o "marcar todas" só marca a fila).
**DIA DO PLANO** (ao lado de SALVAR NO PLANO): escolhe em que dia as OPs marcadas entram no plano (padrão hoje), para programar a
semana. Na aba PLANO dá para tirar OPs do plano de hoje e dos dias futuros.
**Barra de capacidade** (ao lado do SALVAR NO PLANO): ao marcar OPs, soma o TEMPO (MIN) delas, mais o que já está no plano do
DIA DO PLANO para o grupo, e compara com os MINUTOS DISPONÍVEIS NO DIA. Verde até 80%, laranja até 100% e vermelha quando passa.
OP sem tempo (ou do VEM AÍ) só entra na contagem.
Na **Preparação**, a mesma barra fica no quadro de resumo do grupo: soma o Tempo (qtd × min/peça) das OPs marcadas nas janelas
e compara com o disponível por dia (pessoas × min/pessoa/dia). As marcações não se perdem quando a tela redesenha.
OP que estava num **plano de dia anterior** (SALVAR NO PLANO) e continua na Sequência ganha um **!** laranja ao lado do número;
clicando, mostra em quais dias ela entrou no plano, as peças planejadas e quanto saiu no dia (conferência do plano).
Vale o plano do tipo do grupo (costura, acabamento ou enfesto). A Sequência baixa os planos da nuvem ao abrir.
Sequência e Preparação mostram de quando é o POR_OP ("POR_OP: dd/mm hh:mm"), em laranja se não for de hoje.
A data é gravada na importação e publicada em `metadados_sistema` (id `porop`) para o papel sequência.

### Aba RESUMO — `js/nucleo/resumo-dia.js`
Tela de entrada do admin: um quadro por setor (matéria-prima, corte, preparação, costura e acabamento, com as 5 OPs mais atrasadas de cada) e os
de planilhas do dia, plano do dia útil anterior, plano de hoje e pedidos.
Não calcula nada próprio: lê o resultado de cada tela, e o clique leva até ela. Cada papel vê só os quadros das telas que já abre;
usuário e sequência têm a aba, mas continuam entrando na tela de sempre.

### Aba SEQUÊNCIA ATRASO (no lugar de PRIORIDADES) — `js/corte/sequencia-atraso.js`
Igual à aba "Sequência Atraso" da planilha de programação: OPs ainda não cortadas (Programação → Enfesto, da Sincronização;
CORTE e "aguardando matéria-prima" ficam fora), o maior **dias de atraso** primeiro (da Análise de Pedidos; depois Data
Finalização e OP maior), distribuídas em dias de corte pela capacidade em peças (padrão 3.200 + 100 de folga). OPs do laser
não ocupam a capacidade. Cada etapa tem um prazo em dias de corte antes de poder cortar (padrão = o da planilha:
Programação 11, Análise de medidas 9, CAD 7, Prog. corte 5, Almox 2, Dublagem 1, Enfesto 0). OPs com dia fixo entram no dia
delas. Pula fim de semana, feriados nacionais fixos e os do calendário da produção. Configuração fica no navegador.
Filtro **Local de produção** (coluna Local Obs. da aba BASE): os locais desmarcados não entram na fila nem ocupam a capacidade.
A lista antiga de OPs prioritárias continua no código (escondida), para o Radar e os filtros.

### js/analise-pedidos
Transposição da **PLANILHA_ANALISE_PEDIDOS.xlsx** (aba ANÁLISE PEDIDOS): itens de pedido com falta de
estoque × OPs que atendem, com alocação sem contar a mesma peça duas vezes.

**Dois modos de cálculo** (botões "BASE DO CÁLCULO" na aba):
- **ERP (planilha original):** usa a "Falta Estoque" que o ERP calculou (o ERP reserva o estoque pela Chegada → Prioridade →
  Inclusão) e distribui as OPs pela Necessidade Fat. Igual ao Excel, validado linha a linha.
- **Simulação:** com o **saldo físico** importado (relatório POR_REFERENCIA_PRODUTO, exportado com "in_matprima é F ou T"
  para trazer a revenda), ignora o Fecha Físico do ERP e redistribui o saldo (todas as empresas somadas, porque dá para
  transferir) entre todos os pedidos pendentes pela **Necessidade Fat.** (ou Prev. Fat.; empate pela ordem do ERP). O que
  continua faltando vai para as OPs na mesma ordem. A visão SIMULAÇÃO × ERP lista os pedidos que passam a fechar ou deixam de
  fechar. Produto que não vier no saldo usa o Fecha Físico do ERP como estimativa. Exporte os 3 relatórios no mesmo momento.

**Acesso:** o admin importa, configura e publica (tabela `analise_pedidos` no Supabase, bases compactadas ~0,5 MB).
Quem tem `ve_analise_pedidos = true` em `papeis_usuario` só vê (hoje Luis e Raquel). A regra está no banco (RLS):
ninguém mais lê, e só o admin grava. Para liberar outra pessoa:
`update papeis_usuario set ve_analise_pedidos = true where email = '...';`

| arquivo | o que faz |
|---|---|
| `motor.js` | todo o cálculo, sem tela (CALC, ALOCAÇÃO, PAINEL ATRASOS, FALTAS SEM OP, OPs A PROGRAMAR, ABASTECIMENTO, CONSULTA). Funciona no navegador e no Node. Validado contra os resultados do Excel: todas as abas iguais, linha por linha |

ATRASADOS × OPs (botão próprio): as referências dos pedidos mais atrasados (Necessidade Fat. vencida) com a situação — Sem OP / OP não cobre tudo / OP cobre / Estoque cobre — e as OPs que contam, por referência ou por OP, pra decidir o que puxar primeiro.

REMESSA 611 × ORIGINAL 211: enquanto a 211 original ainda aparece na BASE OCUPAÇÃO, a parte da 611 que repete a 211 não conta (são as mesmas peças); o que a 611 tem a mais, por referência/cor/tamanho, conta — são peças que já saíram da 211 (ex.: 611-4896 com EG em SLV AGUARD FINALIZACAO, tamanho que a 211-4768 não tem). O desconto sai primeiro das linhas da 611 nos locais menos avançados. Quando só sobra a 611, ela conta inteira (`ocupacaoComRemessa` no motor).

ABASTECIMENTO (botão próprio): o que mais precisa abastecer por causa da demanda — pedidos pendentes não cobertos, estoque abaixo do mínimo e cobertura curta (dias de venda), descontando as OPs já abertas (mesmas regras de remessa/ciclo da Consulta) e listando essas OPs com local/dias/etapa. Visão por referência ou por produto. Por referência, a base é o relatório SALDO_ESTOQUE_POR_REFERENCIA (estoque, mínimo, média; coluna `saldo_ref` em `analise_pedidos`, ver `supabase/analise-pedidos-saldo-ref.sql`) com o pendente e as OPs vindos da análise; por produto, usa o POR_REFERENCIA_PRODUTO.
| `dados.js` | importa as bases (a planilha inteira ou os dois relatórios), acha as colunas pelo nome e guarda no IndexedDB; configuração no localStorage |
| `tela.js` | as visões, busca, BAIXAR EXCEL, consulta de pedido e a tela de configuração (campos amarelos + etapas) |

**Consulta pedido:** usa a mesma conta da Alocação (`consultaPelaAlocacao`): por grade, o que vem do estoque, o que vem de cada
OP reservada para o pedido e o que falta de verdade. As outras OPs da mesma grade (de outros pedidos, sobrando ou que não
contam) ficam recolhidas no fim, só para consulta.

**Estados (teste de prioridade por estado):** em IMPORTAR BASES dá para mandar também o relatório **PEDIDOS DE VENDA A
FATURAR** (uma linha por pedido, com a coluna **Estado**). Ele vira a base ESTADOS (pedido → estado), publicada com as outras
(`analise_pedidos.estados`, `supabase/analise-pedidos-estados.sql`). Com ela: filtro **Estado** na barra de filtros, coluna
Estado nos Pedidos 100%, visão **ESTADOS** (pedidos, peças, quanto fecha com estoque e com estoque + OPs por estado) e, na
CONFIGURAÇÃO, a **Prioridade por estado**: os estados numerados passam na frente na fila do estoque (modo SIMULAÇÃO) e das
OPs, pegando as peças dos outros; a visão ESTADOS mostra a diferença em relação ao cálculo sem prioridade. Por ser teste,
os dias de atraso publicados para a Sequência/Preparação continuam calculados **sem** a prioridade por estado.
Na mesma tabela da CONFIGURAÇÃO, **Fora do cálculo** tira um estado inteiro (ex.: SÃO PAULO): os pedidos dele não pegam estoque
nem OP e as peças ficam para os outros. A visão ESTADOS compara o teste (prioridade e/ou estados fora) com o cálculo normal.

### js/kpi
`kpi.js` (movimentação por setor), `kpi-detalhe.js` (detalhe do setor), `eficiencia-costura.js`,
`eficiencia-acabamento.js`.
No topo do KPI aparece a data da última movimentação importada, com os setores parados há mais de 3 dias
(o Plano do Enfesto depende do setor ENFESTO estar em dia).

## Regras importantes ao mexer no código

- **Não há módulos:** todos os arquivos compartilham o mesmo escopo global. A **ordem dos `<script>` no
  `index.html` importa** — um arquivo só pode usar, *ao carregar*, o que os de cima já criaram. Funções
  chamadas depois (ao clicar, ao importar) podem estar em qualquer arquivo.
- Texto que vem de planilha ou da nuvem e vai para `innerHTML` deve passar por `escHtml(...)`.
- Ações que mudam dado começam com `exigirAdmin(...)` (ou a variante do papel certo). Isso só esconde/bloqueia
  na tela — a proteção real dos dados é a regra de acesso (RLS) no Supabase (`supabase/seguranca-login-obrigatorio.sql`).

## Acesso e papéis

Ninguém vê nada sem login: o site abre na tela de login (`body.sem-login`). Depois de entrar, quem pode ver a
Análise de Pedidos começa nela; os outros papéis começam na primeira aba deles. A aba PROGRAMAÇÃO (Programar
Lote e Máquinas de Enfesto) foi removida em 12/2026, por não ser mais usada. O papel vem da
tabela `papeis_usuario` (pelo e-mail):

| papel | vê |
|---|---|
| `admin` | tudo |
| `usuario` | Prioridades, KPI, Sequência da costura, Urgências, Produção por grupo, Preparação (importa planilhas) |
| `sequencia` | Sequência da costura, KPI, Plano da costura, Produção por grupo |
| `analise` | só a Análise de Pedidos (todas as visões, só consulta) |
| `tv` — e qualquer conta **sem papel** | só o **modo TV** (Fila Geral em tela cheia, atualiza a cada 3 min) |

Na nuvem, o papel `sequencia` só grava o que usa (plano, eficiência, movimentações do KPI, ordem do enfesto,
OPs removidas, destino, metadados); OPs, pedidos, grade, prioridades e POR_OP só admin e usuário gravam
(`supabase/sequencia-so-grava-o-que-usa.sql`).
As regras de gravação ficam separadas em inclui/altera/apaga (não "FOR ALL"), para cada leitura checar uma regra só
(`supabase/rls-desempenho.sql`). Ao criar tabela nova, siga o mesmo modelo e use `(select papel_atual())`.

Liberações por pessoa (colunas de `papeis_usuario`): `ve_analise_pedidos` (aba Análise de Pedidos), `ve_reposicao` (aba
REPOSIÇÃO, só consulta) e `ve_kpi_completo` (KPI POR SETOR para o papel sequencia).

Para dar acesso a alguém: crie a conta em Supabase → Authentication → Users e cadastre o e-mail em `papeis_usuario`.
- **`vercel.json` define os cabeçalhos de segurança** (CSP e outros). Se acrescentar uma biblioteca ou serviço
  de outro endereço, inclua o endereço lá (`script-src`, `style-src`, `font-src` ou `connect-src`), senão o navegador
  bloqueia. Os bloqueios aparecem no console do navegador como "Content Security Policy".
- Rode os testes antes de publicar:

```bash
cd tests && npm install && CHROMIUM_PATH=/caminho/do/chrome node run.js
```
