-- Saved opportunities follow the account to every phone and computer. Safe to run more than once.

-- 1. One row per saved opportunity. The opportunities come from outside sites and are not stored here, so only
--    their id is kept.
create table if not exists public.opportunity_bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  opportunity_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);

-- An earlier version accepted only opportunities listed in our own table, which refused nearly everything
alter table public.opportunity_bookmarks drop constraint if exists opportunity_bookmarks_opportunity_id_fkey;
alter table public.opportunity_bookmarks drop constraint if exists opportunity_bookmarks_id_length;
alter table public.opportunity_bookmarks add constraint opportunity_bookmarks_id_length
  check (length(opportunity_id) between 1 and 120);

create index if not exists idx_opportunity_bookmarks_newest
  on public.opportunity_bookmarks (user_id, created_at desc);

-- 2. Everyone sees and changes only their own
alter table public.opportunity_bookmarks enable row level security;

drop policy if exists "Users can view own opportunity bookmarks" on public.opportunity_bookmarks;
create policy "Users can view own opportunity bookmarks" on public.opportunity_bookmarks
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users can add own opportunity bookmarks" on public.opportunity_bookmarks;
create policy "Users can add own opportunity bookmarks" on public.opportunity_bookmarks
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own opportunity bookmarks" on public.opportunity_bookmarks;
create policy "Users can delete own opportunity bookmarks" on public.opportunity_bookmarks
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.opportunity_bookmarks from anon, authenticated;
grant select, delete on public.opportunity_bookmarks to authenticated;
grant insert (user_id, opportunity_id) on public.opportunity_bookmarks to authenticated;

-- 3. The newest 500 per person are kept, so one account can't fill the database
create or replace function public.trim_opportunity_bookmarks()
returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.opportunity_bookmarks b
  using (
    select o.user_id, o.opportunity_id
    from public.opportunity_bookmarks o
    where o.user_id = (select auth.uid())
    order by o.created_at desc, o.opportunity_id
    offset 500
  ) extra
  where b.user_id = extra.user_id and b.opportunity_id = extra.opportunity_id;
  return null;
end $$;

drop trigger if exists trim_opportunity_bookmarks on public.opportunity_bookmarks;
create trigger trim_opportunity_bookmarks after insert on public.opportunity_bookmarks
  for each statement execute function public.trim_opportunity_bookmarks();

notify pgrst, 'reload schema';
