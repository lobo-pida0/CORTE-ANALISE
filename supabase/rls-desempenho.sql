-- Desempenho das regras de acesso (RLS), sem mudar quem pode o quê.
-- 1) As regras de gravação eram "FOR ALL", e por isso também valiam para leitura: toda leitura
--    checava duas regras. Agora a gravação fica em INSERT/UPDATE/DELETE e a leitura tem uma regra só.
-- 2) papel_atual() e auth.jwt() ficam dentro de (select ...), para o banco calcular uma vez por
--    consulta, não uma vez por linha.
do $$
declare
  r record;
  cond text;
begin
  for r in
    select tablename, policyname, qual from pg_policies
    where schemaname = 'public' and cmd = 'ALL'
      and tablename in ('analise_pedidos','atraso_por_op','destino_producao','eficiencia_costura_dias','grade',
        'local_producao_por_op','localizacao_completa','metadados_sistema','movimentacoes_kpi','ops',
        'ops_manuais_prioridade','ops_removidas_seq_costura','ordem_manual_enfesto','pedidos','pedidos_todos',
        'plano_costura','por_op_costura_detalhado','prioridade_clientes','urgencias_estado')
  loop
    cond := replace(r.qual, '( SELECT papel_atual() AS papel_atual)', 'papel_atual()');
    cond := replace(cond, 'papel_atual()', '(select public.papel_atual())');
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', r.policyname || ' (inclui)', r.tablename, cond);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', r.policyname || ' (altera)', r.tablename, cond, cond);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', r.policyname || ' (apaga)', r.tablename, cond);
  end loop;
end $$;

drop policy "admin e liberados leem a análise de pedidos" on public.analise_pedidos;
create policy "admin e liberados leem a análise de pedidos" on public.analise_pedidos
  for select to authenticated using ((select public.pode_ver_analise_pedidos()));

drop policy "admin e usuário veem e gravam backups" on public.backups_nuvem;
create policy "admin e usuário veem e gravam backups" on public.backups_nuvem
  for all to authenticated
  using ((select public.papel_atual()) = any (array['admin','usuario']))
  with check ((select public.papel_atual()) = any (array['admin','usuario']));

drop policy "cada um vê o próprio papel" on public.papeis_usuario;
create policy "cada um vê o próprio papel" on public.papeis_usuario
  for select to authenticated
  using (lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', '')));
