-- Dieta a Dois · Vários casais
-- Cada casal tem o próprio espaço: um casal não vê nem altera nada do outro.
-- Rode este script inteiro no Supabase (SQL Editor → New query → Run).
-- Pode rodar de novo sem problema: nada é apagado.
--
-- O que ele faz:
--   1. Cria as tabelas couples (casais) e couple_members (quem é de qual casal).
--   2. Põe todos os dados que já existem no primeiro casal ("Nosso casal"),
--      junto com todas as contas que já existem hoje.
--   3. Coloca a coluna couple_id em todas as tabelas do app e troca a regra de acesso:
--      cada conta só enxerga as linhas do próprio casal.
--   4. Cria as funções que o app usa para criar um casal novo e entrar com código de convite.
--
-- IMPORTANTE: se algum dia você rodar de novo o script antigo do guia de instalação,
-- rode este aqui logo depois (o script antigo libera o acesso de todos para todos).

create extension if not exists pgcrypto with schema extensions;

-- ---------- casais ----------
create or replace function public.new_invite_code() returns text
language sql volatile set search_path = public, extensions as $$
  select upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 5) || '-' ||
               substr(md5(gen_random_uuid()::text), 1, 5));
$$;

create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Nosso casal',
  invite_code text not null unique default public.new_invite_code(),
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.couple_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index if not exists couple_members_couple on public.couple_members(couple_id);

-- casal de quem está logado
create or replace function public.my_couple() returns uuid
language sql stable security definer set search_path = public as $$
  select couple_id from public.couple_members where user_id = auth.uid();
$$;
revoke all on function public.my_couple() from public, anon;
grant execute on function public.my_couple() to authenticated;

alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
drop policy if exists ver on public.couples;
drop policy if exists mudar on public.couples;
drop policy if exists ver on public.couple_members;
create policy ver on public.couples for select to authenticated using (id = (select public.my_couple()));
create policy mudar on public.couples for update to authenticated using (id = (select public.my_couple())) with check (id = (select public.my_couple()));
create policy ver on public.couple_members for select to authenticated using (couple_id = (select public.my_couple()));

-- ---------- primeiro casal: quem já usa o app hoje ----------
do $$
declare c uuid;
begin
  select id into c from public.couples order by created_at, id limit 1;
  if c is null then
    insert into public.couples (name) values ('Nosso casal') returning id into c;
  end if;
  -- só na primeira vez (enquanto ninguém está em casal nenhum): todas as contas existentes vão para o primeiro casal
  if not exists (select 1 from public.couple_members) then
    insert into public.couple_members (user_id, couple_id) select id, c from auth.users on conflict do nothing;
  end if;
end $$;

-- ---------- separa uma tabela por casal ----------
-- Coloca couple_id, preenche as linhas antigas com o primeiro casal, faz o app preencher sozinho nas novas
-- (padrão = casal de quem está logado), troca as chaves únicas que dependem da pessoa e troca a regra de acesso.
create or replace function public.couple_scope_table(t text) returns void
language plpgsql set search_path = public as $$
declare
  first_c uuid;
  r record;
  cols text;
  pol record;
begin
  if to_regclass('public.' || t) is null then return; end if;

  execute format('alter table public.%I add column if not exists couple_id uuid references public.couples(id) on delete cascade', t);
  -- tabela sem chave primária que está no tempo real não aceita update sem isto
  if exists (select 1 from pg_class c where c.oid = ('public.' || t)::regclass and c.relreplident = 'd')
     and not exists (select 1 from pg_index i where i.indrelid = ('public.' || t)::regclass and i.indisprimary) then
    execute format('alter table public.%I replica identity full', t);
  end if;
  select id into first_c from public.couples order by created_at, id limit 1;
  execute format('update public.%I set couple_id = $1 where couple_id is null', t) using first_c;
  execute format('alter table public.%I alter column couple_id set default public.my_couple()', t);
  execute format('alter table public.%I alter column couple_id set not null', t);
  execute format('create index if not exists %I on public.%I (couple_id)', t || '_couple_idx', t);

  -- chaves únicas que precisam ser "por casal" (ex.: pessoa 'a' existe em todos os casais)
  for r in
    select ic.relname as idxname, con.conname, con.contype,
           array(select a.attname::text
                 from unnest(i.indkey::int2[]) with ordinality k(attnum, ord)
                 join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
                 order by k.ord) as cols
    from pg_index i
    join pg_class ic on ic.oid = i.indexrelid
    left join pg_constraint con on con.conindid = i.indexrelid and con.contype in ('p', 'u') and con.conrelid = i.indrelid
    where i.indrelid = ('public.' || t)::regclass and i.indisunique and i.indexprs is null and i.indpred is null
  loop
    continue when 'couple_id' = any(r.cols);
    continue when not ('person' = any(r.cols)
                       or (t in ('people', 'shopping') and r.cols = array['id'])
                       or (t = 'fin_categories' and r.cols = array['name']));
    select string_agg(quote_ident(c), ', ') into cols from unnest(r.cols) c;
    if r.conname is not null then
      raise notice '%: chave % (%) agora é por casal', t, r.conname, cols;
      execute format('alter table public.%I drop constraint %I cascade', t, r.conname);
      execute format('alter table public.%I add %s (couple_id, %s)', t,
                     case when r.contype = 'p' then 'primary key' else 'unique' end, cols);
    else
      raise notice '%: índice % (%) agora é por casal', t, r.idxname, cols;
      execute format('drop index public.%I', r.idxname);
      execute format('create unique index %I on public.%I (couple_id, %s)', r.idxname, t, cols);
    end if;
  end loop;

  -- acesso: troca todas as regras antigas por "só o próprio casal"
  execute format('alter table public.%I enable row level security', t);
  for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
    execute format('drop policy %I on public.%I', pol.policyname, t);
  end loop;
  execute format('create policy casal on public.%I for all to authenticated using (couple_id = (select public.my_couple())) with check (couple_id = (select public.my_couple()))', t);
end $$;
revoke all on function public.couple_scope_table(text) from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'people','weights','meals','meal_log','shopping','day_types','meal_times','week_plan','day_overrides',
    'workout_plans','plan_exercises','workout_schedule','workout_sets','workout_sessions','recipes_custom','diet_plan',
    'fin_income','fin_categories','fin_expenses','fin_settlements','fin_bills','fin_bill_payments','fin_goals','fin_goal_moves',
    'foods_custom'
  ] loop
    perform public.couple_scope_table(t);
  end loop;
end $$;

-- ---------- criar casal novo / entrar com código ----------
create or replace function public.create_couple(couple_name text, name_a text, name_b text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  c uuid;
  p text;
begin
  if uid is null then raise exception 'Entre na sua conta primeiro.'; end if;
  if exists (select 1 from couple_members where user_id = uid) then
    raise exception 'Esta conta já faz parte de um casal.';
  end if;

  insert into couples (name, created_by)
  values (coalesce(nullif(trim(couple_name), ''), 'Nosso casal'), uid) returning id into c;
  insert into couple_members (user_id, couple_id) values (uid, c);

  insert into people (couple_id, id, name, ntfy_topic) values
    (c, 'a', coalesce(nullif(trim(name_a), ''), 'Ela'), 'dieta-a-dois-' || substr(md5(gen_random_uuid()::text), 1, 14)),
    (c, 'b', coalesce(nullif(trim(name_b), ''), 'Ele'), 'dieta-a-dois-' || substr(md5(gen_random_uuid()::text), 1, 14));

  -- refeições iniciais (cada um pode mudar em Ajustes)
  begin
    foreach p in array array['a', 'b'] loop
      insert into meals (couple_id, person, name, default_time, remind, position) values
        (c, p, 'Café da manhã', '07:00', true, 1),
        (c, p, 'Almoço', '12:00', true, 2),
        (c, p, 'Lanche', '16:00', true, 3),
        (c, p, 'Jantar', '19:30', true, 4);
    end loop;
  exception when others then raise notice 'refeições iniciais não criadas: %', sqlerrm;
  end;

  -- categorias de gastos iniciais
  begin
    insert into fin_categories (couple_id, name, position) values
      (c,'Mercado',1),(c,'Casa',2),(c,'Contas',3),(c,'Transporte',4),(c,'Lazer',5),(c,'Saúde',6),(c,'Restaurante',7),(c,'Outros',8);
  exception when others then raise notice 'categorias iniciais não criadas: %', sqlerrm;
  end;

  return c;
end $$;

create or replace function public.join_couple(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c uuid;
  clean text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if uid is null then raise exception 'Entre na sua conta primeiro.'; end if;
  if exists (select 1 from couple_members where user_id = uid) then
    raise exception 'Esta conta já faz parte de um casal.';
  end if;
  select id into c from couples where replace(invite_code, '-', '') = clean;
  if c is null then raise exception 'Código de convite não encontrado. Confira e tente de novo.'; end if;
  if (select count(*) from couple_members where couple_id = c) >= 2 then
    raise exception 'Este casal já tem duas contas.';
  end if;
  insert into couple_members (user_id, couple_id) values (uid, c);
  return c;
end $$;

create or replace function public.new_couple_invite() returns text
language plpgsql security definer set search_path = public as $$
declare c uuid := public.my_couple(); code text;
begin
  if c is null then raise exception 'Você ainda não está em um casal.'; end if;
  update couples set invite_code = public.new_invite_code() where id = c returning invite_code into code;
  return code;
end $$;

revoke all on function public.create_couple(text, text, text) from public, anon;
revoke all on function public.join_couple(text) from public, anon;
revoke all on function public.new_couple_invite() from public, anon;
grant execute on function public.create_couple(text, text, text) to authenticated;
grant execute on function public.join_couple(text) to authenticated;
grant execute on function public.new_couple_invite() to authenticated;
grant execute on function public.new_invite_code() to authenticated;

-- ---------- lembretes de contas: cada casal só avisa o próprio casal ----------
do $$
begin
  if to_regclass('public.fin_bills') is null then return; end if;
  -- se o avisos_por_casal.sql já rodou, a versão dele (ntfy + notificação direta) fica
  if to_regprocedure('public.notify_person(uuid,text,text,text,jsonb,integer)') is not null then return; end if;
  execute $f$
  create or replace function public.fin_bill_reminders() returns int
  language plpgsql security definer set search_path = public, extensions as $body$
  declare
    today date := (now() at time zone 'America/Sao_Paulo')::date;
    r record;
    due date;
    days int;
    topic text;
    sent int := 0;
    msg text;
  begin
    for r in select * from fin_bills where active loop
      due := make_date(extract(year from today)::int, extract(month from today)::int,
               least(r.due_day, extract(day from (date_trunc('month', today) + interval '1 month - 1 day'))::int));
      days := due - today;
      continue when days <> r.remind_days and days <> 0;
      continue when exists (select 1 from fin_bill_payments p where p.bill_id = r.id and p.month = to_char(today, 'YYYY-MM'));
      msg := r.name || ' (R$ ' || translate(to_char(r.amount, 'FM999,999,990.00'), ',.', '.,') || ') '
             || case when days = 0 then 'vence hoje.' when days = 1 then 'vence amanhã.' else 'vence em ' || days || ' dias, dia ' || to_char(due, 'DD/MM') || '.' end;
      for topic in
        select pp.ntfy_topic from people pp
        where coalesce(pp.ntfy_topic, '') <> ''
          and (to_jsonb(pp) ->> 'couple_id') is not distinct from (to_jsonb(r) ->> 'couple_id')
          and (r.scope = 'casal' or pp.id = r.scope)
      loop
        perform net.http_post(
          url := 'https://ntfy.sh',
          body := jsonb_build_object('topic', topic, 'title', 'Conta a pagar', 'message', msg, 'tags', jsonb_build_array('moneybag')),
          headers := '{"Content-Type":"application/json"}'::jsonb
        );
        sent := sent + 1;
      end loop;
    end loop;
    return sent;
  end $body$;
  $f$;
end $$;

-- ---------- conferência ----------
-- 1) Tabelas do banco que este script não conhece (se aparecer alguma, me mande o nome).
select 'tabela não separada por casal' as aviso, c.relname as nome
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname not in ('couples','couple_members','people','weights','meals','meal_log','shopping','day_types','meal_times',
    'week_plan','day_overrides','workout_plans','plan_exercises','workout_schedule','workout_sets','workout_sessions',
    'recipes_custom','diet_plan','fin_income','fin_categories','fin_expenses','fin_settlements','fin_bills',
    'fin_bill_payments','fin_goals','fin_goal_moves','foods_custom','push_subscriptions','app_secrets',
    'fin_capture_keys','fin_inbox','fin_merchant_rules','fin_income_months','shop_prices')
union all
-- 2) Funções antigas (ex.: lembretes de refeição e de treino) que procuram a pessoa só por 'a'/'b'.
--    Com mais de um casal, elas precisam olhar também o couple_id. Se aparecer alguma aqui,
--    rode:  select pg_get_functiondef('public.NOME_DA_FUNCAO'::regproc);  e me mande o resultado.
select 'função para revisar', p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosrc ~* '\m(people|meals|meal_log|workout_schedule|workout_sets|shopping)\M'
  and p.prosrc !~* 'couple_id'
  and p.proname not in ('couple_scope_table','create_couple','join_couple','new_couple_invite','my_couple','new_invite_code');
