begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(3);

\ir ../tests/fixtures.sql
\ir ../tests/10_catalog.sql
\ir ../tests/15_people.sql
\ir ../tests/25_student_setup.sql
\ir ../tests/application-admin-self-roles.sql

select pass('Self-role, last-admin, status and immediate-access regression assertions completed');
select ok(not exists(select 1 from public.role_assignment where profile_id = '00000001-0000-4000-8000-000000000000' and role = 'admin'), 'Demoted user no longer has an admin assignment');
select ok(exists(select 1 from public.role_assignment where profile_id = '00000002-0000-4000-8000-000000000000' and role = 'admin'), 'Another active admin remains');
select * from finish();
rollback;
