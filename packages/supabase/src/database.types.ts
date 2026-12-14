// Tipos del esquema de Supabase.
// Regenerar después de cada migración con `pnpm db:types` (requiere `pnpm db:start`).
// Esta versión se generó desde la migración 20261214000000_init.sql siguiendo el formato de `supabase gen types`.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          avatar_url: string | null;
          account_type: Database["public"]["Enums"]["account_type"];
          locale: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          avatar_url?: string | null;
          account_type?: Database["public"]["Enums"]["account_type"];
          locale?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          avatar_url?: string | null;
          account_type?: Database["public"]["Enums"]["account_type"];
          locale?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      institutions: {
        Row: {
          id: string;
          name: string;
          slug: string;
          logo_url: string | null;
          email_domain: string | null;
          domain_verified_at: string | null;
          verified_at: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          logo_url?: string | null;
          email_domain?: string | null;
          domain_verified_at?: string | null;
          verified_at?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          logo_url?: string | null;
          email_domain?: string | null;
          domain_verified_at?: string | null;
          verified_at?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      institution_members: {
        Row: {
          institution_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["institution_role"];
          created_at: string;
        };
        Insert: {
          institution_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["institution_role"];
          created_at?: string;
        };
        Update: {
          institution_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["institution_role"];
          created_at?: string;
        };
        Relationships: [];
      };
      classrooms: {
        Row: {
          id: string;
          institution_id: string | null;
          name: string;
          description: string | null;
          period: string | null;
          visibility: Database["public"]["Enums"]["classroom_visibility"];
          join_code: string;
          created_by: string;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id?: string | null;
          name: string;
          description?: string | null;
          period?: string | null;
          visibility?: Database["public"]["Enums"]["classroom_visibility"];
          join_code?: string;
          created_by?: string;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          institution_id?: string | null;
          name?: string;
          description?: string | null;
          period?: string | null;
          visibility?: Database["public"]["Enums"]["classroom_visibility"];
          join_code?: string;
          created_by?: string;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      classroom_members: {
        Row: {
          classroom_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["classroom_role"];
          joined_at: string;
        };
        Insert: {
          classroom_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["classroom_role"];
          joined_at?: string;
        };
        Update: {
          classroom_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["classroom_role"];
          joined_at?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          id: string;
          institution_id: string | null;
          classroom_id: string | null;
          email: string;
          role: string;
          token: string;
          invited_by: string;
          expires_at: string;
          accepted_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          institution_id?: string | null;
          classroom_id?: string | null;
          email: string;
          role: string;
          token?: string;
          invited_by?: string;
          expires_at?: string;
          accepted_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          institution_id?: string | null;
          classroom_id?: string | null;
          email?: string;
          role?: string;
          token?: string;
          invited_by?: string;
          expires_at?: string;
          accepted_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          id: string;
          owner_id: string | null;
          classroom_id: string | null;
          name: string;
          color: string | null;
          position: number;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string | null;
          classroom_id?: string | null;
          name: string;
          color?: string | null;
          position?: number;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string | null;
          classroom_id?: string | null;
          name?: string;
          color?: string | null;
          position?: number;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      topics: {
        Row: {
          id: string;
          subject_id: string;
          parent_topic_id: string | null;
          title: string;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          parent_topic_id?: string | null;
          title: string;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          subject_id?: string;
          parent_topic_id?: string | null;
          title?: string;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      materials: {
        Row: {
          id: string;
          topic_id: string;
          subject_id: string;
          kind: Database["public"]["Enums"]["material_kind"];
          title: string;
          storage_path: string | null;
          external_url: string | null;
          body: string | null;
          mime_type: string | null;
          size_bytes: number | null;
          page_count: number | null;
          duration_seconds: number | null;
          status: Database["public"]["Enums"]["processing_status"];
          error: string | null;
          uploaded_by: string;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          topic_id: string;
          subject_id?: string;
          kind: Database["public"]["Enums"]["material_kind"];
          title: string;
          storage_path?: string | null;
          external_url?: string | null;
          body?: string | null;
          mime_type?: string | null;
          size_bytes?: number | null;
          page_count?: number | null;
          duration_seconds?: number | null;
          status?: Database["public"]["Enums"]["processing_status"];
          error?: string | null;
          uploaded_by?: string;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          topic_id?: string;
          subject_id?: string;
          kind?: Database["public"]["Enums"]["material_kind"];
          title?: string;
          storage_path?: string | null;
          external_url?: string | null;
          body?: string | null;
          mime_type?: string | null;
          size_bytes?: number | null;
          page_count?: number | null;
          duration_seconds?: number | null;
          status?: Database["public"]["Enums"]["processing_status"];
          error?: string | null;
          uploaded_by?: string;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      material_chunks: {
        Row: {
          id: number;
          material_id: string;
          subject_id: string;
          chunk_index: number;
          content: string;
          page: number | null;
          start_seconds: number | null;
          token_count: number | null;
          embedding: string | null;
        };
        Insert: {
          id?: never;
          material_id: string;
          subject_id?: string;
          chunk_index: number;
          content: string;
          page?: number | null;
          start_seconds?: number | null;
          token_count?: number | null;
          embedding?: string | null;
        };
        Update: {
          id?: never;
          material_id?: string;
          subject_id?: string;
          chunk_index?: number;
          content?: string;
          page?: number | null;
          start_seconds?: number | null;
          token_count?: number | null;
          embedding?: string | null;
        };
        Relationships: [];
      };
      ai_outputs: {
        Row: {
          id: string;
          material_id: string | null;
          topic_id: string | null;
          subject_id: string;
          kind: Database["public"]["Enums"]["ai_output_kind"];
          content: Json;
          model: string | null;
          status: Database["public"]["Enums"]["processing_status"];
          owner_id: string;
          is_shared: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          material_id?: string | null;
          topic_id?: string | null;
          subject_id?: string;
          kind: Database["public"]["Enums"]["ai_output_kind"];
          content?: Json;
          model?: string | null;
          status?: Database["public"]["Enums"]["processing_status"];
          owner_id?: string;
          is_shared?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          material_id?: string | null;
          topic_id?: string | null;
          subject_id?: string;
          kind?: Database["public"]["Enums"]["ai_output_kind"];
          content?: Json;
          model?: string | null;
          status?: Database["public"]["Enums"]["processing_status"];
          owner_id?: string;
          is_shared?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          classroom_id: string | null;
          subject_id: string | null;
          title: string | null;
          created_by: string;
          last_message_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          classroom_id?: string | null;
          subject_id?: string | null;
          title?: string | null;
          created_by?: string;
          last_message_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          kind?: Database["public"]["Enums"]["conversation_kind"];
          classroom_id?: string | null;
          subject_id?: string | null;
          title?: string | null;
          created_by?: string;
          last_message_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      conversation_members: {
        Row: {
          conversation_id: string;
          user_id: string;
          last_read_at: string | null;
        };
        Insert: {
          conversation_id: string;
          user_id: string;
          last_read_at?: string | null;
        };
        Update: {
          conversation_id?: string;
          user_id?: string;
          last_read_at?: string | null;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: number;
          conversation_id: string;
          sender_id: string | null;
          role: Database["public"]["Enums"]["message_role"];
          body: string;
          citations: Json | null;
          created_at: string;
          edited_at: string | null;
          deleted_at: string | null;
        };
        Insert: {
          id?: never;
          conversation_id: string;
          sender_id?: string | null;
          role?: Database["public"]["Enums"]["message_role"];
          body: string;
          citations?: Json | null;
          created_at?: string;
          edited_at?: string | null;
          deleted_at?: string | null;
        };
        Update: {
          id?: never;
          conversation_id?: string;
          sender_id?: string | null;
          role?: Database["public"]["Enums"]["message_role"];
          body?: string;
          citations?: Json | null;
          created_at?: string;
          edited_at?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      join_classroom: { Args: { p_code: string }; Returns: string };
      accept_invitation: { Args: { p_token: string }; Returns: undefined };
      start_direct_conversation: { Args: { p_other: string }; Returns: string };
    };
    Enums: {
      account_type: "student" | "teacher" | "self_learner" | "institution_staff";
      ai_output_kind: "summary" | "key_points" | "flashcards" | "quiz";
      classroom_role: "teacher" | "assistant" | "student";
      classroom_visibility: "private" | "institution" | "public";
      conversation_kind: "direct" | "classroom" | "ai_tutor";
      institution_role: "owner" | "admin" | "teacher" | "student";
      material_kind: "pdf" | "document" | "slides" | "video_file" | "video_url" | "link" | "note";
      message_role: "user" | "assistant" | "system";
      processing_status: "pending" | "processing" | "ready" | "failed";
    };
    CompositeTypes: { [_ in never]: never };
  };
};
