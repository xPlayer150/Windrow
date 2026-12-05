-- Windrow: organizations, profiles and roles for Supabase Auth.
--
-- Run once in the Supabase SQL editor (or `supabase db push`). Safe to read top to bottom:
--   1. organizations: one per municipality or team. Members see only their own.
--   2. profiles: one per auth user, created by a trigger at sign-up.
--   3. Roles: admin, coordinator, viewer. Users can't change their own role or organization;
--      only an admin of the same organization can, through set_member_role().
--   4. Invite codes: only admins can read or rotate them. A new user who signs up with a
--      valid code joins that organization as a viewer. A new user who names an organization
--      instead creates it and becomes its first admin.

-- 1. Organizations -----------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create function public.new_invite_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
$$;

alter table public.organizations alter column invite_code set default public.new_invite_code();

-- 2. Profiles ----------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  email text not null,
  full_name text not null default '' check (char_length(full_name) <= 120),
  job_title text not null default '' check (char_length(job_title) <= 80),
  -- A small image as a data URL; the app shows initials when this is null.
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 200000),
  role text not null default 'viewer' check (role in ('admin', 'coordinator', 'viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_organization_id_idx on public.profiles (organization_id);

-- Helpers used by policies. SECURITY DEFINER so they can read profiles without
-- recursing through the profiles policies; they only ever look at the caller's own row.
create function public.my_organization_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select organization_id from public.profiles where id = (select auth.uid());
$$;

create function public.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

-- 3. Sign-up trigger -----------------------------------------------------------

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  code text := upper(replace(trim(coalesce(meta ->> 'invite_code', '')), '-', ''));
  org_name text := trim(coalesce(meta ->> 'organization_name', ''));
  org uuid;
  new_role text;
begin
  if code <> '' then
    select id into org from public.organizations where invite_code = code;
    if org is null then
      raise exception 'Invalid invite code' using errcode = 'P0001';
    end if;
    new_role := 'viewer';
  elsif char_length(org_name) >= 2 then
    insert into public.organizations (name) values (left(org_name, 120)) returning id into org;
    new_role := 'admin';
  else
    raise exception 'An organization name or invite code is required' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, organization_id, email, full_name, job_title, role)
  values (
    new.id,
    org,
    coalesce(new.email, ''),
    left(trim(coalesce(meta ->> 'full_name', '')), 120),
    left(trim(coalesce(meta ->> 'job_title', '')), 80),
    new_role
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Keep the profile email in step when a user changes it in Auth.
create function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, ''), updated_at = now() where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute procedure public.handle_user_email_change();

-- 4. Row level security --------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;

-- Column privileges: members may read an organization's id and name, never its invite code;
-- users may edit only their own name, title and picture, never their role or organization.
revoke all on public.organizations from anon, authenticated;
revoke all on public.profiles from anon, authenticated;
grant select (id, name, created_at) on public.organizations to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, job_title, avatar_url, updated_at) on public.profiles to authenticated;

create policy "Members can see their organization"
  on public.organizations for select
  to authenticated
  using (id = (select public.my_organization_id()));

create policy "Members can see profiles in their organization"
  on public.profiles for select
  to authenticated
  using (organization_id = (select public.my_organization_id()));

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- 5. Admin functions -------------------------------------------------------------

create function public.set_member_role(member_id uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_org uuid := public.my_organization_id();
  target_org uuid;
  target_role text;
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'Only an administrator can change roles' using errcode = '42501';
  end if;
  if new_role not in ('admin', 'coordinator', 'viewer') then
    raise exception 'Unknown role %', new_role using errcode = '22023';
  end if;
  select organization_id, role into target_org, target_role from public.profiles where id = member_id;
  if target_org is null or target_org <> caller_org then
    raise exception 'That person is not in your organization' using errcode = '42501';
  end if;
  if target_role = 'admin' and new_role <> 'admin'
     and (select count(*) from public.profiles where organization_id = caller_org and role = 'admin') <= 1 then
    raise exception 'An organization needs at least one administrator' using errcode = 'P0001';
  end if;
  update public.profiles set role = new_role, updated_at = now() where id = member_id;
end;
$$;

create function public.get_invite_code()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'Only an administrator can see the invite code' using errcode = '42501';
  end if;
  return (select invite_code from public.organizations where id = public.my_organization_id());
end;
$$;

create function public.rotate_invite_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  code text;
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'Only an administrator can change the invite code' using errcode = '42501';
  end if;
  update public.organizations set invite_code = public.new_invite_code()
    where id = public.my_organization_id()
    returning invite_code into code;
  return code;
end;
$$;

revoke all on function public.set_member_role(uuid, text) from public, anon;
revoke all on function public.get_invite_code() from public, anon;
revoke all on function public.rotate_invite_code() from public, anon;
revoke all on function public.my_organization_id() from public, anon;
revoke all on function public.my_role() from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_user_email_change() from public, anon, authenticated;
revoke all on function public.new_invite_code() from public, anon, authenticated;
grant execute on function public.set_member_role(uuid, text) to authenticated;
grant execute on function public.get_invite_code() to authenticated;
grant execute on function public.rotate_invite_code() to authenticated;
grant execute on function public.my_organization_id() to authenticated;
grant execute on function public.my_role() to authenticated;
