import { useEffect, useRef, useState } from "react";
import type { FactoryStage, SceneView } from "../machines3d/scene";
import { lowPowerActive } from "../lib/lite-motion";
import { prefersReducedMotion } from "../lib/motion";

/**
 * The machine models of the 3D view, drawn between the floor and the labels.
 * Until they are ready, and where WebGL is missing, the plain boxes show.
 */
export function SceneModels({ view, onReady }: { view: SceneView; onReady: () => void }) {
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(view),
    frame = useRef(0),
    // When the last moving frame was drawn; null while nothing moves.
    lastDraw = useRef<number | null>(null),
    onScreen = useRef(true),
    resume = useRef(() => {});
  const [stage, setStage] = useState<FactoryStage | null>(null);
  latest.current = view;

  useEffect(() => {
    let made: FactoryStage | undefined,
      stopped = false;
    import("../machines3d/scene").then(
      ({ FactoryStage }) => {
        if (stopped || !host.current) return;
        made = new FactoryStage(!lowPowerActive() && !prefersReducedMotion());
        host.current.append(made.renderer.domElement);
        setStage(made);
        onReady();
      },
    ).catch(() => {
      /* No WebGL or no connection: the boxes stay. */
    });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame.current);
      made?.dispose();
    };
  }, []);

  useEffect(() => {
    const node = host.current;
    if (!stage || !node) return;
    const observer = new ResizeObserver(() => {
      stage.resize(node.clientWidth, node.clientHeight);
      stage.update(latest.current);
      stage.draw();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [stage]);

  // Scrolled out of sight the scene stops drawing, and goes on when it returns.
  useEffect(() => {
    if (!stage || !host.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      onScreen.current = entry.isIntersecting;
      if (entry.isIntersecting) resume.current();
    });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [stage]);

  // Every change of the camera or the simulation renders; motion adds its own frames.
  useEffect(() => {
    if (!stage) return;
    stage.update(view);
    cancelAnimationFrame(frame.current);
    const draw = (now: number) => {
      // A hidden tab pauses the frames; do not leap ahead when it returns.
      stage.draw(Math.min(0.1, Math.max(0, now - (lastDraw.current ?? now)) / 1000));
      lastDraw.current = stage.moving && onScreen.current ? now : null;
      if (stage.moving && onScreen.current)
        frame.current = requestAnimationFrame(draw);
    };
    resume.current = () => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(draw);
    };
    if (onScreen.current) resume.current();
  });

  return <div ref={host} className="scene3d-models" aria-hidden="true" />;
}
