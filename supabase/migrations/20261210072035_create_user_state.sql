-- Per-user app state (home location, candidates, visited places, today's pick).
-- Guests keep the same values in localStorage; signed-in users also save them here.

create table public.user_state (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (key in ('home', 'candidates', 'today', 'visited')),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_state enable row level security;

revoke all on public.user_state from anon, authenticated;
grant select, insert, update, delete on public.user_state to authenticated;

create policy "user_state_select_own" on public.user_state
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "user_state_insert_own" on public.user_state
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "user_state_update_own" on public.user_state
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "user_state_delete_own" on public.user_state
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create trigger user_state_set_updated_at
  before update on public.user_state
  for each row execute function public.set_updated_at();
