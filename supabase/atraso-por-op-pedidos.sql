-- Pedidos que cada OP atende (duplo clique na OP da Sequência/Preparação), publicados junto com os dias de atraso.
-- chave ciclo-OP → [{ pedido, cliente, nec ('AAAA-MM-DD'), dias, pecas }]. Mesmas regras de acesso da tabela.
alter table public.atraso_por_op add column if not exists pedidos jsonb;
