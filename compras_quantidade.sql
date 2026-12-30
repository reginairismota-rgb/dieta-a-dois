-- Dieta a Dois · Quantidade e código de barras de cada item da lista de compras
-- Rode este script inteiro uma vez no Supabase (SQL Editor → New query → Run), depois do compras_preco.sql.
-- Pode rodar de novo sem problema: nada é apagado.
--
-- O preço do item passa a ser o valor unitário (total = quantidade × valor). Quem já tinha preço continua com o
-- mesmo total, porque sem quantidade vale 1.
-- Sem este script, a quantidade e o código ficam só no celular de quem digitou.

alter table public.shopping add column if not exists units numeric(10,3) check (units is null or units > 0);
alter table public.shopping add column if not exists barcode text check (barcode is null or barcode ~ '^([0-9]{8}|[0-9]{13})$');

-- avisa a API do Supabase que a tabela ganhou colunas
notify pgrst, 'reload schema';
