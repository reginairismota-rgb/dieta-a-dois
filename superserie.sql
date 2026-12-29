-- A Dois · Superserie: exercícios do treino feitos em sequência, sem descanso entre eles
-- Rode este script inteiro uma vez no Supabase (SQL Editor → New query → Run).
-- Pode rodar de novo sem problema: nada é apagado.
--
-- Sem ele, as superseries ficam guardadas só no celular de quem montou. Na primeira abertura depois dele,
-- o app envia o que estava no celular.
-- superset: código do grupo; exercícios vizinhos do mesmo treino com o mesmo código formam uma superserie.

alter table public.plan_exercises add column if not exists superset text check (superset is null or length(superset) <= 16);

-- avisa a API do Supabase que a tabela ganhou uma coluna
notify pgrst, 'reload schema';
