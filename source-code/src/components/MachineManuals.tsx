import { collapse, pulseConfirm } from "../lib/motion";
import { confirmTranslated, uiLocale } from "../i18n/translate";
import { extractPdfPages } from "../lib/pdf";
import { plainMessage } from "../lib/server-messages";
import { Fragment, useEffect, useRef, useState } from "react";
import { Upload, Download } from "lucide-react";
import { supabase } from "../lib/auth";
import { readManual } from "../domain/equipment";
import { download as saveFile } from "./ui";
const categories: [string, string][] = [
  ["operating", "Експлоатация"],
  ["service", "Сервиз"],
  ["electrical", "Електрическа схема"],
  ["specification", "Спецификации"],
  ["parts", "Каталог части"],
  ["warranty", "Гаранция"],
  ["safety", "Безопасност"],
  ["report", "Сервизен протокол"],
];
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
  // Undefined until the answer comes: nobody is told there is no manual before that.
  const [items, setItems] = useState<Manual[]>(),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    // Empty until chosen: refreshing a document must not move it to another category.
    [category, setCategory] = useState(""),
    [version, setVersion] = useState(""),
    [docDate, setDocDate] = useState(""),
    [search, setSearch] = useState(""),
    [preview, setPreview] = useState({ id: "", url: "" });
  const generation = useRef(0);
  async function load() {
    const current = ++generation.current;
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
        "Ръководствата не се заредиха. Проверете връзката и презаредете страницата.",
      );
    else {
      setItems(data ?? []);
      setError("");
    }
  }
  useEffect(
    () => () => {
      if (preview.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  useEffect(() => {
    setItems(undefined);
    void load();
    return () => {
      generation.current++;
    };
  }, [workspace, machine]);
  async function upload(file: File) {
    if (!workspace || !supabase) return;
    setBusy(true);
    setError("");
    setMessage("");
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
        p_category: category || "operating",
        p_version: version,
        p_date: docDate || null,
        p_pages: pages,
      });
      await load();
      if (metadata.error) {
        setError("Файлът е качен, но категорията, версията и датата не са записани. Попълнете ги и натиснете „Обнови описанието“.");
        return;
      }
      // They describe this document, not the next one.
      setCategory("");
      setVersion("");
      setDocDate("");
      pulseConfirm();
      setMessage(
        "Ръководството е запазено за екипа. Качването не доказва, че документът съответства на машината.",
      );
    } catch (issue) {
      setError(plainMessage((issue as Error).message));
    } finally {
      setBusy(false);
    }
  }
  async function indexDocument(item: Manual) {
    if (!supabase) return;
    setBusy(true);
    setError("");
    setMessage("");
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
        p_category: category || item.category || "operating",
        p_version: version || item.version || "",
        p_date: docDate || item.document_date || null,
        p_pages: pages,
      });
      if (resultMeta.error) throw resultMeta.error;
      await load();
      setMessage(
        pages.some((p) => p.text.trim())
          ? "Описанието и текстът за търсене са обновени."
          : "Описанието е обновено. Този PDF е сканиран като снимка, затова търсенето няма да намира думи в него.",
      );
    } catch (issue) {
      setError(plainMessage((issue as Error).message));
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
      if (view)
        setPreview({
          id: item.id,
          url: URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })),
        });
      else saveFile(item.title, bytes, "application/pdf");
    } catch (issue) {
      setError(plainMessage((issue as Error).message));
    }
  }
  const found = (items ?? []).filter((item) =>
    (item.title + " " + (item.pages ?? []).map((p) => p.text).join(" "))
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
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
          {items?.length === 0 && (
            <small className="manual-empty">
              Няма качено ръководство. При точен модел добавете документа от
              производителя.
            </small>
          )}
          {!!items?.length && (
            <input
              className="manual-search"
              aria-label={`Търсене в документация ${machine}`}
              placeholder="Сервизен интервал или код за грешка"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}
          {!!items?.length && !found.length && (
            <p className="muted">Няма съвпадение в документите.</p>
          )}
          {found
            .map((item) => (
              <Fragment key={item.id}>
              <div className="manual-row">
                <span>
                  <b>{item.title}</b>
                  <small>
                    {categories.find(([id]) => id === item.category)?.[1] ??
                      "Експлоатация"}{" "}
                    ·{" "}
                    {item.version || "Без версия"} ·{" "}
                    {item.document_date
                      ? new Date(`${item.document_date}T00:00:00`).toLocaleDateString(uiLocale())
                      : "Без дата"}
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
                  aria-expanded={preview.id === item.id}
                  onClick={() =>
                    preview.id === item.id
                      ? setPreview({ id: "", url: "" })
                      : void download(item, true)
                  }
                >
                  {preview.id === item.id ? "Затвори PDF" : "Преглед PDF"}
                </button>
                {editable && (
                  <button
                    className="button subtle"
                    disabled={busy}
                    onClick={() => void indexDocument(item)}
                  >
                    Обнови описанието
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
                      setError("");
                      setMessage("");
                      const { error } = await supabase!.rpc(
                        "remove_machine_manual",
                        { p_id: item.id },
                      );
                      if (error) setError(plainMessage(error.message));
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
              {preview.id === item.id && (
                <div className="pdf-preview">
                  <a className="button subtle" href={preview.url} target="_blank">
                    Отвори в нов раздел
                  </a>
                  <iframe src={preview.url} title="Технически документ" />
                </div>
              )}
              </Fragment>
            ))}
          {editable && (
            <div className="manual-metadata">
              <label>
                Категория
                <select
                  value={category || "operating"}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map(([id, label]) => (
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
                  placeholder="напр. 1.0"
                  value={version}
                  maxLength={100}
                  onChange={(e) => setVersion(e.target.value)}
                />
              </label>
              <label>
                Дата
                <input
                  aria-label="Дата"
                  type="date"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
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
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
