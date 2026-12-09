-- Análise de Pedidos: saldo por referência (relatório SALDO_ESTOQUE_POR_REFERENCIA) publicado junto com as outras bases
alter table public.analise_pedidos add column if not exists saldo_ref text;
