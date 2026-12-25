import { liteMotionActive } from "./lite-motion";
import { cssBox, pageZoom } from "./page-zoom";

const OPEN_EASE = "cubic-bezier(.22,1,.36,1)";
const CLOSE_EASE = "cubic-bezier(.4,0,.2,1)";
/** Parts of the content that swing down one after another, and the delay between two of them. */
const MAX_SHEETS = 8;
const SHEET_STEP_MS = 34;

/** Boxes on the move. Another press takes a box from where it is, not from the start. */
const moving = new WeakMap<HTMLElement, { open: boolean; stop: () => void }>();

function slide(
  box: HTMLElement,
  from: number,
  whole: number,
  closed: number,
  sheets: Element[],
  open: boolean,
  settle: () => void,
) {
  // Only what fits on the screen moves: the rest of a long section is out of sight anyway.
  const { top } = cssBox(box),
    screen = innerHeight / pageZoom(),
    seen = Math.max(closed, Math.min(whole, screen - Math.max(top, 0) + 60)),
    start = Math.min(from, seen),
    end = open ? seen : closed,
    duration = (open ? 320 : 210) + Math.min(160, Math.abs(end - start) * 0.3),
    easing = open ? OPEN_EASE : CLOSE_EASE;
  // Like a sheet of paper on a hinge: it comes down towards the light. Light motion only fades it.
  const folded: Keyframe = liteMotionActive()
      ? { opacity: 0 }
      : {
          opacity: 0,
          transform: "perspective(900px) rotateX(-24deg)",
          transformOrigin: "50% 0",
          filter: "brightness(.78)",
        },
    flat: Keyframe = liteMotionActive()
      ? { opacity: 1 }
      : {
          opacity: 1,
          transform: "perspective(900px) rotateX(0deg)",
          transformOrigin: "50% 0",
          filter: "brightness(1)",
        };
  box.style.overflowY = "clip";
  const runs = sheets
    .slice(0, MAX_SHEETS)
    .map((sheet, i) =>
      sheet.animate(open ? [folded, flat] : [flat, folded], {
        duration,
        delay: open ? i * SHEET_STEP_MS : 0,
        easing,
        fill: "both",
      }),
    );
  const height = box.animate(
    [{ height: `${start}px` }, { height: `${end}px` }],
    { duration, easing, fill: "forwards" },
  );
  runs.push(height);
  const stop = () => {
    moving.delete(box);
    box.style.overflowY = "";
    for (const run of runs) run.cancel();
  };
  moving.set(box, { open, stop });
  void height.finished.then(
    () => {
      settle();
      if (open) {
        moving.delete(box);
        box.style.overflowY = "";
        height.cancel(); // the last sheets still land, on the full height
        for (const run of runs) run.onfinish = () => run.cancel();
        showOpened(box);
      } else stop();
    },
    () => undefined, // another press took over
  );
}

/** A strip at the bottom edge opens out of sight: the page moves just enough to show what came. */
function showOpened(box: HTMLElement) {
  if (box.closest("dialog")) return;
  const { top, height } = box.getBoundingClientRect(),
    hidden = top + Math.min(height, innerHeight * 0.5) + 16 - innerHeight;
  if (hidden > 0) scrollBy({ top: hidden, behavior: "smooth" });
}

const still = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ||
  typeof Element.prototype.animate !== "function";

/** Opens or closes a box that holds only its content (see components/Unfold). */
export function unfold(box: HTMLElement, open: boolean, settle: () => void) {
  const run = moving.get(box),
    from = run || !open ? cssBox(box).height : 0;
  run?.stop();
  if (still()) return settle();
  slide(box, from, cssBox(box).height, 0, [...box.children], open, settle);
}

/** Every native <details>: the browser opens and closes it at once, this gives it the way there. */
export function pressSummary(event: MouseEvent) {
  const pressed = event.target instanceof Element ? event.target : null,
    summary = pressed?.closest("summary"),
    details = summary?.parentElement;
  if (
    event.defaultPrevented ||
    !(details instanceof HTMLDetailsElement) ||
    pressed!.closest("a,button,input,select,label") ||
    still()
  )
    return;
  event.preventDefault();
  const run = moving.get(details),
    open = run ? !run.open : !details.open,
    from = cssBox(details).height;
  run?.stop();
  details.open = false;
  const closed = cssBox(details).height;
  details.open = true;
  // The arrow turns with the press, not when the strip has closed.
  details.toggleAttribute("data-closing", !open);
  slide(
    details,
    from,
    cssBox(details).height,
    closed,
    [...details.children].filter((part) => part !== summary),
    open,
    () => {
      details.open = open;
      details.removeAttribute("data-closing");
    },
  );
}
