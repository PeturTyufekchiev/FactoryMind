import { FieldExample } from "./FieldExample";
import { collapse, pulseConfirm } from "../lib/motion";
import { confirmTranslated } from "../i18n/translate";
import { extractPdfPages } from "../lib/pdf";
import { useEffect, useRef, useState } from "react";
import { Upload, Download } from "lucide-react";
import { supabase } from "../lib/auth";
import { readManual } from "../domain/equipment";
interface Manual {
  id: string;
  title: string;
  size_bytes: number;
  manufacturer: string;
  model: string;
  category?: string;
  version?: string;
  document_date?: string;
  pages?: { page: number; text: string }[];
}
export function MachineManuals({
  workspace,
  machine,
  editable,
  manufacturer,
  model,
}: {
  workspace?: string;
  machine: string;
  editable: boolean;
  manufacturer: string;
  model: string;
}) {
  const [items, setItems] = useState<Manual[]>([]),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [category, setCategory] = useState("operating"),
    [version, setVersion] = useState(""),
    [docDate, setDocDate] = useState(""),
    [search, setSearch] = useState(""),
    [preview, setPreview] = useState("");
  const generation = useRef(0);
  async function load() {
    const current = ++generation.current;
    setItems([]);
    if (!workspace || !supabase) return;
    const { data, error } = await supabase
      .from("machine_manuals")
      .select(
        "id,title,size_bytes,manufacturer,model,category,version,document_date,pages",
      )
      .eq("workspace_id", workspace)
      .eq("machine_id", machine);
    if (current !== generation.current) return;
    if (error)
      setError(
        "Библиотеката не се зареди. Проверете връзката и миграцията за ръководства.",
      );
    else {
      setItems(data ?? []);
      setError("");
    }
  }
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [workspace, machine]);
  async function upload(file: File) {
    if (!workspace || !supabase) return;
    setBusy(true);
    setError("");
    try {
      const parsed = await readManual(file);
      const { data: id, error } = await supabase.rpc("save_machine_manual", {
        p_workspace: workspace,
        p_machine: machine,
        p_title: parsed.title,
        p_content: parsed.content,
        p_manufacturer: manufacturer.trim(),
        p_model: model.trim(),
      });
      if (error) throw Error(error.message);
      let pages: { page: number; text: string }[] = [];
      try {
        pages = await extractPdfPages(file);
      } catch {
        /* Scans, encrypted and malformed PDFs remain available without invented text. */
      }
      const metadata = await supabase.rpc("describe_machine_manual", {
        p_id: id,
        p_category: category,
        p_version: version,
        p_date: docDate || null,
        p_pages: pages,
      });
      await load();
      if (metadata.error)
        setError("PDF е качен, но метаданните не са записани.");
      pulseConfirm();
      setMessage(
        "Ръководството е запазено за екипа. Качването не доказва, че документът съответства на машината.",
      );
    } catch (issue) {
      setError((issue as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function indexDocument(item: Manual) {
    if (!supabase) return;
    setBusy(true);
    setError("");
    try {
      const result = await supabase
        .from("machine_manuals")
        .select("content")
        .eq("id", item.id)
        .single();
      if (result.error) throw result.error;
      const bytes = Uint8Array.from(atob(result.data.content), (c) =>
        c.charCodeAt(0),
      );
      const pages = await extractPdfPages(
        new File([bytes], item.title, { type: "application/pdf" }),
      );
      const resultMeta = await supabase.rpc("describe_machine_manual", {
        p_id: item.id,
        p_category: category,
        p_version: version || item.version || "",
        p_date: docDate || item.document_date || null,
        p_pages: pages,
      });
      if (resultMeta.error) throw resultMeta.error;
      await load();
      setMessage(
        pages.some((p) => p.text.trim())
          ? "Текстът и избраните метаданни са обновени."
          : "Няма извлечен текст. Сканиран PDF изисква OCR, който не е включен.",
      );
    } catch (issue) {
      setError((issue as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function download(item: Manual, view = false) {
    if (!supabase) return;
    setError("");
    try {
      const { data, error } = await supabase
        .from("machine_manuals")
        .select("content")
        .eq("id", item.id)
        .single();
      if (error) throw Error("Документът не може да се изтегли.");
      const bytes = Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/pdf" }),
      );
      if (view) {
        setPreview(url);
        return;
      }
      const a = document.createElement("a");
      a.href = url;
      a.download = item.title;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (issue) {
      setError((issue as Error).message);
    }
  }
  return (
    <div className="machine-manuals">
      <strong>Ръководства от вашия екип</strong>
      <p>
        Качете ръководство, упътване или указания като PDF до 2 MB. Проверете
        модела и версията. Документът се споделя само с фабриката.
      </p>
      {!workspace ? (
        <p className="muted">
          Запазете машината в облачно фирмено пространство, за да качите
          документ.
        </p>
      ) : (
        <>
          {items.length === 0 && !error && (
            <small className="manual-empty">
              Няма качено ръководство. При точен модел добавете документа от
              производителя.
            </small>
          )}
          <input
            aria-label={`Търсене в документация ${machine}`}
            placeholder="Например: сервизен интервал или код за грешка"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {items
            .filter((item) =>
              (
                item.title +
                " " +
                (item.pages ?? []).map((p) => p.text).join(" ")
              )
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((item) => (
              <div className="manual-row" key={item.id}>
                <span>
                  <b>{item.title}</b>
                  <small>
                    {item.category ?? "operating"} ·{" "}
                    {item.version || "Без версия"} ·{" "}
                    {item.document_date || "Без дата"}
                  </small>
                  {search &&
                    (item.pages ?? [])
                      .filter((p) =>
                        p.text.toLowerCase().includes(search.toLowerCase()),
                      )
                      .slice(0, 3)
                      .map((p) => (
                        <small key={p.page}>
                          Стр. {p.page}:{" "}
                          {p.text.slice(
                            Math.max(
                              0,
                              p.text
                                .toLowerCase()
                                .indexOf(search.toLowerCase()) - 60,
                            ),
                            Math.max(
                              0,
                              p.text
                                .toLowerCase()
                                .indexOf(search.toLowerCase()) - 60,
                            ) + 220,
                          )}
                        </small>
                      ))}
                  <small>
                    {Math.ceil(item.size_bytes / 1024)} KB ·{" "}
                    {[item.manufacturer, item.model]
                      .filter(Boolean)
                      .join(" ") || "Базова машина"}{" "}
                    · предоставено от екипа
                  </small>
                  {(item.model !== model.trim() ||
                    item.manufacturer !== manufacturer.trim()) && (
                    <small className="warning-text">
                      Документът е качен за друго описание на модела — проверете
                      съответствието.
                    </small>
                  )}
                </span>
                <button
                  className="button subtle"
                  disabled={busy}
                  onClick={() => download(item)}
                >
                  <Download size={14} /> Изтегли
                </button>
                <button
                  className="button subtle"
                  onClick={() => download(item, true)}
                >
                  Преглед PDF
                </button>
                {editable && (
                  <button
                    className="button subtle"
                    disabled={busy}
                    onClick={() => void indexDocument(item)}
                  >
                    Обнови метаданни / текст
                  </button>
                )}
                {editable && (
                  <button
                    className="button danger"
                    disabled={busy}
                    onClick={async (e) => {
                      const row = e.currentTarget.closest(".manual-row");
                      if (
                        !confirmTranslated(
                          `Да изтрия окончателно „${item.title}“?`,
                        )
                      )
                        return;
                      setBusy(true);
                      const { error } = await supabase!.rpc(
                        "remove_machine_manual",
                        { p_id: item.id },
                      );
                      if (error) setError(error.message);
                      else {
                        await collapse(row);
                        await load();
                      }
                      setBusy(false);
                    }}
                  >
                    Премахни
                  </button>
                )}
              </div>
            ))}
          {editable && (
            <div className="manual-metadata">
              <label>
                Категория
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {[
                    ["operating", "Експлоатация"],
                    ["service", "Сервиз"],
                    ["electrical", "Електрическа схема"],
                    ["specification", "Спецификации"],
                    ["parts", "Каталог части"],
                    ["warranty", "Гаранция"],
                    ["safety", "Безопасност"],
                    ["report", "Сервизен протокол"],
                  ].map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Версия
                <input
                  aria-label="Версия"
                  placeholder="1.0"
                  aria-describedby={`manual-version-example-${machine}`}
                  value={version}
                  maxLength={100}
                  onChange={(e) => setVersion(e.target.value)}
                />
                <FieldExample
                  id={`manual-version-example-${machine}`}
                  example={{ sample: "1.0" }}
                />
              </label>
              <label>
                Дата
                <input
                  aria-label="Дата"
                  type="date"
                  aria-describedby={`manual-date-example-${machine}`}
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                />
                <FieldExample
                  id={`manual-date-example-${machine}`}
                  example={{ sample: "2026-12-01" }}
                />
              </label>
            </div>
          )}
          {editable && (
            <label className="button subtle logo-upload">
              <Upload size={14} />{" "}
              {busy ? "Записване…" : "Качи PDF ръководство"}
              <input
                type="file"
                aria-label={`Ръководство за ${machine}`}
                accept="application/pdf,.pdf"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void upload(file);
                }}
              />
            </label>
          )}
        </>
      )}
      {preview && (
        <div className="pdf-preview">
          <button className="button subtle" onClick={() => setPreview("")}>
            Затвори PDF
          </button>
          <iframe src={preview} title="Технически документ" />
        </div>
      )}
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
