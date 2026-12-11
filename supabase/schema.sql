-- Spendsibly database setup for Supabase
-- Paste this whole file into Supabase > SQL Editor > New query, then click Run.
-- Safe to run once on a new, empty project.

-- ---------------------------------------------------------------
-- Tables
-- Every row belongs to one user (user_id). Rows moved over from
-- Base44 start with user_id empty and the owner's email in
-- owner_email; they're linked automatically when that person signs
-- in for the first time (see "Claim moved-over data" below).
-- ---------------------------------------------------------------

create table public.spending_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade default auth.uid(),
  owner_email text,
  legacy_id text unique,
  name text not null,
  color text,
  icon text,
  limit_enabled boolean not null default false,
  spending_limit numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade default auth.uid(),
  owner_email text,
  legacy_id text unique,
  description text not null default '',
  amount numeric not null,
  category text not null,
  date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.income_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade default auth.uid(),
  owner_email text,
  legacy_id text unique,
  label text,
  paycheck_amount numeric not null,
  paychecks_per_year numeric not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade default auth.uid(),
  owner_email text,
  legacy_id text unique,
  name text not null,
  amount numeric not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade default auth.uid(),
  owner_email text,
  legacy_id text unique,
  name text not null,
  target_amount numeric not null,
  current_amount numeric not null default 0,
  monthly_contribution numeric,
  paused boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.monthly_carryovers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade default auth.uid(),
  owner_email text,
  legacy_id text unique,
  month text not null check (month ~ '^\d{4}-\d{2}$'), -- yyyy-MM, the month it applies TO
  amount numeric not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Faster "my rows" lookups
create index on public.spending_categories (user_id);
create index on public.purchases (user_id, date desc);
create index on public.income_settings (user_id);
create index on public.fixed_expenses (user_id);
create index on public.savings_goals (user_id);
create index on public.monthly_carryovers (user_id, month);

-- ---------------------------------------------------------------
-- Privacy: each person can only see and change their own rows.
-- ---------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['spending_categories', 'purchases', 'income_settings',
                           'fixed_expenses', 'savings_goals', 'monthly_carryovers']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$
      create policy "Users manage their own rows" on public.%I
        for all to authenticated
        using (user_id = auth.uid())
        with check (user_id = auth.uid())
    $p$, t);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Keep updated_at current
-- ---------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['spending_categories', 'purchases', 'income_settings',
                           'fixed_expenses', 'savings_goals', 'monthly_carryovers']
  loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Claim moved-over data
-- When someone's email is confirmed (Google sign-in, or clicking the
-- link in the confirmation email), any Base44 rows for that email
-- become theirs. Requiring a confirmed email means nobody can claim
-- someone else's data just by typing their address.
-- ---------------------------------------------------------------

create or replace function public.claim_migrated_data()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is not null and new.email_confirmed_at is not null then
    update public.spending_categories set user_id = new.id where user_id is null and lower(owner_email) = lower(new.email);
    update public.purchases           set user_id = new.id where user_id is null and lower(owner_email) = lower(new.email);
    update public.income_settings     set user_id = new.id where user_id is null and lower(owner_email) = lower(new.email);
    update public.fixed_expenses      set user_id = new.id where user_id is null and lower(owner_email) = lower(new.email);
    update public.savings_goals       set user_id = new.id where user_id is null and lower(owner_email) = lower(new.email);
    update public.monthly_carryovers  set user_id = new.id where user_id is null and lower(owner_email) = lower(new.email);
  end if;
  return new;
end $$;

create trigger claim_migrated_data_on_signup
  after insert on auth.users
  for each row execute function public.claim_migrated_data();

create trigger claim_migrated_data_on_confirm
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.claim_migrated_data();

-- ---------------------------------------------------------------
-- Access for signed-in users (some Supabase projects don't grant
-- this automatically). The privacy rules above still apply.
-- ---------------------------------------------------------------

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.purchases,
  public.spending_categories,
  public.income_settings,
  public.fixed_expenses,
  public.savings_goals,
  public.monthly_carryovers
to authenticated;
