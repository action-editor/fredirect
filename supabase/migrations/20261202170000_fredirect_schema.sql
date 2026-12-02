-- fRedirect's own tables: accounts, short links, link domains, Cloudflare
-- connections, affiliate programs, audiences and API keys. Same shapes as the
-- tables fredirect.com used in Action Editor's database (copied from its
-- catalog 2026-12-02), plus a minimal `users` table.
--
-- Only the server reads and writes these, with the service-role key
-- (src/lib/supabase/service.ts). Row level security is on with no policies,
-- so the publishable key in the browser can read none of it.

create table public.users (
  id uuid not null default gen_random_uuid(),
  auth_user_id uuid,
  email text not null,
  name text,
  email_opt_in boolean,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint users_pkey PRIMARY KEY (id),
  constraint users_email_key UNIQUE (email),
  constraint users_auth_user_id_key UNIQUE (auth_user_id),
  constraint users_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL
);

create table public.blocked_destinations (
  hostname text not null,
  created_at timestamp with time zone not null default now(),
  constraint blocked_destinations_pkey PRIMARY KEY (hostname)
);

create table public.promoted_programs (
  id uuid not null default gen_random_uuid(),
  name text not null,
  blurb text,
  commission_text text,
  signup_url text not null,
  offer_url text,
  tier_note text,
  active boolean not null default true,
  "position" integer not null default 0,
  created_at timestamp with time zone not null default now(),
  constraint promoted_programs_pkey PRIMARY KEY (id)
);

create table public.api_keys (
  id uuid not null default gen_random_uuid(),
  user_id text not null,
  name text not null default 'MCP Key'::text,
  key_hash text not null,
  key_prefix text not null,
  scopes text[] not null default '{}'::text[],
  last_used_at timestamp with time zone,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  constraint api_keys_key_hash_key UNIQUE (key_hash),
  constraint api_keys_pkey PRIMARY KEY (id)
);
CREATE INDEX idx_api_keys_hash_active ON public.api_keys USING btree (key_hash) WHERE (revoked_at IS NULL);
CREATE INDEX idx_api_keys_user ON public.api_keys USING btree (user_id, created_at DESC);

create table public.affiliate_links (
  id uuid not null default gen_random_uuid(),
  name text not null,
  url text not null,
  created_by text not null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  login_url text,
  description text,
  commission_kind text not null default 'percent'::text,
  commission_value numeric,
  signup_url text,
  tier2_commission_kind text not null default 'percent'::text,
  tier2_commission_value numeric,
  owner_user_id uuid,
  constraint affiliate_links_pkey PRIMARY KEY (id),
  constraint affiliate_links_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint affiliate_links_commission_kind_check CHECK ((commission_kind = ANY (ARRAY['percent'::text, 'amount'::text]))),
  constraint affiliate_links_tier2_commission_kind_check CHECK ((tier2_commission_kind = ANY (ARRAY['percent'::text, 'amount'::text])))
);
CREATE INDEX affiliate_links_owner_idx ON public.affiliate_links USING btree (owner_user_id, created_at DESC);

create table public.affiliate_link_pages (
  id uuid not null default gen_random_uuid(),
  affiliate_link_id uuid not null,
  label text not null default 'Affiliate link'::text,
  url text not null,
  "position" integer not null default 0,
  created_at timestamp with time zone not null default now(),
  constraint affiliate_link_pages_pkey PRIMARY KEY (id),
  constraint affiliate_link_pages_affiliate_link_id_fkey FOREIGN KEY (affiliate_link_id) REFERENCES affiliate_links(id) ON DELETE CASCADE
);
CREATE INDEX affiliate_link_pages_link_idx ON public.affiliate_link_pages USING btree (affiliate_link_id, "position");

create table public.link_domains (
  id uuid not null default gen_random_uuid(),
  hostname text not null,
  kind text not null,
  status text not null default 'pending'::text,
  group_key text not null,
  owner_user_id uuid,
  verification jsonb not null default '[]'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint link_domains_hostname_key UNIQUE (hostname),
  constraint link_domains_pkey PRIMARY KEY (id),
  constraint link_domains_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL,
  constraint link_domains_kind_check CHECK ((kind = ANY (ARRAY['platform'::text, 'custom'::text]))),
  constraint link_domains_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'failed'::text])))
);
CREATE INDEX link_domains_group_idx ON public.link_domains USING btree (group_key);
CREATE INDEX link_domains_owner_idx ON public.link_domains USING btree (owner_user_id);

create table public.link_domain_shares (
  domain_id uuid not null,
  user_id uuid not null,
  role text not null default 'editor'::text,
  added_by uuid,
  created_at timestamp with time zone not null default now(),
  constraint link_domain_shares_pkey PRIMARY KEY (domain_id, user_id),
  constraint link_domain_shares_added_by_fkey FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint link_domain_shares_domain_id_fkey FOREIGN KEY (domain_id) REFERENCES link_domains(id) ON DELETE CASCADE,
  constraint link_domain_shares_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint link_domain_shares_role_check CHECK ((role = ANY (ARRAY['viewer'::text, 'manager'::text, 'editor'::text])))
);

create table public.link_domain_invites (
  id uuid not null default gen_random_uuid(),
  domain_id uuid not null,
  role text not null default 'editor'::text,
  token text not null,
  email text,
  created_by uuid,
  expires_at timestamp with time zone,
  used_by uuid,
  used_at timestamp with time zone,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  constraint link_domain_invites_token_key UNIQUE (token),
  constraint link_domain_invites_pkey PRIMARY KEY (id),
  constraint link_domain_invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint link_domain_invites_domain_id_fkey FOREIGN KEY (domain_id) REFERENCES link_domains(id) ON DELETE CASCADE,
  constraint link_domain_invites_used_by_fkey FOREIGN KEY (used_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint link_domain_invites_role_check CHECK ((role = ANY (ARRAY['viewer'::text, 'manager'::text, 'editor'::text])))
);

create table public.cloudflare_connections (
  user_id uuid not null,
  access_token text not null,
  refresh_token text,
  expires_at timestamp with time zone,
  scope text,
  account_name text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  id uuid not null default gen_random_uuid(),
  cloudflare_account_id text not null,
  constraint cloudflare_connections_pkey PRIMARY KEY (id),
  constraint cloudflare_connections_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX cloudflare_connections_user_account_idx ON public.cloudflare_connections USING btree (user_id, cloudflare_account_id);

create table public.cloudflare_connection_shares (
  owner_user_id uuid not null,
  user_id uuid not null,
  role text not null default 'editor'::text,
  added_by uuid,
  created_at timestamp with time zone not null default now(),
  connection_id uuid not null,
  constraint cloudflare_connection_shares_pkey PRIMARY KEY (connection_id, user_id),
  constraint cloudflare_connection_shares_added_by_fkey FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint cloudflare_connection_shares_connection_id_fkey FOREIGN KEY (connection_id) REFERENCES cloudflare_connections(id) ON DELETE CASCADE,
  constraint cloudflare_connection_shares_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint cloudflare_connection_shares_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint cloudflare_connection_shares_role_check CHECK ((role = ANY (ARRAY['viewer'::text, 'manager'::text, 'editor'::text])))
);

create table public.cloudflare_connection_invites (
  id uuid not null default gen_random_uuid(),
  owner_user_id uuid not null,
  role text not null default 'editor'::text,
  token text not null,
  email text,
  created_by uuid,
  expires_at timestamp with time zone,
  used_by uuid,
  used_at timestamp with time zone,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  connection_id uuid,
  constraint cloudflare_connection_invites_token_key UNIQUE (token),
  constraint cloudflare_connection_invites_pkey PRIMARY KEY (id),
  constraint cloudflare_connection_invites_connection_id_fkey FOREIGN KEY (connection_id) REFERENCES cloudflare_connections(id) ON DELETE CASCADE,
  constraint cloudflare_connection_invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint cloudflare_connection_invites_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint cloudflare_connection_invites_used_by_fkey FOREIGN KEY (used_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint cloudflare_connection_invites_role_check CHECK ((role = ANY (ARRAY['viewer'::text, 'manager'::text, 'editor'::text])))
);

create table public.cloudflare_zones (
  id uuid not null default gen_random_uuid(),
  zone_id text not null,
  apex text not null,
  owner_user_id uuid not null,
  created_at timestamp with time zone not null default now(),
  connection_id uuid,
  constraint cloudflare_zones_apex_key UNIQUE (apex),
  constraint cloudflare_zones_zone_id_key UNIQUE (zone_id),
  constraint cloudflare_zones_pkey PRIMARY KEY (id),
  constraint cloudflare_zones_connection_id_fkey FOREIGN KEY (connection_id) REFERENCES cloudflare_connections(id) ON DELETE CASCADE,
  constraint cloudflare_zones_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX cloudflare_zones_owner_idx ON public.cloudflare_zones USING btree (owner_user_id);

create table public.cloudflare_zone_shares (
  zone_id text not null,
  user_id uuid not null,
  role text not null default 'manager'::text,
  added_by uuid,
  created_at timestamp with time zone not null default now(),
  constraint cloudflare_zone_shares_pkey PRIMARY KEY (zone_id, user_id),
  constraint cloudflare_zone_shares_added_by_fkey FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint cloudflare_zone_shares_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint cloudflare_zone_shares_role_check CHECK ((role = ANY (ARRAY['viewer'::text, 'manager'::text, 'editor'::text])))
);

create table public.cloudflare_zone_invites (
  id uuid not null default gen_random_uuid(),
  zone_id text not null,
  owner_user_id uuid not null,
  role text not null default 'manager'::text,
  token text not null,
  email text,
  created_by uuid,
  expires_at timestamp with time zone,
  used_by uuid,
  used_at timestamp with time zone,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  constraint cloudflare_zone_invites_token_key UNIQUE (token),
  constraint cloudflare_zone_invites_pkey PRIMARY KEY (id),
  constraint cloudflare_zone_invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint cloudflare_zone_invites_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint cloudflare_zone_invites_used_by_fkey FOREIGN KEY (used_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint cloudflare_zone_invites_role_check CHECK ((role = ANY (ARRAY['viewer'::text, 'manager'::text, 'editor'::text])))
);

create table public.link_audience_keys (
  user_id uuid not null,
  provider text not null,
  secret text not null,
  account_ref text,
  updated_at timestamp with time zone not null default now(),
  constraint link_audience_keys_pkey PRIMARY KEY (user_id, provider),
  constraint link_audience_keys_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint link_audience_keys_provider_check CHECK ((provider = ANY (ARRAY['beehiiv'::text, 'highlevel'::text])))
);

create table public.short_links (
  id uuid not null default gen_random_uuid(),
  owner_user_id uuid not null,
  domain_id uuid not null,
  group_key text not null,
  slug text not null,
  destination_url text not null,
  mode text not null default 'redirect'::text,
  title text,
  intro text,
  disclosure text,
  share_image_url text,
  affiliate_link_id uuid,
  enabled boolean not null default true,
  expires_at timestamp with time zone,
  password_hash text,
  postback_token text not null default replace(((gen_random_uuid())::text || (gen_random_uuid())::text), '-'::text, ''::text),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  expired_destination_url text,
  visit_ttl_amount integer,
  visit_ttl_unit text,
  opt_in_mode text not null default 'off'::text,
  opt_in_provider text,
  opt_in_target_id text,
  opt_in_fields text[] not null default '{}'::text[],
  opt_in_embed_url text,
  opt_in_sparkloop_script text,
  opt_in_sparkloop_url text,
  opt_in_sparkloop_id text,
  social_style text,
  social_links jsonb not null default '[]'::jsonb,
  page_theme jsonb,
  constraint short_links_postback_token_key UNIQUE (postback_token),
  constraint short_links_pkey PRIMARY KEY (id),
  constraint short_links_affiliate_link_id_fkey FOREIGN KEY (affiliate_link_id) REFERENCES affiliate_links(id) ON DELETE SET NULL,
  constraint short_links_domain_id_fkey FOREIGN KEY (domain_id) REFERENCES link_domains(id) ON DELETE RESTRICT,
  constraint short_links_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint short_links_mode_check CHECK ((mode = ANY (ARRAY['redirect'::text, 'bonus'::text]))),
  constraint short_links_opt_in_mode_check CHECK ((opt_in_mode = ANY (ARRAY['off'::text, 'form'::text, 'embed'::text]))),
  constraint short_links_opt_in_provider_check CHECK (((opt_in_provider IS NULL) OR (opt_in_provider = ANY (ARRAY['highlevel'::text, 'beehiiv'::text])))),
  constraint short_links_opt_in_shape_check CHECK ((((opt_in_mode = 'off'::text) AND (opt_in_provider IS NULL) AND (opt_in_target_id IS NULL) AND (opt_in_embed_url IS NULL)) OR ((opt_in_mode = 'form'::text) AND (opt_in_provider IS NOT NULL) AND (opt_in_target_id IS NOT NULL) AND (opt_in_embed_url IS NULL)) OR ((opt_in_mode = 'embed'::text) AND (opt_in_embed_url IS NOT NULL)))),
  constraint short_links_social_style_check CHECK (((social_style IS NULL) OR (social_style = ANY (ARRAY['logos'::text, 'logos_names'::text, 'avatars_names'::text])))),
  constraint short_links_visit_ttl_pair_check CHECK ((((visit_ttl_amount IS NULL) AND (visit_ttl_unit IS NULL)) OR (((visit_ttl_amount >= 1) AND (visit_ttl_amount <= 999)) AND (visit_ttl_unit IS NOT NULL)))),
  constraint short_links_visit_ttl_unit_check CHECK (((visit_ttl_unit IS NULL) OR (visit_ttl_unit = ANY (ARRAY['hours'::text, 'days'::text, 'weeks'::text, 'months'::text]))))
);
CREATE UNIQUE INDEX short_links_group_slug_uidx ON public.short_links USING btree (group_key, slug);
CREATE INDEX short_links_owner_idx ON public.short_links USING btree (owner_user_id, created_at DESC);

create table public.short_link_items (
  id uuid not null default gen_random_uuid(),
  short_link_id uuid not null,
  "position" integer not null default 0,
  kind text not null,
  title text not null default ''::text,
  body text,
  url text,
  image_url text,
  video_url text,
  open_in text,
  constraint short_link_items_pkey PRIMARY KEY (id),
  constraint short_link_items_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE,
  constraint short_link_items_kind_check CHECK ((kind = ANY (ARRAY['text'::text, 'link'::text]))),
  constraint short_link_items_open_in_check CHECK ((open_in = ANY (ARRAY['page'::text, 'tab'::text, 'iframe'::text])))
);
CREATE INDEX short_link_items_link_idx ON public.short_link_items USING btree (short_link_id, "position");

create table public.short_link_devices (
  id uuid not null default gen_random_uuid(),
  short_link_id uuid not null,
  device text not null,
  destination_url text not null,
  expires_at timestamp with time zone,
  visit_expires_at timestamp with time zone,
  visit_ttl_amount integer,
  visit_ttl_unit text,
  constraint short_link_devices_pkey PRIMARY KEY (id),
  constraint short_link_devices_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE,
  constraint short_link_devices_device_check CHECK ((device = ANY (ARRAY['mobile'::text, 'tablet'::text, 'desktop'::text, 'agent'::text]))),
  constraint short_link_devices_visit_ttl_pair_check CHECK ((((visit_ttl_amount IS NULL) AND (visit_ttl_unit IS NULL)) OR (((visit_ttl_amount >= 1) AND (visit_ttl_amount <= 999)) AND (visit_ttl_unit IS NOT NULL)))),
  constraint short_link_devices_visit_ttl_unit_check CHECK (((visit_ttl_unit IS NULL) OR (visit_ttl_unit = ANY (ARRAY['hours'::text, 'days'::text, 'weeks'::text, 'months'::text]))))
);
CREATE UNIQUE INDEX short_link_devices_link_device_uidx ON public.short_link_devices USING btree (short_link_id, device);

create table public.short_link_pixels (
  id uuid not null default gen_random_uuid(),
  short_link_id uuid not null,
  provider text not null,
  pixel_id text not null,
  label text,
  constraint short_link_pixels_pkey PRIMARY KEY (id),
  constraint short_link_pixels_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE,
  constraint short_link_pixels_provider_check CHECK ((provider = ANY (ARRAY['meta'::text, 'ga4'::text, 'google_ads'::text, 'tiktok'::text, 'linkedin'::text, 'x'::text, 'pinterest'::text, 'snapchat'::text, 'reddit'::text])))
);
CREATE INDEX short_link_pixels_link_idx ON public.short_link_pixels USING btree (short_link_id);

create table public.short_link_clicks (
  id uuid not null default gen_random_uuid(),
  short_link_id uuid not null,
  cid text not null,
  created_at timestamp with time zone not null default now(),
  referrer_host text,
  country text,
  device text,
  source text not null default 'link'::text,
  visitor_hash text,
  constraint short_link_clicks_cid_key UNIQUE (cid),
  constraint short_link_clicks_pkey PRIMARY KEY (id),
  constraint short_link_clicks_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE,
  constraint short_link_clicks_source_check CHECK ((source = ANY (ARRAY['link'::text, 'qr'::text])))
);
CREATE INDEX short_link_clicks_link_time_idx ON public.short_link_clicks USING btree (short_link_id, created_at DESC);

create table public.short_link_card_clicks (
  id uuid not null default gen_random_uuid(),
  click_id uuid not null,
  item_id uuid not null,
  created_at timestamp with time zone not null default now(),
  constraint short_link_card_clicks_pkey PRIMARY KEY (id),
  constraint short_link_card_clicks_click_id_fkey FOREIGN KEY (click_id) REFERENCES short_link_clicks(id) ON DELETE CASCADE,
  constraint short_link_card_clicks_item_id_fkey FOREIGN KEY (item_id) REFERENCES short_link_items(id) ON DELETE CASCADE
);
CREATE INDEX short_link_card_clicks_item_idx ON public.short_link_card_clicks USING btree (item_id, created_at DESC);

create table public.short_link_conversions (
  id uuid not null default gen_random_uuid(),
  short_link_id uuid not null,
  click_id uuid,
  amount numeric,
  currency text,
  txid text,
  created_at timestamp with time zone not null default now(),
  constraint short_link_conversions_pkey PRIMARY KEY (id),
  constraint short_link_conversions_click_id_fkey FOREIGN KEY (click_id) REFERENCES short_link_clicks(id) ON DELETE SET NULL,
  constraint short_link_conversions_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX short_link_conversions_txid_uidx ON public.short_link_conversions USING btree (short_link_id, txid) WHERE ((txid IS NOT NULL) AND (txid <> ''::text));
CREATE INDEX short_link_conversions_link_idx ON public.short_link_conversions USING btree (short_link_id, created_at DESC);

create table public.short_link_webhooks (
  id uuid not null default gen_random_uuid(),
  short_link_id uuid not null,
  event text not null,
  device text,
  url text not null,
  created_at timestamp with time zone not null default now(),
  constraint short_link_webhooks_pkey PRIMARY KEY (id),
  constraint short_link_webhooks_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE,
  constraint short_link_webhooks_device_check CHECK (((device IS NULL) OR (device = ANY (ARRAY['mobile'::text, 'tablet'::text, 'desktop'::text, 'agent'::text])))),
  constraint short_link_webhooks_event_check CHECK ((event = ANY (ARRAY['click'::text, 'conversion'::text, 'subscription'::text])))
);
CREATE UNIQUE INDEX short_link_webhooks_event_uidx ON public.short_link_webhooks USING btree (short_link_id, event, COALESCE(device, ''::text));

create table public.short_link_subscribers (
  id uuid not null default gen_random_uuid(),
  short_link_id uuid not null,
  provider text not null,
  email_hash text not null,
  created_at timestamp with time zone not null default now(),
  constraint short_link_subscribers_pkey PRIMARY KEY (id),
  constraint short_link_subscribers_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE,
  constraint short_link_subscribers_provider_check CHECK ((provider = ANY (ARRAY['highlevel'::text, 'beehiiv'::text])))
);
CREATE UNIQUE INDEX short_link_subscribers_email_uidx ON public.short_link_subscribers USING btree (short_link_id, email_hash);

create table public.short_link_shares (
  short_link_id uuid not null,
  user_id uuid not null,
  role text not null default 'manager'::text,
  added_by uuid,
  created_at timestamp with time zone not null default now(),
  constraint short_link_shares_pkey PRIMARY KEY (short_link_id, user_id),
  constraint short_link_shares_added_by_fkey FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint short_link_shares_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE,
  constraint short_link_shares_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  constraint short_link_shares_role_check CHECK ((role = 'manager'::text))
);

create table public.short_link_invites (
  id uuid not null default gen_random_uuid(),
  short_link_id uuid not null,
  role text not null default 'manager'::text,
  token text not null,
  email text,
  created_by uuid,
  expires_at timestamp with time zone,
  used_by uuid,
  used_at timestamp with time zone,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  constraint short_link_invites_token_key UNIQUE (token),
  constraint short_link_invites_pkey PRIMARY KEY (id),
  constraint short_link_invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint short_link_invites_short_link_id_fkey FOREIGN KEY (short_link_id) REFERENCES short_links(id) ON DELETE CASCADE,
  constraint short_link_invites_used_by_fkey FOREIGN KEY (used_by) REFERENCES users(id) ON DELETE SET NULL,
  constraint short_link_invites_role_check CHECK ((role = 'manager'::text))
);

-- Server only: RLS on, no policies, and nothing granted to the browser's roles.
do $$
declare t text;
begin
  foreach t in array array[
    'users','blocked_destinations','promoted_programs','api_keys','affiliate_links','affiliate_link_pages',
    'link_domains','link_domain_shares','link_domain_invites','cloudflare_connections',
    'cloudflare_connection_shares','cloudflare_connection_invites','cloudflare_zones',
    'cloudflare_zone_shares','cloudflare_zone_invites','link_audience_keys','short_links',
    'short_link_items','short_link_devices','short_link_pixels','short_link_clicks',
    'short_link_card_clicks','short_link_conversions','short_link_webhooks',
    'short_link_subscribers','short_link_shares','short_link_invites'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
