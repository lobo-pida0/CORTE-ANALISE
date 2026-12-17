-- Dias de atraso por OP (ciclo-OP → dias), calculado pela Análise de Pedidos do admin (igual à coluna "Dias atraso" da aba
-- OPs A PROGRAMAR: hoje − data do pedido mais antigo que a OP atende). Só o número por OP, sem dado de pedido:
-- assim quem não vê a Análise de Pedidos (papel sequência) enxerga o atraso na Sequência do ENFESTO.
-- Aplicado em 17/12/2026.
create table if not exists public.atraso_por_op (
  id text primary key,
  mapa jsonb not null default '{}'::jsonb,
  gerado_em timestamptz,
  atualizado_por text
);
alter table public.atraso_por_op enable row level security;
create policy "logado lê" on public.atraso_por_op for select to authenticated using (true);
create policy "só admin grava" on public.atraso_por_op for all to authenticated using ((select papel_atual()) = 'admin') with check ((select papel_atual()) = 'admin');
