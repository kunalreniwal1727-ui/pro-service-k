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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      admin_action_limits: {
        Row: {
          action: string
          actor_id: string
          attempts: number
          window_start: string
        }
        Insert: {
          action: string
          actor_id: string
          attempts?: number
          window_start: string
        }
        Update: {
          action?: string
          actor_id?: string
          attempts?: number
          window_start?: string
        }
        Relationships: []
      }
      admin_security_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          id: string
          outcome: string
          target_id: string | null
          target_table: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          outcome?: string
          target_id?: string | null
          target_table: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          outcome?: string
          target_id?: string | null
          target_table?: string
        }
        Relationships: []
      }
      booking_events: {
        Row: {
          actor_id: string | null
          booking_id: string
          created_at: string
          details: Json
          event_type: string
          id: string
          new_status: string | null
          previous_status: string | null
        }
        Insert: {
          actor_id?: string | null
          booking_id: string
          created_at?: string
          details?: Json
          event_type: string
          id?: string
          new_status?: string | null
          previous_status?: string | null
        }
        Update: {
          actor_id?: string | null
          booking_id?: string
          created_at?: string
          details?: Json
          event_type?: string
          id?: string
          new_status?: string | null
          previous_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_location_snapshots: {
        Row: {
          accuracy_m: number | null
          booking_id: string
          created_at: string
          customer_id: string
          latitude: number
          longitude: number
          professional_id: string
        }
        Insert: {
          accuracy_m?: number | null
          booking_id: string
          created_at?: string
          customer_id: string
          latitude: number
          longitude: number
          professional_id: string
        }
        Update: {
          accuracy_m?: number | null
          booking_id?: string
          created_at?: string
          customer_id?: string
          latitude?: number
          longitude?: number
          professional_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_location_snapshots_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_location_snapshots_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_location_snapshots_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_otps: {
        Row: {
          attempts: number
          booking_id: string
          code: string
          created_at: string
          expires_at: string
          verified_at: string | null
        }
        Insert: {
          attempts?: number
          booking_id: string
          code: string
          created_at?: string
          expires_at?: string
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          booking_id?: string
          code?: string
          created_at?: string
          expires_at?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      booking_protection_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          new_settings: Json
          previous_settings: Json
        }
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          new_settings: Json
          previous_settings: Json
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          new_settings?: Json
          previous_settings?: Json
        }
        Relationships: []
      }
      booking_protection_settings: {
        Row: {
          eligible_categories: string[]
          enabled: boolean
          id: boolean
          issue_categories: string[]
          resolution_options: string[]
          support_window_days: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          eligible_categories?: string[]
          enabled?: boolean
          id?: boolean
          issue_categories?: string[]
          resolution_options?: string[]
          support_window_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          eligible_categories?: string[]
          enabled?: boolean
          id?: boolean
          issue_categories?: string[]
          resolution_options?: string[]
          support_window_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      bookings: {
        Row: {
          address: string
          category: string
          commission_rate: number | null
          completed_at: string | null
          created_at: string
          customer_id: string
          date: string
          duration_minutes: number | null
          id: string
          notes: string | null
          package_id: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          platform_fee: number
          price: number
          pro_confirmed_payment: boolean
          professional_id: string
          rejection_reason: string | null
          remaining_amount: number
          remaining_method: string | null
          remaining_paid_at: string | null
          request_type: string
          reward_blocked: boolean
          reward_discount: number
          reward_option_id: string | null
          reward_refunded_amount: number
          reward_request_id: string | null
          service_value: number
          status: Database["public"]["Enums"]["booking_status"]
          stripe_payment_intent: string | null
          stripe_remaining_session_id: string | null
          stripe_session_id: string | null
          time: string
          token_amount: number
          token_paid_at: string | null
          updated_at: string
        }
        Insert: {
          address: string
          category: string
          commission_rate?: number | null
          completed_at?: string | null
          created_at?: string
          customer_id: string
          date: string
          duration_minutes?: number | null
          id?: string
          notes?: string | null
          package_id?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          platform_fee?: number
          price?: number
          pro_confirmed_payment?: boolean
          professional_id: string
          rejection_reason?: string | null
          remaining_amount?: number
          remaining_method?: string | null
          remaining_paid_at?: string | null
          request_type?: string
          reward_blocked?: boolean
          reward_discount?: number
          reward_option_id?: string | null
          reward_refunded_amount?: number
          reward_request_id?: string | null
          service_value?: number
          status?: Database["public"]["Enums"]["booking_status"]
          stripe_payment_intent?: string | null
          stripe_remaining_session_id?: string | null
          stripe_session_id?: string | null
          time: string
          token_amount?: number
          token_paid_at?: string | null
          updated_at?: string
        }
        Update: {
          address?: string
          category?: string
          commission_rate?: number | null
          completed_at?: string | null
          created_at?: string
          customer_id?: string
          date?: string
          duration_minutes?: number | null
          id?: string
          notes?: string | null
          package_id?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          platform_fee?: number
          price?: number
          pro_confirmed_payment?: boolean
          professional_id?: string
          rejection_reason?: string | null
          remaining_amount?: number
          remaining_method?: string | null
          remaining_paid_at?: string | null
          request_type?: string
          reward_blocked?: boolean
          reward_discount?: number
          reward_option_id?: string | null
          reward_refunded_amount?: number
          reward_request_id?: string | null
          service_value?: number
          status?: Database["public"]["Enums"]["booking_status"]
          stripe_payment_intent?: string | null
          stripe_remaining_session_id?: string | null
          stripe_session_id?: string | null
          time?: string
          token_amount?: number
          token_paid_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "service_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
        ]
      }
      business_growth_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: Json
          id: string
          reason: string
        }
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: Json
          id?: string
          reason: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: Json
          id?: string
          reason?: string
        }
        Relationships: []
      }
      chat_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_report_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: Json
          id: string
          report_id: string | null
        }
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: Json
          id?: string
          report_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: Json
          id?: string
          report_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_report_audit_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "chat_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reports: {
        Row: {
          admin_notes: string | null
          category: string
          conversation_id: string | null
          created_at: string
          details: string
          id: string
          message_id: string | null
          reported_user_id: string
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          admin_notes?: string | null
          category: string
          conversation_id?: string | null
          created_at?: string
          details: string
          id?: string
          message_id?: string | null
          reported_user_id: string
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          admin_notes?: string | null
          category?: string
          conversation_id?: string | null
          created_at?: string
          details?: string
          id?: string
          message_id?: string | null
          reported_user_id?: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reports_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          created_at: string
          last_read_at: string | null
          participant_role: string
          user_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          last_read_at?: string | null
          participant_role: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          last_read_at?: string | null
          participant_role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          booking_id: string | null
          created_at: string
          created_by: string
          customer_id: string
          id: string
          last_message_at: string
          professional_id: string
        }
        Insert: {
          booking_id?: string | null
          created_at?: string
          created_by: string
          customer_id: string
          id?: string
          last_message_at?: string
          professional_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string
          id?: string
          last_message_at?: string
          professional_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_saved_locations: {
        Row: {
          accuracy_m: number | null
          address: string
          city: string
          created_at: string
          id: string
          is_default: boolean
          label: string
          latitude: number | null
          longitude: number | null
          user_id: string
        }
        Insert: {
          accuracy_m?: number | null
          address: string
          city: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          latitude?: number | null
          longitude?: number | null
          user_id: string
        }
        Update: {
          accuracy_m?: number | null
          address?: string
          city?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          latitude?: number | null
          longitude?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_saved_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dispute_timeline: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          customer_visible: boolean
          dispute_id: string
          id: string
          note: string | null
        }
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          customer_visible?: boolean
          dispute_id: string
          id?: string
          note?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          customer_visible?: boolean
          dispute_id?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dispute_timeline_dispute_id_fkey"
            columns: ["dispute_id"]
            isOneToOne: false
            referencedRelation: "disputes"
            referencedColumns: ["id"]
          },
        ]
      }
      disputes: {
        Row: {
          admin_notes: string | null
          booking_id: string | null
          category: Database["public"]["Enums"]["dispute_category"]
          created_at: string
          description: string
          evidence_urls: string[]
          id: string
          priority: Database["public"]["Enums"]["dispute_priority"]
          reported_user_id: string | null
          reporter_id: string
          resolution: string | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["dispute_status"]
          submission_key: string | null
          updated_at: string
        }
        Insert: {
          admin_notes?: string | null
          booking_id?: string | null
          category: Database["public"]["Enums"]["dispute_category"]
          created_at?: string
          description: string
          evidence_urls?: string[]
          id?: string
          priority?: Database["public"]["Enums"]["dispute_priority"]
          reported_user_id?: string | null
          reporter_id: string
          resolution?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
          submission_key?: string | null
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          booking_id?: string | null
          category?: Database["public"]["Enums"]["dispute_category"]
          created_at?: string
          description?: string
          evidence_urls?: string[]
          id?: string
          priority?: Database["public"]["Enums"]["dispute_priority"]
          reported_user_id?: string | null
          reporter_id?: string
          resolution?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["dispute_status"]
          submission_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "disputes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          customer_id: string
          professional_id: string
        }
        Insert: {
          created_at?: string
          customer_id: string
          professional_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          professional_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_path: string | null
          body: string
          booking_id: string | null
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        Insert: {
          attachment_path?: string | null
          body: string
          booking_id?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          attachment_path?: string | null
          body?: string
          booking_id?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: []
      }
      owner_setup_state: {
        Row: {
          completed_at: string
          id: boolean
          owner_user_id: string
        }
        Insert: {
          completed_at?: string
          id?: boolean
          owner_user_id: string
        }
        Update: {
          completed_at?: string
          id?: boolean
          owner_user_id?: string
        }
        Relationships: []
      }
      professional_growth_campaigns: {
        Row: {
          active: boolean
          benefit: string
          benefit_type: string
          created_at: string
          created_by: string
          description: string
          eligible_categories: string[]
          ends_at: string
          id: string
          minimum_completed_bookings: number
          minimum_rating: number
          minimum_repeat_bookings: number
          minimum_reviews: number
          name: string
          starts_at: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          benefit: string
          benefit_type: string
          created_at?: string
          created_by: string
          description?: string
          eligible_categories?: string[]
          ends_at: string
          id?: string
          minimum_completed_bookings?: number
          minimum_rating?: number
          minimum_repeat_bookings?: number
          minimum_reviews?: number
          name: string
          starts_at: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          benefit?: string
          benefit_type?: string
          created_at?: string
          created_by?: string
          description?: string
          eligible_categories?: string[]
          ends_at?: string
          id?: string
          minimum_completed_bookings?: number
          minimum_rating?: number
          minimum_repeat_bookings?: number
          minimum_reviews?: number
          name?: string
          starts_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      professional_growth_settings: {
        Row: {
          category_commission_rates: Json
          default_commission_rate: number
          id: boolean
          tiers: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category_commission_rates?: Json
          default_commission_rate?: number
          id?: boolean
          tiers?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_commission_rates?: Json
          default_commission_rate?: number
          id?: boolean
          tiers?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      professional_live_locations: {
        Row: {
          accuracy_m: number | null
          discovery_bearing_radians: number
          discovery_offset_m: number
          latitude: number
          longitude: number
          professional_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          accuracy_m?: number | null
          discovery_bearing_radians?: number
          discovery_offset_m?: number
          latitude: number
          longitude: number
          professional_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accuracy_m?: number | null
          discovery_bearing_radians?: number
          discovery_offset_m?: number
          latitude?: number
          longitude?: number
          professional_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_live_locations_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: true
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "professional_live_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      professionals: {
        Row: {
          address: string | null
          admin_notes: string | null
          available: boolean
          bio: string
          category: string
          city: string
          created_at: string
          experience: number
          id: string
          id_document_type: Database["public"]["Enums"]["id_doc_type"] | null
          id_document_url: string | null
          is_online: boolean
          location_sharing_enabled: boolean
          name: string
          online_until: string | null
          phone: string | null
          phone_verified_at: string | null
          photo_url: string | null
          quick_service_enabled: boolean
          rate: number
          rating: number
          rejected_reason: string | null
          reviews_count: number
          skills: string[]
          updated_at: string
          user_id: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          verified_at: string | null
          working_radius_km: number
        }
        Insert: {
          address?: string | null
          admin_notes?: string | null
          available?: boolean
          bio?: string
          category: string
          city: string
          created_at?: string
          experience?: number
          id?: string
          id_document_type?: Database["public"]["Enums"]["id_doc_type"] | null
          id_document_url?: string | null
          is_online?: boolean
          location_sharing_enabled?: boolean
          name: string
          online_until?: string | null
          phone?: string | null
          phone_verified_at?: string | null
          photo_url?: string | null
          quick_service_enabled?: boolean
          rate?: number
          rating?: number
          rejected_reason?: string | null
          reviews_count?: number
          skills?: string[]
          updated_at?: string
          user_id: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          verified_at?: string | null
          working_radius_km?: number
        }
        Update: {
          address?: string | null
          admin_notes?: string | null
          available?: boolean
          bio?: string
          category?: string
          city?: string
          created_at?: string
          experience?: number
          id?: string
          id_document_type?: Database["public"]["Enums"]["id_doc_type"] | null
          id_document_url?: string | null
          is_online?: boolean
          location_sharing_enabled?: boolean
          name?: string
          online_until?: string | null
          phone?: string | null
          phone_verified_at?: string | null
          photo_url?: string | null
          quick_service_enabled?: boolean
          rate?: number
          rating?: number
          rejected_reason?: string | null
          reviews_count?: number
          skills?: string[]
          updated_at?: string
          user_id?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          verified_at?: string | null
          working_radius_km?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          avatar_url: string | null
          bio: string | null
          city: string | null
          created_at: string
          email: string | null
          id: string
          is_demo: boolean
          name: string
          phone: string | null
          suspended: boolean
          updated_at: string
        }
        Insert: {
          address?: string | null
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          id: string
          is_demo?: boolean
          name?: string
          phone?: string | null
          suspended?: boolean
          updated_at?: string
        }
        Update: {
          address?: string | null
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          phone?: string | null
          suspended?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      quick_service_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          new_settings: Json
          previous_settings: Json
          reason: string
        }
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          new_settings: Json
          previous_settings: Json
          reason: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          new_settings?: Json
          previous_settings?: Json
          reason?: string
        }
        Relationships: []
      }
      quick_service_settings: {
        Row: {
          eligible_categories: string[]
          enabled: boolean
          id: boolean
          location_freshness_seconds: number
          max_accuracy_m: number
          max_distance_km: number
          presence_freshness_seconds: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          eligible_categories?: string[]
          enabled?: boolean
          id?: boolean
          location_freshness_seconds?: number
          max_accuracy_m?: number
          max_distance_km?: number
          presence_freshness_seconds?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          eligible_categories?: string[]
          enabled?: boolean
          id?: boolean
          location_freshness_seconds?: number
          max_accuracy_m?: number
          max_distance_km?: number
          presence_freshness_seconds?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          booking_id: string
          comment: string | null
          created_at: string
          customer_id: string
          id: string
          photos: string[]
          professional_id: string
          rating: number
          tags: string[]
        }
        Insert: {
          booking_id: string
          comment?: string | null
          created_at?: string
          customer_id: string
          id?: string
          photos?: string[]
          professional_id: string
          rating: number
          tags?: string[]
        }
        Update: {
          booking_id?: string
          comment?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          photos?: string[]
          professional_id?: string
          rating?: number
          tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_accounts: {
        Row: {
          balance: number
          debt_points: number
          lifetime_earned: number
          redeemed: number
          suspended: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          debt_points?: number
          lifetime_earned?: number
          redeemed?: number
          suspended?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          debt_points?: number
          lifetime_earned?: number
          redeemed?: number
          suspended?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reward_allocations: {
        Row: {
          booking_id: string | null
          id: string
          points: number
          transaction_id: string
        }
        Insert: {
          booking_id?: string | null
          id?: string
          points: number
          transaction_id: string
        }
        Update: {
          booking_id?: string | null
          id?: string
          points?: number
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_allocations_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_allocations_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "reward_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: Json
          id: string
          reason: string
          user_id: string | null
        }
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: Json
          id?: string
          reason: string
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: Json
          id?: string
          reason?: string
          user_id?: string | null
        }
        Relationships: []
      }
      reward_campaigns: {
        Row: {
          active: boolean
          created_at: string
          ends_at: string
          every_n: number
          id: string
          kind: string
          max_per_customer: number
          name: string
          points: number
          starts_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          ends_at: string
          every_n?: number
          id?: string
          kind: string
          max_per_customer?: number
          name: string
          points: number
          starts_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          ends_at?: string
          every_n?: number
          id?: string
          kind?: string
          max_per_customer?: number
          name?: string
          points?: number
          starts_at?: string
        }
        Relationships: []
      }
      reward_config: {
        Row: {
          enabled: boolean
          expiry_days: number
          id: boolean
          options: Json
          points_per_unit: number
          restore_on_cancel: boolean
          unit_value: number
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          expiry_days?: number
          id?: boolean
          options?: Json
          points_per_unit?: number
          restore_on_cancel?: boolean
          unit_value?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          expiry_days?: number
          id?: boolean
          options?: Json
          points_per_unit?: number
          restore_on_cancel?: boolean
          unit_value?: number
          updated_at?: string
        }
        Relationships: []
      }
      reward_redemptions: {
        Row: {
          booking_id: string
          created_at: string
          discount: number
          option_id: string
          points: number
          restore_on_cancel: boolean
          status: string
          user_id: string
        }
        Insert: {
          booking_id: string
          created_at?: string
          discount: number
          option_id: string
          points: number
          restore_on_cancel: boolean
          status?: string
          user_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          discount?: number
          option_id?: string
          points?: number
          restore_on_cancel?: boolean
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_redemptions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_transactions: {
        Row: {
          actor_id: string | null
          booking_id: string | null
          campaign_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          kind: string
          points: number
          reason: string
          remaining_points: number
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          booking_id?: string | null
          campaign_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          kind: string
          points: number
          reason: string
          remaining_points?: number
          user_id: string
        }
        Update: {
          actor_id?: string | null
          booking_id?: string | null
          campaign_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          kind?: string
          points?: number
          reason?: string
          remaining_points?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_transactions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "reward_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      service_packages: {
        Row: {
          addons: string[]
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          includes: string[]
          is_active: boolean
          name: string
          price: number
          professional_id: string
          tier: string
          updated_at: string
        }
        Insert: {
          addons?: string[]
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          includes?: string[]
          is_active?: boolean
          name: string
          price: number
          professional_id: string
          tier: string
          updated_at?: string
        }
        Update: {
          addons?: string[]
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          includes?: string[]
          is_active?: boolean
          name?: string
          price?: number
          professional_id?: string
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_packages_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount: number
          booking_id: string | null
          created_at: string
          id: string
          status: string
          type: string
          user_id: string
        }
        Insert: {
          amount: number
          booking_id?: string | null
          created_at?: string
          id?: string
          status?: string
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          booking_id?: string | null
          created_at?: string
          id?: string
          status?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verification_requests: {
        Row: {
          admin_notes: string | null
          created_at: string
          id: string
          id_document_type: Database["public"]["Enums"]["id_doc_type"]
          id_document_url: string
          professional_id: string
          rejected_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          created_at?: string
          id?: string
          id_document_type: Database["public"]["Enums"]["id_doc_type"]
          id_document_url: string
          professional_id: string
          rejected_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          id?: string
          id_document_type?: Database["public"]["Enums"]["id_doc_type"]
          id_document_url?: string
          professional_id?: string
          rejected_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_requests_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance: number
          created_at: string
          currency: string
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          created_at?: string
          currency?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          currency?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_clean_platform_data: {
        Args: {
          _delete_bookings?: boolean
          _delete_disputes?: boolean
          _delete_messages?: boolean
          _delete_professionals?: boolean
          _delete_reviews?: boolean
          _delete_users?: boolean
        }
        Returns: Json
      }
      admin_decide_professional_verification: {
        Args: {
          _notes: string
          _professional_id: string
          _reason: string
          _status: Database["public"]["Enums"]["verification_status"]
        }
        Returns: string
      }
      admin_delete_demo_account: {
        Args: { _user_id: string }
        Returns: undefined
      }
      admin_get_chat_reports: {
        Args: never
        Returns: {
          admin_notes: string
          category: string
          conversation_id: string
          created_at: string
          details: string
          message_context: Json
          report_id: string
          reported_user_id: string
          reporter_id: string
          status: string
        }[]
      }
      admin_get_professionals_for_verification: {
        Args: { _status: string }
        Returns: {
          address: string
          admin_notes: string
          bio: string
          category: string
          city: string
          created_at: string
          experience: number
          id: string
          id_document_type: string
          id_document_url: string
          name: string
          phone: string
          photo_url: string
          rate: number
          rejected_reason: string
          user_id: string
          verification_status: string
          working_radius_km: number
        }[]
      }
      admin_manage_chat_report: {
        Args: { _notes: string; _report_id: string; _status: string }
        Returns: undefined
      }
      admin_manage_support_case: {
        Args: {
          _case_id: string
          _customer_update: string
          _internal_note: string
          _priority: Database["public"]["Enums"]["dispute_priority"]
          _resolution: string
          _status: Database["public"]["Enums"]["dispute_status"]
        }
        Returns: Json
      }
      admin_rewards: { Args: { _action: string; _input?: Json }; Returns: Json }
      admin_set_demo_account: {
        Args: { _is_demo: boolean; _user_id: string }
        Returns: undefined
      }
      approve_verification_request: {
        Args: { _id: string; _notes?: string }
        Returns: Json
      }
      booking_protection_config: { Args: never; Returns: Json }
      business_growth_defaults: { Args: never; Returns: Json }
      can_access_booking_chat: {
        Args: { _conversation_id: string }
        Returns: boolean
      }
      can_customer_view_live_professional_location: {
        Args: { _customer_id: string; _professional_id: string }
        Returns: boolean
      }
      complete_admin_owner_setup: {
        Args: { _user_id: string }
        Returns: undefined
      }
      create_or_get_conversation: {
        Args: { _booking_id?: string; _professional_id?: string }
        Returns: Json
      }
      create_reward_booking: { Args: { _input: Json }; Returns: Json }
      enforce_admin_action_limit: {
        Args: { _action: string }
        Returns: undefined
      }
      get_admin_quick_service_summary: { Args: never; Returns: Json }
      get_booking_customer_contacts: {
        Args: { _professional_id: string }
        Returns: {
          avatar_url: string
          id: string
          name: string
          phone: string
        }[]
      }
      get_booking_protection_settings: { Args: never; Returns: Json }
      get_business_growth_analytics: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      get_business_growth_report: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      get_business_growth_settings: { Args: never; Returns: Json }
      get_customer_booking_contacts: {
        Args: { _booking_ids: string[] }
        Returns: {
          booking_id: string
          professional_phone: string
        }[]
      }
      get_my_booking_protection: {
        Args: { _booking_ids: string[] }
        Returns: {
          booking_id: string
          eligible: boolean
          window_ends_at: string
        }[]
      }
      get_my_conversations: {
        Args: never
        Returns: {
          booking_date: string
          booking_id: string
          booking_status: string
          booking_time: string
          category: string
          conversation_id: string
          counterpart_avatar_url: string
          counterpart_id: string
          counterpart_name: string
          customer_id: string
          last_message: string
          last_message_at: string
          professional_id: string
          unread_count: number
        }[]
      }
      get_my_favorite_professionals: {
        Args: never
        Returns: {
          account_suspended: boolean
          available: boolean
          bio: string
          category: string
          city: string
          experience: number
          favorited_at: string
          name: string
          photo_url: string
          professional_id: string
          rate: number
          rating: number
          reviews_count: number
          skills: string[]
          verification_status: string
        }[]
      }
      get_my_professional_booking_context_v2: {
        Args: { _booking_ids: string[] }
        Returns: {
          booking_id: string
          customer_avatar_url: string
          customer_id: string
          customer_name: string
          is_repeat_booking: boolean
        }[]
      }
      get_my_professional_growth: {
        Args: { _from?: string; _to?: string }
        Returns: Json
      }
      get_my_professional_presence: { Args: never; Returns: Json }
      get_my_professional_private_data: {
        Args: { _professional_id: string }
        Returns: Json
      }
      get_my_professional_status: { Args: never; Returns: Json }
      get_my_repeat_professionals: {
        Args: never
        Returns: {
          account_suspended: boolean
          available: boolean
          bio: string
          category: string
          city: string
          experience: number
          last_booking_address: string
          last_booking_date: string
          last_booking_id: string
          last_booking_notes: string
          last_booking_time: string
          last_duration_minutes: number
          last_package_id: string
          name: string
          photo_url: string
          professional_id: string
          rate: number
          rating: number
          reviews_count: number
          skills: string[]
          verification_status: string
        }[]
      }
      get_my_rewards: { Args: never; Returns: Json }
      get_nearby_professionals: {
        Args: {
          _category?: string
          _latitude: number
          _longitude: number
          _quick_only?: boolean
          _radius_km?: number
        }
        Returns: {
          approximate_distance_km: number
          available: boolean
          bio: string
          category: string
          city: string
          experience: number
          is_online: boolean
          location_age_seconds: number
          name: string
          photo_url: string
          professional_id: string
          quick_service_enabled: boolean
          rate: number
          rating: number
          reviews_count: number
          skills: string[]
          verification_status: string
        }[]
      }
      get_pro_booking_context: {
        Args: { _booking_ids: string[] }
        Returns: {
          booking_id: string
          customer_avatar_url: string
          customer_id: string
          customer_name: string
          customer_phone: string
          is_repeat_booking: boolean
        }[]
      }
      get_professional_retention_stats: {
        Args: { _professional_id: string }
        Returns: Json
      }
      get_quick_service_settings: { Args: never; Returns: Json }
      get_review_authors: {
        Args: { _professional_id: string }
        Returns: {
          avatar_url: string
          id: string
          name: string
        }[]
      }
      get_reward_history: {
        Args: { _offset?: number; _user_id?: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_booking_pro: {
        Args: { _booking_id: string; _user_id: string }
        Returns: boolean
      }
      is_platform_owner: { Args: { _user_id: string }; Returns: boolean }
      is_valid_indian_mobile: { Args: { p_phone: string }; Returns: boolean }
      location_distance_km: {
        Args: { _lat1: number; _lat2: number; _lng1: number; _lng2: number }
        Returns: number
      }
      loyalty_consume: {
        Args: { _booking: string; _points: number; _user: string }
        Returns: undefined
      }
      loyalty_credit: {
        Args: {
          _actor?: string
          _booking: string
          _campaign: string
          _kind: string
          _points: number
          _reason: string
          _user: string
        }
        Returns: undefined
      }
      loyalty_expire: { Args: { _user: string }; Returns: undefined }
      loyalty_settings: { Args: never; Returns: Json }
      manage_business_growth: {
        Args: { _action: string; _input: Json }
        Returns: Json
      }
      manage_quick_service_settings: { Args: { _input: Json }; Returns: Json }
      mark_conversation_read: {
        Args: { _conversation_id: string }
        Returns: undefined
      }
      mark_remaining_paid: {
        Args: { _booking_id: string; _method: string }
        Returns: undefined
      }
      offset_discovery_location: {
        Args: {
          _bearing_radians: number
          _distance_m: number
          _latitude: number
          _longitude: number
        }
        Returns: {
          latitude: number
          longitude: number
        }[]
      }
      professional_account_is_suspended: {
        Args: { _professional_id: string }
        Returns: boolean
      }
      refresh_my_professional_presence: {
        Args: { _accuracy_m?: number; _latitude?: number; _longitude?: number }
        Returns: Json
      }
      reject_verification_request: {
        Args: { _id: string; _reason: string }
        Returns: Json
      }
      reply_booking_support_case: {
        Args: { _case_id: string; _message: string }
        Returns: Json
      }
      save_booking_protection_settings: {
        Args: { _input: Json }
        Returns: Json
      }
      set_chat_block: {
        Args: { _blocked: boolean; _other_user_id: string }
        Returns: undefined
      }
      set_my_professional_presence: {
        Args: {
          _location_sharing_enabled: boolean
          _online: boolean
          _quick_service_enabled: boolean
        }
        Returns: Json
      }
      submit_booking_support_case: {
        Args: {
          _booking_id: string
          _category: Database["public"]["Enums"]["dispute_category"]
          _description: string
          _evidence_paths: string[]
          _request_id: string
        }
        Returns: Json
      }
      submit_chat_report: {
        Args: {
          _category: string
          _conversation_id: string
          _details: string
          _message_id?: string
        }
        Returns: string
      }
      submit_professional_application: {
        Args: {
          p_address: string
          p_bio: string
          p_category: string
          p_city: string
          p_experience: number
          p_id_document_path: string
          p_id_document_type: Database["public"]["Enums"]["id_doc_type"]
          p_name: string
          p_phone: string
          p_photo_url: string
          p_rate: number
          p_skills: string[]
          p_working_radius_km: number
        }
        Returns: string
      }
      verify_booking_otp: {
        Args: { _booking_id: string; _code: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "customer" | "professional" | "admin" | "super_admin"
      booking_status:
        | "pending"
        | "confirmed"
        | "in_progress"
        | "completed"
        | "cancelled"
        | "accepted"
        | "rejected"
        | "on_the_way"
        | "arriving"
        | "reached"
        | "started"
      dispute_category:
        | "no_show"
        | "poor_quality"
        | "fake_behavior"
        | "wrong_pricing"
        | "abuse"
        | "payment_issue"
        | "spam_fraud"
        | "other"
        | "incorrect_service"
        | "booking_problem"
      dispute_priority: "low" | "medium" | "high" | "urgent"
      dispute_status:
        | "open"
        | "under_review"
        | "resolved"
        | "rejected"
        | "awaiting_customer_response"
        | "closed"
      id_doc_type: "aadhaar" | "voter"
      notification_type:
        | "booking_created"
        | "booking_confirmed"
        | "booking_cancelled"
        | "booking_completed"
        | "system"
      payment_status:
        | "unpaid"
        | "paid"
        | "refunded"
        | "token_paid"
        | "remaining_due"
        | "fully_paid"
        | "failed"
        | "pending"
      verification_status: "pending" | "approved" | "rejected" | "resubmit"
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
    Enums: {
      app_role: ["customer", "professional", "admin", "super_admin"],
      booking_status: [
        "pending",
        "confirmed",
        "in_progress",
        "completed",
        "cancelled",
        "accepted",
        "rejected",
        "on_the_way",
        "arriving",
        "reached",
        "started",
      ],
      dispute_category: [
        "no_show",
        "poor_quality",
        "fake_behavior",
        "wrong_pricing",
        "abuse",
        "payment_issue",
        "spam_fraud",
        "other",
        "incorrect_service",
        "booking_problem",
      ],
      dispute_priority: ["low", "medium", "high", "urgent"],
      dispute_status: [
        "open",
        "under_review",
        "resolved",
        "rejected",
        "awaiting_customer_response",
        "closed",
      ],
      id_doc_type: ["aadhaar", "voter"],
      notification_type: [
        "booking_created",
        "booking_confirmed",
        "booking_cancelled",
        "booking_completed",
        "system",
      ],
      payment_status: [
        "unpaid",
        "paid",
        "refunded",
        "token_paid",
        "remaining_due",
        "fully_paid",
        "failed",
        "pending",
      ],
      verification_status: ["pending", "approved", "rejected", "resubmit"],
    },
  },
} as const
