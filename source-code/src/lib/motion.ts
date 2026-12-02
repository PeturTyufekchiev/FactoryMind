import { useEffect } from "react";
export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export function transitionWorkspace(update: () => void) {
  if (
    !prefersReducedMotion() &&
    typeof document.startViewTransition === "function"
  ) {
    const transition = document.startViewTransition(update);
    void transition.ready.catch(() => {
      /* A newer navigation can supersede a snapshot. */
    });
  } else update();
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
              `${Math.min(i % 4, 3) * 45}ms`,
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
