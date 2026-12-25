import { useEffect, useState } from "react";
import { ImagePlus, Check, LoaderCircle } from "lucide-react";
import {
  logoPresets,
  logoLabels,
  readLogo,
  type BusinessLogo,
} from "../domain/branding";
import { BusinessAvatar } from "./BusinessAvatar";
import { Panel, Note } from "./ui";
export function BusinessBranding({
  logo,
  editable,
  cloud,
  onSave,
}: {
  logo: BusinessLogo;
  editable: boolean;
  cloud: boolean;
  onSave: (logo: BusinessLogo) => Promise<void>;
}) {
  const [draft, setDraft] = useState(logo),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    setDraft(logo);
  }, [logo.kind, logo.value]);
  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await onSave(draft);
      setMessage(
        cloud
          ? "Логото е запазено за цялата фабрика. Другите отворени профили го получават автоматично до 15 секунди."
          : "Логото е запазено в този браузър.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel id="business-branding" title="Лого на фабриката">
      <div className="branding-intro">
        <BusinessAvatar logo={draft} />
        <div>
          <h3>Една фабрика. Един екипен знак.</h3>
          <p className="muted">
            Логото се показва на всички профили в избраната фабрика.
            Администраторът и редакторът могат да го сменят.
          </p>
        </div>
      </div>
      {editable ? (
        <>
          <div className="logo-presets" aria-label="Готови фирмени лога">
            {logoPresets.map((value) => (
              <button
                key={value}
                aria-label={logoLabels[value]}
                type="button"
                className={`logo-choice ${draft.kind === "preset" && draft.value === value ? "selected" : ""}`}
                aria-pressed={draft.kind === "preset" && draft.value === value}
                onClick={() => {
                  setDraft({ kind: "preset", value });
                  setMessage("");
                }}
                disabled={busy}
              >
                <BusinessAvatar logo={{ kind: "preset", value }} />
                <span>{logoLabels[value]}</span>
                {draft.kind === "preset" && draft.value === value && (
                  <Check size={14} />
                )}
              </button>
            ))}
          </div>
          <div className="branding-actions">
            <label
              className={`button subtle logo-upload ${busy ? "disabled" : ""}`}
            >
              <ImagePlus size={16} /> Качи свое лого
              <input
                aria-label="Качи фирмено лого"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setBusy(true);
                  setError("");
                  setMessage("");
                  try {
                    setDraft(await readLogo(file));
                  } catch (issue) {
                    setError((issue as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
            <button className="button primary" disabled={busy} onClick={save}>
              {busy ? (
                <LoaderCircle className="spin" size={15} />
              ) : (
                <Check size={15} />
              )}{" "}
              Запази логото
            </button>
          </div>
          <p className="micro muted">
            PNG, JPEG или WebP до 30 MB. Изображението се побира в квадрат, без
            изрязване. Качвайте лого, за което имате право на употреба.
          </p>
        </>
      ) : (
        <p className="muted micro">
          За промяна се обърнете към администратор или редактор на фабриката.
        </p>
      )}
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
      {message && (
        <div role="status">
          <Note>{message}</Note>
        </div>
      )}
    </Panel>
  );
}
