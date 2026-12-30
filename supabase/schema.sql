-- =====================================================================
-- TWINS FIRE — Esquema Postgres + Auth + RLS para Supabase (Plan Gratis)
-- Incluye: TO authenticated, (select auth.uid()), WITH CHECK y RPCs seguras
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1. Perfil público mínimo (sin email ni datos sensibles en rankings)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Agente' check (char_length(display_name) between 1 and 40),
  weight_kg numeric(5,2) default 75 check (weight_kg between 25 and 300),
  goal text default 'recomp' check (goal in ('gain','lose','recomp','endurance')),
  streak_days integer not null default 0 check (streak_days >= 0),
  updated_at timestamptz not null default now()
);

-- 2. Rutina semanal sincronizada (privada)
create table if not exists public.routines (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- 3. Sesiones de entrenamiento (privadas; los rankings usan RPC agregada)
create table if not exists public.workouts (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  label text not null,
  duration_min integer not null default 0,
  total_volume numeric(10,2) not null default 0,
  cardio_min integer not null default 0,
  sets_completed integer not null default 0,
  exercises jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists workouts_date_idx on public.workouts (user_id, date desc);

-- 4. Comidas registradas (ESTRÍCTAMENTE privadas)
create table if not exists public.meals (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  meal_type text not null,
  kcal integer not null default 0,
  protein_g numeric(6,1) not null default 0,
  carbs_g numeric(6,1) not null default 0,
  fat_g numeric(6,1) not null default 0,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists meals_date_idx on public.meals (user_id, date desc);

-- 5. Ligas privadas y miembros (invitaciones por código)
create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 50),
  invite_code text unique not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists leagues_owner_idx on public.leagues (owner_id);

create table if not exists public.league_members (
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index if not exists league_members_user_idx on public.league_members (user_id);

-- =====================================================================
-- Row Level Security (RLS) + GRANTS explícitos
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.routines enable row level security;
alter table public.workouts enable row level security;
alter table public.meals enable row level security;
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;

revoke all on public.profiles, public.routines, public.workouts, public.meals, public.leagues, public.league_members from anon;
grant select, insert, update, delete on public.profiles, public.routines, public.workouts, public.meals to authenticated;
grant select, insert, delete on public.leagues to authenticated;
grant select, delete on public.league_members to authenticated;

-- Helper privado sin recursión en RLS de league_members
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_league_member(p_league_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.league_members
    where league_id = p_league_id and user_id = p_user_id
  );
$$;
revoke all on function private.is_league_member(uuid, uuid) from public, anon;
grant execute on function private.is_league_member(uuid, uuid) to authenticated;

-- Profiles
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Routines
drop policy if exists "routines_select_own" on public.routines;
drop policy if exists "routines_insert_own" on public.routines;
drop policy if exists "routines_update_own" on public.routines;
drop policy if exists "routines_delete_own" on public.routines;
create policy "routines_select_own" on public.routines
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "routines_insert_own" on public.routines
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "routines_update_own" on public.routines
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "routines_delete_own" on public.routines
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Workouts
drop policy if exists "workouts_select_own" on public.workouts;
drop policy if exists "workouts_insert_own" on public.workouts;
drop policy if exists "workouts_update_own" on public.workouts;
drop policy if exists "workouts_delete_own" on public.workouts;
create policy "workouts_select_own" on public.workouts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "workouts_insert_own" on public.workouts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "workouts_update_own" on public.workouts
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "workouts_delete_own" on public.workouts
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Meals
drop policy if exists "meals_select_own" on public.meals;
drop policy if exists "meals_insert_own" on public.meals;
drop policy if exists "meals_update_own" on public.meals;
drop policy if exists "meals_delete_own" on public.meals;
create policy "meals_select_own" on public.meals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "meals_insert_own" on public.meals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "meals_update_own" on public.meals
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "meals_delete_own" on public.meals
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Leagues
drop policy if exists "leagues_select_member" on public.leagues;
drop policy if exists "leagues_insert_owner" on public.leagues;
drop policy if exists "leagues_delete_owner" on public.leagues;
create policy "leagues_select_member" on public.leagues
  for select to authenticated using (
    owner_id = (select auth.uid())
    or private.is_league_member(id, (select auth.uid()))
  );
create policy "leagues_insert_owner" on public.leagues
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "leagues_delete_owner" on public.leagues
  for delete to authenticated using (owner_id = (select auth.uid()));

-- League Members (sin recursión usando helper en schema private)
drop policy if exists "league_members_select" on public.league_members;
drop policy if exists "league_members_leave" on public.league_members;
create policy "league_members_select" on public.league_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or private.is_league_member(league_id, (select auth.uid()))
  );
create policy "league_members_leave" on public.league_members
  for delete to authenticated using (user_id = (select auth.uid()));

-- =====================================================================
-- RPCs seguras (solo usuarios autenticados; no exponen emails ni comidas)
-- =====================================================================
create or replace function public.create_league(p_name text)
returns public.leagues
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_league public.leagues;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if char_length(trim(p_name)) < 2 then raise exception 'Nombre de liga demasiado corto'; end if;
  v_code := 'TP-' || upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 5));
  insert into public.leagues(name, invite_code, owner_id)
  values (trim(p_name), v_code, v_uid)
  returning * into v_league;
  insert into public.league_members(league_id, user_id)
  values (v_league.id, v_uid) on conflict do nothing;
  return v_league;
end;
$$;
revoke all on function public.create_league(text) from public, anon;
grant execute on function public.create_league(text) to authenticated;

create or replace function public.join_league_by_code(p_code text)
returns public.leagues
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_league public.leagues;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select * into v_league from public.leagues where upper(invite_code) = upper(trim(p_code));
  if not found then raise exception 'Código de liga no encontrado'; end if;
  insert into public.league_members(league_id, user_id)
  values (v_league.id, v_uid) on conflict do nothing;
  return v_league;
end;
$$;
revoke all on function public.join_league_by_code(text) from public, anon;
grant execute on function public.join_league_by_code(text) to authenticated;

create or replace function public.get_league_leaderboard(p_league_id uuid, p_days integer default 7)
returns table (
  user_id uuid,
  display_name text,
  sessions bigint,
  relative_volume numeric,
  cardio_min bigint,
  streak_days integer,
  points numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_since date := current_date - greatest(1, least(90, p_days)) + 1;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if not private.is_league_member(p_league_id, v_uid) then
    raise exception 'No perteneces a esta liga';
  end if;

  return query
  select
    p.id,
    p.display_name,
    count(w.id) as sessions,
    round(coalesce(sum(w.total_volume), 0) / greatest(coalesce(p.weight_kg, 75), 35), 1) as relative_volume,
    coalesce(sum(w.cardio_min), 0)::bigint as cardio_min,
    p.streak_days,
    round(
      count(w.id) * 25
      + least(p.streak_days, 30) * 5
      + coalesce(sum(w.cardio_min), 0) * 0.5
      + least(coalesce(sum(w.total_volume), 0) / greatest(coalesce(p.weight_kg, 75), 35), 400) * 0.25,
      1
    ) as points
  from public.league_members lm
  join public.profiles p on p.id = lm.user_id
  left join public.workouts w on w.user_id = lm.user_id and w.date >= v_since
  where lm.league_id = p_league_id
  group by p.id, p.display_name, p.weight_kg, p.streak_days
  order by points desc, sessions desc;
end;
$$;
revoke all on function public.get_league_leaderboard(uuid, integer) from public, anon;
grant execute on function public.get_league_leaderboard(uuid, integer) to authenticated;
