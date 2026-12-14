/** Tipos compartidos entre la API de consultas y la pantalla del chat. */

export type CitationSource = {
  n: number;
  chunkId: number;
  materialId: string;
  materialTitle: string;
  topicId: string | null;
  page: number | null;
  /** Texto del fragmento (recortado). */
  quote: string;
};

/** grounded: con tus apuntes · not_found: no estaba en tus apuntes · general: explicación general pedida por la persona. */
export type AnswerStatus = "grounded" | "not_found" | "general";

/** Lo que se guarda en messages.citations de una respuesta de kora. */
export type MessageMeta = {
  status: AnswerStatus;
  sources: CitationSource[];
  topicId: string | null;
  model?: string;
  stopped?: boolean;
};

export type ChatMessage = {
  id: number | string;
  role: "user" | "assistant";
  body: string;
  meta?: MessageMeta | null;
  createdAt: string;
};

/** Eventos del stream de /api/consultas (una línea JSON por evento). */
export type TutorStreamEvent =
  | { type: "conversation"; id: string; title: string }
  | { type: "user_message"; id: number }
  | { type: "status"; step: "reading" | "searching" | "writing"; detail?: string }
  | { type: "sources"; sources: CitationSource[]; searched: number }
  | { type: "delta"; text: string }
  | { type: "not_found" }
  | { type: "done"; message: ChatMessage }
  | { type: "error"; message: string };

export type Readiness = {
  materialId: string;
  title: string;
  topicId: string | null;
  status: string;
  chunks: number;
  embedded: number;
};
