import { useLayoutEffect, useRef } from "react";
import { Check } from "lucide-react";
import { roleAbilities } from "../domain/roles";
import { roleLabels, type Role } from "../lib/auth";
import { MemberPhoto } from "./ProfilePhoto";
import { Field, Note } from "./ui";

/** One team member in a window of their own: photo, role and what it allows. */
export function MemberDialog({
  name,
  photo,
  role,
  busy,
  error,
  message,
  onRole,
  onClose,
}: {
  name: string;
  photo?: string;
  role: Role;
  busy: boolean;
  error: string;
  message: string;
  onRole: (role: Role) => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = root.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={root}
      className="role-notice notice-motion"
      aria-labelledby="member-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="member-dialog-head">
        <span className="member-photo large">
          <MemberPhoto name={name} photo={photo} />
        </span>
        <h2 id="member-dialog-title">{name}</h2>
      </div>
      <Field label="Роля във фабриката">
        <select
          aria-label={`Роля на ${name}`}
          value={role}
          disabled={busy}
          onChange={(e) => onRole(e.target.value as Role)}
        >
          {(Object.keys(roleLabels) as Role[]).map((r) => (
            <option key={r} value={r}>
              {roleLabels[r]}
            </option>
          ))}
        </select>
      </Field>
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
      {message && (
        <div role="status">
          <Note>{message}</Note>
        </div>
      )}
      <h3>С тази роля може:</h3>
      <ul className="role-notice-list">
        {roleAbilities(role).map((text) => (
          <li key={text}>
            <Check size={14} /> {text}
          </li>
        ))}
      </ul>
      <button className="button primary" onClick={onClose}>
        Затвори
      </button>
    </dialog>
  );
}
