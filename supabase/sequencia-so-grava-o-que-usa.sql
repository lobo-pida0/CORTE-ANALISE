-- O papel "sequencia" só consulta: na nuvem ele grava apenas no que usa (plano_costura, eficiencia_costura_dias,
-- movimentacoes_kpi, metadados_sistema, destino_producao (calendário/preparação/acabamento), ops_removidas_seq_costura,
-- ordem_manual_enfesto). Nas tabelas abaixo só admin e usuário gravam. Aplicado em 17/12/2026.
do $$
declare t text;
begin
  foreach t in array array['ops','pedidos','pedidos_todos','grade','localizacao_completa','local_producao_por_op','ops_manuais_prioridade','prioridade_clientes','por_op_costura_detalhado','urgencias_estado'] loop
    execute format('drop policy if exists "equipe grava" on public.%I', t);
    execute format($p$create policy "admin e usuário gravam" on public.%I for all to authenticated using ((select papel_atual()) = any (array['admin','usuario'])) with check ((select papel_atual()) = any (array['admin','usuario']))$p$, t);
  end loop;
end $$;
