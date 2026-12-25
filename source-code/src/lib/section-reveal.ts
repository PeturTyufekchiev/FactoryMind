/**
 * Fades in content that a click opens: a tab, a view switch, an expanded block.
 * Right before the click is handled it starts watching the page for a short
 * window; elements added in that window are faded in, outermost first. Only
 * presentation changes: nothing waits for the animation.
 */

/** How long after a click new content still counts as opened by it. */
const WATCH_MS = 450;
const MAX_ANIMATED = 8;
const STAGGER_MS = 45;
/** Inside live drawings content updates on its own and must not flicker. */
const SKIP_INSIDE = "svg,dialog,.factory-viewport,.scene3d,.interaction-ring";
/** Page navigation and the calendar have their own transitions. */
const SKIP_TRIGGERS =
  "nav a, nav .nav-item, .nav-item, .calendar-bar, .calendar-day, input, select, textarea";

/** The outermost added elements worth animating, in document order. */
export function revealTargets(added: Iterable<Node>, limit = MAX_ANIMATED) {
  const candidates = new Set<HTMLElement>();
  for (const node of added)
    if (
      node instanceof HTMLElement &&
      node.isConnected &&
      !node.matches("dialog,.interaction-ring,.unfold,.saved-detail") &&
      !node.parentElement?.closest(SKIP_INSIDE)
    )
      candidates.add(node);
  const outermost = [...candidates].filter((el) => {
    for (let p = el.parentElement; p; p = p.parentElement)
      if (candidates.has(p)) return false;
    return true;
  });
  return outermost
    .filter((el) => el.offsetHeight >= 16)
    .sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
    .slice(0, limit);
}

export function fadeIn(elements: HTMLElement[]) {
  elements.forEach((el, index) =>
    el.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      {
        duration: 380,
        delay: index * STAGGER_MS,
        easing: "cubic-bezier(.2,.8,.2,1)",
        fill: "backwards",
      },
    ),
  );
}

/** Starts a short watch for content opened by a click on `trigger`. */
export function watchOpenedContent(trigger: Element) {
  if (trigger.closest(SKIP_TRIGGERS)) return;
  const root =
    document.getElementById("main-content") ??
    trigger.closest("main") ??
    document.querySelector("main");
  if (!root) return;
  const added: Node[] = [];
  let frame = 0;
  const flush = () => {
    frame = 0;
    fadeIn(revealTargets(added.splice(0)));
  };
  const observer = new MutationObserver((records) => {
    for (const record of records) added.push(...record.addedNodes);
    // Animate in the same frame the content appears, before it is painted.
    if (!frame) frame = requestAnimationFrame(flush);
  });
  observer.observe(root, { childList: true, subtree: true });
  window.setTimeout(() => {
    observer.disconnect();
    if (frame) {
      cancelAnimationFrame(frame);
      flush();
    }
  }, WATCH_MS);
}
