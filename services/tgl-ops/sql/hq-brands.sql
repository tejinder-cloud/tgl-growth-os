-- Record of the read-only function HQ (/pipeline/hq) uses for its Brands section (11 Dec 2026).
-- Applied by Claude through the Supabase connector in the TrueVisible project (rmrauejublipukulnjou), where the
-- hq schema keeps each brand, the products it has (TrueLead, TrueSocial, TrueVisible) and customer access.
-- Only the service role may call it: HQ reads it server-side with SUPABASE_SERVICE_ROLE_KEY. It returns totals and
-- counts only, never customer email addresses, lead names or post text.
create or replace function public.hq_brands()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', b.slug, 'name', b.name, 'tagline', b.tagline,
    'logins', (select count(distinct a.email) from hq.access a where a.brand = b.slug),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product', p.product, 'status', p.status, 'note', p.note,
        'url', case when p.url like '/%' then 'https://falkanmedia.com' || p.url else p.url end,
        'hq_url', case when p.product = 'truesocial' and p.config ? 'tabs' then '/pipeline/truesocial/' || b.slug end,
        'stats', case
          when p.product = 'truesocial' and b.falkan_client is not null then jsonb_build_object(
            'queued', (select count(*) from falkan.social_posts s where s.client_id = b.falkan_client and s.status = 'queued' and not s.rejected and s.scheduled_at > now()),
            'posted_7d', (select count(*) from falkan.social_posts s where s.client_id = b.falkan_client and s.status = 'posted' and s.posted_at > now() - interval '7 days'),
            'failed_7d', (select count(*) from falkan.social_posts s where s.client_id = b.falkan_client and (s.fb_error is not null or s.ig_error is not null) and s.scheduled_at > now() - interval '7 days'))
          when p.product = 'truelead' and b.falkan_client is not null then jsonb_build_object(
            'leads_7d', (select count(*) from falkan.leads l where l.client_id = b.falkan_client and l.received_at > now() - interval '7 days'),
            'hot_7d', (select count(*) from falkan.leads l where l.client_id = b.falkan_client and l.received_at > now() - interval '7 days' and l.score_band = 'hot'))
        end) order by array_position(array['truelead', 'truesocial', 'truevisible'], p.product))
      from hq.products p where p.brand = b.slug), '[]'::jsonb)
  ) order by b.sort), '[]'::jsonb)
  from hq.brands b;
$$;

revoke all on function public.hq_brands() from public, anon, authenticated;
grant execute on function public.hq_brands() to service_role;
