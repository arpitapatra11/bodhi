-- Run once in the Supabase SQL Editor. One row per signed-in student.
create table user_data (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}' check (octet_length(data::text) < 2000000),
  updated_at timestamptz not null default now()
);
alter table user_data enable row level security;
revoke all on user_data from anon;
grant select, insert, update, delete on user_data to authenticated;
create policy "own row only" on user_data for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- lets a student delete their own account; the row above goes with it
create function delete_me() returns void
  language sql security definer set search_path = ''
  as $$ delete from auth.users where id = (select auth.uid()) $$;
revoke execute on function delete_me() from public, anon;
grant execute on function delete_me() to authenticated;
