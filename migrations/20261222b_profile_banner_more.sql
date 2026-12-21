-- Allows the two new banners (commit, circuit). Safe to run more than once.
alter table public.profiles drop constraint if exists profiles_banner_check;
alter table public.profiles
  add constraint profiles_banner_check
  check (banner is null or banner in ('dawn','midnight','orbit','meadow','tide','lofi','paper','terminal','commit','circuit'));
notify pgrst, 'reload schema';
