import { authFetch } from "./auth-rate-limit";
import { createClient } from "@supabase/supabase-js";
export const supabase =
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
    ? createClient(
        import.meta.env.VITE_SUPABASE_URL,
        import.meta.env.VITE_SUPABASE_ANON_KEY,
        { global: { fetch: authFetch } },
      )
    : null;
export type Role = "operator" | "editor" | "administrator";
export const roleLabels: Record<Role, string> = {
  administrator: "Администратор",
  editor: "Редактор",
  operator: "Оператор",
};
export function can(
  role: Role | null,
  action:
    | "read"
    | "save"
    | "import"
    | "finance"
    | "configure"
    | "users"
    | "layout",
) {
  if (!role) return false;
  return (
    action === "read" ||
    action === "save" ||
    role === "administrator" ||
    (action === "layout" && role === "editor")
  );
}

export function canViewPage(role: Role | null, page: string) {
  return page === "team"
    ? role === "administrator"
    : page === "finance"
      ? can(role, "finance")
      : page === "data"
        ? role === null || can(role, "import")
        : true;
}
