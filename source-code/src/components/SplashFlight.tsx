import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Brand } from "./AuthForms";
import { LoadingMark } from "./InteractionMotion";
import { prefersReducedMotion } from "../lib/motion";
import { beginSplash, endSplash } from "../lib/splash";
import { pageZoom } from "../lib/page-zoom";

const FLIGHT_EASE = "cubic-bezier(0.65, 0, 0.2, 1)";
const REVEAL_EASE = "cubic-bezier(0.7, 0, 0.25, 1)";
const FADE_MS = 220;
const FLIGHT_DELAY_MS = 120;
const FLIGHT_MS = 620;
const REVEAL_DELAY_MS = FLIGHT_DELAY_MS + FLIGHT_MS - 80;
const REVEAL_MS = 720;
/** Cards start entering while the circle is still opening. */
const RELEASE_PAGE_MS = REVEAL_DELAY_MS + REVEAL_MS * 0.4;

/** The message of the last loading screen, so the splash starts from an identical frame. */
let lastMessage: ReactNode = null;
let played = false;

export function LoadingScreen({ children }: { children: ReactNode }) {
  useEffect(() => {
    lastMessage = children;
  }, [children]);
  return (
    <div className="app-loading">
      <Brand />
      <LoadingMark />
      <p>{children}</p>
    </div>
  );
}

/** Where the logo lands: the sidebar logo, or the top-left corner when the menu is hidden. */
function landingRect() {
  const rect = document
    .querySelector(".sidebar .brand-mark")
    ?.getBoundingClientRect();
  return rect && rect.width > 0 && rect.right > 0
    ? rect
    : new DOMRect(20, 20, 35, 39);
}

function enterSidebar() {
  document
    .querySelectorAll<HTMLElement>(".sidebar .workspace, .sidebar .nav-item")
    .forEach((item, index) =>
      item.animate(
        [
          { opacity: 0, transform: "translateX(-14px)", filter: "blur(4px)" },
          { opacity: 1, transform: "none", filter: "none" },
        ],
        {
          duration: 480,
          delay: index * 32,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          fill: "backwards",
        },
      ),
    );
}

function playSplash(overlay: HTMLElement, ring: HTMLElement) {
  const mark = overlay.querySelector<HTMLElement>(".brand-mark");
  if (!mark) return [];
  // Rects are in screen pixels; the styles below are CSS pixels.
  const scale = pageZoom();
  const from = mark.getBoundingClientRect();
  const to = landingRect();
  const dx = (to.left - from.left) / scale;
  const dy = (to.top - from.top) / scale;
  const sx = to.width / from.width;
  const sy = to.height / from.height;
  const cx = (to.left + to.width / 2) / scale;
  const cy = (to.top + to.height / 2) / scale;
  const radius = Math.hypot(
    Math.max(cx, innerWidth / scale - cx),
    Math.max(cy, innerHeight / scale - cy),
  );

  overlay.style.setProperty("--splash-x", `${cx}px`);
  overlay.style.setProperty("--splash-y", `${cy}px`);
  Object.assign(ring.style, {
    left: `${cx - radius}px`,
    top: `${cy - radius}px`,
    width: `${radius * 2}px`,
    height: `${radius * 2}px`,
  });
  mark.style.transformOrigin = "0 0";

  const fades = [
    ...overlay.querySelectorAll<HTMLElement>(".brand > div, .loading-mark, p"),
  ].map((part) =>
    part.animate(
      [
        { opacity: 1, filter: "none" },
        { opacity: 0, filter: "blur(6px)", transform: "translateY(-6px)" },
      ],
      { duration: FADE_MS, easing: "ease-in", fill: "forwards" },
    ),
  );
  const reveal = { duration: REVEAL_MS, delay: REVEAL_DELAY_MS, easing: REVEAL_EASE };
  return [
    ...fades,
    // A gentle arc: it rises towards the corner first, then glides in.
    mark.animate(
      [
        { transform: "none" },
        {
          transform: `translate(${dx * 0.35}px, ${dy * 0.8}px) scale(${(1 + sx) / 2}, ${(1 + sy) / 2})`,
          offset: 0.55,
        },
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
      ],
      { duration: FLIGHT_MS, delay: FLIGHT_DELAY_MS, easing: FLIGHT_EASE, fill: "forwards" },
    ),
    overlay.animate(
      [{ "--splash-r": "0px" }, { "--splash-r": `${radius}px` }],
      { ...reveal, fill: "forwards" },
    ),
    ring.animate(
      [
        { transform: "scale(0.001)", opacity: 1 },
        { transform: "scale(0.7)", opacity: 0.8, offset: 0.7 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { ...reveal, fill: "both" },
    ),
  ];
}

/**
 * First-load hand-off: the loading logo flies onto the sidebar logo and the
 * workspace opens as a circle from where it lands. Plays once per page load.
 */
export function SplashFlight() {
  const [active, setActive] = useState(
    () => !played && lastMessage !== null && !prefersReducedMotion(),
  );
  const overlayRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    const ring = ringRef.current;
    if (!active || !overlay || !ring) return;
    played = true;
    beginSplash();
    const animations = playSplash(overlay, ring);
    const release = window.setTimeout(() => {
      endSplash();
      enterSidebar();
    }, RELEASE_PAGE_MS);
    let current = true;
    Promise.all(animations.map((animation) => animation.finished))
      .then(() => current && setActive(false))
      .catch(() => undefined);
    return () => {
      current = false;
      clearTimeout(release);
      animations.forEach((animation) => animation.cancel());
      endSplash();
    };
  }, [active]);

  if (!active) return null;
  return createPortal(
    <>
      <div ref={overlayRef} className="app-loading splash-overlay" aria-hidden="true">
        <Brand />
        <LoadingMark />
        <p>{lastMessage}</p>
      </div>
      <div ref={ringRef} className="splash-ring" aria-hidden="true" />
    </>,
    document.body,
  );
}
