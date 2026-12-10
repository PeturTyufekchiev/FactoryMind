import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { equipmentMode, genericSignature } from "../domain/equipment";
import type { SimConfig } from "../domain/simulation";
import { supabase } from "../lib/auth";
import { GenericEquipmentNotice } from "./GenericEquipmentNotice";
export function EquipmentGate({
  config,
  workspace,
  userId,
  onSettings,
}: {
  config: SimConfig;
  workspace?: string;
  userId?: string;
  onSettings: () => void;
}) {
  const signature = genericSignature(config.machines);
  // Stays hidden for this set of base machines once the user ticks the box.
  // Keyed by which stations are base machines, not their numbers, so a new
  // scenario or edited speeds do not undo the user's choice.
  const genericIds = config.machines
    .filter((m) => equipmentMode(m) === "generic")
    .map((m) => m.id)
    .join(",");
  const foreverKey = `factorymind.generic-ack.forever.${userId ?? "reference"}.${config.factoryId}.${genericIds}`;
  // Shown once per visit to the page: the app remounts the gate on each visit,
  // so editing values in Scenario Lab does not bring it back.
  const [accepted, setAccepted] = useState(false);
  // Only the stations that claim an exact model need a manual check, so
  // changing speeds or buffers does not start the check again.
  const exactKey = JSON.stringify(
    config.machines
      .filter((m) => equipmentMode(m) === "exact")
      .map((m) => [m.id, m.name, m.manufacturer, m.model]),
  );
  const [missing, setMissing] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setMissing([]);
    const exact = config.machines.filter((m) => equipmentMode(m) === "exact");
    if (!exact.length) {
      setLoading(false);
      return;
    }
    if (!workspace || !supabase) {
      setMissing(exact.map((m) => m.name));
      setLoading(false);
      return;
    }
    supabase
      .from("machine_manuals")
      .select("machine_id,manufacturer,model")
      .eq("workspace_id", workspace)
      .then(({ data, error }) => {
        if (!active) return;
        setLoading(false);
        if (error) {
          setError(
            "Не можем да проверим ръководствата. Опитайте отново след проверка на връзката.",
          );
          return;
        }
        setMissing(
          exact
            .filter(
              (m) =>
                !data?.some(
                  (d) =>
                    d.machine_id === m.id &&
                    d.model === (m.model ?? "").trim() &&
                    d.manufacturer === (m.manufacturer ?? "").trim(),
                ),
            )
            .map((m) => m.name),
        );
      });
    return () => {
      active = false;
    };
  }, [exactKey, workspace]);
  // While checking, show nothing: no flash of a second dialog.
  if (loading) return null;
  if (error || missing.length)
    return (
      <ManualRequired
        loading={loading}
        error={error}
        missing={missing}
        onSettings={onSettings}
      />
    );
  if (signature !== "[]" && !accepted && localStorage.getItem(foreverKey) !== "yes")
    return (
      <GenericEquipmentNotice
        onAccept={(forever) => {
          if (forever) {
            try {
              localStorage.setItem(foreverKey, "yes");
            } catch {
              /* shown again next visit */
            }
          }
          setAccepted(true);
        }}
      />
    );
  return null;
}
function ManualRequired({
  loading,
  error,
  missing,
  onSettings,
}: {
  loading: boolean;
  error: string;
  missing: string[];
  onSettings: () => void;
}) {
  const root = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = root.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={root}
      className="generic-equipment-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onSettings();
      }}
      aria-labelledby="manual-required-title"
    >
      <h2 id="manual-required-title">
        {loading
          ? "Проверка на ръководствата…"
          : "Нужно е ръководство за точния модел"}
      </h2>
      {error ? (
        <p>{error}</p>
      ) : (
        <p>
          {missing.join(", ")}
          {!loading &&
            " — добавете PDF за въведения модел в настройките. Ако нямате потвърден модел и документ, изберете „Базова машина“. Качването не доказва точността на параметрите."}
        </p>
      )}
      <button className="button primary" onClick={onSettings}>
        Към настройките на машините
      </button>
    </dialog>
  );
}
