import { getSessionUser } from "@/lib/auth";
import { subjectColor } from "@/lib/subject-color";
import { Sidebar } from "./sidebar";

/** Barra lateral de la app; no se muestra a quien no inició sesión. */
export async function AppSidebar() {
  const { user, supabase } = await getSessionUser();
  if (!user) return null;

  const { data } = await supabase
    .from("subjects")
    .select("id, name, color")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true });

  return (
    <Sidebar
      name={user.name ?? ""}
      email={user.email ?? ""}
      accountType={user.accountType}
      subjects={(data ?? []).map((s) => ({ id: s.id, name: s.name, color: subjectColor(s.id, s.color) }))}
    />
  );
}
