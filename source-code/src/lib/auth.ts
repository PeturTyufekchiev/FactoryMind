import { authFetch } from "./auth-rate-limit";
import { createClient, type AuthError } from "@supabase/supabase-js";
export const supabase =
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
    ? createClient(
        import.meta.env.VITE_SUPABASE_URL,
        import.meta.env.VITE_SUPABASE_ANON_KEY,
        { global: { fetch: authFetch } },
      )
    : null;
/**
 * Checks a password without touching the open session: signing in again would
 * replace a session confirmed with a two-factor code by an unconfirmed one.
 */
export async function checkPassword(
  email: string,
  password: string,
): Promise<AuthError | null> {
  const { auth } = createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "factorymind-password-check",
      },
    },
  );
  const { error } = await auth.signInWithPassword({ email, password });
  if (!error) await auth.signOut({ scope: "local" });
  return error;
}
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
      : true;
}
