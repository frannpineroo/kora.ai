import type { Database, Json } from "@kora/supabase";

type Tables = Database["public"]["Tables"];

/** Una fuente de la materia: archivo (PDF, Word) o enlace. */
export type SourceRow = Pick<
  Tables["materials"]["Row"],
  | "id"
  | "topic_id"
  | "kind"
  | "title"
  | "storage_path"
  | "external_url"
  | "status"
  | "error"
  | "page_count"
  | "size_bytes"
  | "created_at"
>;

export type SubjectItem = Pick<
  Tables["subject_items"]["Row"],
  "id" | "topic_id" | "kind" | "title" | "body" | "url" | "due_on" | "difficulty" | "refs" | "position" | "origin" | "done_at"
>;

/** Módulo (tema generado) o tema creado a mano, con lo que muestra su tarjeta. */
export interface TopicRow {
  id: string;
  title: string;
  description: string | null;
  origin: "ai" | "user";
  refs: Json;
  materials: number;
  terms: number;
  questions: number;
  exercises: number;
  exercisesDone: number;
}

/** Último pedido de "organizar la materia". */
export type PlanOutput = Pick<Tables["ai_outputs"]["Row"], "id" | "status" | "content" | "error" | "created_at" | "updated_at">;

export type QueueInfo = Database["public"]["Functions"]["summary_queue_info"]["Returns"][number];
