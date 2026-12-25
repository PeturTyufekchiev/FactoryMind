import type { ReactNode } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { waitingService } from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import { uiLocale } from "../../i18n/translate";
import { SignalTower } from "../SignalTower";

const day = (date: string) =>
  new Date(date).toLocaleDateString(uiLocale(), { day: "numeric", month: "long" });

/** The page's one answer: whether anything in the workshop is urgent, and where to go for it. */
export function ServiceStatus({
  data,
  loaded,
  failed,
  onOpen,
}: {
  data: MaintenanceData;
  loaded: boolean;
  failed: boolean;
  onOpen: (tab: string) => void;
}) {
  const { breakdowns, overdue, checks, stock, open, next } = waitingService(data);
  const machine = (id: string) => data.assets.find((a) => a.id === id)?.name;
  const late = overdue.length + checks.length + stock.length > 0;
  const state = !loaded
    ? "off"
    : breakdowns.length
      ? "red"
      : late
        ? "amber"
        : "green";

  let title: string,
    what: ReactNode = null,
    note: ReactNode = null,
    action: [string, string] | null = null;
  if (!loaded) {
    title = failed
      ? "Сервизните записи не се заредиха"
      : "Зареждане на сервизните записи…";
  } else if (breakdowns.length) {
    title =
      breakdowns.length === 1
        ? "Една авария чака ремонт"
        : `${breakdowns.length} аварии чакат ремонт`;
    what = machine(breakdowns[0].asset_id);
    note = breakdowns[0].description;
    action = ["incidents", "Виж авариите"];
  } else if (overdue.length) {
    title =
      overdue.length === 1
        ? "Една задача е просрочена"
        : `${overdue.length} задачи са просрочени`;
    what = overdue[0].title;
    note = <>Срок: {day(overdue[0].due_at!)}</>;
    action = ["jobs", "Виж задачите"];
  } else if (checks.length) {
    title =
      checks.length === 1
        ? "Една машина е за проверка"
        : `${checks.length} машини са за проверка`;
    what = checks[0].asset.name;
    note = checks[0].cause;
    action = ["condition", "Виж състоянието"];
  } else if (stock.length) {
    title =
      stock.length === 1
        ? "Една част е за поръчка"
        : `${stock.length} части са за поръчка`;
    what = stock[0].part.name;
    note = stock[0].status;
    action = ["parts", "Виж склада"];
  } else {
    title = "Няма нищо спешно";
    what = next?.title;
    note = next ? <>Срок: {day(next.due_at!)}</> : "Няма задачи с предстоящ срок.";
    action = ["calendar", "Виж календара"];
  }
  const rows: [string, string, number, string?][] = [
    ["incidents", "Текущи аварии", breakdowns.length, "red"],
    ["jobs", "Просрочени задачи", overdue.length, "amber"],
    ["condition", "Машини за проверка", checks.length, "amber"],
    ["parts", "Части за поръчка", stock.length, "amber"],
    ["jobs", "Незавършени задачи", open.length],
  ];
  return (
    <section
      className="factory-pulse service-status"
      data-state={state}
      aria-label="Какво чака в сервиза"
    >
      <SignalTower state={state} />
      <div className="pulse-body" role="status">
        <h2>{title}</h2>
        {(what || note) && (
          <p>
            {what && <strong>{what}</strong>} {note && <span>{note}</span>}
          </p>
        )}
        {action && (
          <button
            type="button"
            className={`button ${state === "green" ? "subtle" : "primary"}`}
            onClick={() => onOpen(action[0])}
          >
            {action[1]} <ArrowRight size={15} />
          </button>
        )}
      </div>
      <div className="service-counts">
        {rows.map(([tab, label, count, tone]) => (
          <button
            type="button"
            key={label}
            className={loaded && count > 0 ? tone : "calm"}
            onClick={() => onOpen(tab)}
          >
            <span>{label}</span>
            <strong>{loaded ? count : "—"}</strong>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
