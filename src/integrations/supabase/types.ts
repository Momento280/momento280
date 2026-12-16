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
      allergens: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          name: string
          wedding_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          wedding_id?: string | null
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          wedding_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "allergens_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          appointment_type: string
          attendees: NonNullable<Json>
          created_at: string
          created_by: string | null
          description: string | null
          end_at: string
          id: string
          location: string | null
          reminder_sent: boolean
          start_at: string
          title: string
          updated_at: string
          wedding_id: string | null
        }
        ComputedFields: never
        Insert: {
          appointment_type?: string
          attendees?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_at: string
          id?: string
          location?: string | null
          reminder_sent?: boolean
          start_at: string
          title: string
          updated_at?: string
          wedding_id?: string | null
        }
        Update: {
          appointment_type?: string
          attendees?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_at?: string
          id?: string
          location?: string | null
          reminder_sent?: boolean
          start_at?: string
          title?: string
          updated_at?: string
          wedding_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_changes: {
        Row: {
          created_at: string
          description: string
          id: string
          user_id: string | null
          user_name: string | null
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          user_id?: string | null
          user_name?: string | null
          wedding_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          user_id?: string | null
          user_name?: string | null
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_changes_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_item_costs: {
        Row: {
          budget_item_id: string
          cost_type: string
          created_at: string
          description: string
          hour_rate: number
          id: string
          notes: string | null
          quantity: number
          supplier_id: string | null
          unit_label: string | null
          unit_price: number
          updated_at: string
          work_hours: number
        }
        ComputedFields: never
        Insert: {
          budget_item_id: string
          cost_type: string
          created_at?: string
          description: string
          hour_rate?: number
          id?: string
          notes?: string | null
          quantity?: number
          supplier_id?: string | null
          unit_label?: string | null
          unit_price?: number
          updated_at?: string
          work_hours?: number
        }
        Update: {
          budget_item_id?: string
          cost_type?: string
          created_at?: string
          description?: string
          hour_rate?: number
          id?: string
          notes?: string | null
          quantity?: number
          supplier_id?: string | null
          unit_label?: string | null
          unit_price?: number
          updated_at?: string
          work_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "budget_item_costs_budget_item_id_fkey"
            columns: ["budget_item_id"]
            isOneToOne: false
            referencedRelation: "budget_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_item_costs_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_items: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          position: number
          product_id: string | null
          quantity: number
          rejected: boolean
          unit_price: number
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          position?: number
          product_id?: string | null
          quantity?: number
          rejected?: boolean
          unit_price?: number
          wedding_id: string
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          position?: number
          product_id?: string | null
          quantity?: number
          rejected?: boolean
          unit_price?: number
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_items_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      budgets: {
        Row: {
          accepted_at: string | null
          iva_included: boolean
          sent_at: string | null
          source_file_name: string | null
          source_file_path: string | null
          status: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          iva_included?: boolean
          sent_at?: string | null
          source_file_name?: string | null
          source_file_path?: string | null
          status?: string
          wedding_id: string
        }
        Update: {
          accepted_at?: string | null
          iva_included?: boolean
          sent_at?: string | null
          source_file_name?: string | null
          source_file_path?: string | null
          status?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: true
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_settings: {
        Row: {
          default_hours: NonNullable<Json>
          hour_rate: number
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          default_hours?: NonNullable<Json>
          hour_rate?: number
          id?: boolean
          updated_at?: string
        }
        Update: {
          default_hours?: NonNullable<Json>
          hour_rate?: number
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      design_comments: {
        Row: {
          author_id: string | null
          author_name: string | null
          author_role: string | null
          body: string
          created_at: string
          design_id: string
          id: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          author_role?: string | null
          body: string
          created_at?: string
          design_id: string
          id?: string
          wedding_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          author_role?: string | null
          body?: string
          created_at?: string
          design_id?: string
          id?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "design_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_comments_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_comments_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      design_modifications: {
        Row: {
          created_at: string
          description: string
          design_id: string
          id: string
          requested_by: string | null
          requested_by_name: string | null
          resolved_at: string | null
          status: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          design_id: string
          id?: string
          requested_by?: string | null
          requested_by_name?: string | null
          resolved_at?: string | null
          status?: string
          wedding_id: string
        }
        Update: {
          created_at?: string
          description?: string
          design_id?: string
          id?: string
          requested_by?: string | null
          requested_by_name?: string | null
          resolved_at?: string | null
          status?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "design_modifications_design_id_fkey"
            columns: ["design_id"]
            isOneToOne: false
            referencedRelation: "designs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_modifications_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_modifications_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      designs: {
        Row: {
          created_at: string
          created_by: string | null
          file_path: string | null
          file_type: string
          id: string
          image_path: string | null
          name: string
          status: string
          version: number
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          file_path?: string | null
          file_type?: string
          id?: string
          image_path?: string | null
          name: string
          status?: string
          version?: number
          wedding_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_path?: string | null
          file_type?: string
          id?: string
          image_path?: string | null
          name?: string
          status?: string
          version?: number
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "designs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "designs_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body: string
          id: string
          key: string
          name: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          key: string
          name: string
          subject: string
          updated_at?: string
        }
        Update: {
          body?: string
          id?: string
          key?: string
          name?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      guests: {
        Row: {
          allergen_ids: string[]
          allergies: string | null
          created_at: string
          full_name: string
          id: string
          menu: string
          menu_id: string | null
          notes: string | null
          table_id: string | null
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          allergen_ids?: string[]
          allergies?: string | null
          created_at?: string
          full_name: string
          id?: string
          menu?: string
          menu_id?: string | null
          notes?: string | null
          table_id?: string | null
          wedding_id: string
        }
        Update: {
          allergen_ids?: string[]
          allergies?: string | null
          created_at?: string
          full_name?: string
          id?: string
          menu?: string
          menu_id?: string | null
          notes?: string | null
          table_id?: string | null
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guests_menu_id_fkey"
            columns: ["menu_id"]
            isOneToOne: false
            referencedRelation: "wedding_menus"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guests_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "seating_tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guests_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_counters: {
        Row: {
          last_number: number
          year: number
        }
        ComputedFields: never
        Insert: {
          last_number?: number
          year: number
        }
        Update: {
          last_number?: number
          year?: number
        }
        Relationships: []
      }
      invoice_items: {
        Row: {
          category: string | null
          description: string | null
          id: string
          invoice_id: string
          name: string
          position: number
          quantity: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          description?: string | null
          id?: string
          invoice_id: string
          name: string
          position?: number
          quantity?: number
          unit_price?: number
        }
        Update: {
          category?: string | null
          description?: string | null
          id?: string
          invoice_id?: string
          name?: string
          position?: number
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          budget_id: string
          client_address: string
          client_name: string
          client_nif: string
          created_at: string
          due_at: string | null
          id: string
          invoice_number: string | null
          issued_at: string
          iva_included: boolean
          notes: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          budget_id: string
          client_address?: string
          client_name: string
          client_nif?: string
          created_at?: string
          due_at?: string | null
          id?: string
          invoice_number?: string | null
          issued_at?: string
          iva_included?: boolean
          notes?: string | null
          status?: string
        }
        Update: {
          budget_id?: string
          client_address?: string
          client_name?: string
          client_nif?: string
          created_at?: string
          due_at?: string | null
          id?: string
          invoice_number?: string | null
          issued_at?: string
          iva_included?: boolean
          notes?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_budget_id_fkey"
            columns: ["budget_id"]
            isOneToOne: false
            referencedRelation: "budgets"
            referencedColumns: ["wedding_id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          author_id: string | null
          author_name: string | null
          description: string
          id: string
          lead_id: string
          occurred_at: string
          type: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          description: string
          id?: string
          lead_id: string
          occurred_at?: string
          type: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          description?: string
          id?: string
          lead_id?: string
          occurred_at?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_emails: {
        Row: {
          created_at: string
          id: string
          lead_id: string
          sent_at: string | null
          status: string
          template: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lead_id: string
          sent_at?: string | null
          status?: string
          template: string
        }
        Update: {
          created_at?: string
          id?: string
          lead_id?: string
          sent_at?: string | null
          status?: string
          template?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_emails_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          contact_name: string
          created_at: string
          discard_reason: string | null
          email: string | null
          email_subject: string | null
          followup_email_sent_at: string | null
          gmail_message_id: string | null
          guests_estimate: number | null
          id: string
          images: string[]
          internal_notes: string | null
          is_demo: boolean
          last_contact_at: string | null
          message: string | null
          next_followup_at: string | null
          phone: string | null
          planner_id: string | null
          received_at: string | null
          source: string
          status: string
          status_changed_at: string
          wedding_date: string | null
        }
        ComputedFields: never
        Insert: {
          contact_name: string
          created_at?: string
          discard_reason?: string | null
          email?: string | null
          email_subject?: string | null
          followup_email_sent_at?: string | null
          gmail_message_id?: string | null
          guests_estimate?: number | null
          id?: string
          images?: string[]
          internal_notes?: string | null
          is_demo?: boolean
          last_contact_at?: string | null
          message?: string | null
          next_followup_at?: string | null
          phone?: string | null
          planner_id?: string | null
          received_at?: string | null
          source?: string
          status?: string
          status_changed_at?: string
          wedding_date?: string | null
        }
        Update: {
          contact_name?: string
          created_at?: string
          discard_reason?: string | null
          email?: string | null
          email_subject?: string | null
          followup_email_sent_at?: string | null
          gmail_message_id?: string | null
          guests_estimate?: number | null
          id?: string
          images?: string[]
          internal_notes?: string | null
          is_demo?: boolean
          last_contact_at?: string | null
          message?: string | null
          next_followup_at?: string | null
          phone?: string | null
          planner_id?: string | null
          received_at?: string | null
          source?: string
          status?: string
          status_changed_at?: string
          wedding_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_planner_id_fkey"
            columns: ["planner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      milestones: {
        Row: {
          auto_key: string | null
          created_at: string
          done: boolean
          due_date: string
          id: string
          title: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          auto_key?: string | null
          created_at?: string
          done?: boolean
          due_date: string
          id?: string
          title: string
          wedding_id: string
        }
        Update: {
          auto_key?: string | null
          created_at?: string
          done?: boolean
          due_date?: string
          id?: string
          title?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestones_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          dedupe_key: string | null
          emailed_at: string | null
          entity: string | null
          entity_id: string | null
          id: string
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          emailed_at?: string | null
          entity?: string | null
          entity_id?: string | null
          id?: string
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          emailed_at?: string | null
          entity?: string | null
          entity_id?: string | null
          id?: string
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          base_price: number
          category: string
          created_at: string
          description: string | null
          id: string
          image_path: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          base_price?: number
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          name: string
        }
        Update: {
          base_price?: number
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          lang: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          full_name?: string
          id: string
          lang?: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          lang?: string
          phone?: string | null
        }
        Relationships: []
      }
      prospect_budget_items: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          position: number
          prospect_id: string
          quantity: number
          rejected: boolean
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          position?: number
          prospect_id: string
          quantity?: number
          rejected?: boolean
          unit_price?: number
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          position?: number
          prospect_id?: string
          quantity?: number
          rejected?: boolean
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "prospect_budget_items_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      prospect_item_costs: {
        Row: {
          cost_type: string
          created_at: string
          description: string
          hour_rate: number
          id: string
          notes: string | null
          prospect_item_id: string
          quantity: number
          supplier_id: string | null
          unit_label: string | null
          unit_price: number
          updated_at: string
          work_hours: number
        }
        ComputedFields: never
        Insert: {
          cost_type: string
          created_at?: string
          description: string
          hour_rate?: number
          id?: string
          notes?: string | null
          prospect_item_id: string
          quantity?: number
          supplier_id?: string | null
          unit_label?: string | null
          unit_price?: number
          updated_at?: string
          work_hours?: number
        }
        Update: {
          cost_type?: string
          created_at?: string
          description?: string
          hour_rate?: number
          id?: string
          notes?: string | null
          prospect_item_id?: string
          quantity?: number
          supplier_id?: string | null
          unit_label?: string | null
          unit_price?: number
          updated_at?: string
          work_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "prospect_item_costs_prospect_item_id_fkey"
            columns: ["prospect_item_id"]
            isOneToOne: false
            referencedRelation: "prospect_budget_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prospect_item_costs_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      prospects: {
        Row: {
          accepted_at: string | null
          assigned_to: string | null
          budget_viewed_at: string | null
          contact_email: string | null
          contact_name: string
          contact_phone: string | null
          created_at: string
          first_reminder_sent_at: string | null
          guests: number | null
          id: string
          notes: string
          public_token: string
          second_reminder_sent_at: string | null
          sent_at: string | null
          source: string
          status: string
          status_changed_at: string
          vat_percentage: number
          venue: string | null
          wedding_date: string | null
          wedding_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          assigned_to?: string | null
          budget_viewed_at?: string | null
          contact_email?: string | null
          contact_name: string
          contact_phone?: string | null
          created_at?: string
          first_reminder_sent_at?: string | null
          guests?: number | null
          id?: string
          notes?: string
          public_token?: string
          second_reminder_sent_at?: string | null
          sent_at?: string | null
          source?: string
          status?: string
          status_changed_at?: string
          vat_percentage?: number
          venue?: string | null
          wedding_date?: string | null
          wedding_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          assigned_to?: string | null
          budget_viewed_at?: string | null
          contact_email?: string | null
          contact_name?: string
          contact_phone?: string | null
          created_at?: string
          first_reminder_sent_at?: string | null
          guests?: number | null
          id?: string
          notes?: string
          public_token?: string
          second_reminder_sent_at?: string | null
          sent_at?: string | null
          source?: string
          status?: string
          status_changed_at?: string
          vat_percentage?: number
          venue?: string | null
          wedding_date?: string | null
          wedding_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prospects_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prospects_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      seating_changes: {
        Row: {
          created_at: string
          description: string
          id: string
          user_id: string | null
          user_name: string | null
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          user_id?: string | null
          user_name?: string | null
          wedding_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          user_id?: string | null
          user_name?: string | null
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seating_changes_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      seating_tables: {
        Row: {
          id: string
          name: string
          position: number
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          position?: number
          wedding_id: string
        }
        Update: {
          id?: string
          name?: string
          position?: number
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seating_tables_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_settings: {
        Row: {
          address: string | null
          email: string | null
          iban: string | null
          id: boolean
          legal_name: string
          nif: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          email?: string | null
          iban?: string | null
          id?: boolean
          legal_name?: string
          nif?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          email?: string | null
          iban?: string | null
          id?: boolean
          legal_name?: string
          nif?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      supplier_prices: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          notes: string | null
          product_name: string
          supplier_id: string
          unit_label: string
          unit_price: number
          updated_at: string
          valid_from: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          notes?: string | null
          product_name: string
          supplier_id: string
          unit_label?: string
          unit_price?: number
          updated_at?: string
          valid_from?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          notes?: string | null
          product_name?: string
          supplier_id?: string
          unit_label?: string
          unit_price?: number
          updated_at?: string
          valid_from?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_prices_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          type?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          type?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wedding_billing: {
        Row: {
          client_address: string
          client_name: string
          client_nif: string
          updated_at: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          client_address?: string
          client_name?: string
          client_nif?: string
          updated_at?: string
          wedding_id: string
        }
        Update: {
          client_address?: string
          client_name?: string
          client_nif?: string
          updated_at?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_billing_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: true
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_clients: {
        Row: {
          user_id: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
          wedding_id: string
        }
        Update: {
          user_id?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_clients_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wedding_clients_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_logistics: {
        Row: {
          address: string | null
          notes: string | null
          pickup_time: string | null
          setup_date: string | null
          setup_time: string | null
          updated_at: string
          updated_by: string | null
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          notes?: string | null
          pickup_time?: string | null
          setup_date?: string | null
          setup_time?: string | null
          updated_at?: string
          updated_by?: string | null
          wedding_id: string
        }
        Update: {
          address?: string | null
          notes?: string | null
          pickup_time?: string | null
          setup_date?: string | null
          setup_time?: string | null
          updated_at?: string
          updated_by?: string | null
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_logistics_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: true
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_menus: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          position: number
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          position?: number
          wedding_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          position?: number
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_menus_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_notes: {
        Row: {
          notes: string
          updated_at: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          notes?: string
          updated_at?: string
          wedding_id: string
        }
        Update: {
          notes?: string
          updated_at?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_notes_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: true
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_suppliers: {
        Row: {
          id: string
          notes: string | null
          status: string
          supplier_id: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          notes?: string | null
          status?: string
          supplier_id: string
          wedding_id: string
        }
        Update: {
          id?: string
          notes?: string | null
          status?: string
          supplier_id?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_suppliers_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wedding_suppliers_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      weddings: {
        Row: {
          briefing: Json | null
          couple_photo_path: string | null
          created_at: string
          guests: number | null
          id: string
          lead_id: string | null
          moodboard: string[]
          name: string
          planner_id: string | null
          planner_notes: string | null
          status: string
          venue: string | null
          wedding_date: string
        }
        ComputedFields: never
        Insert: {
          briefing?: Json | null
          couple_photo_path?: string | null
          created_at?: string
          guests?: number | null
          id?: string
          lead_id?: string | null
          moodboard?: string[]
          name: string
          planner_id?: string | null
          planner_notes?: string | null
          status?: string
          venue?: string | null
          wedding_date: string
        }
        Update: {
          briefing?: Json | null
          couple_photo_path?: string | null
          created_at?: string
          guests?: number | null
          id?: string
          lead_id?: string | null
          moodboard?: string[]
          name?: string
          planner_id?: string | null
          planner_notes?: string | null
          status?: string
          venue?: string | null
          wedding_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "weddings_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weddings_planner_id_fkey"
            columns: ["planner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_prospect_budget: { Args: { p_token: string }; Returns: undefined }
      add_briefing_files: {
        Args: { _files: string[]; _moodboard: string[]; _wedding_id: string }
        Returns: undefined
      }
      budget_visible: { Args: { _wedding_id: string }; Returns: boolean }
      can_access_media: { Args: { _name: string }; Returns: boolean }
      can_access_wedding: { Args: { _wedding_id: string }; Returns: boolean }
      can_edit_seating: { Args: { _wedding_id: string }; Returns: boolean }
      can_manage_couple_photo: { Args: { _name: string }; Returns: boolean }
      can_upload_briefing: { Args: { _name: string }; Returns: boolean }
      can_upload_design: { Args: { _name: string }; Returns: boolean }
      convert_prospect_to_wedding: {
        Args: {
          _guests: number
          _name: string
          _prospect_id: string
          _wedding_date: string
        }
        Returns: string
      }
      create_invoice: {
        Args: {
          _client_address: string
          _client_name: string
          _client_nif: string
          _due_at: string
          _issued_at: string
          _iva_included: boolean
          _notes: string
          _wedding_id: string
        }
        Returns: string
      }
      create_wedding_request: {
        Args: {
          _briefing: Json
          _guests: number
          _name: string
          _planner_notes?: string
          _venue: string
          _wedding_date: string
        }
        Returns: string
      }
      delete_all_guests: {
        Args: { _remove_tables?: boolean; _wedding_id: string }
        Returns: number
      }
      delete_wedding: { Args: { _wedding_id: string }; Returns: undefined }
      generate_reminders: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      get_prospect_by_token: { Args: { p_token: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_budget_items: {
        Args: {
          _file_name?: string
          _file_path?: string
          _replace: boolean
          _rows: Json
          _wedding_id: string
        }
        Returns: number
      }
      import_guests: {
        Args: { _rows: Json; _wedding_id: string }
        Returns: number
      }
      import_prospect_items: {
        Args: { _prospect_id: string; _replace: boolean; _rows: Json }
        Returns: number
      }
      invoice_visible: { Args: { _invoice_id: string }; Returns: boolean }
      is_wedding_staff: { Args: { _wedding_id: string }; Returns: boolean }
      log_seating: {
        Args: { _desc: string; _wedding: string }
        Returns: undefined
      }
      mark_prospect_viewed: { Args: { p_token: string }; Returns: undefined }
      notify_admins: {
        Args: {
          _body: string
          _dedupe?: string
          _entity: string
          _entity_id: string
          _title: string
          _type: string
        }
        Returns: undefined
      }
      notify_user: {
        Args: {
          _body: string
          _dedupe?: string
          _entity: string
          _entity_id: string
          _title: string
          _type: string
          _user: string
        }
        Returns: undefined
      }
      notify_wedding_people: {
        Args: {
          _body: string
          _dedupe?: string
          _title: string
          _type: string
          _wedding: string
        }
        Returns: undefined
      }
      reorder_budget_items: {
        Args: { _ids: string[]; _wedding_id: string }
        Returns: undefined
      }
      reorder_prospect_items: {
        Args: { _ids: string[]; _prospect_id: string }
        Returns: undefined
      }
      seating_locked: { Args: { _wedding_id: string }; Returns: boolean }
      set_budget_item_quantity: {
        Args: { _item_id: string; _quantity: number }
        Returns: undefined
      }
      set_budget_item_rejected: {
        Args: { _item_id: string; _rejected: boolean }
        Returns: undefined
      }
      set_couple_photo: {
        Args: { _path: string; _wedding_id: string }
        Returns: undefined
      }
      set_design_status: {
        Args: { _design_id: string; _status: string }
        Returns: undefined
      }
      strike_prospect_item: {
        Args: { item_id: string; p_token: string; struck: boolean }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "planner" | "cliente"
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
      app_role: ["admin", "planner", "cliente"],
    },
  },
} as const
