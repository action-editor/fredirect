-- One-time codes for /connect: an app (CONNECT_CLIENTS) trades one for an API key on the account
-- that pressed Allow. Only the code's hash is kept; codes last five minutes and work once.
create table if not exists public.connect_codes (
  code_hash text primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  client_id text not null,
  redirect_uri text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists connect_codes_expires_idx on public.connect_codes (expires_at);
alter table public.connect_codes enable row level security;
