create table if not exists public.site_display_settings (
  id smallint primary key default 1 check (id = 1),
  mode text not null default 'business' check (mode in ('career', 'business')),
  updated_by text,
  updated_at timestamptz not null default now()
);

insert into public.site_display_settings (id, mode)
values (1, 'business')
on conflict (id) do nothing;

alter table public.site_display_settings enable row level security;

revoke all on table public.site_display_settings from anon, authenticated;
grant all on table public.site_display_settings to service_role;
