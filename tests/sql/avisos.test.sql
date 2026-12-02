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
