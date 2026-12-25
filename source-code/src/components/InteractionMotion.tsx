import { useEffect } from "react";
import { liteMotionActive } from "../lib/lite-motion";
import { playClickSound, type ClickSoundKind } from "../lib/click-sound";
import { watchOpenedContent } from "../lib/section-reveal";
import { pageZoom } from "../lib/page-zoom";
import { pressSummary } from "../lib/unfold";

const INTERACTIVE_SELECTOR =
  "button,a[href],summary,select,input[type=checkbox],input[type=radio],[role=button],[role=tab],[role=menuitem],[role=switch]";

function soundFor(target: HTMLElement): ClickSoundKind {
  if (target.closest("nav,.nav-item")) return "navigate";
  if (
    target.matches(
      "input[type=checkbox],input[type=radio],summary,[role=switch],[aria-pressed]",
    )
  )
    return "toggle";
  return "tap";
}

/** One delegated listener; no timers delaying actions and no application state changes. */
export function InteractionMotion() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animations = new Map<HTMLElement, Animation>();
    const particles = new Set<HTMLElement>();
    function feedback(event: PointerEvent | KeyboardEvent) {
      if (
        event instanceof KeyboardEvent &&
        (event.repeat || !["Enter", " "].includes(event.key))
      )
        return;
      if (event instanceof PointerEvent && event.button !== 0) return;
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(INTERACTIVE_SELECTOR)
          : null;
      if (!target || target.matches(":disabled,[aria-disabled=true]")) return;
      // Sound is independent of the reduced-motion preference; it has its own switch.
      playClickSound(soundFor(target));
      if (media.matches || liteMotionActive()) return;
      animations.get(target)?.cancel();
      const animation = target.animate(
        [
          { scale: "1", filter: "brightness(1)" },
          { scale: ".965", filter: "brightness(1.18)", offset: 0.28 },
          { scale: "1", filter: "brightness(1)" },
        ],
        { duration: 330, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
      animations.set(target, animation);
      animation.onfinish = () => {
        if (animations.get(target) === animation) animations.delete(target);
      };
      // The ring only marks main actions; frequent controls stay quiet.
      if (
        event instanceof PointerEvent &&
        target.matches(".button.primary")
      ) {
        const ring = document.createElement("span");
        ring.className = "interaction-ring";
        const scale = pageZoom();
        ring.style.left = `${event.clientX / scale}px`;
        ring.style.top = `${event.clientY / scale}px`;
        ring.setAttribute("aria-hidden", "true");
        (target.closest("dialog") ?? document.body).append(ring);
        particles.add(ring);
        const burst = ring.animate(
          [
            { opacity: 0.65, transform: "translate(-50%,-50%) scale(.2)" },
            { opacity: 0, transform: "translate(-50%,-50%) scale(1.6)" },
          ],
          { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" },
        );
        const remove = () => {
          ring.remove();
          particles.delete(ring);
        };
        burst.onfinish = remove;
        burst.oncancel = remove;
      }
    }
    // Content a click opens (tabs, view switches, expanded blocks) fades in.
    function opened(event: MouseEvent) {
      if (media.matches || liteMotionActive()) return;
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(INTERACTIVE_SELECTOR)
          : null;
      if (target && !target.matches(":disabled,[aria-disabled=true]"))
        watchOpenedContent(target);
    }
    function onPreference() {
      if (media.matches) {
        animations.forEach((a) => a.cancel());
        animations.clear();
        particles.forEach((p) => p.remove());
        particles.clear();
      }
    }
    document.addEventListener("pointerdown", feedback, true);
    document.addEventListener("keydown", feedback, true);
    document.addEventListener("click", opened, true);
    document.addEventListener("click", pressSummary);
    media.addEventListener("change", onPreference);
    return () => {
      document.removeEventListener("pointerdown", feedback, true);
      document.removeEventListener("keydown", feedback, true);
      document.removeEventListener("click", opened, true);
      document.removeEventListener("click", pressSummary);
      media.removeEventListener("change", onPreference);
      animations.forEach((a) => a.cancel());
      particles.forEach((p) => p.remove());
    };
  }, []);
  return null;
}
export function LoadingMark() {
  return (
    <div className="loading-mark" aria-hidden="true">
      <div className="loading-glow" />
      <div className="loading-orbit" />
      <div className="loading-orbit second" />
      <span>
        F<span>M</span>
      </span>
      <div className="loading-belt">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
