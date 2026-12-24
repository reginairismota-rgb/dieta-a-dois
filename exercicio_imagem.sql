-- Dieta a Dois · Imagem de referência escolhida para cada exercício do treino
-- Rode este script inteiro uma vez no Supabase (SQL Editor → New query → Run).
-- Pode rodar de novo sem problema: nada é apagado.
--
-- Sem ele, a imagem escolhida em "Escolher imagem" fica guardada só no celular de quem escolheu.
-- img_key: chave do catálogo de exercícios (ex.: ex031) ou "-" para não mostrar imagem.

alter table public.plan_exercises add column if not exists img_key text check (img_key is null or length(img_key) <= 16);

-- avisa a API do Supabase que a tabela ganhou uma coluna
notify pgrst, 'reload schema';
