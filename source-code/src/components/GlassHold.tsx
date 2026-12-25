import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { confirmTranslated } from "../i18n/translate";
import { prefersReducedMotion } from "../lib/motion";
import { pageZoom } from "../lib/page-zoom";
import "../glass-hold.css";

const HOLD_MS = 2500,
  DRAIN_MS = 450,
  DONE_MS = 1100;
/** The lines inside the glass at each end, in button heights from the edge. */
const LINES = [0.143, 0.263, 0.374, 0.486, 0.593, 0.703];
const TIP = 0.087;

/**
 * One line of the glass, `c` heights from the end: a small drop at first, then
 * wider, then a straight front. The liquid uses the same shapes, so it grows
 * out of one end and closes into the other.
 */
function front(c: number, H: number, wave: (v: number) => number, flipAt?: number) {
  const drop = c < LINES[0];
  const size = Math.max(0, c - TIP) / (LINES[0] - TIP);
  const left = drop ? TIP - 0.056 * size : 0.031 - (c - LINES[0]) * 1.5;
  const h = drop ? 0.168 * size : Math.min(0.9, 0.168 + (c - LINES[0]) * 1.42);
  const n = 2 + Math.min(6, Math.max(0, c - LINES[0]) * 16);
  const middle = (left + c) / 2,
    a = (c - left) / 2;
  let path = "";
  for (let i = 0; i < 96; i++) {
    const at = (i / 96) * 2 * Math.PI,
      up = Math.sin(at),
      right = Math.cos(at) > 0;
    const v = h * up,
      reach = a * (1 - Math.abs(up) ** n) ** (1 / n);
    const u = right ? middle + reach + wave(v) * Math.min(1, size) : middle - reach;
    const x = flipAt === undefined ? u * H : flipAt - u * H;
    path += `${i ? "L" : "M"}${x.toFixed(1)} ${((v + 0.5) * H).toFixed(1)}`;
  }
  return `${path}Z`;
}
/** The filled part of the button: from the left end, or all but a drop at the right one. */
function liquid(c: number, W: number, H: number, wave: (v: number) => number) {
  const whole = W / H;
  if (c < whole / 2) return front(c, H, wave);
  const rest = whole - c;
  return `M-9 -9H${W + 9}V${H + 9}H-9Z${rest > TIP ? front(rest, H, (v) => -wave(v), W) : ""}`;
}

/** Hold to confirm: the glass fills in 2.5 seconds, letting go drains it. */
export function GlassHold({
  title,
  label,
  doneLabel,
  question,
  disabled,
  onConfirm,
  onDone,
}: {
  title: string;
  label: string;
  doneLabel: string;
  /** Asked instead of the hold when a screen reader presses the button. */
  question: string;
  disabled: boolean;
  /** Resolves to true when it worked; otherwise the glass drains. */
  onConfirm: () => Promise<boolean>;
  /** After "done" was on screen for a moment. */
  onDone: () => void;
}) {
  const id = useId().replace(/\W/g, "");
  const root = useRef<HTMLButtonElement>(null),
    percent = useRef<HTMLSpanElement>(null),
    ink = useRef<HTMLSpanElement>(null),
    main = useRef<SVGPathElement>(null),
    ahead = useRef<SVGPathElement>(null),
    paint = useRef<SVGLinearGradientElement>(null);
  const state = useRef({ level: 0, holding: false, frame: 0, last: 0 });
  const [size, setSize] = useState({ W: 0, H: 0 });
  const [phase, setPhase] = useState<"idle" | "saving" | "done">("idle");
  const locked = disabled || phase !== "idle";

  useLayoutEffect(() => {
    const glass = root.current!.querySelector<HTMLElement>(".gh-glass")!;
    const measure = () => setSize({ W: glass.clientWidth, H: glass.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(glass);
    return () => observer.disconnect();
  }, []);
  useEffect(() => () => cancelAnimationFrame(state.current.frame), []);
  useEffect(() => {
    if (phase !== "done") return;
    const timer = window.setTimeout(onDone, DONE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  function draw(now: number) {
    const { level } = state.current,
      { W, H } = size;
    const t = now / 1000,
      still = prefersReducedMotion();
    const wave = (v: number) =>
      still ? 0 : 0.07 * Math.sin(5.6 * v + 3.1 * t) + 0.03 * Math.sin(10.7 * v - 4.4 * t);
    const second = (v: number) =>
      still ? 0 : 0.13 + 0.09 * Math.sin(5 * v - 2.8 * t + 1);
    const c = TIP + level * (W / H - 2 * TIP);
    const path = level ? liquid(c, W, H, wave) : "";
    main.current!.setAttribute("d", path);
    ahead.current!.setAttribute("d", level ? liquid(c, W, H, second) : "");
    paint.current!.setAttribute("x1", String(c * H));
    paint.current!.setAttribute("x2", String((c - 3.4) * H));
    ink.current!.style.clipPath = `path(evenodd, "${path || "M0 0Z"}")`;
    percent.current!.textContent = `${Math.round(level * 100)}%`;
  }
  function step(now: number) {
    const s = state.current;
    // A tab that was hidden must not finish the hold in one jump.
    const passed = Math.min(50, now - s.last);
    s.last = now;
    s.level = Math.min(1, Math.max(0, s.level + passed / (s.holding ? HOLD_MS : -DRAIN_MS)));
    draw(now);
    if (s.holding && s.level === 1) void finish();
    else if (s.holding || s.level) s.frame = requestAnimationFrame(step);
  }
  function run(holding: boolean) {
    const s = state.current;
    if (s.holding === holding && (holding || !s.level)) return;
    s.holding = holding;
    root.current?.classList.toggle("held", holding);
    cancelAnimationFrame(s.frame);
    s.last = performance.now();
    s.frame = requestAnimationFrame(step);
  }
  async function finish() {
    state.current.holding = false;
    state.current.level = 1;
    root.current?.classList.remove("held");
    draw(performance.now());
    setPhase("saving");
    const ok = await onConfirm();
    setPhase(ok ? "done" : "idle");
    if (!ok) run(false);
  }
  const release = () => {
    if (state.current.holding) run(false);
  };
  /** The light on the glass, and later the ring, come from where the finger is. */
  function follow(e: PointerEvent<HTMLButtonElement>) {
    const box = e.currentTarget.getBoundingClientRect(),
      zoom = pageZoom();
    e.currentTarget.style.setProperty("--px", `${(e.clientX - box.left) / zoom}px`);
    e.currentTarget.style.setProperty("--py", `${(e.clientY - box.top) / zoom}px`);
  }
  const isHoldKey = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";
  const text = phase === "saving" ? "Записване…" : phase === "done" ? doneLabel : label;
  return (
    <div className={`glass-hold ${phase}`}>
      <div className="gh-info" aria-hidden="true">
        <span>{title}</span>
        {phase === "done" ? <span>Готово</span> : <span ref={percent}>0%</span>}
      </div>
      <button
        ref={root}
        type="button"
        className="gh-button"
        aria-disabled={locked}
        onPointerDown={(e) => {
          follow(e);
          if (!locked && e.button === 0) run(true);
        }}
        onPointerMove={follow}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onBlur={release}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!isHoldKey(e)) return;
          e.preventDefault();
          if (!locked && !e.repeat) run(true);
        }}
        onKeyUp={(e) => {
          if (!isHoldKey(e)) return;
          e.preventDefault();
          release();
        }}
        onClick={(e) => {
          // No pointer and no key: a screen reader, which cannot hold.
          if (!e.detail && !locked && confirmTranslated(question)) void finish();
        }}
      >
        <span className="gh-glass">
          <svg width={size.W} height={size.H} aria-hidden="true">
            <defs>
              <linearGradient id={id} ref={paint} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="0">
                <stop offset="0" stopColor="#ffdfb4" />
                <stop offset=".3" stopColor="#feb877" />
                <stop offset=".72" stopColor="#f68a3d" />
                <stop offset="1" stopColor="#f0762b" />
              </linearGradient>
            </defs>
            {size.H > 0 &&
              LINES.flatMap((c, i) =>
                [undefined, size.W].map((flip) => (
                  <path
                    key={`${c}${flip}`}
                    className="gh-line"
                    opacity={1 - i * 0.14}
                    d={front(c, size.H, () => 0, flip)}
                  />
                )),
              )}
            <path ref={ahead} className="gh-ahead" fillRule="evenodd" />
            <path ref={main} className="gh-liquid" fillRule="evenodd" fill={`url(#${id})`} />
          </svg>
          <span className="gh-label">{text}</span>
          <span className="gh-green" aria-hidden="true">
            <i />
            <i />
          </span>
          <span className="gh-label ink" ref={ink} aria-hidden="true">
            {text}
          </span>
          <span className="gh-shine" aria-hidden="true" />
        </span>
      </button>
      <span className="sr-only" role="status">
        {phase === "done" ? doneLabel : ""}
      </span>
    </div>
  );
}
