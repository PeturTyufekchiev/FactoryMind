import { useState, type ChangeEvent } from "react";
import { Download, Upload, Factory } from "lucide-react";
import { Panel, Note, download } from "./ui";
import { can, type Role } from "../lib/auth";
import {
  type FactoryProfile,
  validateFactoryProfile,
} from "../domain/factories";
export function FactorySettings({
  profile,
  role,
  onImport,
  allowImport = true,
}: {
  allowImport?: boolean;
  profile: FactoryProfile;
  role: Role | null;
  onImport: (p: FactoryProfile) => void;
}) {
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function load(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setMessage("");
    try {
      if (!can(role, "configure"))
        throw Error("Необходим е администраторски профил.");
      if (file.size > 100000)
        throw Error("Максималният размер на конфигурацията е 100 KB.");
      const p = validateFactoryProfile(JSON.parse(await file.text()));
      onImport(p);
      setMessage(`Конфигурацията „${p.name}“ е заредена локално.`);
    } catch (e) {
      setError((e as Error).message);
    }
    event.target.value = "";
  }
  return (
    <Panel title="Профил на фабриката" action={<Factory size={18} />}>
      <div className="stat-row">
        <span>Фабрика / продукт</span>
        <strong>
          {profile.name} · {profile.product}
        </strong>
      </div>
      <div className="stat-row">
        <span>Производствени етапи</span>
        <strong>{profile.baseline.machines.length}</strong>
      </div>
      <p className="muted">{profile.assumptions}</p>
      <div className="button-group">
        <button
          className="button subtle"
          onClick={() =>
            download(
              `factory.${profile.id}.json`,
              JSON.stringify(profile, null, 2),
            )
          }
        >
          <Download size={15} /> Изтегли профила JSON
        </button>
        {allowImport && can(role, "configure") && (
          <label className="button subtle file-button">
            <Upload size={15} /> Зареди профил JSON
            <input
              aria-label="Зареди профил JSON"
              type="file"
              accept=".json,application/json"
              onChange={load}
            />
          </label>
        )}
      </div>
      <p className="micro muted">
        JSON описва машините, продукта, симулационните параметри и локалните CSV
        пътища. Заредените профили се пазят само в този браузър; това не създава
        споделена фирмена организация или изолация между компании.
      </p>
      {error && <Note tone="error">{error}</Note>}
      {message && <Note>{message}</Note>}
    </Panel>
  );
}
