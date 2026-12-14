// Tipos del esquema de Supabase.
// Regenerar después de cada migración con `pnpm db:types` (requiere `pnpm db:start`).
// Esta primera versión está escrita a mano siguiendo el formato de `supabase gen types`.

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
          full_name: string | null;
          avatar_url: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          color: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          color?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          color?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      topics: {
        Row: {
          id: string;
          subject_id: string;
          owner_id: string;
          name: string;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          owner_id?: string;
          name: string;
          position?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          subject_id?: string;
          owner_id?: string;
          name?: string;
          position?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      classrooms: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          institution: string | null;
          is_public: boolean;
          join_code: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          institution?: string | null;
          is_public?: boolean;
          join_code?: string;
          created_by?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          institution?: string | null;
          is_public?: boolean;
          join_code?: string;
          created_by?: string;
          created_at?: string;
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
      materials: {
        Row: {
          id: string;
          owner_id: string;
          topic_id: string | null;
          classroom_id: string | null;
          kind: Database["public"]["Enums"]["material_kind"];
          title: string;
          storage_path: string | null;
          source_url: string | null;
          status: Database["public"]["Enums"]["material_status"];
          summary: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          topic_id?: string | null;
          classroom_id?: string | null;
          kind: Database["public"]["Enums"]["material_kind"];
          title: string;
          storage_path?: string | null;
          source_url?: string | null;
          status?: Database["public"]["Enums"]["material_status"];
          summary?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          topic_id?: string | null;
          classroom_id?: string | null;
          kind?: Database["public"]["Enums"]["material_kind"];
          title?: string;
          storage_path?: string | null;
          source_url?: string | null;
          status?: Database["public"]["Enums"]["material_status"];
          summary?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          classroom_id: string;
          sender_id: string;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          classroom_id: string;
          sender_id?: string;
          body: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          classroom_id?: string;
          sender_id?: string;
          body?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_classroom_member: { Args: { cid: string }; Returns: boolean };
      is_classroom_teacher: { Args: { cid: string }; Returns: boolean };
    };
    Enums: {
      classroom_role: "teacher" | "student";
      material_kind: "pdf" | "doc" | "video" | "link" | "note";
      material_status: "pending" | "processing" | "ready" | "failed";
    };
    CompositeTypes: { [_ in never]: never };
  };
};
