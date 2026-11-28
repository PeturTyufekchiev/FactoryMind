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
  const key = `factorymind.generic-ack.${userId ?? "reference"}.${config.factoryId}.${signature}`;
  const [accepted, setAccepted] = useState("");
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
  }, [config, workspace]);
  if (loading || error || missing.length)
    return (
      <ManualRequired
        loading={loading}
        error={error}
        missing={missing}
        onSettings={onSettings}
      />
    );
  if (
    signature !== "[]" &&
    accepted !== key &&
    sessionStorage.getItem(key) !== "yes"
  )
    return (
      <GenericEquipmentNotice
        onAccept={() => {
          sessionStorage.setItem(key, "yes");
          setAccepted(key);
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
