-- Dieta a Dois · Código de barras dos alimentos do casal
-- Rode este script inteiro uma vez no Supabase (SQL Editor → New query → Run), depois do alimentos_e_meta.sql.
-- Pode rodar de novo sem problema: nada é apagado.
--
-- Guarda o código do produto cadastrado (ou corrigido) à mão, para a próxima leitura achar nos dois celulares.
-- Sem ele, o leitor funciona, mas esses códigos ficam só no celular de quem cadastrou.

alter table public.foods_custom add column if not exists barcode text check (barcode is null or barcode ~ '^([0-9]{8}|[0-9]{13})$');

-- avisa a API do Supabase que a tabela ganhou uma coluna
notify pgrst, 'reload schema';
