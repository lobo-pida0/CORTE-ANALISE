-- Reposição de estoque publicada na nuvem: o admin importa o saldo e monta a fila; quem tem a liberação
-- ve_reposicao (papeis_usuario) só consulta. Duas linhas: id 'base' (saldo importado, grande, muda só na importação)
-- e id 'fila' (fila de corte + configuração, pequena, muda a cada ajuste).
alter table public.papeis_usuario add column if not exists ve_reposicao boolean not null default false;

create or replace function public.pode_ver_reposicao()
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.papeis_usuario p
    where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and (p.papel = 'admin' or p.ve_reposicao)
  )
$$;
revoke execute on function public.pode_ver_reposicao() from public, anon;
grant execute on function public.pode_ver_reposicao() to authenticated;

create table if not exists public.reposicao_publicada (
  id text primary key,
  dados jsonb not null,
  importado_em text,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
alter table public.reposicao_publicada enable row level security;
create policy "admin e liberados leem a reposição" on public.reposicao_publicada
  for select to authenticated using ((select public.pode_ver_reposicao()));
create policy "só admin publica a reposição (inclui)" on public.reposicao_publicada
  for insert to authenticated with check ((select public.papel_atual()) = 'admin');
create policy "só admin publica a reposição (altera)" on public.reposicao_publicada
  for update to authenticated using ((select public.papel_atual()) = 'admin') with check ((select public.papel_atual()) = 'admin');
create policy "só admin publica a reposição (apaga)" on public.reposicao_publicada
  for delete to authenticated using ((select public.papel_atual()) = 'admin');
