import { useState } from "react";
import { ArrowRight, Download, FileSpreadsheet, Wrench } from "lucide-react";
import { Panel, download } from "./ui";
import { Disclosure } from "./Disclosure";
import { csvTemplate, guideColumns } from "../domain/data-guide";

/** One "period" box of the before/after diagram. */
function PeriodBox({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="guide-period">
      <strong>{title}</strong>
      <small>{hint}</small>
      <div className="guide-files">
        <span>
          <FileSpreadsheet size={15} /> oee.csv
        </span>
        <span>
          <FileSpreadsheet size={15} /> downtime.csv
        </span>
      </div>
    </div>
  );
}

/**
 * How to prepare the two CSV files for each period, with the exact columns the
 * importer expects and templates that pass its checks.
 */
export function DataGuide({ folded = false }: { folded?: boolean }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"oee" | "downtime">("oee");
  const title = "Как да подготвите CSV файловете";
  const guide = (
    <>
      <p className="muted">
        Файлът със смените за период „Преди“ е задължителен. Престоите са по
        желание, но без тях няма причини за спиранията. Периодът „След“ служи
        за сравнение след подобрение.
      </p>
      <div className="guide-flow" aria-label="Преди и след подобрение">
        <PeriodBox title="Преди" hint="Основен период" />
        <div className="guide-arrow" aria-hidden="true">
          <Wrench size={16} />
          <span />
          <ArrowRight size={16} />
        </div>
        <PeriodBox title="След" hint="Сравнителен период · по желание" />
      </div>
      <div className="segmented guide-kinds" role="tablist" aria-label="Вид файл">
        <button
          role="tab"
          aria-selected={kind === "oee"}
          className={kind === "oee" ? "active" : ""}
          onClick={() => setKind("oee")}
        >
          oee.csv · смени
        </button>
        <button
          role="tab"
          aria-selected={kind === "downtime"}
          className={kind === "downtime" ? "active" : ""}
          onClick={() => setKind("downtime")}
        >
          downtime.csv · престои
        </button>
      </div>
      <p className="micro muted">
        {kind === "oee"
          ? "Един ред = една смяна. Колоните трябва да са в този ред и с тези имена."
          : "Един ред = едно спиране. Колоните трябва да са в този ред и с тези имена."}
      </p>
      <div className="table-scroll">
        <table className="guide-table">
          <thead>
            <tr>
              <th>Колона</th>
              <th>Какво означава</th>
              <th>Пример</th>
            </tr>
          </thead>
          <tbody>
            {guideColumns[kind].map((column) => (
              <tr key={column.name}>
                <td>
                  <code>{column.name}</code>
                </td>
                <td>{column.meaning}</td>
                <td>
                  <span className="guide-example">Пример:</span>{" "}
                  <code>{column.example}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="guide-rules">
        <li>Кодировка UTF-8, разделител запетая, първият ред е заглавието.</li>
        <li>Десетична точка (0.8254). Дял от 0 до 1 или стойност с %.</li>
        <li>Датите са М/Д/ГГ (9/22/25); часовете са ГГГГ-ММ-ДД ЧЧ:ММ.</li>
        <li>Без отрицателни стойности и без празни задължителни полета.</li>
      </ul>
      <div className="action-row">
        <button
          className="button subtle"
          onClick={() =>
            download("oee-template.csv", csvTemplate("oee"), "text/csv")
          }
        >
          <Download size={15} /> Шаблон oee.csv
        </button>
        <button
          className="button subtle"
          onClick={() =>
            download("downtime-template.csv", csvTemplate("downtime"), "text/csv")
          }
        >
          <Download size={15} /> Шаблон downtime.csv
        </button>
      </div>
      <p className="micro muted">
        Шаблоните съдържат точното заглавие и един примерен ред от данните на
        Heavy Clay. Заменете примера със своите записи.
      </p>
    </>
  );
  return folded ? (
    <Panel>
      <Disclosure title={title} open={open} onToggle={() => setOpen(!open)}>
        {guide}
      </Disclosure>
    </Panel>
  ) : (
    <Panel title={title}>{guide}</Panel>
  );
}
