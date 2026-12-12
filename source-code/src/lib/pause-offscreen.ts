const BLOCKS = ".panel, .factory-pulse, .scene3d";

/**
 * Pauses animations in blocks scrolled out of view, so they cost nothing
 * while nobody sees them. They resume where they stopped.
 */
export function pauseOffscreenAnimations() {
  if (typeof IntersectionObserver === "undefined") return;
  const view = new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        e.target.classList.toggle("offscreen", !e.isIntersecting);
    },
    { rootMargin: "100px" },
  );
  const seen = new WeakSet<Element>();
  let frame = 0;
  const scan = () => {
    frame = 0;
    for (const block of document.querySelectorAll(BLOCKS))
      if (!seen.has(block)) {
        seen.add(block);
        view.observe(block);
      }
  };
  new MutationObserver(() => {
    frame ||= requestAnimationFrame(scan);
  }).observe(document.body, { childList: true, subtree: true });
  scan();
}
