-- Testa os avisos (ntfy + notificação direta) e os gastos detectados depois de rodar todos os scripts. Qualquer falha interrompe com erro.
\set ON_ERROR_STOP 1
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FALHOU: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.calls() returns text language sql as $$
  select coalesce(string_agg(case when url like '%ntfy%' then 'ntfy:' || (body->>'topic') else 'push:' || (body->>'person') end, ',' order by id), '') from net.calls $$;

select pg_temp.check(pg_get_functiondef('public.fin_bill_reminders'::regproc) like '%notify_person%', 'rodar o casais.sql de novo não desfaz o aviso de contas');
insert into public.app_secrets values ('push_url','https://proj.supabase.co/functions/v1/push'),('push_secret','segredo');
insert into public.push_subscriptions(couple_id, person, endpoint, p256dh, auth) select couple_id, 'b', 'https://push.exemplo/1', 'k', 'a' from people where id = 'b';

truncate net.calls;
insert into shopping(couple_id, id, name, bought) values ((select id from couples limit 1), 'leite', 'Leite', false);
update shopping set bought = true, bought_by = 'a' where id = 'leite';
select pg_temp.check(pg_temp.calls() = 'push:b', 'compra de Ana avisa Beto pela notificação direta');
select pg_temp.check((select headers->>'Authorization' from net.calls) = 'Bearer segredo', 'a chamada leva o segredo');

truncate net.calls;
insert into shopping(couple_id, id, name, bought) values ((select id from couples limit 1), 'ovo', 'Ovo', false);
update shopping set bought = true, bought_by = 'b' where id = 'ovo';
select pg_temp.check(pg_temp.calls() = 'ntfy:topico-ana', 'compra de Beto avisa Ana pelo ntfy');

truncate net.calls;
insert into meals(couple_id, person, name, default_time, remind, position)
  values ((select id from couples limit 1), 'b', 'Almoço', (now() at time zone 'America/Sao_Paulo')::time(0), true, 1);
select public.send_reminders();
select pg_temp.check(pg_temp.calls() = 'push:b', 'lembrete de refeição de Beto');

truncate net.calls;
insert into fin_bills(couple_id, name, amount, due_day, scope, remind_days, active)
  values ((select id from couples limit 1), 'Luz', 120.5, extract(day from (now() at time zone 'America/Sao_Paulo'))::int, 'casal', 3, true);
select public.fin_bill_reminders();
select pg_temp.check(pg_temp.calls() = 'ntfy:topico-ana,push:b', 'conta do casal avisa os dois, cada um pelo seu canal');
select pg_temp.check((select bool_and(coalesce(body->>'message', '') = 'Luz (R$ 120,50) vence hoje.') from net.calls), 'texto da conta');

truncate net.calls;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
set role authenticated;
select pg_temp.check(public.push_test('b') and not public.push_test('a'), 'teste do app só manda para quem tem celular inscrito');
insert into push_subscriptions(person, endpoint, p256dh, auth) values ('a', 'https://push.exemplo/2', 'k', 'a');
select pg_temp.check((select couple_id = public.my_couple() from push_subscriptions where endpoint = 'https://push.exemplo/2'), 'inscrição feita pelo app fica no casal certo');
do $$ begin perform * from public.app_secrets; raise exception 'FALHOU: o app leu app_secrets';
  exception when insufficient_privilege then raise notice 'ok: o app não lê app_secrets'; end $$;
do $$ begin perform public.notify_person(public.my_couple(), 'a', 'x', 'y'); raise exception 'FALHOU: o app chamou notify_person';
  exception when insufficient_privilege then raise notice 'ok: o app não chama notify_person'; end $$;
reset role;

-- ---------- gastos detectados (gastos_detectados.sql) ----------
-- um segundo casal, para conferir que um não enxerga o outro
insert into auth.users values ('00000000-0000-0000-0000-00000000000c','carla@x');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
set role authenticated;
select public.create_couple('Outro casal', 'Carla', 'Davi');
create temp table k_outro as select public.fin_capture_key('a') as token;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
set role authenticated;
create temp table k_beto as select public.fin_capture_key('b') as token;
select pg_temp.check((select token from k_beto) = public.fin_capture_key('b'), 'a chave de uma pessoa não muda sozinha');
select pg_temp.check(length((select token from k_beto)) >= 64, 'a chave é longa');
select pg_temp.check(public.fin_capture_key('x') is null, 'pessoa inválida não ganha chave');
do $$ begin perform * from public.fin_capture_keys; raise exception 'FALHOU: o app leu fin_capture_keys';
  exception when insufficient_privilege then raise notice 'ok: o app não lê as chaves'; end $$;
do $$ begin perform public.fin_capture('x', 1, '', '', ''); raise exception 'FALHOU: o app chamou fin_capture';
  exception when insufficient_privilege then raise notice 'ok: o app não chama fin_capture'; end $$;
reset role;

truncate net.calls;
select pg_temp.check(public.fin_capture((select token from k_beto), 45.9, 'Padaria X', 'Nubank', 'Compra de R$ 45,90 aprovada em PADARIA X') = 'novo', 'gasto detectado entra na caixa');
select pg_temp.check(pg_temp.calls() = 'push:b', 'gasto detectado avisa só a própria pessoa');
select pg_temp.check((select body->>'message' from net.calls) = 'R$ 45,90 em Padaria X. Abra o app para lançar ou descartar.', 'texto do aviso do gasto');
select pg_temp.check(public.fin_capture((select token from k_beto), 45.90, '', 'Google Wallet', '') = 'repetido', 'o mesmo valor logo depois não duplica');
select pg_temp.check(public.fin_capture((select token from k_beto), 12, '', 'Google Wallet', '') = 'novo', 'gasto sem loja entra');
select pg_temp.check(public.fin_capture((select token from k_beto), 12, 'Banca', 'Inter', '') = 'repetido', 'o segundo aviso da mesma compra é repetido');
select pg_temp.check((select merchant from fin_inbox where amount = 12) = 'Banca', 'o aviso repetido completa a loja que faltava');
select pg_temp.check(public.fin_capture('chave-errada', 10, '', '', '') = 'chave', 'chave errada é recusada');
select pg_temp.check(public.fin_capture((select token from k_beto), 0, '', '', '') = 'valor', 'valor zero é recusado');
select pg_temp.check(public.fin_capture((select token from k_outro), 99, 'Loja do outro', '', '') = 'novo', 'o outro casal também recebe');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
set role authenticated;
select pg_temp.check((select count(*) from fin_inbox) = 2 and not exists (select 1 from fin_inbox where merchant = 'Loja do outro'), 'cada casal só vê a própria caixa');
update fin_inbox set status = 'descartado' where amount = 12;
insert into fin_merchant_rules (merchant_key, category_id, casal) values ('padaria x', null, true);
select pg_temp.check((select couple_id = public.my_couple() from fin_merchant_rules where merchant_key = 'padaria x'), 'a regra da loja fica no casal certo');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
set role authenticated;
insert into fin_merchant_rules (merchant_key, casal) values ('padaria x', false);
select pg_temp.check(public.fin_capture_key('a', true) <> (select token from k_outro), 'trocar o endereço gera outra chave');
reset role;
select pg_temp.check(public.fin_capture((select token from k_outro), 5, '', '', '') = 'chave', 'o endereço antigo para de funcionar');

-- ---------- conta fixa paga no cartão ----------
truncate net.calls;
insert into fin_income(couple_id, person, name, amount) select couple_id, 'a', 'Salário', 3000 from people where id = 'b';
insert into fin_income(couple_id, person, name, amount) select couple_id, 'b', 'Salário', 1000 from people where id = 'b';
insert into fin_bills(couple_id, name, amount, due_day, scope, remind_days, active)
  select couple_id, x.name, x.amount, 10, x.scope, 3, true from people, (values ('Netflix', 55.9, 'casal'), ('TotalPass', 89.9, 'b'), ('Naval', 120, 'a')) x(name, amount, scope)
  where people.id = 'b';
select pg_temp.check(public.fin_capture((select token from k_beto), 55.9, 'NETFLIX.COM', 'Nubank', 'Compra de R$ 55,90 aprovada em NETFLIX.COM') = 'conta', 'gasto do cartão com o nome da conta paga a conta');
select pg_temp.check((select count(*) from fin_bill_payments p join fin_bills b on b.id = p.bill_id
  where b.name = 'Netflix' and p.month = to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM')) = 1, 'a conta fica paga no mês');
select pg_temp.check((select scope = 'casal' and paid_by = 'b' and share_a = 0.75 and bill_id is not null and description = 'Netflix'
  from fin_expenses where amount = 55.9), 'o gasto da conta do casal é dividido pela renda e pago por quem usou o cartão');
select pg_temp.check((select status = 'lancado' and expense_id is not null from fin_inbox where merchant = 'NETFLIX.COM'), 'não fica na caixa de revisão');
select pg_temp.check((select body->>'message' from net.calls) = 'Netflix marcada como paga: R$ 55,90 no cartão.', 'aviso de conta paga');
select pg_temp.check(public.fin_capture((select token from k_beto), 55.9, 'NETFLIX.COM', 'Nubank', '') = 'repetido', 'o aviso repetido não paga de novo');
select pg_temp.check(public.fin_capture((select token from k_beto), 92.5, 'Total Pass*Plano', 'Inter', '') = 'conta', 'acha a conta mesmo com espaço e valor um pouco diferente');
select pg_temp.check((select amount from fin_expenses where description = 'TotalPass') = 92.5 and (select scope from fin_expenses where description = 'TotalPass') = 'b', 'usa o valor do cartão e a conta só da pessoa');
select pg_temp.check(public.fin_capture((select token from k_beto), 120, 'NAVAL', 'Inter', '') = 'novo', 'conta só da outra pessoa não é paga');
select pg_temp.check(public.fin_capture((select token from k_beto), 56.9, 'NETFLIX.COM', 'Inter', '') = 'novo', 'conta já paga no mês vira gasto comum');
insert into fin_bills(couple_id, name, amount, due_day, scope, remind_days, active) select couple_id, 'Spotify', 21.9, 10, 'b', 3, true from people where id = 'b';
select pg_temp.check(public.fin_capture((select token from k_beto), 150, 'SPOTIFY', 'Inter', '') = 'novo', 'valor muito diferente não paga a conta');

-- ---------- renda variável (renda_por_mes.sql) ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
set role authenticated;
insert into fin_income_months (income_id, month, amount)
  select id, to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM'), 3000 from fin_income where person = 'b';
select pg_temp.check((select couple_id = public.my_couple() from fin_income_months), 'a renda do mês fica no casal certo');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
set role authenticated;
select pg_temp.check(not exists (select 1 from fin_income_months), 'o outro casal não vê a renda do mês');
reset role;
insert into fin_bills(couple_id, name, amount, due_day, scope, remind_days, active) select couple_id, 'Disney', 40, 10, 'casal', 3, true from people where id = 'b';
select pg_temp.check(public.fin_capture((select token from k_beto), 40, 'DISNEY PLUS', 'Inter', '') = 'conta', 'conta do casal no cartão com renda variável');
select pg_temp.check((select share_a from fin_expenses where description = 'Disney') = 0.5, 'a divisão usa a renda do mês (3.000 e 3.000)');

-- ---------- metas (metas.sql) ----------
insert into fin_goals(couple_id, name, target) select couple_id, 'Viagem', 5000 from people where id = 'b';
select pg_temp.check((select bool_and(scope = 'casal') from fin_goals where name = 'Viagem'), 'meta nova é do casal por padrão');
do $$ begin insert into fin_goals(couple_id, name, target, scope) select couple_id, 'X', 1, 'z' from people where id = 'b'; raise exception 'FALHOU: aceitou meta de ninguém';
  exception when check_violation then raise notice 'ok: meta só do casal, de a ou de b'; end $$;

-- ---------- extrato e fatura importados (importar_ofx.sql) ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
truncate net.calls;
set role authenticated;
insert into fin_bills(name, amount, due_day, scope, remind_days, active) values ('Enel', 300, 5, 'casal', 3, true);
insert into fin_expenses(date, description, amount, paid_by, scope) values ('2026-11-20', 'Feira à mão', 33.3, 'b', 'b');
create temp table imp as select public.fin_import('b', '[
  {"ext_id":"f1|10.00|Padaria","date":"2026-11-03","amount":10,"merchant":"Padaria","source":"Fatura Nubank","raw":"Padaria"},
  {"ext_id":"f2|10.00|Padaria","date":"2026-11-03","amount":10,"merchant":"Padaria","source":"Fatura Nubank","raw":"Padaria"},
  {"ext_id":"e1|298.15|Boleto","date":"2026-11-02","amount":298.15,"merchant":"ENEL DISTRIBUICAO RIO","source":"Extrato Nubank","raw":"Boleto"},
  {"ext_id":"e2|33.30|Feira","date":"2026-11-21","amount":33.3,"merchant":"Feira","source":"Extrato Nubank","raw":"Feira"}
]'::jsonb) as r;
select pg_temp.check((select r from imp) = '{"novos":2,"contas":1,"repetidos":1}'::jsonb, 'importa: 2 novos, a Enel paga e a feira lançada à mão não repete');
select pg_temp.check((select count(*) from fin_inbox where ext_id like 'f%' and status = 'novo' and (detected_at at time zone 'America/Sao_Paulo')::date = '2026-11-03') = 2, 'o gasto entra na caixa com a data do extrato');
select pg_temp.check(exists (select 1 from fin_bill_payments p join fin_bills f on f.id = p.bill_id where f.name = 'Enel' and p.month = '2026-11'), 'a conta fixa fica paga no mês do extrato');
select pg_temp.check(public.fin_import('b', '[{"ext_id":"f1|10.00|Padaria","date":"2026-11-03","amount":10,"merchant":"Padaria"}]'::jsonb) = '{"novos":0,"contas":0,"repetidos":1}'::jsonb, 'importar o mesmo arquivo de novo não duplica');
select pg_temp.check(public.fin_import('b', ('[{"ext_id":"x1|45.90|Padaria X","date":"' || (now() at time zone 'America/Sao_Paulo')::date || '","amount":45.9,"merchant":"PADARIA X"}]')::jsonb)->>'repetidos' = '1', 'o que a notificação já pegou não entra de novo');
reset role;
select pg_temp.check(pg_temp.calls() = '', 'importar não manda aviso no celular');

-- ---------- histórico de preços (historico_precos.sql) ----------
set role authenticated;
insert into shop_prices(item, name, price, date, person) values ('cafe', 'Café', 20, '2026-12-01', 'b');
insert into shop_prices(item, name, price, date, person) values ('cafe', 'Café', 22, '2026-12-01', 'b') on conflict (couple_id, item, date) do update set price = excluded.price;
select pg_temp.check((select array_agg(price) from shop_prices where item = 'cafe') = '{22.00}', 'um preço por item por dia: vale o último');
reset role;
insert into couples(id, name) values ('00000000-0000-0000-0000-0000000000cc', 'Outro') on conflict do nothing;
insert into shop_prices(couple_id, item, name, price, date) values ('00000000-0000-0000-0000-0000000000cc', 'cafe', 'Café', 9, '2026-12-01');
set role authenticated;
select pg_temp.check((select count(*) from shop_prices where item = 'cafe') = 1, 'um casal não vê os preços do outro');
reset role;
