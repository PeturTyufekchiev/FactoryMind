import { useEffect, useState } from "react";
import { supabase } from "../../lib/auth";
import { plainMessage } from "../../lib/server-messages";
import { readManual } from "../../domain/equipment";
import { readLogo } from "../../domain/branding";
import type { Mutate } from "./AssetPassport";
import { Note } from "../ui";
export function JobAttachments({
  job,
  editable,
  mutate,
}: {
  job: string;
  editable: boolean;
  mutate: Mutate;
}) {
  const [items, setItems] = useState<
      { id: string; title: string; mime: string; size_bytes: number }[]
    >([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("maintenance_attachments")
      .select("id,title,mime,size_bytes")
      .eq("job_id", job);
    if (error) setError(plainMessage(error.message));
    else setItems(data ?? []);
  }
  useEffect(() => {
    void load();
  }, [job]);
  return (
    <div className="job-attachments">
      <h3>Снимки и сервизни документи</h3>
      {items.map((item) => (
        <button
          key={item.id}
          className="text-button"
          onClick={async () => {
            try {
              const { data, error } = await supabase!
                .from("maintenance_attachments")
                .select("content")
                .eq("id", item.id)
                .single();
              if (error) throw error;
              const url = URL.createObjectURL(
                new Blob(
                  [Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0))],
                  { type: item.mime },
                ),
              );
              const link = document.createElement("a");
              link.href = url;
              link.download = item.title;
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          {item.title} · {Math.ceil(item.size_bytes / 1024)} KB ↓
        </button>
      ))}
      {!items.length && <p className="muted">Няма прикачени файлове.</p>}
      {editable && (
        <label className="button subtle logo-upload">
          {busy ? "Качване…" : "Добави PDF или снимка"}
          <input
            aria-label="Файл към сервизната задача"
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              // The same file can be picked again after an error.
              e.target.value = "";
              if (!file) return;
              setBusy(true);
              setError("");
              try {
                const isPdf = file.name.toLowerCase().endsWith(".pdf");
                const content = isPdf
                  ? (await readManual(file)).content
                  : (await readLogo(file)).value.split(",")[1];
                await mutate("attach_work_order_file", {
                  p_job: job,
                  p_title: isPdf
                    ? file.name.slice(0, 180)
                    : file.name.replace(/\.[^.]+$/, ".png").slice(0, 180),
                  p_mime: isPdf ? "application/pdf" : "image/png",
                  p_content: content,
                });
                await load();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      )}
      {error && <Note tone="error">{error}</Note>}
    </div>
  );
}
