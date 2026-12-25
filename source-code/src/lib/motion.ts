import { liteMotionActive } from "./lite-motion";
import { cssBox, pageZoom } from "./page-zoom";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";

/** Delay between cards that enter together, and how many steps the stagger has. */
const REVEAL_STEP_MS = 70;
const REVEAL_STEPS = 6;

/** Reduced motion from the system, or light motion chosen for this browser. */
export function prefersReducedMotion() {
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    liteMotionActive()
  );
}
let workspaceTransition: Promise<void> | null = null;
export function transitionWorkspace(update: () => void) {
  if (
    !prefersReducedMotion() &&
    typeof document.startViewTransition === "function"
  ) {
    const transition = document.startViewTransition(update);
    void transition.ready.catch(() => {
      /* A newer navigation can supersede a snapshot. */
    });
    const done = transition.finished.catch(() => undefined);
    workspaceTransition = done;
    void done.then(() => {
      if (workspaceTransition === done) workspaceTransition = null;
    });
  } else update();
}
/** Runs `show` once the page change has finished, so a modal opened by the new page
    fades in on top instead of being drawn under the page that is still moving in. */
export function afterWorkspaceTransition(show: () => void) {
  if (workspaceTransition) void workspaceTransition.then(show);
  else show();
}

/** Theme wipe: the new look spreads in a circle from the click (the control's centre for keyboard use). */
export function revealFrom(event: MouseEvent<HTMLElement>, update: () => void) {
  if (
    prefersReducedMotion() ||
    typeof document.startViewTransition !== "function"
  ) {
    update();
    return;
  }
  const box = event.currentTarget.getBoundingClientRect();
  const x = event.detail ? event.clientX : box.left + box.width / 2;
  const y = event.detail ? event.clientY : box.top + box.height / 2;
  const radius = Math.hypot(
    Math.max(x, innerWidth - x),
    Math.max(y, innerHeight - y),
  );
  const root = document.documentElement;
  // The workspace snapshot must be part of the page here, not animate on its own.
  root.dataset.themeWipe = "";
  const transition = document.startViewTransition(() => flushSync(update));
  void transition.ready
    .then(() =>
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 480,
          easing: "cubic-bezier(.22,1,.36,1)",
          pseudoElement: "::view-transition-new(root)",
        },
      ),
    )
    .catch(() => undefined);
  void transition.finished.finally(() => {
    delete root.dataset.themeWipe;
  });
}

// The control a person last pressed, so success feedback lands on it without every form passing refs around.
let lastPressed: { el: HTMLElement | SVGElement; at: number } | undefined;
if (typeof document !== "undefined") {
  const remember = (target: EventTarget | null | undefined) => {
    const el =
      target instanceof Element ? target.closest("button,[role=button]") : null;
    if (el instanceof HTMLElement || el instanceof SVGElement)
      lastPressed = { el, at: Date.now() };
  };
  document.addEventListener("pointerdown", (e) => remember(e.target), true);
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === " ") remember(e.target);
    },
    true,
  );
  document.addEventListener(
    "submit",
    (e) => remember((e as SubmitEvent).submitter),
    true,
  );
}
function pressed() {
  return lastPressed?.el.isConnected && Date.now() - lastPressed.at < 60_000
    ? lastPressed.el
    : undefined;
}

/** Pulse to confirm: the button that saved turns into a drawn check for a moment. */
export function pulseConfirm() {
  const el = pressed();
  if (!el || prefersReducedMotion()) return;
  el.classList.remove("confirm-success");
  void el.getBoundingClientRect(); // restart the animation when saved twice
  el.classList.add("confirm-success");
  window.setTimeout(() => el.classList.remove("confirm-success"), 1600);
}

/** Particles for rare, important completions only (finished training, new workspace, closed repair). */
export function celebrate() {
  if (prefersReducedMotion()) return;
  const el = pressed(),
    box = el && cssBox(el);
  const x = box ? box.left + box.width / 2 : innerWidth / pageZoom() / 2;
  const y = box ? box.top + box.height / 2 : innerHeight / pageZoom() / 2;
  const colors = ["var(--cyan)", "var(--green)", "var(--amber)"];
  for (let i = 0; i < 14; i++) {
    const p = document.createElement("span");
    p.className = "celebrate-particle";
    p.setAttribute("aria-hidden", "true");
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = colors[i % 3];
    document.body.append(p);
    const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
    const distance = 48 + Math.random() * 52;
    const to = (k: number, scale: number) =>
      `translate(calc(-50% + ${Math.cos(angle) * distance * k}px),calc(-50% + ${Math.sin(angle) * distance * k}px)) scale(${scale})`;
    const flight = p.animate(
      [
        {
          transform: to(0, 1),
          opacity: 1,
          easing: "cubic-bezier(.2,.8,.2,1)",
        },
        { transform: to(0.8, 1), opacity: 1, offset: 0.55, easing: "ease-in" },
        { transform: to(1, 0.4), opacity: 0 },
      ],
      { duration: 600 + Math.random() * 220 },
    );
    flight.onfinish = flight.oncancel = () => p.remove();
  }
}

/** Expand the same element: the pressed control grows into its new place (one shared view-transition name). */
export function expandInto(
  name: string,
  update: () => void,
  source: HTMLElement | SVGElement | undefined = pressed(),
) {
  if (
    !source ||
    prefersReducedMotion() ||
    typeof document.startViewTransition !== "function"
  ) {
    update();
    return;
  }
  // Shapes inside an SVG cannot be captured, so a box over the shape stands in for it.
  let named: HTMLElement | SVGElement = source;
  if (!(source instanceof HTMLElement)) {
    const box = cssBox(source);
    named = document.createElement("div");
    Object.assign(named.style, {
      position: "fixed",
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
      pointerEvents: "none",
    });
    document.body.append(named);
  }
  const root = document.documentElement;
  root.dataset.morph = name;
  named.style.viewTransitionName = name;
  const transition = document.startViewTransition(() => {
    named.style.viewTransitionName = "";
    if (named !== source) named.remove();
    root.dataset.morph = `${name}-new`;
    flushSync(update);
  });
  void transition.ready.catch(() => undefined);
  void transition.finished.finally(() => {
    delete root.dataset.morph;
  });
}

/** A dialog leaves the way it came in, then hands over; no abrupt cut. */
export function leaveDialog(
  node: HTMLElement | null,
  then: () => void,
  to = "translateY(12px) scale(0.98)",
) {
  if (!node?.animate || prefersReducedMotion()) return then();
  node.classList.add("closing");
  node.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: to },
    ],
    { duration: 220, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
  ).onfinish = then;
}

/** A real spring: it passes the end by a tenth and settles. Browsers without linear() get one soft overshoot. */
const SPRING =
  typeof CSS !== "undefined" &&
  CSS.supports("animation-timing-function", "linear(0,1)")
    ? "linear(0,0.089,0.29,0.524,0.738,0.906,1.019,1.082,1.106,1.102,1.083,1.058,1.035,1.015,1.001,0.993,0.989,0.989,0.99,0.993,0.996,0.998,1,1.001,1.001,1.001,1.001,1.001,1)"
    : "cubic-bezier(.34,1.56,.64,1)";

/**
 * A menu springs out of the control that opens it and goes back into it.
 * `shown` stays true until it is gone; a press on the way back turns it around.
 */
export function usePop<T extends HTMLElement>(
  open: boolean,
  trigger: RefObject<HTMLElement | null>,
) {
  const panel = useRef<T>(null);
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useLayoutEffect(() => {
    const el = panel.current,
      from = trigger.current;
    if (!el || !from) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (!open) setShown(false);
      return;
    }
    const before = el.getAnimations().length > 0 ? getComputedStyle(el) : null,
      scale = before?.scale ?? (open ? "0.2" : "1"),
      opacity = before?.opacity ?? (open ? "0" : "1");
    for (const run of el.getAnimations()) run.cancel();
    const a = cssBox(from),
      b = cssBox(el);
    el.style.transformOrigin = `${a.x + a.width / 2 - b.x}px ${a.y + a.height / 2 - b.y}px`;
    const run = open
      ? el.animate(
          [
            { scale, opacity },
            { opacity: 1, offset: 0.3 },
            { scale: "1", opacity: 1 },
          ],
          { duration: 620, easing: SPRING },
        )
      : el.animate(
          [
            { scale, opacity },
            { opacity: 0.9, offset: 0.4 },
            { scale: "0.2", opacity: 0 },
          ],
          { duration: 200, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" },
        );
    if (!open) run.onfinish = () => setShown(false);
  }, [open]);
  return { panel, shown };
}

/** Delete collapse: the row folds away and the list closes the gap; resolves when the row can leave the state. */
export function collapse(row: Element | null | undefined): Promise<void> {
  if (!(row instanceof HTMLElement) || prefersReducedMotion())
    return Promise.resolve();
  const { height } = cssBox(row);
  row.style.overflow = "hidden";
  const fold = row.animate(
    [
      { height: `${height}px`, opacity: 1, transform: "none" },
      {
        height: "0px",
        paddingTop: "0px",
        paddingBottom: "0px",
        marginTop: "0px",
        marginBottom: "0px",
        borderWidth: "0px",
        opacity: 0,
        transform: "scale(.97)",
      },
    ],
    { duration: 220, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" },
  );
  return fold.finished.then(
    () => undefined,
    () => undefined,
  );
}

/** Swipe actions (touch only): the row slides left and its action stretches out behind it; past the threshold it runs. */
const swipes = new WeakMap<HTMLElement, { x: number; dx: number }>();
export function swipeHandlers(onCommit: () => void, threshold = 96) {
  const end = (el: HTMLElement, commit: boolean) => {
    swipes.delete(el);
    delete el.dataset.dragging;
    delete el.dataset.armed;
    el.style.setProperty("--swipe", "0px");
    if (commit) onCommit();
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch")
        swipes.set(e.currentTarget, { x: e.clientX, dx: 0 });
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const el = e.currentTarget;
      const swipe = swipes.get(el);
      if (!swipe) return;
      swipe.dx = Math.max(0, swipe.x - e.clientX);
      if (swipe.dx < 8) return;
      el.dataset.dragging = "";
      // Past the threshold the row follows with resistance.
      const pull =
        swipe.dx > threshold
          ? threshold + (swipe.dx - threshold) * 0.3
          : swipe.dx;
      el.style.setProperty("--swipe", `${pull}px`);
      if (swipe.dx > threshold) el.dataset.armed = "";
      else delete el.dataset.armed;
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const swipe = swipes.get(e.currentTarget);
      if (swipe) end(e.currentTarget, swipe.dx > threshold);
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      if (swipes.has(e.currentTarget)) end(e.currentTarget, false);
    },
  };
}

// Rubber band: at the end of an inner scrolling list the content follows the wheel a little, then springs back.
if (typeof document !== "undefined") {
  const release = new WeakMap<HTMLElement, number>();
  document.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.deltaY === 0 || prefersReducedMotion()) return;
      let el = e.target instanceof Element ? e.target : null;
      while (el && el !== document.body) {
        if (
          el.scrollHeight > el.clientHeight + 1 &&
          /auto|scroll/.test(getComputedStyle(el).overflowY)
        )
          break;
        el = el.parentElement;
      }
      // Only inner lists: never the page itself or the 3D view.
      if (
        !(el instanceof HTMLElement) ||
        el === document.body ||
        el.closest(".scene3d-viewport")
      )
        return;
      const box = el;
      const atEdge =
        e.deltaY < 0
          ? box.scrollTop <= 0
          : Math.ceil(box.scrollTop + box.clientHeight) >= box.scrollHeight;
      if (!atEdge) return;
      const limit = 36;
      const current = parseFloat(box.style.getPropertyValue("--pull")) || 0;
      const next = Math.max(
        -limit,
        Math.min(
          limit,
          current - e.deltaY * 0.22 * (1 - Math.abs(current) / limit),
        ),
      );
      box.classList.add("elastic");
      box.dataset.pulling = "";
      box.style.setProperty("--pull", `${next}px`);
      window.clearTimeout(release.get(box));
      release.set(
        box,
        window.setTimeout(() => {
          delete box.dataset.pulling;
          box.style.setProperty("--pull", "0px");
          release.set(
            box,
            window.setTimeout(() => {
              box.classList.remove("elastic");
              box.style.removeProperty("--pull");
            }, 520),
          );
        }, 90),
      );
    },
    { passive: true },
  );
}

/** FLIP: items marked data-flip glide from their old place to the new one after a reorder. */
export function flip(
  container: Element | null | undefined,
  update: () => void,
) {
  if (!container || prefersReducedMotion()) {
    update();
    return;
  }
  const items = () => [
    ...container.querySelectorAll<HTMLElement>("[data-flip]"),
  ];
  const before = new Map(
    items().map((el) => [el.dataset.flip, el.getBoundingClientRect()]),
  );
  flushSync(update);
  for (const el of items()) {
    const a = before.get(el.dataset.flip);
    if (!a) continue;
    const b = el.getBoundingClientRect();
    const dx = (a.left - b.left) / pageZoom();
    const dy = (a.top - b.top) / pageZoom();
    if (dx || dy)
      el.animate(
        [{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }],
        { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
  }
}

export function usePageMotion(
  page: string,
  factoryId: string,
  userId?: string,
) {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let disposed = false;
    let reveal: IntersectionObserver | undefined;
    let children: MutationObserver | undefined;
    let frame = 0;
    let activeRoot: HTMLElement | null = null;
    const observed = new WeakSet<Element>();
    function attach() {
      const root = document.getElementById("main-content");
      if (!root || disposed) return false;
      activeRoot = root;
      root.classList.remove("route-enter");
      frame = requestAnimationFrame(() => {
        if (!disposed && activeRoot === root && root.isConnected)
          root.classList.add("route-enter");
      });
      reveal = new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) {
              entry.target.classList.add("scroll-revealed");
              reveal?.unobserve(entry.target);
            }
        },
        { threshold: 0.06, rootMargin: "0px 0px -12px 0px" },
      );
      const scan = () =>
        root
          .querySelectorAll(".panel,.kpi,.intro,.portfolio-card")
          .forEach((el, i) => {
            if (observed.has(el)) return;
            observed.add(el);
            (el as HTMLElement).style.setProperty(
              "--reveal-delay",
              `${(i % REVEAL_STEPS) * REVEAL_STEP_MS}ms`,
            );
            reveal?.observe(el);
          });
      scan();
      children = new MutationObserver(scan);
      children.observe(root, { childList: true, subtree: true });
      return true;
    }
    const arrival = new MutationObserver(() => {
      if (attach()) arrival.disconnect();
    });
    if (!attach())
      arrival.observe(document.getElementById("root") ?? document.body, {
        childList: true,
        subtree: true,
      });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      activeRoot?.classList.remove("route-enter");
      arrival.disconnect();
      reveal?.disconnect();
      children?.disconnect();
    };
  }, [page, factoryId, userId]);
}
