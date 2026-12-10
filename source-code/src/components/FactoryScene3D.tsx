import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { SimConfig, SimState } from "../domain/simulation";
import { lineGeometry } from "../domain/layout";
import { useFactory } from "../lib/factory-context";
import { states, useBeltActivity, useDownTotals } from "./FactoryLine";
import { unlock } from "../lib/achievements";
import { pageZoom } from "../lib/page-zoom";
import {
  downProgress,
  downRemaining,
  formatCountdown,
} from "../domain/repair-progress";
export function FactoryScene3D({
  config,
  state,
  selected,
  onSelect,
  animate,
}: {
  config: SimConfig;
  state: SimState;
  selected: number;
  onSelect: (index: number) => void;
  animate: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null),
    pointers = useRef(new Map<number, { x: number; y: number }>()),
    suppressClick = useRef(false),
    dragTravel = useRef(0);
  const downTotals = useDownTotals(state.machines);
  const belts = useBeltActivity(config, state);
  useEffect(() => {
    if (document.documentElement.dataset.theme === "dark") unlock("night-shift");
  }, []);
  const [pan, setPan] = useState({ x: 0, y: 0 }),
    [cameraMode, setCameraMode] = useState<"pan" | "rotate">("pan");
  const clampZoom = (v: number) => Math.max(0.3, Math.min(4, v));
  function move(dx: number, dy: number) {
    setPan((p) => ({
      x: Math.max(-20000, Math.min(20000, p.x + dx)),
      y: Math.max(-20000, Math.min(20000, p.y + dy)),
    }));
  }
  function resetCamera() {
    setRotation(0);
    setTilt(52);
    setZoom(0.8);
    setPan({ x: 0, y: 0 });
  }
  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? node.clientHeight : 1;
      if (e.ctrlKey || e.metaKey)
        setZoom((z) => clampZoom(z * Math.exp(-e.deltaY * unit * 0.01)));
      else
        move(
          -(e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit,
          e.shiftKey && !e.deltaX ? 0 : -e.deltaY * unit,
        );
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, []);
  const factory = useFactory(),
    geometry = lineGeometry(
      config.machines.length,
      factory.layout ?? "linear",
      config.machines,
    );
  const [rotation, setRotation] = useState(0),
    [tilt, setTilt] = useState(52),
    [zoom, setZoom] = useState(0.8);
  const fit = Math.min(1, 740 / geometry.width, 550 / geometry.height) * zoom;
  return (
    <div className="scene3d">
      <div className="scene3d-controls">
        <div className="segmented" aria-label="Режим на 3D камерата">
          <button
            aria-pressed={cameraMode === "pan"}
            onClick={() => setCameraMode("pan")}
          >
            Преместване
          </button>
          <button
            aria-pressed={cameraMode === "rotate"}
            onClick={() => setCameraMode("rotate")}
          >
            Завъртане
          </button>
        </div>
        <label>
          Завъртане
          <input
            aria-label="Завъртане на 3D изгледа"
            type="range"
            min="-180"
            max="180"
            value={rotation}
            onChange={(e) => setRotation(Number(e.target.value))}
          />
        </label>
        <label>
          Наклон
          <input
            aria-label="Наклон на 3D изгледа"
            type="range"
            min="15"
            max="70"
            value={tilt}
            onChange={(e) => setTilt(Number(e.target.value))}
          />
        </label>
        <label>
          Приближаване
          <input
            aria-label="Приближаване на 3D изгледа"
            type="range"
            min=".3"
            max="4"
            step=".05"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <button className="button subtle" onClick={resetCamera}>
          Нулирай камерата
        </button>
      </div>
      <div
        ref={viewport}
        className="scene3d-viewport"
        tabIndex={0}
        role="group"
        aria-label="Интерактивна 3D фабрика"
        onPointerDown={(e) => {
          if (e.button > 1) return;
          suppressClick.current = false;
          if (!pointers.current.size) dragTravel.current = 0;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (!(e.target as Element).closest("button"))
            e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.dataset.drag = "true";
        }}
        onPointerMove={(e) => {
          const previous = pointers.current.get(e.pointerId);
          if (!previous) return;
          const old = [...pointers.current.values()];
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const now = [...pointers.current.values()];
          const scale = pageZoom(),
            dx = (e.clientX - previous.x) / scale,
            dy = (e.clientY - previous.y) / scale;
          dragTravel.current += Math.hypot(dx, dy);
          if (dragTravel.current > 4) {
            suppressClick.current = true;
            if (!e.currentTarget.hasPointerCapture(e.pointerId))
              e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (now.length === 2) {
            const d = (p: { x: number; y: number }[]) =>
              Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
            const before = d(old);
            if (before > 0) setZoom((z) => clampZoom((z * d(now)) / before));
            move(
              (now[0].x + now[1].x - old[0].x - old[1].x) / 2 / scale,
              (now[0].y + now[1].y - old[0].y - old[1].y) / 2 / scale,
            );
          } else if (cameraMode === "rotate" || e.shiftKey) {
            setRotation(
              (r) => ((((r + dx * 0.4 + 180) % 360) + 360) % 360) - 180,
            );
            setTilt((t) => Math.max(15, Math.min(70, t - dy * 0.2)));
          } else move(dx, dy);
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          if (!pointers.current.size) delete e.currentTarget.dataset.drag;
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          delete e.currentTarget.dataset.drag;
        }}
        onLostPointerCapture={(e) => {
          pointers.current.delete(e.pointerId);
          if (!pointers.current.size) delete e.currentTarget.dataset.drag;
        }}
        onClickCapture={(e) => {
          if (suppressClick.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressClick.current = false;
          }
        }}
        onKeyDown={(e) => {
          suppressClick.current = false;
          if (e.target !== e.currentTarget) return;
          const step = e.shiftKey ? 80 : 40;
          const directions: Record<string, [number, number]> = {
            ArrowLeft: [step, 0],
            ArrowRight: [-step, 0],
            ArrowUp: [0, step],
            ArrowDown: [0, -step],
          };
          if (directions[e.key]) {
            e.preventDefault();
            move(...directions[e.key]);
          } else if (e.key === "+" || e.key === "=") {
            e.preventDefault();
            setZoom((z) => clampZoom(z + 0.1));
          } else if (e.key === "-") {
            e.preventDefault();
            setZoom((z) => clampZoom(z - 0.1));
          } else if (e.key === "Home") {
            e.preventDefault();
            resetCamera();
          }
        }}
      >
        <div
          className="scene3d-world"
          style={{
            width: geometry.width,
            height: geometry.height,
            transform: `translate(-50%,-50%) translate3d(${pan.x}px,${pan.y}px,0) scale(${fit}) rotateX(${tilt}deg) rotateZ(${rotation}deg)`,
          }}
        >
          <div className="scene3d-floor" />
          {geometry.positions.slice(0, -1).map((p, i) => {
            const b = geometry.positions[i + 1],
              length = Math.hypot(b.x - p.x, b.y - p.y);
            const feeding = belts[i] ?? false;
            return (
              <div
                className={`scene3d-belt ${animate && feeding ? "moving" : ""} ${feeding ? "" : "stopped"}`}
                key={"belt" + i}
                style={{
                  left: p.x,
                  top: p.y,
                  width: length,
                  transform: `rotate(${Math.atan2(b.y - p.y, b.x - p.x)}rad)`,
                }}
              >
                <span>
                  {state.buffers[i] + (state.transit?.[i]?.inFlight ?? 0)} /{" "}
                  {config.machines[i].buffer}
                  {config.machines[i].transport && (
                    <> · {config.machines[i].transport!.lengthMeters} м</>
                  )}
                </span>
                {feeding && <i />}
              </div>
            );
          })}
          {geometry.positions.map((p, i) => {
            const machine = config.machines[i],
              runtime = state.machines[i],
              status = states[runtime.state],
              left = downRemaining(runtime);
            return (
              <button
                key={machine.id}
                className={`scene3d-machine ${selected === i ? "selected" : ""} ${runtime.state}`}
                data-visual={machine.visual}
                onClick={() => onSelect(i)}
                aria-pressed={selected === i}
                aria-label={`${machine.name} · ${status.label}`}
                style={
                  {
                    left: p.x,
                    top: p.y,
                    "--machine-color": status.color,
                  } as CSSProperties
                }
              >
                <span className="scene3d-front">
                  <b>{String(i + 1).padStart(2, "0")}</b>
                  <i />
                  <small>{machine.model || machine.visual}</small>
                </span>
                <span className="scene3d-back" />
                <span className="scene3d-left" />
                <span className="scene3d-right" />
                <span className="scene3d-top">
                  <i />
                  <i />
                  <i />
                </span>
                {runtime.state === "breakdown" && (
                  <b className="scene3d-sparks" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </b>
                )}
                <span className="scene3d-label">
                  <strong>{machine.name}</strong>
                  <small>
                    {status.label} · {runtime.processed} бр.
                  </small>
                  {left !== null && (
                    <span className="scene3d-repair">
                      <span
                        style={{
                          width: `${downProgress(left, downTotals[i]) * 100}%`,
                        }}
                      />
                      <em>
                        {runtime.state === "breakdown" ? "Ремонт" : "Сервиз"}{" "}
                        {formatCountdown(left)}
                      </em>
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="micro muted">
        Влачете за преместване; Shift или режим Завъртане завърта камерата.
        Тъчпадът премества, а щипване или Ctrl + скрол приближава. Стрелките
        местят след фокус върху изгледа; Home връща камерата. Натиснете машина
        за подробности. Условни 3D форми — не CAD модели. Изчисленията са същите
        като в 2D.
      </p>
    </div>
  );
}
