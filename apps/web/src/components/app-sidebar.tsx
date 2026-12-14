import { getSessionUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { Sidebar } from "./sidebar";

/** Barra lateral de la app; no se muestra a quien no inició sesión. */
export async function AppSidebar() {
  const { user, supabase } = await getSessionUser();
  if (!user) return null;

  const [{ data }, { data: recent }] = await Promise.all([
    supabase.from("subjects").select("id, name, color").eq("owner_id", user.id).order("created_at", { ascending: true }),
    supabase
      .from("conversations")
      .select("id, title")
      .eq("kind", "ai_tutor")
      .eq("created_by", user.id)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(4),
  ]);

  return (
    <Sidebar
      name={user.name ?? ""}
      email={user.email ?? ""}
      accountType={user.accountType}
      subjects={(data ?? []).map((s) => ({ id: s.id, name: s.name, color: subjectColor(s.id, s.color) }))}
      consultas={(recent ?? []).map((c) => ({ id: c.id, title: c.title ?? "Consulta" }))}
    />
  );
}
