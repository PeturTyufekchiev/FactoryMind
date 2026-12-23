import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Check, Copy, Dot, LoaderCircle, Minus, Plus, UserPlus, X } from "lucide-react";
import { roleAbilities, roleRank } from "../domain/roles";
import { roleLabels, type Role } from "../lib/auth";
import { leaveDialog, prefersReducedMotion } from "../lib/motion";
import { GlassHold } from "./GlassHold";
import { MemberPhoto } from "./ProfilePhoto";
import { Field, Note } from "./ui";

/** A photo inside a ring of three arcs: one for an operator, two for an editor, three for an administrator. */
export function AccessRing({
  role,
  large = false,
  className = "",
  children,
}: {
  role?: Role;
  large?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span
      className={`access-ring ${className}`}
      style={{ "--arcs": role ? roleRank(role) + 1 : 0 } as CSSProperties}
      aria-hidden="true"
    >
      <span className={`member-photo ${large ? "large" : ""}`}>{children}</span>
    </span>
  );
}

export function CopyButton({
  text,
  children,
  className = "subtle",
}: {
  text: string;
  children: string;
  className?: string;
}) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState(""), 2500);
  }
  return (
    <button
      type="button"
      className={`button ${className}`}
      aria-live="polite"
      onClick={() => void copy()}
    >
      {state === "done" ? <Check size={15} /> : <Copy size={15} />}
      {state === "done"
        ? "Копирано"
        : state === "failed"
          ? "Маркирайте текста и го копирайте"
          : children}
    </button>
  );
}

function RolePicker({
  value,
  disabled,
  onChange,
}: {
  value: Role;
  disabled: boolean;
  onChange: (role: Role) => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  const before = useRef<[number, number]>(undefined);
  // The plate slides from the old role to the new one.
  useLayoutEffect(() => {
    const now = group.current!.querySelector<HTMLElement>("[aria-pressed=true]")!;
    const [x, w] = before.current ?? [now.offsetLeft, now.offsetWidth];
    before.current = [now.offsetLeft, now.offsetWidth];
    if (x === now.offsetLeft || prefersReducedMotion()) return;
    now.animate(
      [
        { transform: `translateX(${x - now.offsetLeft}px)`, width: `${w}px` },
        { transform: "none", width: `${now.offsetWidth}px` },
      ],
      { duration: 340, easing: "cubic-bezier(.22,1,.36,1)", pseudoElement: "::before" },
    );
  }, [value]);
  return (
    <div
      ref={group}
      className="segmented role-picker"
      role="group"
      aria-label="Роля във фабриката"
    >
      {(["operator", "editor", "administrator"] as Role[]).map((r) => (
        <button
          type="button"
          key={r}
          aria-pressed={r === value}
          disabled={disabled}
          onClick={() => onChange(r)}
        >
          {roleLabels[r]}
        </button>
      ))}
    </div>
  );
}

const marks = {
  kept: [Check, " — може"],
  gained: [Plus, " — ще може"],
  lost: [Minus, " — вече няма да може"],
  none: [Dot, " — не може"],
} as const;
/** Every ability for every role, so the window keeps its size; only the marks change. */
function Abilities({ from, to }: { from: Role; to: Role }) {
  const had = new Set(roleAbilities(from)),
    has = new Set(roleAbilities(to));
  return (
    <>
      <h3>{from === to ? "С тази роля може:" : "Какво се променя:"}</h3>
      <ul className="role-notice-list ability-list">
        {roleAbilities("administrator").map((text, i) => {
          const mark = has.has(text)
            ? had.has(text)
              ? "kept"
              : "gained"
            : had.has(text)
              ? "lost"
              : "none";
          const [Icon, meaning] = marks[mark];
          return (
            <li key={text} className={mark} style={{ "--i": i } as CSSProperties}>
              <Icon key={mark} size={14} />
              <span>{text}</span>
              <span className="sr-only">{meaning}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Every way out of the window plays the same closing motion, once. */
function useLeave(onClose: () => void) {
  const root = useRef<HTMLDialogElement>(null),
    left = useRef(false);
  function leave() {
    if (left.current) return;
    left.current = true;
    leaveDialog(root.current, onClose);
  }
  return [root, leave] as const;
}

function Refusal({ text = "" }) {
  return (
    text && (
      <div role="alert">
        <Note tone="error">{text}</Note>
      </div>
    )
  );
}

function TeamDialog({
  root,
  label,
  className = "",
  error,
  onClose,
  children,
}: {
  root: RefObject<HTMLDialogElement | null>;
  label: string;
  className?: string;
  error?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    const node = root.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={root}
      className={`role-notice notice-motion team-dialog ${className}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className="icon-button team-dialog-close"
        aria-label="Затвори"
        onClick={onClose}
      >
        <X size={18} />
      </button>
      {children}
      <Refusal text={error} />
    </dialog>
  );
}

/** One team member: who they are, what they may do, and what another role would change. */
export function MemberDialog({
  name,
  photo,
  role,
  self,
  busy,
  error,
  onRole,
  onClose,
}: {
  name: string;
  photo?: string;
  role: Role;
  self: boolean;
  busy: boolean;
  error: string;
  /** Resolves to true once the role is saved. */
  onRole: (role: Role) => Promise<boolean>;
  onClose: () => void;
}) {
  const [next, setNext] = useState(role),
    [saved, setSaved] = useState(false);
  const [root, leave] = useLeave(onClose);
  return (
    <TeamDialog root={root} label={name} className="member-dialog" onClose={leave}>
      <div className="member-dialog-head">
        <AccessRing role={next} large>
          <MemberPhoto name={name} photo={photo} />
        </AccessRing>
        <div>
          <h2>{name}</h2>
          <p className="muted">
            {next === role
              ? roleLabels[role]
              : `${roleLabels[role]} → ${roleLabels[next]}`}
          </p>
        </div>
      </div>
      {self ? (
        <p>Това сте вие. Вашата роля може да смени друг администратор.</p>
      ) : (
        <RolePicker value={next} disabled={busy || saved} onChange={setNext} />
      )}
      <Abilities from={role} to={next} />
      {!self && (
        <div className="member-confirm">
          <Refusal text={error} />
          <GlassHold
            title="Потвърждение"
            label={
              next === role && !saved
                ? "Изберете друга роля"
                : "Задръжте за потвърждение"
            }
            doneLabel="Потвърдено"
            question="Да сменя ли ролята на този човек?"
            disabled={next === role}
            onConfirm={async () => {
              const ok = await onRole(next);
              setSaved(ok);
              return ok;
            }}
            onDone={leave}
          />
        </div>
      )}
    </TeamDialog>
  );
}

/** Adds a person by email; without an account yet, gives the text to send them. */
export function InviteDialog({
  invited,
  message,
  busy,
  error,
  onAdd,
  onClose,
}: {
  invited?: { email: string; role: Role };
  message: string;
  busy: boolean;
  error: string;
  /** Resolves to true when the person already has an account and is in. */
  onAdd: (email: string, role: Role) => Promise<boolean>;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(""),
    [role, setRole] = useState<Role>("operator");
  const [root, leave] = useLeave(onClose);
  if (invited)
    return (
      <TeamDialog root={root} label="Покана" error={error} onClose={leave}>
        <h2>Изпратете тази покана</h2>
        <p className="muted">
          FactoryMind не изпраща писмо. Копирайте текста и го пратете на{" "}
          <b>{invited.email}</b>, както ви е удобно.
        </p>
        <p className="invite-text">{message}</p>
        <CopyButton text={message} className="primary">
          Копирай поканата
        </CopyButton>
      </TeamDialog>
    );
  return (
    <TeamDialog root={root} label="Добавяне на човек" error={error} onClose={leave}>
      <h2>Кого добавяте?</h2>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void onAdd(email.trim(), role).then((added) => added && leave());
        }}
      >
        <Field label="Имейл">
          <input
            aria-label="Имейл на член"
            type="email"
            autoComplete="off"
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <RolePicker value={role} disabled={busy} onChange={setRole} />
        <Abilities from={role} to={role} />
        <button className="button primary" disabled={busy}>
          {busy ? (
            <LoaderCircle className="spin" size={15} />
          ) : (
            <UserPlus size={15} />
          )}
          Добави
        </button>
      </form>
    </TeamDialog>
  );
}
