-- Dieta a Dois · Avisos do ntfy separados por casal
-- Rode depois do casais.sql (SQL Editor → New query → cole tudo → Run).
-- Pode rodar de novo sem problema.
-- Cada aviso (compra, refeição e treino) só vai para os celulares do próprio casal.

-- Aviso "fulano comprou tal item": só para a outra pessoa do mesmo casal
create or replace function public.notify_purchase() returns trigger
language plpgsql security definer set search_path = public, extensions as $function$
declare
  quem text;
  outro record;
begin
  if new.bought and not coalesce(old.bought, false) and new.bought_by is not null then
    select name into quem from public.people
    where couple_id = new.couple_id and id = new.bought_by;
    for outro in
      select ntfy_topic from public.people
      where couple_id = new.couple_id and id <> new.bought_by and ntfy_topic is not null
    loop
      perform net.http_post(
        url := 'https://ntfy.sh',
        body := jsonb_build_object(
          'topic', outro.ntfy_topic,
          'title', 'Lista de compras',
          'message', coalesce(quem, 'Alguém') || ' comprou: ' || new.name,
          'tags', jsonb_build_array('shopping_cart')
        )
      );
    end loop;
  end if;
  return new;
end $function$;

-- Lembretes de refeição e de treino: cada pessoa recebe só os do próprio casal
create or replace function public.send_reminders() returns void
language plpgsql security definer set search_path = public, extensions as $function$
declare
  r record;
  v_agora timestamp := (now() at time zone 'America/Sao_Paulo');
  v_hoje date := v_agora::date;
  v_dow int := extract(dow from v_agora)::int;
  v_hhmm text := to_char(v_agora, 'HH24:MI');
begin
  for r in
    select m.name as refeicao,
           to_char(coalesce(mt.time, m.default_time), 'HH24:MI') as hora,
           p.ntfy_topic as topico
    from public.meals m
    join public.people p on p.couple_id = m.couple_id and p.id = m.person
    left join public.day_overrides o on o.couple_id = m.couple_id and o.person = m.person and o.date = v_hoje
    left join public.week_plan w on w.couple_id = m.couple_id and w.person = m.person and w.dow = v_dow
    left join public.meal_times mt on mt.meal_id = m.id
         and mt.day_type_id = coalesce(o.day_type_id, w.day_type_id)
    where m.remind
      and p.ntfy_topic is not null
      and to_char(coalesce(mt.time, m.default_time), 'HH24:MI') = v_hhmm
      and not exists (
        select 1 from public.meal_log l
        where l.slot_id = m.id and l.date = v_hoje
      )
  loop
    perform net.http_post(
      url := 'https://ntfy.sh',
      body := jsonb_build_object(
        'topic', r.topico,
        'title', 'Hora de comer: ' || r.refeicao,
        'message', 'Está na hora (' || r.hora || '). Depois registre no app o horário em que comeu.',
        'tags', jsonb_build_array('fork_and_knife'),
        'priority', 4
      )
    );
  end loop;

  for r in
    select coalesce(pl.name, 'Treino') as treino,
           to_char(s.time, 'HH24:MI') as hora,
           p.ntfy_topic as topico
    from public.workout_schedule s
    join public.people p on p.couple_id = s.couple_id and p.id = s.person
    left join public.workout_plans pl on pl.id = s.plan_id
    where s.remind
      and p.ntfy_topic is not null
      and s.dow = v_dow
      and to_char(s.time, 'HH24:MI') = v_hhmm
      and not exists (
        select 1 from public.workout_sets ws
        where ws.couple_id = s.couple_id and ws.person = s.person and ws.date = v_hoje
      )
  loop
    perform net.http_post(
      url := 'https://ntfy.sh',
      body := jsonb_build_object(
        'topic', r.topico,
        'title', 'Hora do treino: ' || r.treino,
        'message', 'Treino marcado para ' || r.hora || '. Abra o app e registre suas séries.',
        'tags', jsonb_build_array('muscle'),
        'priority', 4
      )
    );
  end loop;
end $function$;

-- Teste: deve rodar sem erro (só manda aviso se for exatamente a hora de algum lembrete)
select public.send_reminders();
