import { useRef, useState } from "react";
import { flip } from "../lib/motion";
import {
  gridPositions,
  syncGridTransport,
  type LayoutSettings,
} from "../domain/layout";
import { Field, Numeric, Note } from "./ui";
export function GridLayoutEditor({
  value,
  selected,
  onSelect,
  onChange,
  editable,
}: {
  value: LayoutSettings;
  selected: number;
  onSelect: (i: number) => void;
  onChange: (s: LayoutSettings) => void;
  editable: boolean;
}) {
  const [dragged, setDragged] = useState<number | null>(null),
    [error, setError] = useState("");
  const board = useRef<HTMLDivElement>(null);
  const positions = gridPositions(value.machines),
    meters = value.gridMetersPerCell ?? 1;
  function place(index: number, col: number, row: number) {
    if (!editable) return;
    if (
      !Number.isInteger(col) ||
      !Number.isInteger(row) ||
      col < 0 ||
      col > 11 ||
      row < 0 ||
      row > 7
    ) {
      if (Number.isFinite(col + row))
        setError("Позицията трябва да е в грида: колона 1–12 и ред 1–8.");
      return;
    }
    if (
      positions.some((p, i) => i !== index && p.col === col && p.row === row)
    ) {
      setError("Клетката е заета. Изберете свободна клетка.");
      return;
    }
    const machines = value.machines.map((m, i) => ({
      ...m,
      position: i === index ? { col, row } : positions[i],
    }));
    flip(board.current, () =>
      onChange({ ...value, machines: syncGridTransport(machines, meters) }),
    );
    onSelect(index);
    setError("");
  }
  function choose(index: number) {
    setError("");
    onSelect(index);
  }
  return (
    <div className="grid-layout-editor" ref={board}>
      <h3>Подредба върху грид</h3>
      <p className="micro muted">
        Плъзнете машина в празна клетка или изберете машина и натиснете свободна
        клетка. Номерата определят производствения ред; позицията не го променя.
      </p>
      <div className="grid-work">
        <div className="grid-board-scroll">
          <ol className="grid-columns" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <li key={i}>{i + 1}</li>
            ))}
          </ol>
          <ol className="grid-rows" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <li key={i}>{i + 1}</li>
            ))}
          </ol>
          <div
            className="grid-board"
            role="group"
            aria-label="Грид за подреждане на машините"
          >
            <svg
              className="grid-board-routes"
              viewBox="0 0 888 592"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="grid-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M0 0L10 5L0 10Z" fill="currentColor" />
                </marker>
              </defs>
              {positions.slice(0, -1).map((a, i) => {
                const b = positions[i + 1];
                return (
                  <path
                    key={value.machines[i].id}
                    d={`M${a.col * 74 + 37} ${a.row * 74 + 37}H${b.col * 74 + 37}V${b.row * 74 + 37}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    markerEnd="url(#grid-arrow)"
                  />
                );
              })}
            </svg>
            {Array.from({ length: 96 }, (_, cell) => {
              const col = cell % 12,
                row = Math.floor(cell / 12),
                index = positions.findIndex(
                  (p) => p.col === col && p.row === row,
                ),
                m = value.machines[index];
              return (
                <button
                  key={cell}
                  type="button"
                  data-flip={m?.id}
                  className={`grid-cell ${m ? "occupied" : ""} ${index === selected ? "selected" : ""}`}
                  data-col={col}
                  data-row={row}
                  aria-label={
                    m
                      ? `${index + 1}. ${m.name}`
                      : `Свободна клетка: колона ${col + 1}, ред ${row + 1}`
                  }
                  // By keyboard the machine moves with the two fields, not through 90 empty stops.
                  tabIndex={m ? undefined : -1}
                  disabled={!editable && !m}
                  draggable={editable && !!m}
                  onDragStart={(e) => {
                    if (!m) return;
                    setDragged(index);
                    e.dataTransfer.setData("text/plain", m.id);
                  }}
                  onDragEnd={() => setDragged(null)}
                  onDragOver={(e) => {
                    if (editable && !m) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragged !== null && !m) place(dragged, col, row);
                    setDragged(null);
                  }}
                  onClick={() =>
                    m ? choose(index) : place(selected, col, row)
                  }
                  title={m?.name}
                >
                  {m && (
                    <>
                      <b>{String(index + 1).padStart(2, "0")}</b>
                      <span>{m.name}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid-side">
          <Field label="Избрана машина">
            <select
              aria-label="Избрана машина в грида"
              value={selected}
              onChange={(e) => choose(Number(e.target.value))}
            >
              {value.machines.map((m, i) => (
                <option key={m.id} value={i}>
                  {i + 1}. {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Колона">
            <Numeric
              label="Колона на избраната машина"
              min={1}
              max={12}
              value={positions[selected].col + 1}
              disabled={!editable}
              onChange={(v) => place(selected, v - 1, positions[selected].row)}
            />
          </Field>
          <Field label="Ред">
            <Numeric
              label="Ред на избраната машина"
              min={1}
              max={8}
              value={positions[selected].row + 1}
              disabled={!editable}
              onChange={(v) => place(selected, positions[selected].col, v - 1)}
            />
          </Field>
          {error && (
            <div role="alert">
              <Note tone="warning">{error}</Note>
            </div>
          )}
          <Field label="Мащаб · метри на клетка">
            <Numeric
              label="Метри на клетка"
              value={meters}
              min={0.1}
              max={25}
              step={0.1}
              disabled={!editable}
              onChange={(v) => {
                if (Number.isFinite(v) && v >= 0.1 && v <= 25)
                  onChange({
                    ...value,
                    gridMetersPerCell: v,
                    machines: syncGridTransport(value.machines, v),
                  });
              }}
            />
          </Field>
        </div>
      </div>
    </div>
  );
}
