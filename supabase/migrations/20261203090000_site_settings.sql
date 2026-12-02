-- The site's branding, links and legal text, changed by its admins on
-- /settings (src/lib/site-settings.ts). One row, id 1. Server only, like the
-- other tables: RLS on, no policies, nothing granted to the browser's roles.

create table if not exists public.site_settings (
  id smallint primary key default 1,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone not null default now(),
  updated_by uuid references public.users(id) on delete set null,
  constraint site_settings_single_row check (id = 1)
);

alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant all on public.site_settings to service_role;
