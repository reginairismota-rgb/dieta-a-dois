-- Dieta a Dois · Dieta padrão
-- Rode este script inteiro uma vez no Supabase (SQL Editor → New query → Run).
-- Pode rodar de novo sem problema: nada é apagado.

create table if not exists diet_plan (
  id bigint generated always as identity primary key,
  person text not null check (person in ('a','b')),
  meal text not null,              -- nome da refeição (o mesmo de Ajustes, Horários das refeições)
  food text not null,
  qty text not null default '',
  kcal numeric(7,1) not null default 0 check (kcal >= 0),
  protein numeric(6,1) not null default 0 check (protein >= 0),
  carbs numeric(6,1) not null default 0 check (carbs >= 0),
  fat numeric(6,1) not null default 0 check (fat >= 0),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists diet_plan_person on diet_plan(person, meal);

-- acesso: se o casais.sql já foi rodado, cada casal só vê a própria dieta;
-- senão, mesma regra das outras tabelas (quem está logado acessa)
do $$ begin
  if to_regprocedure('public.couple_scope_table(text)') is not null then
    perform public.couple_scope_table('diet_plan');
  else
    alter table diet_plan enable row level security;
    drop policy if exists casal on diet_plan;
    create policy casal on diet_plan for all to authenticated using (true) with check (true);
  end if;
end $$;
do $$ begin
  alter publication supabase_realtime add table diet_plan;
exception when duplicate_object then null;
end $$;
