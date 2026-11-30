-- Dieta a Dois · Finanças do casal
-- Rode este script inteiro uma vez no Supabase (SQL Editor → New query → Run).
-- Pode rodar de novo sem problema: nada é apagado.

-- ---------- tabelas ----------
create table if not exists fin_income (
  id bigint generated always as identity primary key,
  person text not null check (person in ('a','b')),
  name text not null,
  amount numeric(12,2) not null check (amount >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists fin_categories (
  id bigint generated always as identity primary key,
  name text not null unique,
  position int not null default 0,
  monthly_limit numeric(12,2)
);

create table if not exists fin_expenses (
  id bigint generated always as identity primary key,
  date date not null,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  category_id bigint references fin_categories(id) on delete set null,
  paid_by text not null check (paid_by in ('a','b')),
  scope text not null default 'casal' check (scope in ('casal','a','b')),
  share_a numeric(5,4) check (share_a between 0 and 1),
  bill_id bigint,
  created_at timestamptz not null default now()
);
create index if not exists fin_expenses_date on fin_expenses(date);

create table if not exists fin_settlements (
  id bigint generated always as identity primary key,
  date date not null,
  from_person text not null check (from_person in ('a','b')),
  to_person text not null check (to_person in ('a','b')),
  amount numeric(12,2) not null check (amount > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists fin_bills (
  id bigint generated always as identity primary key,
  name text not null,
  amount numeric(12,2) not null check (amount >= 0),
  due_day int not null check (due_day between 1 and 31),
  category_id bigint references fin_categories(id) on delete set null,
  scope text not null default 'casal' check (scope in ('casal','a','b')),
  remind_days int not null default 3 check (remind_days between 0 and 15),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists fin_bill_payments (
  id bigint generated always as identity primary key,
  bill_id bigint not null references fin_bills(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  expense_id bigint references fin_expenses(id) on delete set null,
  paid_at timestamptz not null default now(),
  unique (bill_id, month)
);

create table if not exists fin_goals (
  id bigint generated always as identity primary key,
  name text not null,
  target numeric(12,2) not null check (target > 0),
  deadline date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists fin_goal_moves (
  id bigint generated always as identity primary key,
  goal_id bigint not null references fin_goals(id) on delete cascade,
  person text not null check (person in ('a','b')),
  date date not null,
  amount numeric(12,2) not null check (amount <> 0),
  created_at timestamptz not null default now()
);

-- Categorias iniciais (só entram se ainda não existirem)
insert into fin_categories (name, position) values
  ('Mercado',1),('Casa',2),('Contas',3),('Transporte',4),('Lazer',5),('Saúde',6),('Restaurante',7),('Outros',8)
on conflict (name) do nothing;

-- ---------- acesso (mesma regra das outras tabelas: quem está logado acessa) ----------
do $$
declare t text;
begin
  foreach t in array array['fin_income','fin_categories','fin_expenses','fin_settlements','fin_bills','fin_bill_payments','fin_goals','fin_goal_moves'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists casal on %I', t);
    execute format('create policy casal on %I for all to authenticated using (true) with check (true)', t);
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------- lembretes de contas pelo ntfy ----------
-- Manda aviso X dias antes do vencimento (remind_days) e no próprio dia,
-- só se a conta daquele mês ainda não foi marcada como paga.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create or replace function fin_bill_reminders() returns int
language plpgsql security definer set search_path = public, extensions as $$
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
    -- vencimento deste mês (dia 31 vira o último dia do mês)
    due := make_date(extract(year from today)::int, extract(month from today)::int,
             least(r.due_day, extract(day from (date_trunc('month', today) + interval '1 month - 1 day'))::int));
    days := due - today;
    continue when days <> r.remind_days and days <> 0;
    continue when exists (select 1 from fin_bill_payments p where p.bill_id = r.id and p.month = to_char(today, 'YYYY-MM'));
    msg := r.name || ' (R$ ' || translate(to_char(r.amount, 'FM999,999,990.00'), ',.', '.,') || ') '
           || case when days = 0 then 'vence hoje.' when days = 1 then 'vence amanhã.' else 'vence em ' || days || ' dias, dia ' || to_char(due, 'DD/MM') || '.' end;
    for topic in
      select ntfy_topic from people
      where coalesce(ntfy_topic, '') <> '' and (r.scope = 'casal' or id = r.scope)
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
end $$;

-- Todo dia às 9h de Brasília (12h UTC)
select cron.unschedule(jobid) from cron.job where jobname = 'fin-bill-reminders';
select cron.schedule('fin-bill-reminders', '0 12 * * *', 'select fin_bill_reminders()');
