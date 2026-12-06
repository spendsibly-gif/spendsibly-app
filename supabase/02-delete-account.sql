-- Spendsibly: let people delete their own account from Settings.
-- Paste into Supabase > SQL Editor > New query, then click Run.
-- Deleting the login also deletes all of that person's rows
-- (every table is linked to auth.users with "on delete cascade").

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
