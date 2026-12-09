-- Record of the two read-only functions HQ (/pipeline/hq) uses for build progress (9 Dec 2026).
-- Totals only: no titles, names or notes leave either database. Applied by Claude through the Supabase connector.

-- 1. My LabOS project (dvuhgeiedujgrzytjtli): My LabOS outreach and onboarding builds, and the BrandIn30 build.
--    Callable with the project's publishable key (MYLABOS_SUPABASE_KEY on Railway). due_days = days dated before today.
create or replace function public.hq_build_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with t as (select (now() at time zone 'Asia/Kolkata')::date as d),
  mm as (select coalesce(m.project, 'outreach') as project, m.day, m.status, m.planned_on from public.ops_milestones m),
  mt as (select coalesce(m.project, 'outreach') as project, k.status from public.ops_tasks k left join public.ops_milestones m on m.day = k.day)
  select jsonb_build_object(
    'today', (select d from t),
    'mylabos_outreach', (select jsonb_build_object(
        'days', count(*), 'done_days', count(*) filter (where status = 'done'),
        'due_days', count(*) filter (where planned_on < (select d from t)),
        'start', min(planned_on), 'end', max(planned_on),
        'tasks', (select count(*) from mt where project = 'outreach'),
        'tasks_done', (select count(*) from mt where project = 'outreach' and status = 'done'))
      from mm where project = 'outreach'),
    'mylabos_onboarding', (select jsonb_build_object(
        'days', count(*), 'done_days', count(*) filter (where status = 'done'),
        'due_days', count(*) filter (where planned_on < (select d from t)),
        'start', min(planned_on), 'end', max(planned_on),
        'tasks', (select count(*) from mt where project = 'onboarding'),
        'tasks_done', (select count(*) from mt where project = 'onboarding' and status = 'done'))
      from mm where project = 'onboarding'),
    'brandin30', (select jsonb_build_object(
        'days', count(*), 'done_days', count(*) filter (where status = 'done'),
        'due_days', count(*) filter (where planned_on < (select d from t)),
        'start', min(planned_on), 'end', max(planned_on),
        'tasks', (select count(*) from brandin30.ops_tasks),
        'tasks_done', (select count(*) from brandin30.ops_tasks where status = 'done'))
      from brandin30.ops_milestones)
  );
$$;
revoke all on function public.hq_build_status() from public;
grant execute on function public.hq_build_status() to anon, authenticated, service_role;

-- 2. TrueVisible project (rmrauejublipukulnjou): Falkan's build board. Only the Growth OS server (service role) may call it.
--    A day counts as done when all its tasks are done.
create or replace function public.hq_falkan_build()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'days', jsonb_array_length(b.data->'days'),
    'done_days', (select count(*) from jsonb_array_elements(b.data->'days') x
                  where coalesce((x->>'done')::int, 0) >= jsonb_array_length(coalesce(x->'tasks', '[]'::jsonb))),
    'tasks', (select coalesce(sum(jsonb_array_length(coalesce(x->'tasks', '[]'::jsonb))), 0) from jsonb_array_elements(b.data->'days') x),
    'tasks_done', (select coalesce(sum(least(coalesce((x->>'done')::int, 0), jsonb_array_length(coalesce(x->'tasks', '[]'::jsonb)))), 0) from jsonb_array_elements(b.data->'days') x),
    'updated_at', b.updated_at)
  from falkan.build_board b where b.id = 'main';
$$;
revoke all on function public.hq_falkan_build() from public, anon, authenticated;
grant execute on function public.hq_falkan_build() to service_role;
