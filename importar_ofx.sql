-- A Dois · Importar extrato e fatura (.ofx) para a caixa de revisão ("Gastos detectados")
-- Rode depois do gastos_detectados.sql (SQL Editor → New query → cole tudo → Run).
-- Pode rodar de novo sem problema: nada é apagado.
--
-- Como funciona: o app lê o arquivo .ofx no celular (js/ofx.js), escolhe o que é gasto e manda tudo para fin_import().
-- Cada gasto entra uma vez só (ext_id), o que a notificação do banco já pegou não entra de novo, e conta fixa
-- reconhecida já fica paga, como no fin_capture(). Importar não manda aviso no celular.

do $$
begin
  if to_regclass('public.fin_inbox') is null or to_regprocedure('public.fin_match_key(text)') is null then
    raise exception 'Rode antes o gastos_detectados.sql.';
  end if;
end $$;

alter table public.fin_inbox add column if not exists ext_id text;
create unique index if not exists fin_inbox_ext on public.fin_inbox (couple_id, person, ext_id) where ext_id is not null;

-- Conta fixa que bate com a loja e o valor (a mesma regra do fin_capture): o nome da conta (ao menos 4 letras)
-- aparece no nome da loja, a conta é do casal ou da pessoa, ainda não foi paga no mês e o valor bate
-- (diferença de até 25% ou R$ 5; conta com valor 0 aceita qualquer valor).
create or replace function public.fin_bill_match(p_couple uuid, p_person text, p_merchant text, p_amount numeric, p_month text)
returns bigint language sql stable set search_path = public as $function$
  select f.id from public.fin_bills f
  where f.couple_id = p_couple and f.active and f.scope in ('casal', p_person)
    and length(public.fin_match_key(p_merchant)) >= 4
    and length(public.fin_match_key(f.name)) >= 4 and position(public.fin_match_key(f.name) in public.fin_match_key(p_merchant)) > 0
    and (f.amount = 0 or abs(f.amount - p_amount) <= greatest(f.amount * 0.25, 5))
    and not exists (select 1 from public.fin_bill_payments p where p.bill_id = f.id and p.month = p_month)
  order by abs(f.amount - p_amount), length(f.name) desc, f.id
  limit 1
$function$;
revoke all on function public.fin_bill_match(uuid, text, text, numeric, text) from public, anon, authenticated;

-- App: importa os gastos de um arquivo para a caixa de revisão de uma pessoa do próprio casal.
-- p_rows: [{ext_id, date (AAAA-MM-DD), amount, merchant, source, raw}]. Responde {novos, contas, repetidos}.
-- Repetido: o mesmo ext_id já importado, ou um gasto da mesma pessoa com o mesmo valor a até 1 dia de distância
-- que já está no app (veio pela notificação ou foi lançado à mão). Cada gasto que já está no app desconta um só.
create or replace function public.fin_import(p_person text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $function$
declare
  c uuid := public.my_couple();
  r jsonb;
  v numeric(12,2);
  d date;
  m text;
  used_ib bigint[] := '{}';
  used_ex bigint[] := '{}';
  hit bigint;
  bid bigint;
  b record;
  sa numeric;
  ex_id bigint;
  n_new int := 0;
  n_bill int := 0;
  n_dup int := 0;
begin
  if c is null or p_person not in ('a','b') or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'importação inválida';
  end if;
  for r in select * from jsonb_array_elements(p_rows) limit 2000 loop
    v := round((r->>'amount')::numeric, 2);
    d := (r->>'date')::date;
    m := left(coalesce(r->>'merchant', ''), 80);
    continue when v is null or v <= 0 or d is null or coalesce(r->>'ext_id', '') = '';
    -- já importado antes
    if exists (select 1 from public.fin_inbox where couple_id = c and person = p_person and ext_id = r->>'ext_id') then
      n_dup := n_dup + 1; continue;
    end if;
    -- já veio pela notificação do banco
    select id into hit from public.fin_inbox
    where couple_id = c and person = p_person and ext_id is null and amount = v and not (id = any(used_ib))
      and abs((detected_at at time zone 'America/Sao_Paulo')::date - d) <= 1
    order by abs((detected_at at time zone 'America/Sao_Paulo')::date - d), id limit 1;
    if found then used_ib := used_ib || hit; n_dup := n_dup + 1; continue; end if;
    -- já lançado à mão (gasto que não veio da caixa de revisão)
    select e.id into hit from public.fin_expenses e
    where e.couple_id = c and e.paid_by = p_person and e.amount = v and not (e.id = any(used_ex))
      and abs(e.date - d) <= 1
      and not exists (select 1 from public.fin_inbox i where i.expense_id = e.id)
    order by abs(e.date - d), e.id limit 1;
    if found then used_ex := used_ex || hit; n_dup := n_dup + 1; continue; end if;
    -- conta fixa: lança e marca como paga
    bid := public.fin_bill_match(c, p_person, m, v, to_char(d, 'YYYY-MM'));
    if bid is not null then
      select * into b from public.fin_bills where id = bid;
      sa := null;
      if b.scope = 'casal' then
        if to_regprocedure('public.fin_share_a(uuid,text)') is not null then
          sa := public.fin_share_a(c, to_char(d, 'YYYY-MM'));
        else
          select case when coalesce(sum(amount), 0) > 0 then round(coalesce(sum(amount) filter (where person = 'a'), 0) / sum(amount), 4) else 0.5 end
          into sa from public.fin_income where couple_id = c and active;
        end if;
      end if;
      begin
        insert into public.fin_expenses (couple_id, date, description, amount, category_id, paid_by, scope, share_a, bill_id)
        values (c, d, b.name, v, b.category_id, p_person, case when b.scope = 'casal' then 'casal' else p_person end, sa, b.id)
        returning id into ex_id;
        insert into public.fin_bill_payments (couple_id, bill_id, month, expense_id) values (c, b.id, to_char(d, 'YYYY-MM'), ex_id);
        insert into public.fin_inbox (couple_id, person, amount, merchant, source, raw_text, detected_at, status, expense_id, ext_id)
        values (c, p_person, v, m, left(coalesce(r->>'source', ''), 40), left(coalesce(r->>'raw', ''), 500),
                (d + time '12:00') at time zone 'America/Sao_Paulo', 'lancado', ex_id, r->>'ext_id');
        used_ex := used_ex || ex_id;
        n_bill := n_bill + 1;
        continue;
      exception when unique_violation then
        null; -- paga ao mesmo tempo pelo app: segue como gasto comum para revisão
      end;
    end if;
    insert into public.fin_inbox (couple_id, person, amount, merchant, source, raw_text, detected_at, ext_id)
    values (c, p_person, v, m, left(coalesce(r->>'source', ''), 40), left(coalesce(r->>'raw', ''), 500),
            (d + time '12:00') at time zone 'America/Sao_Paulo', r->>'ext_id');
    n_new := n_new + 1;
  end loop;
  return jsonb_build_object('novos', n_new, 'contas', n_bill, 'repetidos', n_dup);
end $function$;
revoke all on function public.fin_import(text, jsonb) from public, anon;
grant execute on function public.fin_import(text, jsonb) to authenticated;

-- Aviso no celular: o mesmo do gastos_detectados.sql, mas calado para o que veio de um arquivo importado.
create or replace function public.notify_fin_inbox() returns trigger
language plpgsql security definer set search_path = public, extensions as $function$
begin
  if coalesce(to_jsonb(new)->>'ext_id', '') <> '' then return new; end if;
  if new.status = 'novo' and public.can_notify(new.couple_id, new.person) then
    perform public.notify_person(new.couple_id, new.person, 'Gasto detectado',
      'R$ ' || translate(to_char(new.amount, 'FM999,999,990.00'), ',.', '.,')
        || case when new.merchant <> '' then ' em ' || new.merchant else '' end
        || '. Abra o app para lançar ou descartar.',
      jsonb_build_array('moneybag'));
  elsif new.status = 'lancado' and new.expense_id is not null and public.can_notify(new.couple_id, new.person) then
    -- conta fixa reconhecida no cartão (fin_capture)
    perform public.notify_person(new.couple_id, new.person, 'Conta paga',
      e.description || ' marcada como paga: R$ ' || translate(to_char(new.amount, 'FM999,999,990.00'), ',.', '.,') || ' no cartão.',
      jsonb_build_array('white_check_mark'))
    from public.fin_expenses e where e.id = new.expense_id and e.bill_id is not null;
  end if;
  return new;
end $function$;
revoke all on function public.notify_fin_inbox() from public, anon, authenticated;
