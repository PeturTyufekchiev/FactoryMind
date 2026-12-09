import { uiLocale } from "../i18n/translate";
import type { ReactNode } from "react";
import { ArrowUpRight, ArrowDownRight, Info, Download } from "lucide-react";
export const number = (n: number | null | undefined, digits = 0) =>
  n == null
    ? "—"
    : new Intl.NumberFormat(uiLocale(), {
        maximumFractionDigits: digits,
      }).format(n);
export const percent = (n: number | null | undefined, digits = 1) =>
  n == null ? "—" : `${number(n * 100, digits)}%`;
export function Panel({
  title,
  eyebrow,
  action,
  children,
  className = "",
  id,
}: {
  id?: string;
  title?: string;
  eyebrow?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      className={`panel ${className}`}
    >
      {title && (
        <div className="panel-head">
          <div>
            {eyebrow && <span className="eyebrow">{eyebrow}</span>}
            <h2>{title}</h2>
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Kpi({
  label,
  value,
  unit,
  delta,
  positive = true,
  children,
  accent = false,
}: {
  label: string;
  value: string;
  unit?: string;
  delta?: string;
  positive?: boolean;
  children?: ReactNode;
  accent?: boolean;
}) {
  return (
    <article className={`kpi ${accent ? "kpi-accent" : ""}`}>
      <div className="kpi-label">
        {label}
        <span className="small-dot" />
      </div>
      <div className="kpi-value">
        {value}
        <span>{unit}</span>
      </div>
      <div className="kpi-foot">
        {delta && (
          <span className={positive ? "trend-up" : "trend-down"}>
            {positive ? (
              <ArrowUpRight size={14} />
            ) : (
              <ArrowDownRight size={14} />
            )}{" "}
            {delta}
          </span>
        )}
        {children}
      </div>
    </article>
  );
}
export function Note({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "warning" | "error";
}) {
  return (
    <div className={`note ${tone}`}>
      <Info size={16} />
      <div>{children}</div>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <div>{children}</div>
    </div>
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Numeric({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  label,
  disabled = false,
  placeholder,
  describedBy,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  disabled?: boolean;
  placeholder?: string;
  describedBy?: string;
}) {
  return (
    <input
      aria-label={label}
      aria-describedby={describedBy}
      placeholder={placeholder}
      disabled={disabled}
      type="number"
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(value) ? value : ""}
      onChange={(e) =>
        onChange(e.target.value === "" ? NaN : Number(e.target.value))
      }
    />
  );
}
export function download(
  filename: string,
  text: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function DownloadButton({
  label = "Изтегли",
  filename,
  data,
}: {
  label?: string;
  filename: string;
  data: unknown;
}) {
  return (
    <button
      className="button subtle"
      onClick={() => download(filename, JSON.stringify(data, null, 2))}
    >
      <Download size={15} />
      {label}
    </button>
  );
}
export const chartTheme = {
  grid: "#243147",
  text: "#8da1bb",
  cyan: "#45d8e9",
  green: "#49d7ac",
  amber: "#edb86a",
  purple: "#9a90e9",
};
export const tooltipStyle = {
  background: "#172238",
  border: "1px solid #34445d",
  borderRadius: 10,
  color: "#e1ecf7",
  fontSize: 12,
};
