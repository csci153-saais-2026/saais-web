-- System Admins changing their own roles (staging bug 3). Runs in its own
-- rolled-back transaction, starting with person 1 as the only active admin and
-- ending with person 2 as it.
do $$
declare
  admin_1 uuid := '00000001-0000-4000-8000-000000000000';
  head_2 uuid := '00000002-0000-4000-8000-000000000000';
  faculty uuid := (select (value->>'id')::uuid from test.records where name='faculty');
  department uuid := (select (value->>'id')::uuid from test.records where name='department');
  failed boolean;
begin
  perform test.login(1);

  -- Bug 3: an admin still cannot change their own account status.
  failed := false;
  begin
    perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', admin_1), '{"status":"disabled"}');
  exception when sqlstate 'PT403' then failed := true;
  end;
  perform test.assert(failed, 'own account status change is rejected');

  -- Bug 3: the only active System Admin cannot remove their own admin role.
  failed := false;
  begin
    perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', admin_1), jsonb_build_object(
      'role', 'adviser', 'role_assignments', jsonb_build_array(
        jsonb_build_object('role', 'adviser', 'faculty_id', faculty, 'department_id', department))));
  exception when sqlstate 'PT409' then failed := true;
  end;
  perform test.assert(failed, 'last active admin cannot demote themselves');
  perform test.assert(exists(select 1 from public.role_assignment where profile_id = admin_1 and role = 'admin'),
    'last admin keeps the admin grant');

  -- Bug 3: an admin can add a role to their own account.
  perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', admin_1), jsonb_build_object(
    'role', 'admin', 'role_assignments', jsonb_build_array(
      jsonb_build_object('role', 'admin'),
      jsonb_build_object('role', 'adviser', 'faculty_id', faculty, 'department_id', department))));
  perform test.assert(exists(select 1 from public.role_assignment where profile_id = admin_1 and role = 'adviser'),
    'admin can add a role to their own account');

  -- With a second active admin, the first can remove their own admin role.
  perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', head_2), jsonb_build_object(
    'role', 'department_head', 'role_assignments', jsonb_build_array(
      jsonb_build_object('role', 'department_head', 'department_id', department),
      jsonb_build_object('role', 'admin'))));
  perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', admin_1), jsonb_build_object(
    'role', 'adviser', 'role_assignments', jsonb_build_array(
      jsonb_build_object('role', 'adviser', 'faculty_id', faculty, 'department_id', department))));
  perform test.assert(not exists(select 1 from public.role_assignment where profile_id = admin_1 and role = 'admin'),
    'admin can remove their own admin role when another active admin exists');
  perform test.assert((select role = 'adviser' from public.profile where id = admin_1), 'self-demoted primary role saved');

  -- The demoted account loses admin access immediately.
  failed := false;
  begin
    perform public.matt_operation('listAccounts');
  exception when sqlstate 'PT403' then failed := true;
  end;
  perform test.assert(failed, 'self-demoted account can no longer use admin operations');

  -- Person 2 is now the last active admin and cannot remove their own admin role.
  perform test.login(2);
  failed := false;
  begin
    perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', head_2), jsonb_build_object(
      'role', 'department_head', 'role_assignments', jsonb_build_array(
        jsonb_build_object('role', 'department_head', 'department_id', department))));
  exception when sqlstate 'PT409' then failed := true;
  end;
  perform test.assert(failed, 'new last active admin cannot demote themselves');
end $$;
