import { useLayoutEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";
export function GenericEquipmentNotice({ onAccept }: { onAccept: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="generic-equipment-dialog"
      aria-labelledby="generic-title"
      onCancel={(e) => e.preventDefault()}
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
      <button className="button primary" onClick={onAccept}>
        Разбрах, използвам базови машини
      </button>
    </dialog>
  );
}
