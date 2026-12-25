import { useEffect, useRef, useState } from "react";
import { UserRound, Settings2, LogOut, LockKeyhole } from "lucide-react";
import { BusinessAvatar } from "./BusinessAvatar";
import type { BusinessLogo } from "../domain/branding";
import { roleLabels, type Role } from "../lib/auth";
import { usePop } from "../lib/motion";
export function ProfileMenu({
  logo,
  name,
  email,
  role,
  onSettings,
  onLogout,
}: {
  logo: BusinessLogo;
  name: string;
  email?: string;
  role: Role | null;
  onSettings: (section?: string) => void;
  onLogout: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const { panel, shown } = usePop<HTMLDivElement>(open, trigger);
  useEffect(() => {
    if (!open) return;
    root.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
      ?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function choose(section?: string) {
    setOpen(false);
    onSettings(section);
  }
  return (
    <div
      className="profile-menu"
      ref={root}
      onBlur={(e) => {
        if (
          e.relatedTarget &&
          !e.currentTarget.contains(e.relatedTarget as Node)
        )
          setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          setOpen(false);
          trigger.current?.focus();
        }
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          if (!open) {
            setOpen(true);
            return;
          }
          const items = [
            ...(root.current?.querySelectorAll<HTMLButtonElement>(
              '[role="menuitem"]:not(:disabled)',
            ) ?? []),
          ];
          const i = items.indexOf(document.activeElement as HTMLButtonElement);
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? items.length - 1
                : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                  items.length;
          items[next]?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        className="top-avatar profile-trigger"
        aria-label="Меню на профила"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? "profile-quick-menu" : undefined}
        onClick={() => setOpen(!open)}
        title="Профил и бързи действия"
      >
        <BusinessAvatar logo={logo} />
      </button>
      {shown && (
        <div
          className="profile-dropdown"
          id="profile-quick-menu"
          ref={panel}
          inert={!open}
          role="menu"
          aria-label="Бързи действия за профила"
        >
          <div className="profile-menu-summary">
            <span className="profile-menu-avatar" aria-hidden="true">
              <BusinessAvatar logo={logo} />
            </span>
            <strong>{name || "Референтен режим"}</strong>
            {email && <small>{email}</small>}
            <span className="badge">
              {role ? roleLabels[role] : "Без активен вход"}
            </span>
          </div>
          <button role="menuitem" onClick={() => choose("profile-settings")}>
            <UserRound size={15} /> Моят профил
          </button>
          <button role="menuitem" onClick={() => choose()}>
            <Settings2 size={15} /> Настройки
          </button>
          {role && (
            <button role="menuitem" onClick={() => choose("password-settings")}>
              <LockKeyhole size={15} /> Смяна на парола
            </button>
          )}
          {role && (
            <>
              <div className="menu-divider" />
              <button
                role="menuitem"
                className="logout-item"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onLogout();
                    setOpen(false);
                  } catch {
                    setError("Изходът не успя. Опитайте отново.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <LogOut size={15} />
                {busy ? "Излизане…" : "Изход"}
              </button>
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
