-- Estado (UF) de cada pedido (relatório PEDIDOS DE VENDA A FATURAR), publicado junto com as bases da Análise de Pedidos.
-- Mesmo formato das outras bases (lista de campos + linhas, compactado). Mesmas regras de acesso da tabela.
alter table public.analise_pedidos add column if not exists estados text;
