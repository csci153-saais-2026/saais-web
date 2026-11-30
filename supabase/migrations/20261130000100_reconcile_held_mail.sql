create or replace function public.saais_claim_email(p_allowed_recipients text[])
returns table (id uuid, kind text, lease uuid, email text, subject text, message text, token text)
language plpgsql security definer set search_path = pg_catalog as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(531201, 3);
  delete from saais_private.invite_email m using public.profile p
  where p.id = m.profile_id and (p.status <> 'invited' or p.invitation_status <> 'pending'
    or p.invitation_expires_at <= now() or (m.attempts >= 8 and m.available_at <= now() and m.dispatch_message_id is null));
  update public.notification n set email_delivery_status = 'skipped'
  from public.profile p
  where n.recipient_id = p.id and n.email_delivery_status = 'pending' and p.status <> 'active';
  update public.notification n set email_delivery_status = 'failed'
  from saais_private.notification_email m
  where m.notification_id = n.id and n.email_delivery_status = 'pending'
    and m.attempts >= 8 and m.available_at <= now() and m.dispatch_message_id is null;

  return query
  with candidates as (
    select m.id from saais_private.invite_email m
    join public.profile p on p.id = m.profile_id
    where m.available_at <= now() and m.attempts < 8 and m.dispatch_message_id is null
      and lower(btrim(p.email)) ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@vsu[.]edu[.]ph$'
      and (p_allowed_recipients is null or lower(btrim(p.email)) = any(p_allowed_recipients))
    order by m.available_at, m.id limit 12
  ), claimed as (
    update saais_private.invite_email m set
      available_at = now() + interval '2 minutes', lease = gen_random_uuid(), attempts = m.attempts + 1
    from candidates c where m.id = c.id returning m.*
  )
  select m.id, 'invitation'::text, m.lease, p.email, 'Set up your SAAIS account'::text, null::text, m.token
  from claimed m join public.profile p on p.id = m.profile_id;

  return query
  with candidates as (
    select n.id from public.notification n
    left join saais_private.notification_email m on m.notification_id = n.id
    join public.profile p on p.id = n.recipient_id
    where n.email_delivery_status = 'pending' and m.dispatch_message_id is null
      and coalesce(m.available_at <= now() and m.attempts < 8, true)
      and lower(btrim(p.email)) ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@vsu[.]edu[.]ph$'
      and (p_allowed_recipients is null or lower(btrim(p.email)) = any(p_allowed_recipients))
    order by n.created_at, n.id limit 12
  ), claimed as (
    insert into saais_private.notification_email as m(notification_id, available_at, lease, attempts)
    select c.id, now() + interval '2 minutes', gen_random_uuid(), 1 from candidates c
    on conflict (notification_id) do update set
      available_at = excluded.available_at, lease = excluded.lease, attempts = m.attempts + 1
    returning m.notification_id, m.lease
  )
  select n.id, 'notification'::text, m.lease, p.email, 'A new SAAIS notification'::text,
    'Sign in to SAAIS to read your new notification.'::text, null::text
  from claimed m join public.notification n on n.id = m.notification_id
  join public.profile p on p.id = n.recipient_id where p.status = 'active';
end;
$$;


-- Reclaim ambiguous sends only after the original lease and an additional
-- reconciliation delay have passed. Every claimant receives a fresh lease.
create function public.saais_claim_held_email(p_allowed_recipients text[])
returns table (id uuid, kind text, lease uuid, message_id text)
language plpgsql security definer set search_path = pg_catalog as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(531201, 3);
  return query
  with candidates as (
    select m.id from saais_private.invite_email m
    join public.profile p on p.id = m.profile_id
    where m.dispatch_message_id is not null and m.available_at < now() - interval '8 minutes'
      and p.status = 'invited' and p.invitation_status = 'pending'
      and p.invitation_expires_at > now()
      and lower(btrim(p.email)) ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@vsu[.]edu[.]ph$'
      and (p_allowed_recipients is null or lower(btrim(p.email)) = any(p_allowed_recipients))
    order by m.available_at, m.id limit 12
  ), claimed as (
    update saais_private.invite_email m set lease = gen_random_uuid(),
      available_at = now() + interval '2 minutes'
    from candidates c where m.id = c.id
    returning m.id, m.lease, m.dispatch_message_id
  )
  select c.id, 'invitation'::text, c.lease, c.dispatch_message_id from claimed c;
  return query
  with candidates as (
    select m.notification_id from saais_private.notification_email m
    join public.notification n on n.id = m.notification_id
    join public.profile p on p.id = n.recipient_id
    where m.dispatch_message_id is not null and m.available_at < now() - interval '8 minutes'
      and n.email_delivery_status = 'pending' and p.status = 'active'
      and lower(btrim(p.email)) ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@vsu[.]edu[.]ph$'
      and (p_allowed_recipients is null or lower(btrim(p.email)) = any(p_allowed_recipients))
    order by m.available_at, m.notification_id limit 12
  ), claimed as (
    update saais_private.notification_email m set lease = gen_random_uuid(),
      available_at = now() + interval '2 minutes'
    from candidates c where m.notification_id = c.notification_id
    returning m.notification_id, m.lease, m.dispatch_message_id
  )
  select c.notification_id, 'notification'::text, c.lease, c.dispatch_message_id from claimed c;
end;
$$;
revoke all on function public.saais_claim_held_email(text[]) from public, anon, authenticated;
grant execute on function public.saais_claim_held_email(text[]) to service_role;

-- Authentication deferrals use the existing eight-attempt limit.
create or replace function public.saais_finish_email(p_id uuid, p_kind text, p_lease uuid, p_outcome text)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  n integer;
begin
  perform pg_advisory_xact_lock(531201, 3);
  if p_outcome is null or p_outcome not in ('sent','retry','failed','deferred','held') then
    perform saais_private.fail(400, 'Invalid delivery outcome.');
  end if;
  if p_kind = 'invitation' then
    if p_outcome = 'deferred' then
      update saais_private.invite_email set
        lease = null, available_at = now() + interval '1 minute'
      where id = p_id and lease = p_lease and dispatch_message_id is null;
    elsif p_outcome = 'held' then
      update saais_private.invite_email set lease = null
      where id = p_id and lease = p_lease and dispatch_message_id is not null;
    elsif p_outcome = 'retry' then
      update saais_private.invite_email set lease = null, dispatch_message_id = null,
        available_at = now() + make_interval(mins => least(60, 2 ^ attempts::integer)::integer)
      where id = p_id and lease = p_lease;
    else
      delete from saais_private.invite_email where id = p_id and lease = p_lease;
    end if;
  elsif p_kind = 'notification' then
    if p_outcome = 'deferred' then
      update saais_private.notification_email set
        lease = null, available_at = now() + interval '1 minute'
      where notification_id = p_id and lease = p_lease and dispatch_message_id is null;
    elsif p_outcome = 'held' then
      update saais_private.notification_email set lease = null
      where notification_id = p_id and lease = p_lease and dispatch_message_id is not null;
    else
      update saais_private.notification_email set lease = null, dispatch_message_id = null,
        available_at = now() + make_interval(mins => least(60, 2 ^ attempts::integer)::integer)
      where notification_id = p_id and lease = p_lease returning attempts into n;
      if found and (p_outcome <> 'retry' or n >= 8) then
        update public.notification set email_delivery_status = case when p_outcome = 'sent' then 'sent' else 'failed' end
        where id = p_id and email_delivery_status = 'pending';
      end if;
    end if;
  end if;
end;
$$;

