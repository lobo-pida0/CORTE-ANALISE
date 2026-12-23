-- O que vem para a costura interna (PNP): OPs da Enfesto até Aguard. Definição Costura (etapas 9 a 16), tiradas da
-- ocupação da Análise de Pedidos e publicadas junto com os dias de atraso. Mesmas regras de acesso da tabela.
alter table public.atraso_por_op add column if not exists entrada_costura jsonb;
