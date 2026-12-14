"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

export type FormState = { error?: string; ok?: boolean };

export async function createSubject(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Poné un nombre para la materia." };

  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("subjects")
    .insert({ name, owner_id: user.id })
    .select("id")
    .single();
  if (error) return { error: `No se pudo crear la materia: ${error.message}` };

  redirect(`/materias/${data.id}`);
}

export async function createTopic(_prev: FormState, formData: FormData): Promise<FormState> {
  const title = String(formData.get("title") ?? "").trim();
  const subjectId = String(formData.get("subject_id") ?? "");
  if (!title) return { error: "Poné un nombre para el tema." };

  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("topics")
    .insert({ title, subject_id: subjectId })
    .select("id")
    .single();
  if (error) return { error: `No se pudo crear el tema: ${error.message}` };

  redirect(`/temas/${data.id}`);
}

export async function renameSubject(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "El nombre no puede quedar vacío." };

  const { supabase } = await requireUser();
  const { error } = await supabase.from("subjects").update({ name }).eq("id", id);
  if (error) return { error: `No se pudo renombrar: ${error.message}` };
  refresh();
  return { ok: true };
}

export async function renameTopic(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { error: "El nombre no puede quedar vacío." };

  const { supabase } = await requireUser();
  const { error } = await supabase.from("topics").update({ title }).eq("id", id);
  if (error) return { error: `No se pudo renombrar: ${error.message}` };
  refresh();
  return { ok: true };
}

/** Borra la materia con sus temas y materiales (y los archivos subidos). */
export async function deleteSubject(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const { supabase } = await requireUser();

  const removed = await removeFiles(supabase, { subject_id: id });
  if (removed) return removed;
  const { error } = await supabase.from("subjects").delete().eq("id", id);
  if (error) return { error: `No se pudo borrar la materia: ${error.message}` };
  redirect("/materias");
}

/** Borra el tema con sus materiales (y los archivos subidos). */
export async function deleteTopic(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const { supabase } = await requireUser();

  const { data: topic } = await supabase.from("topics").select("subject_id").eq("id", id).maybeSingle();
  if (!topic) return { error: "El tema ya no existe." };
  const removed = await removeFiles(supabase, { topic_id: id });
  if (removed) return removed;
  const { error } = await supabase.from("topics").delete().eq("id", id);
  if (error) return { error: `No se pudo borrar el tema: ${error.message}` };
  redirect(`/materias/${topic.subject_id}`);
}

/** Los archivos se borran antes que las filas: la política de Storage mira el material. */
async function removeFiles(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  where: { subject_id: string } | { topic_id: string },
): Promise<FormState | null> {
  const column = "subject_id" in where ? "subject_id" : "topic_id";
  const value = "subject_id" in where ? where.subject_id : where.topic_id;
  const { data: materials, error } = await supabase
    .from("materials")
    .select("storage_path")
    .eq(column, value)
    .not("storage_path", "is", null);
  if (error) return { error: `No se pudieron leer los materiales: ${error.message}` };
  const paths = materials.map((m) => m.storage_path!).filter(Boolean);
  for (let i = 0; i < paths.length; i += 100) {
    const { error: rmErr } = await supabase.storage.from("materials").remove(paths.slice(i, i + 100));
    if (rmErr) return { error: `No se pudieron borrar los archivos: ${rmErr.message}` };
  }
  return null;
}
