-- A pending request whose source curriculum is no longer current cannot be
-- approved, but the Department Head must still be able to reject it.
do $$declare student uuid:='00000005-0000-4000-8000-000000000000'; version uuid; target uuid; transfer
    uuid; before_org jsonb; result jsonb;
begin
  select (value->>'id')::uuid into version from test.records where name='version';
  select (value->>'id')::uuid into target from test.records where name='target_version';
  before_org:=saais_private.organization(student);
  perform test.assert((before_org->>'curriculum_version_id')::uuid=target,
      '40_curriculum should leave the student on the target curriculum');
  -- Same shape as the seeded staging row: endorsed from an old curriculum to the one already assigned.
  insert into public.curriculum_transfer_request(student_id,from_curriculum_version_id,
      to_curriculum_version_id,endorsed_by,endorsement_note,carried_units)
    values(student,version,target,'00000004-0000-4000-8000-000000000000','Stale endorsement',0)
        returning id into transfer;
  perform test.login(2);
  perform test.expect('PT409','decideCurriculumTransfer',jsonb_build_object('transfer_id',transfer),
      '{"decision":"approved"}');
  perform test.assert((select t.status='pending' from public.curriculum_transfer_request t where
      t.id=transfer),'blocked approval changed the request');
  result:=test.call('decideCurriculumTransfer',jsonb_build_object('transfer_id',transfer),
      '{"decision":"rejected","decision_note":"Source curriculum is no longer current"}');
  perform test.assert(result->>'status'='rejected','stale request was not rejected');
  perform test.assert((select t.status='rejected' and t.decided_at is not null from
      public.curriculum_transfer_request t where t.id=transfer),'rejection was not stored');
  perform test.assert(saais_private.organization(student)=before_org,
      'rejection changed the assignment');
  perform test.expect('PT409','decideCurriculumTransfer',jsonb_build_object('transfer_id',transfer),
      '{"decision":"rejected","decision_note":"Again"}');
end$$;
