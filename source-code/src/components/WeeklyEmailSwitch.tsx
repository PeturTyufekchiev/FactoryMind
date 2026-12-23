import { useEffect, useId, useState } from "react";
import { Mail } from "lucide-react";
import { supabase } from "../lib/auth";
import { Note } from "./ui";

/** Set to true when the letter really goes out (supabase/admin/schedule_weekly_letter.sql); until then nobody is promised one. */
export const LETTER_SENT: boolean = false;
/** An administrator's own choice about the Monday letter. */
export function WeeklyEmailSwitch({ userId }: { userId: string }) {
  const [on, setOn] = useState<boolean | null>(null),
    [error, setError] = useState("");
  const titleId = useId(),
    descriptionId = useId();
  useEffect(() => {
    let alive = true;
    // Without the column (the letter is not set up yet) there is nothing to switch.
    void supabase
      ?.from("profiles")
      .select("weekly_email")
      .eq("id", userId)
      .single()
      .then(({ data }) => {
        if (alive) setOn(data?.weekly_email ?? null);
      });
    return () => {
      alive = false;
    };
  }, [userId]);
  if (on === null) return null;
  async function toggle() {
    setError("");
    setOn(!on);
    const result = await supabase!
      .from("profiles")
      .update({ weekly_email: !on })
      .eq("id", userId);
    if (!result.error) return;
    setOn(on);
    setError("Изборът не се запази. Опитайте отново.");
  }
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={`sound-toggle ${on ? "on" : ""}`}
        onClick={() => void toggle()}
      >
        <span className="sound-toggle-icon" aria-hidden="true">
          <Mail size={19} />
        </span>
        <span className="sound-toggle-text">
          <strong id={titleId}>Седмично писмо</strong>
          <small id={descriptionId}>
            Всеки понеделник на вашия имейл: ефективността, най-голямата загуба
            и невъведените смени.
          </small>
        </span>
        <span className="sound-switch" aria-hidden="true">
          <span />
        </span>
      </button>
      {error && <Note tone="error">{error}</Note>}
    </>
  );
}
