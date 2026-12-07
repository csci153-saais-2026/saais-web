-- System Admin accounts that also hold department roles (staging bug 4).
-- Runs in its own rolled-back transaction; person 1 is the only active admin.
do $$
declare
  staff_3 uuid := '00000003-0000-4000-8000-000000000000';
  head_6 uuid := '00000006-0000-4000-8000-000000000000';
  faculty uuid := (select (value->>'id')::uuid from test.records where name='faculty');
  department uuid := (select (value->>'id')::uuid from test.records where name='department');
  faculty_b uuid := (select (value->>'id')::uuid from test.records where name='faculty_b');
  department_b uuid := (select (value->>'id')::uuid from test.records where name='department_b');
  failed boolean;
begin
  perform test.login(1);

  -- Bug 4: an admin account can also hold Adviser and Department Head roles. The edit form
  -- sends the chosen organization with every role, including System Admin.
  perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', staff_3), jsonb_build_object(
    'role', 'admin', 'faculty_id', faculty, 'department_id', department,
    'role_assignments', jsonb_build_array(
      jsonb_build_object('role', 'admin', 'faculty_id', faculty, 'department_id', department),
      jsonb_build_object('role', 'adviser', 'faculty_id', faculty, 'department_id', department),
      jsonb_build_object('role', 'department_head', 'faculty_id', faculty, 'department_id', department))));
  perform test.assert(exists(select 1 from public.role_assignment where profile_id = staff_3 and role = 'admin'
    and faculty_id is null and department_id is null), 'admin grant stays institution-wide');
  perform test.assert(exists(select 1 from public.role_assignment where profile_id = staff_3 and role = 'adviser'
    and faculty_id = faculty and department_id = department), 'adviser grant keeps its scope');
  perform test.assert(exists(select 1 from public.role_assignment where profile_id = staff_3 and role = 'department_head'
    and department_id = department), 'department head grant keeps its scope');
  perform test.assert((select role = 'admin' and faculty_id = faculty and department_id = department
    from public.profile where id = staff_3), 'admin account keeps its optional organization');

  -- Bug 4: an admin account without departmental roles, with and without an organization.
  perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', head_6), jsonb_build_object(
    'role', 'admin', 'faculty_id', faculty_b, 'department_id', department_b,
    'role_assignments', jsonb_build_array(jsonb_build_object('role', 'admin'))));
  perform test.assert((select count(*) = 1 from public.role_assignment where profile_id = head_6 and role = 'admin'
    and faculty_id is null and department_id is null), 'admin-only account has one institution-wide grant');
  perform test.assert((select faculty_id = faculty_b and department_id = department_b from public.profile where id = head_6),
    'admin-only account can keep an organization');
  perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', head_6), jsonb_build_object(
    'role', 'admin', 'faculty_id', null, 'department_id', null,
    'role_assignments', jsonb_build_array(jsonb_build_object('role', 'admin'))));
  perform test.assert((select faculty_id is null and department_id is null from public.profile where id = head_6),
    'admin-only account can have no organization');

  -- Bug 4: the account's department must belong to its faculty.
  failed := false;
  begin
    perform public.matt_operation('updateProfile', jsonb_build_object('profile_id', head_6), jsonb_build_object(
      'role', 'admin', 'faculty_id', faculty_b, 'department_id', department,
      'role_assignments', jsonb_build_array(jsonb_build_object('role', 'admin'))));
  exception when sqlstate 'PT400' then failed := true;
  end;
  perform test.assert(failed, 'mismatched admin organization is rejected');
end $$;
