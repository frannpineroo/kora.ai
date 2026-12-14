
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_outputs": {
                  Row: {
                    "content": NonNullable<Json>,"cost_usd": number | null,"created_at": string,"error": string | null,"id": string,"input_tokens": number | null,"is_shared": boolean,"kind": Database["public"]['Enums']["ai_output_kind"],"material_id": string | null,"model": string | null,"output_tokens": number | null,"owner_id": string,"prompt_version": string | null,"status": Database["public"]['Enums']["processing_status"],"subject_id": string,"topic_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: NonNullable<Json>,"cost_usd"?: number | null,"created_at"?: string,"error"?: string | null,"id"?: string,"input_tokens"?: number | null,"is_shared"?: boolean,"kind": Database["public"]['Enums']["ai_output_kind"],"material_id"?: string | null,"model"?: string | null,"output_tokens"?: number | null,"owner_id"?: string,"prompt_version"?: string | null,"status"?: Database["public"]['Enums']["processing_status"],"subject_id": string,"topic_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"cost_usd"?: number | null,"created_at"?: string,"error"?: string | null,"id"?: string,"input_tokens"?: number | null,"is_shared"?: boolean,"kind"?: Database["public"]['Enums']["ai_output_kind"],"material_id"?: string | null,"model"?: string | null,"output_tokens"?: number | null,"owner_id"?: string,"prompt_version"?: string | null,"status"?: Database["public"]['Enums']["processing_status"],"subject_id"?: string,"topic_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_outputs_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_outputs_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_outputs_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_outputs_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    }
                  ]
                },"classroom_members": {
                  Row: {
                    "classroom_id": string,"joined_at": string,"role": Database["public"]['Enums']["classroom_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "classroom_id": string,"joined_at"?: string,"role"?: Database["public"]['Enums']["classroom_role"],"user_id": string
                  }
                  Update: {
                    "classroom_id"?: string,"joined_at"?: string,"role"?: Database["public"]['Enums']["classroom_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "classroom_members_classroom_id_fkey"
      columns: ["classroom_id"]
isOneToOne: false
      referencedRelation: "classrooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classroom_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"classrooms": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string,"description": string | null,"id": string,"institution_id": string | null,"join_code": string,"name": string,"period": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["classroom_visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string,"description"?: string | null,"id"?: string,"institution_id"?: string | null,"join_code"?: string,"name": string,"period"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["classroom_visibility"]
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string,"description"?: string | null,"id"?: string,"institution_id"?: string | null,"join_code"?: string,"name"?: string,"period"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["classroom_visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "classrooms_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classrooms_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    }
                  ]
                },"conversation_members": {
                  Row: {
                    "conversation_id": string,"last_read_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"last_read_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "conversation_id"?: string,"last_read_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversation_members_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversation_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "classroom_id": string | null,"created_at": string,"created_by": string,"id": string,"kind": Database["public"]['Enums']["conversation_kind"],"last_message_at": string | null,"subject_id": string | null,"title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "classroom_id"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"kind": Database["public"]['Enums']["conversation_kind"],"last_message_at"?: string | null,"subject_id"?: string | null,"title"?: string | null
                  }
                  Update: {
                    "classroom_id"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["conversation_kind"],"last_message_at"?: string | null,"subject_id"?: string | null,"title"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_classroom_id_fkey"
      columns: ["classroom_id"]
isOneToOne: false
      referencedRelation: "classrooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    }
                  ]
                },"institution_members": {
                  Row: {
                    "created_at": string,"institution_id": string,"role": Database["public"]['Enums']["institution_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"institution_id": string,"role"?: Database["public"]['Enums']["institution_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"institution_id"?: string,"role"?: Database["public"]['Enums']["institution_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "institution_members_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "institution_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"institutions": {
                  Row: {
                    "created_at": string,"created_by": string,"domain_verified_at": string | null,"email_domain": string | null,"id": string,"logo_url": string | null,"name": string,"slug": string,"updated_at": string,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string,"domain_verified_at"?: string | null,"email_domain"?: string | null,"id"?: string,"logo_url"?: string | null,"name": string,"slug": string,"updated_at"?: string,"verified_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"domain_verified_at"?: string | null,"email_domain"?: string | null,"id"?: string,"logo_url"?: string | null,"name"?: string,"slug"?: string,"updated_at"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "institutions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"classroom_id": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"institution_id": string | null,"invited_by": string,"role": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"classroom_id"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"institution_id"?: string | null,"invited_by"?: string,"role": string,"token"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"classroom_id"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"institution_id"?: string | null,"invited_by"?: string,"role"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_classroom_id_fkey"
      columns: ["classroom_id"]
isOneToOne: false
      referencedRelation: "classrooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"material_chunks": {
                  Row: {
                    "chunk_index": number,"content": string,"embedding": string | null,"fts": unknown,"id": number,"material_id": string,"page": number | null,"start_seconds": number | null,"subject_id": string,"token_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "chunk_index": number,"content": string,"embedding"?: string | null,"fts"?: never,"id"?: never,"material_id": string,"page"?: number | null,"start_seconds"?: number | null,"subject_id": string,"token_count"?: number | null
                  }
                  Update: {
                    "chunk_index"?: number,"content"?: string,"embedding"?: string | null,"fts"?: never,"id"?: never,"material_id"?: string,"page"?: number | null,"start_seconds"?: number | null,"subject_id"?: string,"token_count"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_chunks_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_chunks_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    }
                  ]
                },"materials": {
                  Row: {
                    "body": string | null,"created_at": string,"duration_seconds": number | null,"error": string | null,"external_url": string | null,"id": string,"kind": Database["public"]['Enums']["material_kind"],"mime_type": string | null,"page_count": number | null,"published_at": string | null,"sha256": string | null,"size_bytes": number | null,"status": Database["public"]['Enums']["processing_status"],"storage_path": string | null,"subject_id": string,"title": string,"topic_id": string | null,"updated_at": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"duration_seconds"?: number | null,"error"?: string | null,"external_url"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["material_kind"],"mime_type"?: string | null,"page_count"?: number | null,"published_at"?: string | null,"sha256"?: string | null,"size_bytes"?: number | null,"status"?: Database["public"]['Enums']["processing_status"],"storage_path"?: string | null,"subject_id": string,"title": string,"topic_id"?: string | null,"updated_at"?: string,"uploaded_by"?: string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"duration_seconds"?: number | null,"error"?: string | null,"external_url"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["material_kind"],"mime_type"?: string | null,"page_count"?: number | null,"published_at"?: string | null,"sha256"?: string | null,"size_bytes"?: number | null,"status"?: Database["public"]['Enums']["processing_status"],"storage_path"?: string | null,"subject_id"?: string,"title"?: string,"topic_id"?: string | null,"updated_at"?: string,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "materials_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "materials_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "materials_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "body": string,"citations": Json | null,"conversation_id": string,"created_at": string,"deleted_at": string | null,"edited_at": string | null,"id": number,"role": Database["public"]['Enums']["message_role"],"sender_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"citations"?: Json | null,"conversation_id": string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"id"?: never,"role"?: Database["public"]['Enums']["message_role"],"sender_id"?: string | null
                  }
                  Update: {
                    "body"?: string,"citations"?: Json | null,"conversation_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"id"?: never,"role"?: Database["public"]['Enums']["message_role"],"sender_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "account_type": Database["public"]['Enums']["account_type"],"avatar_url": string | null,"created_at": string,"full_name": string,"id": string,"locale": string,"summary_language": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type"?: Database["public"]['Enums']["account_type"],"avatar_url"?: string | null,"created_at"?: string,"full_name"?: string,"id": string,"locale"?: string,"summary_language"?: string,"updated_at"?: string
                  }
                  Update: {
                    "account_type"?: Database["public"]['Enums']["account_type"],"avatar_url"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"locale"?: string,"summary_language"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"subject_items": {
                  Row: {
                    "body": string | null,"created_at": string,"difficulty": number | null,"done_at": string | null,"due_on": string | null,"id": string,"kind": Database["public"]['Enums']["subject_item_kind"],"origin": string,"position": number,"refs": NonNullable<Json>,"subject_id": string,"title": string,"topic_id": string | null,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"difficulty"?: number | null,"done_at"?: string | null,"due_on"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["subject_item_kind"],"origin"?: string,"position"?: number,"refs"?: NonNullable<Json>,"subject_id": string,"title": string,"topic_id"?: string | null,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"difficulty"?: number | null,"done_at"?: string | null,"due_on"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["subject_item_kind"],"origin"?: string,"position"?: number,"refs"?: NonNullable<Json>,"subject_id"?: string,"title"?: string,"topic_id"?: string | null,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subject_items_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subject_items_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    }
                  ]
                },"subjects": {
                  Row: {
                    "classroom_id": string | null,"color": string | null,"created_at": string,"created_by": string,"id": string,"name": string,"owner_id": string | null,"position": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "classroom_id"?: string | null,"color"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"name": string,"owner_id"?: string | null,"position"?: number,"updated_at"?: string
                  }
                  Update: {
                    "classroom_id"?: string | null,"color"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"name"?: string,"owner_id"?: string | null,"position"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subjects_classroom_id_fkey"
      columns: ["classroom_id"]
isOneToOne: false
      referencedRelation: "classrooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subjects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subjects_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"topics": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"origin": string,"parent_topic_id": string | null,"position": number,"refs": NonNullable<Json>,"subject_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"origin"?: string,"parent_topic_id"?: string | null,"position"?: number,"refs"?: NonNullable<Json>,"subject_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"origin"?: string,"parent_topic_id"?: string | null,"position"?: number,"refs"?: NonNullable<Json>,"subject_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "topics_parent_topic_id_fkey"
      columns: ["parent_topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "topics_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: undefined
                           },
"claim_ai_job":
{ Args: Record<PropertyKey, never>; Returns: {
              "ai_output_id": string,"attempts": number,"job_id": number
            }[]
                           },
"finish_ai_job":
{ Args: { "p_error"?: string,"p_job": number,"p_retry"?: boolean }; Returns: undefined
                           },
"join_classroom":
{ Args: { "p_code": string }; Returns: string
                           },
"match_material_chunks":
{ Args: { "p_count"?: number,"p_query": string,"p_query_embedding"?: string,"p_subject": string,"p_topic"?: string }; Returns: {
              "content": string,"id": number,"material_id": string,"material_title": string,"page": number,"score": number,"similarity": number,"topic_id": string
            }[]
                           },
"request_material_summary":
{ Args: { "p_material": string }; Returns: string
                           },
"request_subject_organization":
{ Args: { "p_subject": string }; Returns: string
                           },
"retry_material_summary":
{ Args: { "p_output": string }; Returns: undefined
                           },
"start_direct_conversation":
{ Args: { "p_other": string }; Returns: string
                           },
"subject_chat_readiness":
{ Args: { "p_subject": string }; Returns: {
              "chunks": number,"embedded": number,"material_id": string,"status": Database["public"]['Enums']["processing_status"],"title": string,"topic_id": string
            }[]
                           },
"summary_queue_info":
{ Args: { "p_outputs": (string)[] }; Returns: {
              "ahead": number,"ai_output_id": string,"attempts": number,"job_status": string,"last_error": string,"max_attempts": number,"run_after": string
            }[]
                           }
          }
          Enums: {
            "account_type": "student"|"teacher"|"self_learner"|"institution_staff","ai_output_kind": "summary"|"key_points"|"flashcards"|"quiz"|"study_plan","classroom_role": "teacher"|"assistant"|"student","classroom_visibility": "private"|"institution"|"public","conversation_kind": "direct"|"classroom"|"ai_tutor","institution_role": "owner"|"admin"|"teacher"|"student","material_kind": "pdf"|"document"|"slides"|"video_file"|"video_url"|"link"|"note","message_role": "user"|"assistant"|"system","processing_status": "pending"|"processing"|"ready"|"failed","subject_item_kind": "exercise"|"date"|"link"|"fact"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_type": ["student", "teacher", "self_learner", "institution_staff"],"ai_output_kind": ["summary", "key_points", "flashcards", "quiz", "study_plan"],"classroom_role": ["teacher", "assistant", "student"],"classroom_visibility": ["private", "institution", "public"],"conversation_kind": ["direct", "classroom", "ai_tutor"],"institution_role": ["owner", "admin", "teacher", "student"],"material_kind": ["pdf", "document", "slides", "video_file", "video_url", "link", "note"],"message_role": ["user", "assistant", "system"],"processing_status": ["pending", "processing", "ready", "failed"],"subject_item_kind": ["exercise", "date", "link", "fact"]
          }
        }
} as const
