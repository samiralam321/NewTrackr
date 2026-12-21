-- Lets each user pick their profile banner (one of the built-in scenes, stored by id).
-- Safe to run more than once.
alter table public.profiles add column if not exists banner text;

-- Only the built-in banner ids are allowed (null = automatic per-user default)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_banner_check') then
    alter table public.profiles
      add constraint profiles_banner_check
      check (banner is null or banner in ('dawn','midnight','orbit','meadow','tide','lofi','paper','terminal'));
  end if;
end $$;

notify pgrst, 'reload schema';
