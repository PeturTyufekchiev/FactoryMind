import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { unfold } from "../lib/unfold";

/** Content that a strip opens: it unfolds under the strip and folds back before it leaves the page. */
export function Unfold({
  open,
  appear = false,
  onFolded,
  children,
}: {
  open: boolean;
  /** Put on the page by the press itself: it opens instead of standing there. */
  appear?: boolean;
  onFolded?: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null),
    was = useRef(open && !appear);
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || was.current === open) return;
    was.current = open;
    el.style.display = "";
    unfold(el, open, () => {
      if (open) return;
      el.style.display = "none"; // not one frame at full height before React takes it away
      setShown(false);
      onFolded?.();
    });
  }, [open]);
  if (!shown) return null;
  return (
    <div className="unfold" ref={box} inert={!open}>
      {children}
    </div>
  );
}
