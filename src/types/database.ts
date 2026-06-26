export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      compilations: {
        Row: {
          id: string;
          session_id: string;
          prompt: string;
          scale_mm: number;
          finish: string;
          status: Database['public']['Enums']['compilation_status'];
          concept_image_url: string | null;
          glb_url: string | null;
          stl_url: string | null;
          extracted_tags: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          prompt: string;
          scale_mm?: number;
          finish?: string;
          status?: Database['public']['Enums']['compilation_status'];
          concept_image_url?: string | null;
          glb_url?: string | null;
          stl_url?: string | null;
          extracted_tags?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          prompt?: string;
          scale_mm?: number;
          finish?: string;
          status?: Database['public']['Enums']['compilation_status'];
          concept_image_url?: string | null;
          glb_url?: string | null;
          stl_url?: string | null;
          extracted_tags?: Json | null;
          created_at?: string;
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
          created_at: string;
        };
        Insert: {
          id?: string;
          compilation_id: string;
          stripe_session_id: string;
          customer_email: string;
          amount_cents?: number;
          fulfillment_status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          compilation_id?: string;
          stripe_session_id?: string;
          customer_email?: string;
          amount_cents?: number;
          fulfillment_status?: string;
          created_at?: string;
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
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      compilation_status: 'DRAFT' | 'COMPILING' | 'CHECKOUT_READY' | 'AUTHORIZED' | 'FAILED';
    };
    CompositeTypes: Record<string, never>;
  };
};
