-- Dieta a Dois · Preço de cada item da lista de compras
-- Rode este script inteiro uma vez no Supabase (SQL Editor → New query → Run).
-- Pode rodar de novo sem problema: nada é apagado.
--
-- Sem ele, os preços ficam guardados só no celular de quem digitou.

alter table public.shopping add column if not exists price numeric(10,2) check (price is null or price >= 0);

-- avisa a API do Supabase que a tabela ganhou uma coluna
notify pgrst, 'reload schema';
