-- =====================================================================================================
-- OTIMIZAÇÃO DAS REGRAS DE ACESSO (RLS) — mesmas permissões de antes, só que mais rápidas.
-- Rodar no SQL Editor do Supabase (uma vez). Pode rodar de novo sem problema.
--
-- O que muda (o QUEM PODE O QUÊ continua idêntico):
-- 1) papel_atual()/auth.jwt() agora ficam dentro de "(select ...)": o Postgres calcula 1 vez por consulta, em vez de
--    1 vez POR LINHA (movimentacoes_kpi tem 15 mil linhas → eram 15 mil consultas em papeis_usuario a cada leitura).
-- 2) "equipe grava" era FOR ALL, então também valia para SELECT, junto com "logado lê" — o banco avaliava as duas
--    a cada leitura. Agora "equipe grava" vira 3 regras (INSERT/UPDATE/DELETE) e a leitura fica só com "logado lê".
-- =====================================================================================================
begin;


-- destino_producao
drop policy if exists "equipe grava" on public.destino_producao;
drop policy if exists "equipe insere" on public.destino_producao;
drop policy if exists "equipe altera" on public.destino_producao;
drop policy if exists "equipe apaga" on public.destino_producao;
create policy "equipe insere" on public.destino_producao for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.destino_producao for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.destino_producao for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- eficiencia_costura_dias
drop policy if exists "equipe grava" on public.eficiencia_costura_dias;
drop policy if exists "equipe insere" on public.eficiencia_costura_dias;
drop policy if exists "equipe altera" on public.eficiencia_costura_dias;
drop policy if exists "equipe apaga" on public.eficiencia_costura_dias;
create policy "equipe insere" on public.eficiencia_costura_dias for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.eficiencia_costura_dias for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.eficiencia_costura_dias for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- grade
drop policy if exists "equipe grava" on public.grade;
drop policy if exists "equipe insere" on public.grade;
drop policy if exists "equipe altera" on public.grade;
drop policy if exists "equipe apaga" on public.grade;
create policy "equipe insere" on public.grade for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.grade for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.grade for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- local_producao_por_op
drop policy if exists "equipe grava" on public.local_producao_por_op;
drop policy if exists "equipe insere" on public.local_producao_por_op;
drop policy if exists "equipe altera" on public.local_producao_por_op;
drop policy if exists "equipe apaga" on public.local_producao_por_op;
create policy "equipe insere" on public.local_producao_por_op for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.local_producao_por_op for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.local_producao_por_op for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- localizacao_completa
drop policy if exists "equipe grava" on public.localizacao_completa;
drop policy if exists "equipe insere" on public.localizacao_completa;
drop policy if exists "equipe altera" on public.localizacao_completa;
drop policy if exists "equipe apaga" on public.localizacao_completa;
create policy "equipe insere" on public.localizacao_completa for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.localizacao_completa for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.localizacao_completa for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- metadados_sistema
drop policy if exists "equipe grava" on public.metadados_sistema;
drop policy if exists "equipe insere" on public.metadados_sistema;
drop policy if exists "equipe altera" on public.metadados_sistema;
drop policy if exists "equipe apaga" on public.metadados_sistema;
create policy "equipe insere" on public.metadados_sistema for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.metadados_sistema for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.metadados_sistema for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- movimentacoes_kpi
drop policy if exists "equipe grava" on public.movimentacoes_kpi;
drop policy if exists "equipe insere" on public.movimentacoes_kpi;
drop policy if exists "equipe altera" on public.movimentacoes_kpi;
drop policy if exists "equipe apaga" on public.movimentacoes_kpi;
create policy "equipe insere" on public.movimentacoes_kpi for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.movimentacoes_kpi for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.movimentacoes_kpi for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- ops
drop policy if exists "equipe grava" on public.ops;
drop policy if exists "equipe insere" on public.ops;
drop policy if exists "equipe altera" on public.ops;
drop policy if exists "equipe apaga" on public.ops;
create policy "equipe insere" on public.ops for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.ops for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.ops for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- ops_manuais_prioridade
drop policy if exists "equipe grava" on public.ops_manuais_prioridade;
drop policy if exists "equipe insere" on public.ops_manuais_prioridade;
drop policy if exists "equipe altera" on public.ops_manuais_prioridade;
drop policy if exists "equipe apaga" on public.ops_manuais_prioridade;
create policy "equipe insere" on public.ops_manuais_prioridade for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.ops_manuais_prioridade for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.ops_manuais_prioridade for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- ops_removidas_seq_costura
drop policy if exists "equipe grava" on public.ops_removidas_seq_costura;
drop policy if exists "equipe insere" on public.ops_removidas_seq_costura;
drop policy if exists "equipe altera" on public.ops_removidas_seq_costura;
drop policy if exists "equipe apaga" on public.ops_removidas_seq_costura;
create policy "equipe insere" on public.ops_removidas_seq_costura for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.ops_removidas_seq_costura for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.ops_removidas_seq_costura for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- ordem_manual_enfesto
drop policy if exists "equipe grava" on public.ordem_manual_enfesto;
drop policy if exists "equipe insere" on public.ordem_manual_enfesto;
drop policy if exists "equipe altera" on public.ordem_manual_enfesto;
drop policy if exists "equipe apaga" on public.ordem_manual_enfesto;
create policy "equipe insere" on public.ordem_manual_enfesto for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.ordem_manual_enfesto for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.ordem_manual_enfesto for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- pedidos
drop policy if exists "equipe grava" on public.pedidos;
drop policy if exists "equipe insere" on public.pedidos;
drop policy if exists "equipe altera" on public.pedidos;
drop policy if exists "equipe apaga" on public.pedidos;
create policy "equipe insere" on public.pedidos for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.pedidos for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.pedidos for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- pedidos_todos
drop policy if exists "equipe grava" on public.pedidos_todos;
drop policy if exists "equipe insere" on public.pedidos_todos;
drop policy if exists "equipe altera" on public.pedidos_todos;
drop policy if exists "equipe apaga" on public.pedidos_todos;
create policy "equipe insere" on public.pedidos_todos for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.pedidos_todos for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.pedidos_todos for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- plano_costura
drop policy if exists "equipe grava" on public.plano_costura;
drop policy if exists "equipe insere" on public.plano_costura;
drop policy if exists "equipe altera" on public.plano_costura;
drop policy if exists "equipe apaga" on public.plano_costura;
create policy "equipe insere" on public.plano_costura for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.plano_costura for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.plano_costura for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- por_op_costura_detalhado
drop policy if exists "equipe grava" on public.por_op_costura_detalhado;
drop policy if exists "equipe insere" on public.por_op_costura_detalhado;
drop policy if exists "equipe altera" on public.por_op_costura_detalhado;
drop policy if exists "equipe apaga" on public.por_op_costura_detalhado;
create policy "equipe insere" on public.por_op_costura_detalhado for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.por_op_costura_detalhado for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.por_op_costura_detalhado for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- prioridade_clientes
drop policy if exists "equipe grava" on public.prioridade_clientes;
drop policy if exists "equipe insere" on public.prioridade_clientes;
drop policy if exists "equipe altera" on public.prioridade_clientes;
drop policy if exists "equipe apaga" on public.prioridade_clientes;
create policy "equipe insere" on public.prioridade_clientes for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.prioridade_clientes for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.prioridade_clientes for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));

-- urgencias_estado
drop policy if exists "equipe grava" on public.urgencias_estado;
drop policy if exists "equipe insere" on public.urgencias_estado;
drop policy if exists "equipe altera" on public.urgencias_estado;
drop policy if exists "equipe apaga" on public.urgencias_estado;
create policy "equipe insere" on public.urgencias_estado for insert to authenticated with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe altera" on public.urgencias_estado for update to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia'])) with check ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));
create policy "equipe apaga"  on public.urgencias_estado for delete to authenticated using ((select public.papel_atual()) = any (array['admin','usuario','sequencia']));


-- analise_pedidos: lê quem é admin ou liberado; só o admin grava
drop policy if exists "admin e liberados leem a análise de pedidos" on public.analise_pedidos;
drop policy if exists "só admin publica a análise de pedidos" on public.analise_pedidos;
drop policy if exists "só admin insere a análise de pedidos" on public.analise_pedidos;
drop policy if exists "só admin altera a análise de pedidos" on public.analise_pedidos;
drop policy if exists "só admin apaga a análise de pedidos" on public.analise_pedidos;
create policy "admin e liberados leem a análise de pedidos" on public.analise_pedidos for select to authenticated using ((select public.pode_ver_analise_pedidos()));
create policy "só admin insere a análise de pedidos" on public.analise_pedidos for insert to authenticated with check ((select public.papel_atual()) = 'admin');
create policy "só admin altera a análise de pedidos" on public.analise_pedidos for update to authenticated using ((select public.papel_atual()) = 'admin') with check ((select public.papel_atual()) = 'admin');
create policy "só admin apaga a análise de pedidos"  on public.analise_pedidos for delete to authenticated using ((select public.papel_atual()) = 'admin');

-- backups_nuvem: admin e usuário (só troca para "(select ...)")
drop policy if exists "admin e usuário veem e gravam backups" on public.backups_nuvem;
create policy "admin e usuário veem e gravam backups" on public.backups_nuvem for all to authenticated
  using ((select public.papel_atual()) = any (array['admin','usuario']))
  with check ((select public.papel_atual()) = any (array['admin','usuario']));

-- papeis_usuario: cada um vê o próprio papel (auth.jwt() 1 vez por consulta)
drop policy if exists "cada um vê o próprio papel" on public.papeis_usuario;
create policy "cada um vê o próprio papel" on public.papeis_usuario for select to authenticated
  using (lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', '')));

commit;
