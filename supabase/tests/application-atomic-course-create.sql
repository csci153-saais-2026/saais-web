do $$
declare
  department uuid := (select (value->>'id')::uuid from test.records where name='department');
  version uuid := (select (value->>'id')::uuid from test.records where name='version');
  created jsonb;
begin
  perform test.login(1);
  created := test.call('createCourse','{}', jsonb_build_object('department_id',department,'code','ATOMIC-OK',
    'title','Atomic course','units',3,'initial_curriculum_slot',jsonb_build_object('curriculum_version_id',version,'year_level',7,'term_sequence',1,'slot_type','required')));
  perform test.assert(exists(select 1 from public.curriculum_term_course s join public.curriculum_term t on t.id=s.curriculum_term_id
    where s.course_id=(created->>'id')::uuid and t.curriculum_version_id=version and t.year_level=7), 'Course and term slot are created together');
  begin
    perform test.call('createCourse','{}', jsonb_build_object('department_id',department,'code','ATOMIC-FAIL',
      'title','Rejected atomic course','units',3,'initial_curriculum_slot',jsonb_build_object('curriculum_version_id',version,'year_level',8,'term_sequence',1,'slot_type','elective')));
    raise exception 'Invalid fixed elective slot was accepted';
  exception when sqlstate 'PT400' then null;
  end;
  perform test.assert(not exists(select 1 from public.course where code='ATOMIC-FAIL')
    and not exists(select 1 from public.curriculum_term where curriculum_version_id=version and year_level=8),
    'Failure rolls back both course and newly created term');
end $$;
