import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, can } from "./auth";
import type { Business } from "./businesses";
import { defaultLogo, validLogo, type BusinessLogo } from "../domain/branding";
export function useBusinessBranding(
  business: Business | undefined,
  factoryId: string,
  userId?: string,
) {
  const scope = `${userId ?? "reference"}:${business?.id ?? factoryId}`;
  const active = useRef(scope);
  active.current = scope;
  const [state, setState] = useState<{ scope: string; logo: BusinessLogo }>({
      scope,
      logo: defaultLogo(factoryId),
    }),
    [error, setError] = useState("");
  const cloud = business?.storage === "cloud";
  const refresh = useCallback(async () => {
    if (!cloud || !supabase || !business) return;
    const requestScope = scope;
    const { data, error: issue } = await supabase
      .from("business_branding")
      .select("logo")
      .eq("workspace_id", business.id)
      .maybeSingle();
    if (active.current !== requestScope) return;
    if (issue) {
      setError(
        "Логото на фирмата не се зареди. Проверете връзката и презаредете страницата.",
      );
      return;
    }
    setError("");
    setState({
      scope,
      logo: validLogo(data?.logo) ? data.logo : defaultLogo(factoryId),
    });
  }, [scope, cloud, business?.id, factoryId]);
  useEffect(() => {
    setError("");
    setState({ scope, logo: defaultLogo(factoryId) });
    if (cloud) {
      void refresh();
      // A logo changes rarely: ask when someone comes back to the page. Phones
      // send only the first of the two events, a second window only the other.
      const back = () => {
        if (!document.hidden) void refresh();
      };
      document.addEventListener("visibilitychange", back);
      window.addEventListener("focus", back);
      return () => {
        document.removeEventListener("visibilitychange", back);
        window.removeEventListener("focus", back);
      };
    }
    try {
      const stored = JSON.parse(
        localStorage.getItem(`factorymind.logo.${scope}`) ?? "null",
      );
      if (validLogo(stored)) setState({ scope, logo: stored });
    } catch {
      /* Invalid local values fall back to a preset. */
    }
  }, [scope, cloud, refresh, factoryId]);
  async function save(logo: BusinessLogo) {
    if (!business || !can(business.role, "layout"))
      throw Error("Само администратор и редактор сменят фирменото лого.");
    if (!validLogo(logo)) throw Error("Невалидно лого.");
    const requestScope = scope;
    if (cloud && supabase) {
      const { error } = await supabase.rpc("set_business_logo", {
        p_workspace: business.id,
        p_logo: logo,
      });
      if (error)
        throw Error(
          error.code === "PGRST202"
            ? "Логото не може да се запази в момента. Опитайте по-късно."
            : error.message,
        );
    } else
      localStorage.setItem(`factorymind.logo.${scope}`, JSON.stringify(logo));
    if (active.current !== requestScope) return;
    setError("");
    setState({ scope, logo });
  }
  return {
    logo: state.scope === scope ? state.logo : defaultLogo(factoryId),
    error,
    save,
  };
}
