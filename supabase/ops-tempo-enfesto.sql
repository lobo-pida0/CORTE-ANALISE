-- Tempo do enfesto (coluna AI "Tempo enfesto", em minutos) e dias de atraso (coluna AB) da planilha da Sincronização.
-- Aplicado em 17/12/2026.
alter table public.ops add column if not exists min_enfesto numeric, add column if not exists dias_atraso integer;
