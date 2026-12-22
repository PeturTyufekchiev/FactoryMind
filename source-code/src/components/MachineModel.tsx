import { useEffect, useRef } from "react";
import type { MachineVisual } from "../domain/simulation";
import type { Studio } from "../machines3d/studio";

/**
 * The picture of a machine's 3D model in the line's drawing units, with its state
 * lamp. `scripts/render-machines.mjs` draws the files.
 */
export function MachinePicture({
  visual,
  color,
  running,
}: {
  visual: MachineVisual;
  color: string;
  running: boolean;
}) {
  return (
    <g>
      <image
        href={`/machines/${visual}${running ? "-run" : ""}.webp`}
        x="-62"
        y="-98"
        width="124"
        height="148"
      />
      <circle cy="33" r="3" fill={color} stroke="#0b1729" strokeWidth="1" />
    </g>
  );
}

// One drawing context for the whole app: browsers allow only a few at a time.
let shared: Promise<Studio> | undefined;
const studio = () =>
  (shared ??= import("../machines3d/studio").then(({ Studio }) => new Studio(248, 2)));

/** The live model over its picture: it turns and works while this is mounted. */
export function LiveModel({ visual }: { visual: MachineVisual }) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0,
      stopped = false,
      release = () => {};
    studio().then(
      (stage) => {
        const node = host.current;
        if (stopped || !node) return;
        stage.show(visual);
        const canvas = stage.renderer.domElement;
        const start = performance.now();
        const draw = (now: number) => {
          const seconds = Math.max(0, now - start) / 1000;
          stage.draw(seconds, (seconds / 9) * Math.PI * 2);
          frame = requestAnimationFrame(draw);
        };
        draw(start);
        node.append(canvas);
        node.dataset.ready = "true";
        release = () => {
          // The next card may already have taken the canvas.
          if (canvas.parentNode !== node) return;
          canvas.remove();
          stage.clear();
        };
      },
      () => {
        /* No WebGL: the picture stays. */
      },
    );
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      release();
    };
  }, [visual]);
  return <span ref={host} className="live-model" aria-hidden="true" />;
}
