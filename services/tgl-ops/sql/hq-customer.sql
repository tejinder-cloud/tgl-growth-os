-- services/tgl-ops/sql/hq-customer.sql
-- Customer sign-in for The Growth Lab HQ (11 Dec 2026). Record of what was applied to the TrueVisible Supabase project
-- (migration hq_customer_signin). Customers are the emails in hq.access; they are never added to
-- PIPELINE_ALLOWED_EMAILS. They get a one-time email link (15 minutes, at most 3 per 15 minutes) and then see only
-- the products of the brands they were given. All functions are for the service role only.

create table if not exists hq.login_links (
  token_hash text primary key,
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists login_links_email_created on hq.login_links (email, created_at);
alter table hq.login_links enable row level security;

-- A one-time sign-in link for an email that has HQ access; null otherwise (or when asked too often).
create or replace function public.hq_login_link_create(p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_token text;
begin
  if v_email = '' or length(v_email) > 200 then return null; end if;
  if not exists (
    select 1 from hq.access a join hq.products p on p.brand = a.brand and p.product = a.product
    where a.email = v_email and not coalesce(p.owner_only, false)) then
    return null;
  end if;
  if (select count(*) from hq.login_links l where l.email = v_email and l.created_at > now() - interval '15 minutes') >= 3 then
    return null;
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into hq.login_links (token_hash, email, expires_at)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), v_email, now() + interval '15 minutes');
  delete from hq.login_links where expires_at < now() - interval '7 days';
  return jsonb_build_object('token', v_token, 'email', v_email);
end;
$$;

-- Uses a link once. Returns the email, or null when the link is unknown, used, expired or the access was removed.
create or replace function public.hq_login_link_use(p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_email text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  update hq.login_links l set used_at = now()
  where l.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and l.used_at is null and l.expires_at > now()
  returning l.email into v_email;
  if v_email is null then return null; end if;
  if not exists (select 1 from hq.access a where a.email = v_email) then return null; end if;
  return v_email;
end;
$$;

-- What one customer may open: their brands and, per brand, only the products they were given.
create or replace function public.hq_customer(p_email text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', b.slug, 'name', b.name, 'tagline', b.tagline,
    'products', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'product', p.product, 'status', p.status, 'note', p.note, 'role', a.role,
        'url', case when p.product = 'truevisible' and p.url like 'https://%' then p.url end,
        'hq_url', case
          when p.product = 'truesocial' and p.config ? 'tabs' then '/hq/truesocial/' || b.slug
          when p.product = 'truelead' and p.status = 'live' then '/hq/truelead/' || b.slug end
      ) order by array_position(array['truelead', 'truesocial', 'truevisible'], p.product)), '[]'::jsonb)
      from hq.access a join hq.products p on p.brand = a.brand and p.product = a.product
      where a.email = lower(trim(p_email)) and a.brand = b.slug and not coalesce(p.owner_only, false))
  ) order by b.sort), '[]'::jsonb)
  from hq.brands b
  where exists (select 1 from hq.access a join hq.products p on p.brand = a.brand and p.product = a.product
                where a.email = lower(trim(p_email)) and a.brand = b.slug and not coalesce(p.owner_only, false));
$$;

-- The customer's role for one brand product, or null when they have no access to it.
create or replace function public.hq_customer_role(p_email text, p_brand text, p_product text)
returns text language sql stable security definer set search_path = '' as $$
  select a.role from hq.access a join hq.products p on p.brand = a.brand and p.product = a.product
  where a.email = lower(trim(p_email)) and a.brand = p_brand and a.product = p_product and not coalesce(p.owner_only, false);
$$;

-- TrueLead hand-off: a one-time TrueLead sign-in link for a customer who has TrueLead for this brand and a TrueLead
-- account. Null otherwise. Uses TrueLead's own links (falkan.login_links), so the session is TrueLead's.
create or replace function public.hq_truelead_handoff(p_email text, p_brand text)
returns text language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if public.hq_customer_role(p_email, p_brand, 'truelead') is null then return null; end if;
  v := public.falkan_login_link_create(p_email);
  return v ->> 'token';
end;
$$;

revoke all on function public.hq_login_link_create(text), public.hq_login_link_use(text), public.hq_customer(text),
  public.hq_customer_role(text, text, text), public.hq_truelead_handoff(text, text) from public, anon, authenticated;
grant execute on function public.hq_login_link_create(text), public.hq_login_link_use(text), public.hq_customer(text),
  public.hq_customer_role(text, text, text), public.hq_truelead_handoff(text, text) to service_role;
