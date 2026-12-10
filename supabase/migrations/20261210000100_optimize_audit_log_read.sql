create index if not exists audit_log_entry_recent
  on public.audit_log_entry (created_at desc, id desc);

-- Keep one authorization-aware row lookup for display data. The security-invoker
-- view relies on the table RLS policy, and the helper also checks access for
-- safe direct invocation.
drop view if exists saais_api.audit_log_entry;
drop function if exists saais_private.audit_display(uuid);
drop function if exists saais_private.audit_reason(uuid);

create function saais_private.audit_display(p_entry uuid)
returns table(
  student_name text,
  student_number text,
  target_label text,
  old_value jsonb,
  new_value jsonb,
  reason text
)
language sql stable security definer set search_path = pg_catalog as $$
  select left(s.full_name, 150),
    s.student_number,
    left(nullif(concat_ws(' · ', s.student_number, s.full_name), ''), 250),
    case when saais_private.can_read_department(null, array['admin']) then r.old_value end,
    case when saais_private.can_read_department(null, array['admin']) then r.new_value end,
    case
      when r.entity_type = 'adviser_assignment'
        and r.action in ('reassignAdviser', 'bulkReassignAdvisers')
        and not saais_private.can_read_student(r.student_id, array['department_head', 'dean', 'admin'])
      then null
      else r.reason
    end
  from public.audit_log_entry r
  left join public.profile s on s.id = r.student_id
  where r.id = p_entry
    and saais_private.can_read_audit_entry(r.id);
$$;

revoke all on function saais_private.audit_display(uuid) from public, anon, authenticated;
grant execute on function saais_private.audit_display(uuid) to authenticated;

create view saais_api.audit_log_entry with (security_barrier = true, security_invoker = true) as
select r.id, r.actor_id, r.actor_name, r.actor_role, r.student_id,
  display.student_name, display.student_number, display.target_label,
  r.action, r.action_category, r.entity_type, r.entity_id,
  left(coalesce(display.reason, r.action), 1000) as details_summary,
  display.old_value, display.new_value, display.reason, r.created_at
from public.audit_log_entry r
cross join lateral saais_private.audit_display(r.id) display;

grant select on saais_api.audit_log_entry to authenticated;
