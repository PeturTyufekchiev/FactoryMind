import { uiLocale } from "../i18n/translate";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { prefersReducedMotion } from "../lib/motion";
import { plainMessage } from "../lib/server-messages";
import { afterSplash } from "../lib/splash";
import { ArrowUpRight, ArrowDownRight, Info, Download } from "lucide-react";
export const number = (n: number | null | undefined, digits = 0) =>
  n == null
    ? "—"
    : new Intl.NumberFormat(uiLocale(), {
        maximumFractionDigits: digits,
      }).format(n);
export const percent = (n: number | null | undefined, digits = 1) =>
  n == null ? "—" : `${number(n * 100, digits)}%`;
/** 0.07 is typed and shown as 7, not as 7.000000000000001. */
export const inPercent = (share: number) =>
  Number((share * 100).toPrecision(12));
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
/**
 * Number odometer: each digit rolls to its place. The digits are CSS glyph strips,
 * so the readable text stays the plain value. They start at 0 and roll up once the
 * card is on screen (after the splash), then roll again whenever the value changes.
 */
function Odometer({ value }: { value: string }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(prefersReducedMotion);
  useEffect(() => {
    const el = ref.current;
    if (shown || !el) return;
    let cancelled = false;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      seen.disconnect();
      afterSplash(() => {
        if (!cancelled) setShown(true);
      });
    });
    seen.observe(el);
    return () => {
      cancelled = true;
      seen.disconnect();
    };
  }, [shown]);
  const chars = Array.from(value);
  return (
    <b className="odo" ref={ref}>
      {chars.map((c, i) =>
        /\d/.test(c) ? (
          <i
            key={chars.length - i}
            className="odo-digit"
            aria-hidden="true"
            style={{ "--d": shown ? c : 0 } as CSSProperties}
          />
        ) : (
          <i
            key={`${chars.length - i}${c}`}
            className="odo-char"
            aria-hidden="true"
            data-c={c}
          />
        ),
      )}
      <span className="sr-only">{value}</span>
    </b>
  );
}
/**
 * Hold to confirm: the button fills while held and acts only when full; letting go
 * early drains it and nothing happens. Works with Space/Enter held as well.
 */
export function HoldButton({
  onConfirm,
  disabled = false,
  children,
  className = "button danger",
  seconds = 1.2,
}: {
  onConfirm: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  seconds?: number;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const fill = useRef<Animation | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => () => fill.current?.cancel(), []);
  function start() {
    const bar = button.current?.querySelector<HTMLElement>(".hold-fill");
    if (disabled || !bar || fill.current?.playState === "running") return;
    fill.current?.cancel();
    const run = bar.animate(
      [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
      { duration: seconds * 1000, fill: "forwards" },
    );
    fill.current = run;
    const timer = window.setInterval(() => {
      if (run.playState !== "running" || run.playbackRate < 0) {
        window.clearInterval(timer);
        return;
      }
      setLeft(Math.max(0, seconds - Number(run.currentTime ?? 0) / 1000));
    }, 100);
    setLeft(seconds);
    run.onfinish = () => {
      window.clearInterval(timer);
      setLeft(null);
      onConfirm();
      window.setTimeout(() => run.cancel(), 700);
    };
  }
  function cancel() {
    const run = fill.current;
    if (!run || run.playState !== "running" || run.playbackRate < 0) return;
    run.onfinish = () => run.cancel();
    run.updatePlaybackRate(-4);
    setLeft(null);
  }
  const held = (key: string) => key === " " || key === "Enter";
  return (
    <button
      ref={button}
      type="button"
      className={`${className} hold-button`}
      disabled={disabled}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (held(e.key) && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (held(e.key)) cancel();
      }}
    >
      <span className="hold-fill" aria-hidden="true" />
      <span className="hold-label">
        {children}
        {left !== null && (
          <small aria-hidden="true"> · {left.toFixed(1)} s</small>
        )}
      </span>
    </button>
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
        <Odometer value={value} />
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
      <div>
        {tone === "error" && typeof children === "string"
          ? plainMessage(children)
          : children}
      </div>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <svg
        className="empty-scene"
        viewBox="0 0 132 60"
        aria-hidden="true"
      >
        <circle className="empty-puff" cx="30" cy="12" r="4" />
        <circle className="empty-puff second" cx="30" cy="12" r="3" />
        <rect className="empty-chimney" x="26" y="14" width="8" height="14" rx="1.5" />
        <path className="empty-machine" d="M10 50V28l14 -8v8l14 -8v30z" />
        <rect className="empty-window" x="16" y="36" width="6" height="6" rx="1" />
        <rect className="empty-window second" x="28" y="36" width="6" height="6" rx="1" />
        <rect className="empty-belt" x="40" y="46" width="84" height="5" rx="2.5" />
        <rect className="empty-box" x="44" y="38" width="9" height="8" rx="1.5" />
        <circle className="empty-wheel" cx="46" cy="53.5" r="2" />
        <circle className="empty-wheel" cx="82" cy="53.5" r="2" />
        <circle className="empty-wheel" cx="118" cy="53.5" r="2" />
      </svg>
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
  // A number on its way ("0." or "1" of "12") may be refused by the form: it stays in the field until it is whole.
  const [typed, setTyped] = useState<{ text: string; from: number; to: number }>();
  const typing =
    typed && (Object.is(value, typed.from) || Object.is(value, typed.to));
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
      value={typing ? typed.text : Number.isFinite(value) ? value : ""}
      onChange={(e) => {
        const text = e.target.value,
          to = text === "" ? NaN : Number(text);
        setTyped({ text, from: value, to });
        onChange(to);
      }}
      onBlur={() => setTyped(undefined)}
    />
  );
}
export function download(
  filename: string,
  content: BlobPart,
  type = "application/json",
) {
  // An iPhone opens a PDF over the app, and what was typed is lost; a plain file it saves.
  const shown = /^(application\/pdf|image\/)/.test(type);
  const url = URL.createObjectURL(
    new Blob([content], { type: shown ? "application/octet-stream" : type }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Safari on a phone asks first and reads the file only after the answer.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
  grid: "var(--border)",
  text: "var(--muted)",
  cyan: "var(--cyan)",
  amber: "var(--amber)",
};
export const tooltipStyle = {
  background: "#172238",
  border: "1px solid #34445d",
  borderRadius: 10,
  color: "#e1ecf7",
  fontSize: 12,
};
export const chartAxis = {
  tick: { fill: chartTheme.text, fontSize: 11 },
  axisLine: false,
  tickLine: false,
};
