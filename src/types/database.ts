export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      compilations: {
        Row: {
          id: string;
          session_id: string;
          prompt: string;
          safe_prompt: string | null;
          scale_mm: number;
          finish: string;
          status: Database['public']['Enums']['compilation_status'];
          concept_image_url: string | null;
          active_concept_url: string | null;
          glb_url: string | null;
          stl_url: string | null;
          fal_concept_request_id: string | null;
          fal_trellis_request_id: string | null;
          provider: string;
          error_message: string | null;
          extracted_tags: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          prompt: string;
          safe_prompt?: string | null;
          scale_mm?: number;
          finish?: string;
          status?: Database['public']['Enums']['compilation_status'];
          concept_image_url?: string | null;
          active_concept_url?: string | null;
          glb_url?: string | null;
          stl_url?: string | null;
          fal_concept_request_id?: string | null;
          fal_trellis_request_id?: string | null;
          provider?: string;
          error_message?: string | null;
          extracted_tags?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          prompt?: string;
          safe_prompt?: string | null;
          scale_mm?: number;
          finish?: string;
          status?: Database['public']['Enums']['compilation_status'];
          concept_image_url?: string | null;
          active_concept_url?: string | null;
          glb_url?: string | null;
          stl_url?: string | null;
          fal_concept_request_id?: string | null;
          fal_trellis_request_id?: string | null;
          provider?: string;
          error_message?: string | null;
          extracted_tags?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          compilation_id: string;
          stripe_session_id: string;
          customer_email: string;
          amount_cents: number;
          fulfillment_status: string;
          operator_notes: string | null;
          tracking_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          compilation_id: string;
          stripe_session_id: string;
          customer_email: string;
          amount_cents?: number;
          fulfillment_status?: string;
          operator_notes?: string | null;
          tracking_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          compilation_id?: string;
          stripe_session_id?: string;
          customer_email?: string;
          amount_cents?: number;
          fulfillment_status?: string;
          operator_notes?: string | null;
          tracking_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'orders_compilation_id_fkey';
            columns: ['compilation_id'];
            isOneToOne: false;
            referencedRelation: 'compilations';
            referencedColumns: ['id'];
          },
        ];
      };
      ip_reviews: {
        Row: {
          id: string;
          compilation_id: string;
          original_prompt: string;
          safe_prompt: string;
          rewrite_applied: boolean;
          blocked: boolean;
          reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          compilation_id: string;
          original_prompt: string;
          safe_prompt: string;
          rewrite_applied?: boolean;
          blocked?: boolean;
          reason?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          compilation_id?: string;
          original_prompt?: string;
          safe_prompt?: string;
          rewrite_applied?: boolean;
          blocked?: boolean;
          reason?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ip_reviews_compilation_id_fkey';
            columns: ['compilation_id'];
            isOneToOne: false;
            referencedRelation: 'compilations';
            referencedColumns: ['id'];
          },
        ];
      };
      print_reviews: {
        Row: {
          id: string;
          compilation_id: string;
          verdict: string;
          triangle_count: number | null;
          bounds_mm: Json | null;
          warnings: Json;
          reviewed_at: string | null;
        };
        Insert: {
          id?: string;
          compilation_id: string;
          verdict?: string;
          triangle_count?: number | null;
          bounds_mm?: Json | null;
          warnings?: Json;
          reviewed_at?: string | null;
        };
        Update: {
          id?: string;
          compilation_id?: string;
          verdict?: string;
          triangle_count?: number | null;
          bounds_mm?: Json | null;
          warnings?: Json;
          reviewed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'print_reviews_compilation_id_fkey';
            columns: ['compilation_id'];
            isOneToOne: false;
            referencedRelation: 'compilations';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      compilation_status: 'DRAFT' | 'CONCEPTING' | 'CONCEPT_READY' | 'COMPILING' | 'CHECKOUT_READY' | 'AUTHORIZED' | 'FAILED';
    };
    CompositeTypes: Record<string, never>;
  };
};
