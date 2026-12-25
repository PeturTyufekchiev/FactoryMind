import { fieldExample } from "../../domain/field-examples";
import { celebrate, pulseConfirm } from "../../lib/motion";
import { FieldHint, examplePlaceholder } from "../FieldExample";
import { uiLocale } from "../../i18n/translate";
import { useId } from "react";
import { alphabetical } from "../../lib/choice-order";
import { useContext } from "react";
import { LocaleContext } from "../../i18n/context";
import { useState, type ReactNode, type FormEvent } from "react";
import { Field, Note } from "../ui";
export function ActionForm({
  children,
  onSubmit,
  label = "Запази",
  disabled = false,
  celebrateOnSuccess = false,
}: {
  children: ReactNode;
  onSubmit: () => Promise<void>;
  label?: string;
  disabled?: boolean;
  celebrateOnSuccess?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await onSubmit();
      setMessage("Записът е запазен.");
      pulseConfirm();
      if (celebrateOnSuccess) celebrate();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="am-form">
      {children}
      <button className="button primary" disabled={busy || disabled}>
        {busy ? "Записване…" : label}
      </button>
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
    </form>
  );
}
/**
 * What was typed over the saved values. A refresh of the lists leaves it alone,
 * and a save drops only what it sent: the rest was typed while it was saving.
 */
export function useTyped<T>() {
  const [typed, setTyped] = useState<Record<string, T>>({});
  return {
    typed,
    type: (change: Record<string, T>) =>
      setTyped((before) => ({ ...before, ...change })),
    drop: (sent: Record<string, T>) =>
      setTyped((now) =>
        Object.fromEntries(
          Object.entries(now).filter(([key, value]) => sent[key] !== value),
        ),
      ),
  };
}
export function Input({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  maxLength = 4000,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  maxLength?: number;
}) {
  useContext(LocaleContext);
  const id = useId(),
    example = fieldExample(label);
  return (
    <Field label={label}>
      <input
        aria-label={label}
        aria-describedby={example?.hint && id}
        placeholder={examplePlaceholder(example)}
        type={type}
        required={required}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? "any" : undefined}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <FieldHint example={example} id={id} />
    </Field>
  );
}
export function Select({
  label,
  value,
  onChange,
  options,
  empty,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { id: string; name: string }[];
  empty?: string;
}) {
  useContext(LocaleContext);
  const choices =
    /статус|приоритет|сериозност|изглед|период|посока|интервал/i.test(label)
      ? options
      : alphabetical(options, (o) => o.name);
  return (
    <Field label={label}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {choices.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </Field>
  );
}
export const options = (values: Record<string, string>) =>
  Object.entries(values).map(([id, name]) => ({ id, name }));
export const localDate = (date?: string | null) =>
  date ? new Date(date).toLocaleString(uiLocale(), {
        dateStyle: "medium",
        timeStyle: "short",
      }) : "Не е въведена";
export const dateInput = (date?: string | null) =>
  date
    ? new Date(Date.parse(date) - new Date(date).getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
    : "";
/** The day on the user's own clock; stored times are in UTC. */
export const localDay = (date = new Date().toISOString()) =>
  dateInput(date).slice(0, 10);
/** The database takes only a code like EUR; anything else would stop the repair later. */
export function currencyCode(value: string) {
  if (!/^[A-Z]{3}$/.test(value))
    throw Error("Валутата се пише с три латински букви, например EUR.");
  return value;
}
export const num = (value: string) =>
  value.trim() === "" ? null : Number(value);
