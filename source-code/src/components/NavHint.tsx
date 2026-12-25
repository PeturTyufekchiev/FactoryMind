import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { cssBox, pageZoom } from "../lib/page-zoom";

/** How long the pointer must rest on a collapsed menu icon before its hint unfolds. */
const HOLD_MS = 450;
/** Grace period after leaving an icon: reaching the next one in time glides the open card over. */
const GRACE_MS = 140;
/** Length of the fold-away animation in motion.css. */
const FOLD_MS = 160;

type Tip = {
  name: string;
  hint: string;
  active: boolean;
  top: number;
  left: number;
  leaving: boolean;
};

/** Hints for the collapsed sidebar; rendered in <body> because the sidebar scrolls and would clip them. */
export function useNavHint(enabled: boolean) {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const open = useRef(false);
  const hideNow = () => {
    window.clearTimeout(timer.current);
    open.current = false;
    setTip(null);
  };
  useEffect(() => {
    if (!enabled) hideNow();
    return () => window.clearTimeout(timer.current);
  }, [enabled]);
  useEffect(() => {
    if (!tip) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hideNow();
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hideNow, true);
    window.addEventListener("resize", hideNow);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hideNow, true);
      window.removeEventListener("resize", hideNow);
    };
  }, [tip]);
  const show = (el: Element, name: string, hint: string, active: boolean) => {
    window.clearTimeout(timer.current);
    const r = cssBox(el);
    // Keep the card on screen for the icons at the very top and bottom.
    const top = Math.min(
      Math.max(r.top + r.height / 2, 44),
      window.innerHeight / pageZoom() - 44,
    );
    open.current = true;
    setTip({ name, hint, active, top, left: r.right + 14, leaving: false });
  };
  const leave = () => {
    window.clearTimeout(timer.current);
    if (!open.current) return;
    timer.current = window.setTimeout(() => {
      open.current = false;
      setTip((t) => t && { ...t, leaving: true });
      timer.current = window.setTimeout(() => setTip(null), FOLD_MS);
    }, GRACE_MS);
  };
  const bind = (name: string, hint: string, active = false) =>
    enabled
      ? {
          "aria-label": name,
          onPointerEnter: (e: PointerEvent<HTMLElement>) => {
            const el = e.currentTarget;
            window.clearTimeout(timer.current);
            if (open.current) show(el, name, hint, active);
            else
              timer.current = window.setTimeout(
                () => show(el, name, hint, active),
                HOLD_MS,
              );
          },
          onPointerLeave: leave,
          onPointerDown: hideNow,
          // Keyboard users get the hint at once: they cannot "rest" on an icon.
          onFocus: (e: FocusEvent<HTMLElement>) =>
            e.currentTarget.matches(":focus-visible, :has(:focus-visible)") &&
            show(e.currentTarget, name, hint, active),
          onBlur: hideNow,
        }
      : {};
  const node =
    tip &&
    createPortal(
      <div
        role="tooltip"
        className={`nav-hint${tip.leaving ? " leaving" : ""}`}
        // Moved without layout. `translate` comes before `scale`, so the card unfolds
        // in its place; inside `transform` the unfolding would shrink the distance too.
        style={{ translate: `${tip.left}px calc(${tip.top}px - 50%)` }}
      >
        <div className="nav-hint-body" key={tip.name}>
          <strong>
            {tip.name}
            {tip.active && <em>Отворена сега</em>}
          </strong>
          <span>{tip.hint}</span>
        </div>
      </div>,
      document.body,
    );
  return { bind, node };
}
