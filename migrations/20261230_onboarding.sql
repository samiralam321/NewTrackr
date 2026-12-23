-- First-time setup (the guided tour of your profile) and banner photos. Safe to run more than once.

-- 1. Where someone is in the setup: {"status": "new" | "active" | "skipped" | "done", "step": ..., "did": [...]}
--    Everyone who already has an account counts as done; accounts made from now on start as "new".
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'profiles' and column_name = 'onboarding') then
    alter table public.profiles add column onboarding jsonb not null default '{"status":"done"}'::jsonb;
  end if;
end $$;
alter table public.profiles alter column onboarding set default '{"status":"new"}'::jsonb;

alter table public.profiles drop constraint if exists profiles_onboarding_check;
alter table public.profiles add constraint profiles_onboarding_check check (
  jsonb_typeof(onboarding) = 'object'
  and coalesce(onboarding ->> 'status', '') in ('new', 'active', 'skipped', 'done')
  and length(onboarding::text) <= 300
);

-- 2. A banner is one of the built-in scenes, or a photo this person uploaded themself
alter table public.profiles drop constraint if exists profiles_banner_check;
alter table public.profiles add constraint profiles_banner_check check (
  banner is null
  or banner in ('dawn','midnight','orbit','meadow','tide','lofi','paper','terminal','commit','circuit')
  or (length(banner) <= 300
      and banner ~ ('^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/avatars/' || id::text || '-[A-Za-z0-9-]+\.(jpg|png|webp)$'))
);

notify pgrst, 'reload schema';
