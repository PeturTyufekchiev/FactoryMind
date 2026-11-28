import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./auth";
type Choice = "started" | "skipped" | "completed";
const choices: readonly string[] = ["started", "skipped", "completed"];
export function readOnboardingChoice(user: User | null) {
  if (!user) return null;
  try {
    const saved = localStorage.getItem(`factorymind.onboarding.v1.${user.id}`);
    if (saved && choices.includes(saved)) return saved as Choice;
  } catch {
    /* Cloud metadata can still identify a returning account. */
  }
  const remote = user.user_metadata?.factorymind_onboarding_v1;
  return choices.includes(remote) ? (remote as Choice) : null;
}
export function hasTrainingHistory(id: string) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k?.startsWith(`factorymind.training.v1.${id}:`) &&
        localStorage.getItem(k)
      )
        return true;
    }
  } catch {}
  return false;
}
export function useFirstRun(
  user: User | null,
  ready: boolean,
  onOpen: () => void,
) {
  const invited = useRef<string | null>(null);
  const [decision, setDecision] = useState<{
      owner: string;
      choice: Choice;
    } | null>(null),
    [failure, setFailure] = useState<{ owner: string; message: string } | null>(
      null,
    );
  const currentOwner = useRef(user?.id);
  currentOwner.current = user?.id;
  const sync = useRef(Promise.resolve());
  const error = failure?.owner === user?.id ? (failure?.message ?? "") : "";
  const status = user
    ? decision?.owner === user.id
      ? decision.choice
      : readOnboardingChoice(user)
    : null;
  const pending = !!user && !status && !hasTrainingHistory(user.id);
  useEffect(() => {
    if (!user) {
      invited.current = null;
      return;
    }
    if (ready && pending && invited.current !== user.id) {
      invited.current = user.id;
      onOpen();
    }
  }, [user?.id, ready, pending, onOpen]);
  function mark(choice: Choice) {
    if (!user || status === choice) return;
    setDecision({ owner: user.id, choice });
    setFailure(null);
    const owner = user.id;
    const fail = (message: string) => setFailure({ owner, message });
    try {
      localStorage.setItem(`factorymind.onboarding.v1.${user.id}`, choice);
    } catch {
      fail("Изборът за обучението не се запази в браузъра.");
    }
    if (supabase)
      sync.current = sync.current
        .then(async () => {
          if (currentOwner.current !== owner) return;
          const { error } = await supabase!.auth.updateUser({
            data: { factorymind_onboarding_v1: choice },
          });
          if (error)
            fail(
              "Изборът за обучението е запазен локално, но не се синхронизира с профила.",
            );
        })
        .catch(() =>
          fail(
            "Изборът за обучението е запазен локално, но не се синхронизира с профила.",
          ),
        );
  }
  return { pending, mark, error };
}
