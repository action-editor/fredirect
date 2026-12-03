export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      affiliate_link_pages: {
        Row: {
          affiliate_link_id: string
          created_at: string
          id: string
          label: string
          position: number
          url: string
        }
        ComputedFields: never
        Insert: {
          affiliate_link_id: string
          created_at?: string
          id?: string
          label?: string
          position?: number
          url: string
        }
        Update: {
          affiliate_link_id?: string
          created_at?: string
          id?: string
          label?: string
          position?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_link_pages_affiliate_link_id_fkey"
            columns: ["affiliate_link_id"]
            isOneToOne: false
            referencedRelation: "affiliate_links"
            referencedColumns: ["id"]
          },
        ]
      }
      affiliate_links: {
        Row: {
          commission_kind: string
          commission_value: number | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          login_url: string | null
          name: string
          owner_user_id: string | null
          signup_url: string | null
          tier2_commission_kind: string
          tier2_commission_value: number | null
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          commission_kind?: string
          commission_value?: number | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          login_url?: string | null
          name: string
          owner_user_id?: string | null
          signup_url?: string | null
          tier2_commission_kind?: string
          tier2_commission_value?: number | null
          updated_at?: string
          url: string
        }
        Update: {
          commission_kind?: string
          commission_value?: number | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          login_url?: string | null
          name?: string
          owner_user_id?: string | null
          signup_url?: string | null
          tier2_commission_kind?: string
          tier2_commission_value?: number | null
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_links_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          scopes: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          scopes?: string[]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          scopes?: string[]
          user_id?: string
        }
        Relationships: []
      }
      blocked_destinations: {
        Row: {
          created_at: string
          hostname: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hostname: string
        }
        Update: {
          created_at?: string
          hostname?: string
        }
        Relationships: []
      }
      cloudflare_connection_invites: {
        Row: {
          connection_id: string | null
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string | null
          id: string
          owner_user_id: string
          revoked_at: string | null
          role: string
          token: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string | null
          id?: string
          owner_user_id: string
          revoked_at?: string | null
          role?: string
          token: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string | null
          id?: string
          owner_user_id?: string
          revoked_at?: string | null
          role?: string
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cloudflare_connection_invites_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "cloudflare_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_connection_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_connection_invites_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_connection_invites_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cloudflare_connection_shares: {
        Row: {
          added_by: string | null
          connection_id: string
          created_at: string
          owner_user_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          connection_id: string
          created_at?: string
          owner_user_id: string
          role?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          connection_id?: string
          created_at?: string
          owner_user_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloudflare_connection_shares_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_connection_shares_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "cloudflare_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_connection_shares_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_connection_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cloudflare_connections: {
        Row: {
          access_token: string
          account_name: string | null
          cloudflare_account_id: string
          created_at: string
          expires_at: string | null
          id: string
          refresh_token: string | null
          scope: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          account_name?: string | null
          cloudflare_account_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          refresh_token?: string | null
          scope?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          account_name?: string | null
          cloudflare_account_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          refresh_token?: string | null
          scope?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloudflare_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cloudflare_zone_invites: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string | null
          id: string
          owner_user_id: string
          revoked_at: string | null
          role: string
          token: string
          used_at: string | null
          used_by: string | null
          zone_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string | null
          id?: string
          owner_user_id: string
          revoked_at?: string | null
          role?: string
          token: string
          used_at?: string | null
          used_by?: string | null
          zone_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string | null
          id?: string
          owner_user_id?: string
          revoked_at?: string | null
          role?: string
          token?: string
          used_at?: string | null
          used_by?: string | null
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloudflare_zone_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_zone_invites_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_zone_invites_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cloudflare_zone_shares: {
        Row: {
          added_by: string | null
          created_at: string
          role: string
          user_id: string
          zone_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          role?: string
          user_id: string
          zone_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          role?: string
          user_id?: string
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloudflare_zone_shares_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_zone_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cloudflare_zones: {
        Row: {
          apex: string
          connection_id: string | null
          created_at: string
          id: string
          owner_user_id: string
          zone_id: string
        }
        ComputedFields: never
        Insert: {
          apex: string
          connection_id?: string | null
          created_at?: string
          id?: string
          owner_user_id: string
          zone_id: string
        }
        Update: {
          apex?: string
          connection_id?: string | null
          created_at?: string
          id?: string
          owner_user_id?: string
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloudflare_zones_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "cloudflare_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cloudflare_zones_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      connect_codes: {
        Row: {
          client_id: string
          code_hash: string
          created_at: string
          expires_at: string
          redirect_uri: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          code_hash: string
          created_at?: string
          expires_at: string
          redirect_uri: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          client_id?: string
          code_hash?: string
          created_at?: string
          expires_at?: string
          redirect_uri?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "connect_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      link_audience_keys: {
        Row: {
          account_ref: string | null
          provider: string
          secret: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_ref?: string | null
          provider: string
          secret: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_ref?: string | null
          provider?: string
          secret?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "link_audience_keys_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      link_domain_invites: {
        Row: {
          created_at: string
          created_by: string | null
          domain_id: string
          email: string | null
          expires_at: string | null
          id: string
          revoked_at: string | null
          role: string
          token: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          domain_id: string
          email?: string | null
          expires_at?: string | null
          id?: string
          revoked_at?: string | null
          role?: string
          token: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          domain_id?: string
          email?: string | null
          expires_at?: string | null
          id?: string
          revoked_at?: string | null
          role?: string
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "link_domain_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "link_domain_invites_domain_id_fkey"
            columns: ["domain_id"]
            isOneToOne: false
            referencedRelation: "link_domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "link_domain_invites_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      link_domain_shares: {
        Row: {
          added_by: string | null
          created_at: string
          domain_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          domain_id: string
          role?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          domain_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "link_domain_shares_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "link_domain_shares_domain_id_fkey"
            columns: ["domain_id"]
            isOneToOne: false
            referencedRelation: "link_domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "link_domain_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      link_domains: {
        Row: {
          created_at: string
          group_key: string
          hostname: string
          id: string
          kind: string
          owner_user_id: string | null
          status: string
          updated_at: string
          verification: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_key: string
          hostname: string
          id?: string
          kind: string
          owner_user_id?: string | null
          status?: string
          updated_at?: string
          verification?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          group_key?: string
          hostname?: string
          id?: string
          kind?: string
          owner_user_id?: string | null
          status?: string
          updated_at?: string
          verification?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "link_domains_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      promoted_programs: {
        Row: {
          active: boolean
          blurb: string | null
          commission_text: string | null
          created_at: string
          id: string
          name: string
          offer_url: string | null
          position: number
          signup_url: string
          tier_note: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          blurb?: string | null
          commission_text?: string | null
          created_at?: string
          id?: string
          name: string
          offer_url?: string | null
          position?: number
          signup_url: string
          tier_note?: string | null
        }
        Update: {
          active?: boolean
          blurb?: string | null
          commission_text?: string | null
          created_at?: string
          id?: string
          name?: string
          offer_url?: string | null
          position?: number
          signup_url?: string
          tier_note?: string | null
        }
        Relationships: []
      }
      short_link_card_clicks: {
        Row: {
          click_id: string
          created_at: string
          id: string
          item_id: string
        }
        ComputedFields: never
        Insert: {
          click_id: string
          created_at?: string
          id?: string
          item_id: string
        }
        Update: {
          click_id?: string
          created_at?: string
          id?: string
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "short_link_card_clicks_click_id_fkey"
            columns: ["click_id"]
            isOneToOne: false
            referencedRelation: "short_link_clicks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_link_card_clicks_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "short_link_items"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_clicks: {
        Row: {
          cid: string
          country: string | null
          created_at: string
          device: string | null
          id: string
          referrer_host: string | null
          short_link_id: string
          source: string
          visitor_hash: string | null
        }
        ComputedFields: never
        Insert: {
          cid: string
          country?: string | null
          created_at?: string
          device?: string | null
          id?: string
          referrer_host?: string | null
          short_link_id: string
          source?: string
          visitor_hash?: string | null
        }
        Update: {
          cid?: string
          country?: string | null
          created_at?: string
          device?: string | null
          id?: string
          referrer_host?: string | null
          short_link_id?: string
          source?: string
          visitor_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "short_link_clicks_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_conversions: {
        Row: {
          amount: number | null
          click_id: string | null
          created_at: string
          currency: string | null
          id: string
          short_link_id: string
          txid: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          click_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          short_link_id: string
          txid?: string | null
        }
        Update: {
          amount?: number | null
          click_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          short_link_id?: string
          txid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "short_link_conversions_click_id_fkey"
            columns: ["click_id"]
            isOneToOne: false
            referencedRelation: "short_link_clicks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_link_conversions_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_devices: {
        Row: {
          destination_url: string
          device: string
          expires_at: string | null
          id: string
          short_link_id: string
          visit_expires_at: string | null
          visit_ttl_amount: number | null
          visit_ttl_unit: string | null
        }
        ComputedFields: never
        Insert: {
          destination_url: string
          device: string
          expires_at?: string | null
          id?: string
          short_link_id: string
          visit_expires_at?: string | null
          visit_ttl_amount?: number | null
          visit_ttl_unit?: string | null
        }
        Update: {
          destination_url?: string
          device?: string
          expires_at?: string | null
          id?: string
          short_link_id?: string
          visit_expires_at?: string | null
          visit_ttl_amount?: number | null
          visit_ttl_unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "short_link_devices_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_invites: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string | null
          id: string
          revoked_at: string | null
          role: string
          short_link_id: string
          token: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string | null
          id?: string
          revoked_at?: string | null
          role?: string
          short_link_id: string
          token: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string | null
          id?: string
          revoked_at?: string | null
          role?: string
          short_link_id?: string
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "short_link_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_link_invites_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_link_invites_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_items: {
        Row: {
          body: string | null
          id: string
          image_url: string | null
          kind: string
          open_in: string | null
          position: number
          short_link_id: string
          title: string
          url: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          id?: string
          image_url?: string | null
          kind: string
          open_in?: string | null
          position?: number
          short_link_id: string
          title?: string
          url?: string | null
          video_url?: string | null
        }
        Update: {
          body?: string | null
          id?: string
          image_url?: string | null
          kind?: string
          open_in?: string | null
          position?: number
          short_link_id?: string
          title?: string
          url?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "short_link_items_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_pixels: {
        Row: {
          id: string
          label: string | null
          pixel_id: string
          provider: string
          short_link_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          label?: string | null
          pixel_id: string
          provider: string
          short_link_id: string
        }
        Update: {
          id?: string
          label?: string | null
          pixel_id?: string
          provider?: string
          short_link_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "short_link_pixels_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_shares: {
        Row: {
          added_by: string | null
          created_at: string
          role: string
          short_link_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          role?: string
          short_link_id: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          role?: string
          short_link_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "short_link_shares_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_link_shares_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_link_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_subscribers: {
        Row: {
          created_at: string
          email_hash: string
          id: string
          provider: string
          short_link_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_hash: string
          id?: string
          provider: string
          short_link_id: string
        }
        Update: {
          created_at?: string
          email_hash?: string
          id?: string
          provider?: string
          short_link_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "short_link_subscribers_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
        ]
      }
      short_link_webhooks: {
        Row: {
          created_at: string
          device: string | null
          event: string
          id: string
          short_link_id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device?: string | null
          event: string
          id?: string
          short_link_id: string
          url: string
        }
        Update: {
          created_at?: string
          device?: string | null
          event?: string
          id?: string
          short_link_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "short_link_webhooks_short_link_id_fkey"
            columns: ["short_link_id"]
            isOneToOne: false
            referencedRelation: "short_links"
            referencedColumns: ["id"]
          },
        ]
      }
      short_links: {
        Row: {
          affiliate_link_id: string | null
          created_at: string
          destination_url: string
          disclosure: string | null
          domain_id: string
          enabled: boolean
          expired_destination_url: string | null
          expires_at: string | null
          group_key: string
          id: string
          intro: string | null
          mode: string
          opt_in_embed_url: string | null
          opt_in_fields: string[]
          opt_in_mode: string
          opt_in_provider: string | null
          opt_in_sparkloop_id: string | null
          opt_in_sparkloop_script: string | null
          opt_in_sparkloop_url: string | null
          opt_in_target_id: string | null
          owner_user_id: string
          page_theme: Json | null
          password_hash: string | null
          postback_token: string
          share_image_url: string | null
          slug: string
          social_links: NonNullable<Json>
          social_style: string | null
          title: string | null
          updated_at: string
          visit_ttl_amount: number | null
          visit_ttl_unit: string | null
        }
        ComputedFields: never
        Insert: {
          affiliate_link_id?: string | null
          created_at?: string
          destination_url: string
          disclosure?: string | null
          domain_id: string
          enabled?: boolean
          expired_destination_url?: string | null
          expires_at?: string | null
          group_key: string
          id?: string
          intro?: string | null
          mode?: string
          opt_in_embed_url?: string | null
          opt_in_fields?: string[]
          opt_in_mode?: string
          opt_in_provider?: string | null
          opt_in_sparkloop_id?: string | null
          opt_in_sparkloop_script?: string | null
          opt_in_sparkloop_url?: string | null
          opt_in_target_id?: string | null
          owner_user_id: string
          page_theme?: Json | null
          password_hash?: string | null
          postback_token?: string
          share_image_url?: string | null
          slug: string
          social_links?: NonNullable<Json>
          social_style?: string | null
          title?: string | null
          updated_at?: string
          visit_ttl_amount?: number | null
          visit_ttl_unit?: string | null
        }
        Update: {
          affiliate_link_id?: string | null
          created_at?: string
          destination_url?: string
          disclosure?: string | null
          domain_id?: string
          enabled?: boolean
          expired_destination_url?: string | null
          expires_at?: string | null
          group_key?: string
          id?: string
          intro?: string | null
          mode?: string
          opt_in_embed_url?: string | null
          opt_in_fields?: string[]
          opt_in_mode?: string
          opt_in_provider?: string | null
          opt_in_sparkloop_id?: string | null
          opt_in_sparkloop_script?: string | null
          opt_in_sparkloop_url?: string | null
          opt_in_target_id?: string | null
          owner_user_id?: string
          page_theme?: Json | null
          password_hash?: string | null
          postback_token?: string
          share_image_url?: string | null
          slug?: string
          social_links?: NonNullable<Json>
          social_style?: string | null
          title?: string | null
          updated_at?: string
          visit_ttl_amount?: number | null
          visit_ttl_unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "short_links_affiliate_link_id_fkey"
            columns: ["affiliate_link_id"]
            isOneToOne: false
            referencedRelation: "affiliate_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_links_domain_id_fkey"
            columns: ["domain_id"]
            isOneToOne: false
            referencedRelation: "link_domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "short_links_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          id: number
          settings: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          settings?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: number
          settings?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string
          email_opt_in: boolean | null
          id: string
          name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email: string
          email_opt_in?: boolean | null
          id?: string
          name?: string | null
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          email?: string
          email_opt_in?: boolean | null
          id?: string
          name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
