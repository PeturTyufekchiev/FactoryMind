import { useLayoutEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { afterWorkspaceTransition } from "../lib/motion";
import { equipmentMode } from "../domain/equipment";
import type { SimConfig } from "../domain/simulation";

export function GenericEquipmentNotice({
  onAccept,
}: {
  /** `forever`: the user asked not to see it again for these machines. */
  onAccept: (forever: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [forever, setForever] = useState(false);
  const [closing, setClosing] = useState(false);
  useLayoutEffect(() => {
    const node = dialog.current;
    afterWorkspaceTransition(() => {
      if (node?.isConnected && !node.open) node.showModal();
    });
    return () => node?.close();
  }, []);

  function accept() {
    const node = dialog.current;
    if (closing) return;
    setClosing(true);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!node || still || !node.animate) {
      onAccept(forever);
      return;
    }
    // Leave the way it came in, then hand over; no abrupt cut.
    const out = node.animate(
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: "translateY(12px) scale(0.98)" },
      ],
      { duration: 220, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
    );
    out.onfinish = () => onAccept(forever);
  }

  return (
    <dialog
      ref={dialog}
      className={`generic-equipment-dialog notice-motion ${closing ? "closing" : ""}`}
      aria-labelledby="generic-title"
      onCancel={(e) => {
        e.preventDefault();
        accept();
      }}
    >
      <AlertTriangle size={32} />
      <h2 id="generic-title">Използвате базови машини</h2>
      <p>
        В тази конфигурация има машини без потвърден точен модел. Изображенията,
        капацитетите, отказите и ремонтите са моделни допускания.
      </p>
      <p>
        Резултатите от симулацията не са потвърдени характеристики на реално
        оборудване. За точен модел въведете производителя и модела и проверете
        параметрите по ръководството.
      </p>
      <label className="notice-forever">
        <input
          type="checkbox"
          checked={forever}
          onChange={(e) => setForever(e.target.checked)}
        />
        Не показвай повече за тези машини
      </label>
      <button className="button primary" onClick={accept} disabled={closing}>
        Разбрах, използвам базови машини
      </button>
    </dialog>
  );
}

/**
 * A standing reminder under results: which stations are base (generic)
 * machines, so the numbers are read as model assumptions. Renders nothing
 * when every station has a confirmed exact model.
 */
export function BaseMachinesNote({ configs }: { configs: SimConfig[] }) {
  const names = [
    ...new Set(
      configs.flatMap((c) =>
        c.machines.filter((m) => equipmentMode(m) === "generic").map((m) => m.name),
      ),
    ),
  ];
  if (!names.length) return null;
  return (
    <p className="base-machines-note" role="note">
      <AlertTriangle size={15} aria-hidden="true" />
      <span>
        <b>Използвани са базови машини</b> ({names.join(", ")}). Капацитетите,
        отказите и ремонтите им са моделни допускания, а не потвърдени
        характеристики на реалното оборудване.
      </span>
    </p>
  );
}
