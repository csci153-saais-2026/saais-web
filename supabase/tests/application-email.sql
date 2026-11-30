do $$
#variable_conflict use_variable
declare
  student uuid := '00000005-0000-4000-8000-000000000000';
  message_id uuid;
  first_lease uuid;
  later_lease uuid;
  original_email text;
  test_email text := 'mail-fixture@vsu.edu.ph';
begin
  select email into original_email from public.profile where id = student;
  insert into public.notification(recipient_id,kind,event_type,title,body,email_delivery_status)
  values(student,'person','adviser_assigned','Private notification','Private fixture text','pending')
  returning id into message_id;
  update public.profile set email = 'outsider@example.test' where id = student;
  perform test.assert(not exists(select 1 from public.saais_claim_email(null) c where c.id = message_id),
    'Production claims do not lease outside recipients');
  perform test.assert(not exists(select 1 from public.saais_claim_email(array['outsider@example.test']) c where c.id = message_id),
    'An explicit allowlist cannot bypass the institutional domain');
  update public.profile set email = test_email where id = student;
  perform test.assert(not exists(select 1 from public.saais_claim_email(array[]::text[]) c where c.id = message_id),
    'An empty allowlist claims no mail');
  perform test.assert(not exists(select 1 from public.saais_claim_email(array['unapproved@example.test']) c where c.id = message_id),
    'An unapproved address is not leased');
  perform test.assert((select email_delivery_status = 'pending' from public.notification where id = message_id)
    and not exists(select 1 from saais_private.notification_email where notification_id = message_id),
    'An unapproved notification stays pending without spending an attempt');
  select c.lease into first_lease from public.saais_claim_email(
    array[(select lower(email) from public.profile where id = student)]
  ) c where c.id = message_id;
  perform test.assert(first_lease is not null, 'Correcting the allowlist makes held mail immediately claimable');
  perform test.assert(not exists(select 1 from public.saais_claim_email(null) c where c.id = message_id),
    'An active lease prevents duplicate delivery');
  perform public.saais_finish_email(message_id,'notification',first_lease,'deferred');
  perform test.assert((select attempts = 1 and lease is null from saais_private.notification_email
    where notification_id = message_id), 'OAuth deferral consumes an attempt');
  update saais_private.notification_email set available_at = now() - interval '1 second'
    where notification_id = message_id;
  select c.lease into first_lease from public.saais_claim_email(null) c where c.id = message_id;
  perform test.assert(public.saais_start_email(message_id,'notification',first_lease,'fixture@saais.example'),
    'The current lease can reserve the first delivery');
  perform public.saais_finish_email(message_id,'notification',first_lease,'retry');
  perform test.assert(not exists(select 1 from public.saais_claim_email(null) c where c.id = message_id),
    'A retry backs off before reclaiming the message');
  update saais_private.notification_email set available_at = now() - interval '1 second'
    where notification_id = message_id;
  select c.lease into later_lease from public.saais_claim_email(null) c where c.id = message_id;
  perform test.assert(later_lease is not null and later_lease <> first_lease, 'A recovered delivery gets a fresh lease');
  perform public.saais_finish_email(message_id,'notification',first_lease,'sent');
  perform test.assert((select email_delivery_status = 'pending' from public.notification where id = message_id),
    'A stale completion cannot replace the current lease');
  perform test.assert(not public.saais_start_email(message_id,'notification',first_lease,'fixture@saais.example'),
    'A stale worker cannot reserve a new dispatch');
  perform test.assert(public.saais_start_email(message_id,'notification',later_lease,'fixture@saais.example'),
    'A known provider rejection permits another dispatch after backoff');
  perform test.assert(not public.saais_start_email(message_id,'notification',later_lease,'fixture@saais.example'),
    'A lease can reserve at most one dispatch');
  update saais_private.notification_email set available_at = now() - interval '1 second'
    where notification_id = message_id;
  perform test.assert(not exists(select 1 from public.saais_claim_email(null) c where c.id = message_id),
    'An interrupted dispatch cannot be reclaimed even after its lease expires');
  perform public.saais_finish_email(message_id,'notification',later_lease,'sent');
  perform test.assert((select email_delivery_status = 'sent' from public.notification where id = message_id),
    'The current worker can record success after its lease expires');
  insert into public.notification(recipient_id,kind,event_type,title,body,email_delivery_status)
  values(student,'person','adviser_assigned','Ambiguous delivery','Private fixture text','pending')
  returning id into message_id;
  select c.lease into later_lease from public.saais_claim_email(null) c where c.id = message_id;
  perform test.assert(public.saais_start_email(message_id,'notification',later_lease,'fixture@saais.example'),
    'A new notification can reserve its dispatch');
  perform public.saais_finish_email(message_id,'notification',later_lease,'held');
  update saais_private.notification_email set available_at = now() - interval '1 second'
    where notification_id = message_id;
  perform test.assert(not exists(select 1 from public.saais_claim_email(null) c where c.id = message_id),
    'An ambiguous result remains held for reconciliation');
  perform test.assert((select dispatch_message_id = 'fixture@saais.example' and lease is null
    from saais_private.notification_email where notification_id = message_id),
    'The held delivery retains its provider lookup ID');
  update saais_private.notification_email set available_at = now() - interval '9 minutes'
    where notification_id = message_id;
  update public.profile set email = 'outsider@example.test' where id = student;
  perform test.assert(not exists(select 1 from public.saais_claim_held_email(null) c where c.id = message_id),
    'Held mail recovery does not lease outside recipients');
  update public.profile set email = test_email where id = student;
  select c.lease into first_lease from public.saais_claim_held_email(null) c where c.id = message_id;
  perform test.assert(first_lease is not null and first_lease <> later_lease,
    'A held message receives a fresh reconciliation lease');
  perform test.assert(not exists(select 1 from public.saais_claim_held_email(null) c where c.id = message_id),
    'An active reconciliation lease prevents duplicate claims');
  perform public.saais_finish_email(message_id,'notification',later_lease,'sent');
  perform test.assert((select email_delivery_status = 'pending' from public.notification where id = message_id),
    'A stale sender cannot complete a reconciliation lease');
  perform public.saais_finish_email(message_id,'notification',first_lease,'sent');
  perform test.assert((select email_delivery_status = 'sent' from public.notification where id = message_id),
    'A matching Gmail search completes the notification');
  perform test.assert(not has_function_privilege('authenticated','public.saais_claim_email(text[])', 'EXECUTE'),
    'Browser callers cannot claim or see delivery payloads');
  perform test.assert(not has_function_privilege(
    'authenticated','public.saais_start_email(uuid,text,uuid,text)', 'EXECUTE'),
    'Browser callers cannot reserve deliveries');
  update public.profile set email = original_email where id = student;
end;
$$;
