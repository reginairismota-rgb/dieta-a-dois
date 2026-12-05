-- A Dois · Metas do casal ou de uma pessoa só.
-- Rode depois do financas.sql (SQL Editor → New query → cole tudo → Run). Pode rodar de novo sem problema: nada é apagado.
--
-- Cada meta passa a dizer de quem é: 'casal' (os dois guardam, cada um na proporção da renda) ou 'a'/'b' (só a pessoa).
-- Com prazo, o app calcula quanto guardar por mês, e esse valor sai da sobra do mês no Orçamento.

do $$
begin
  if to_regclass('public.fin_goals') is null then raise exception 'Rode antes o financas.sql.'; end if;
end $$;

alter table public.fin_goals add column if not exists scope text not null default 'casal';
do $$
begin
  alter table public.fin_goals add constraint fin_goals_scope_check check (scope in ('casal','a','b'));
exception when duplicate_object then null;
end $$;
