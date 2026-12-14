"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

export type FormState = { error?: string };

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
