-- Spendsibly: automatic bank sync (SimpleFIN)
-- Paste into Supabase > SQL Editor > New query, then click Run.

-- The bank connection itself. The access URL contains SimpleFIN credentials,
-- so the website (browser) can never read this table: there are no policies
-- for signed-in users, and only the server (service role) can use it.
create table public.bank_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  access_url text not null,
  accounts jsonb not null default '[]'::jsonb,   -- account names/banks, for display
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bank_connections enable row level security;
revoke all on public.bank_connections from anon, authenticated;

-- Transactions waiting for review. Each person sees and updates only their own.
create table public.pending_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  txn_key text not null,                 -- bank account id + transaction id
  account_name text,
  date date not null,
  description text not null default '',
  amount numeric not null,               -- money spent, as a positive number
  suggested_category text,
  fixed_match text,                      -- name of a fixed expense it looks like
  likely_transfer boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'skipped', 'approved', 'dismissed')),
  purchase_id uuid references public.purchases (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, txn_key)
);
create index on public.pending_transactions (user_id, status, date desc);

alter table public.pending_transactions enable row level security;
create policy "Users read their own pending transactions" on public.pending_transactions
  for select to authenticated using (user_id = auth.uid());
create policy "Users update their own pending transactions" on public.pending_transactions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users delete their own pending transactions" on public.pending_transactions
  for delete to authenticated using (user_id = auth.uid());
grant select, update, delete on public.pending_transactions to authenticated;

-- The server (service role) needs access too: this project doesn't
-- grant table access automatically.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.bank_connections, public.pending_transactions to service_role;
grant select on public.spending_categories, public.fixed_expenses, public.purchases to service_role;

-- Refunds and returns (money coming back) waiting for review.
alter table public.pending_transactions add column if not exists is_refund boolean not null default false;

-- Bank names learned for each fixed expense (from "Fixed expense" in the review inbox),
-- so future charges from that merchant are set aside automatically.
alter table public.fixed_expenses add column if not exists bank_names text[] not null default '{}';

-- Income check + fixed-expense confirmations in the review inbox.
alter table public.pending_transactions add column if not exists is_income boolean not null default false;
alter table public.pending_transactions add column if not exists income_id uuid references public.income_settings (id) on delete set null;
alter table public.pending_transactions add column if not exists expected_amount numeric;
alter table public.pending_transactions add column if not exists fixed_confirmed boolean not null default false;
alter table public.income_settings add column if not exists bank_names text[] not null default '{}';
grant select on public.income_settings to service_role;
