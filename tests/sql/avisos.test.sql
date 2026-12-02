-- Testa os avisos (ntfy + notificação direta) depois de rodar todos os scripts. Qualquer falha interrompe com erro.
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
