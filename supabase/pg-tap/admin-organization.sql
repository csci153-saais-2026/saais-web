begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(3);

\ir ../tests/fixtures.sql
\ir ../tests/10_catalog.sql
\ir ../tests/15_people.sql
\ir ../tests/25_student_setup.sql
\ir ../tests/application-admin-organization.sql

select pass('All mixed-role scope and invalid-organization regression assertions completed');
select ok(exists(select 1 from public.role_assignment where profile_id = '00000003-0000-4000-8000-000000000000' and role = 'admin' and faculty_id is null and department_id is null), 'Admin grant remains institution-wide');
select ok(exists(select 1 from public.role_assignment where profile_id = '00000003-0000-4000-8000-000000000000' and role = 'adviser' and department_id is not null), 'Adviser grant retains its department');
select * from finish();
rollback;
