import { confirmTranslated } from "../../i18n/translate";
import { useMemo, useState } from "react";
import { Panel, Note } from "../ui";
import {
  jobConflict,
  priorities,
  serviceDueDate,
  type WorkOrder,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import type { Mutate } from "./AssetPassport";
import { Select, localDate } from "./shared";
interface CalendarEvent {
  id: string;
  date: string;
  title: string;
  kind: string;
  asset?: string;
  job?: WorkOrder;
  priority: string;
}
export function MaintenanceCalendar({
  data,
  editable,
  workspace,
  mutate,
  onJob,
  onAsset,
  onDelivery,
}: {
  onDelivery: () => void;
  data: MaintenanceData;
  editable: boolean;
  workspace: string;
  mutate: Mutate;
  onJob: (job: WorkOrder) => void;
  onAsset: (id: string) => void;
}) {
  const [view, setView] = useState("month"),
    [anchor, setAnchor] = useState(new Date().toISOString().slice(0, 10)),
    [machine, setMachine] = useState(""),
    [assignee, setAssignee] = useState(""),
    [kind, setKind] = useState(""),
    [error, setError] = useState("");
  const events = useMemo(() => {
    const list: CalendarEvent[] = data.jobs
      .filter(
        (j) =>
          j.due_at &&
          !["completed", "cancelled"].includes(j.status) &&
          (!assignee || j.assignee_id === assignee),
      )
      .map((j) => ({
        id: j.id,
        date: j.due_at!.slice(0, 10),
        title: `#${j.number} ${j.title}`,
        kind: j.type,
        asset: j.asset_id,
        job: j,
        priority: j.priority,
      }));
    for (const a of data.assets) {
      for (const [key, type, label] of [
        ["nextService", "preventive", "Профилактика"],
        ["warrantyEnd", "warranty", "Гаранция"],
      ]) {
        const value = key === "nextService" ? serviceDueDate(a) : a.data[key];
        if (typeof value === "string" && value)
          list.push({
            id: a.id + key,
            date: value,
            title: `${label} · ${a.name}`,
            kind: type,
            asset: a.id,
            priority:
              value < new Date().toISOString().slice(0, 10) ? "high" : "medium",
          });
      }
    }
    for (const p of data.purchases)
      if (p.expected_at && !["cancelled", "received"].includes(p.status))
        list.push({
          id: p.id,
          date: p.expected_at,
          title: `Доставка · ${data.parts.find((part) => part.id === p.part_id)?.name}`,
          kind: "delivery",
          priority: "medium",
        });
    return list.filter(
      (e) => (!machine || e.asset === machine) && (!kind || e.kind === kind),
    );
  }, [data, machine, assignee, kind]);
  const start = new Date(
    (anchor || new Date().toISOString().slice(0, 10)) + "T00:00:00Z",
  );
  if (view === "month") start.setUTCDate(1);
  else if (view === "week")
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const count =
    view === "day"
      ? 1
      : view === "week"
        ? 7
        : new Date(
            start.getUTCFullYear(),
            start.getUTCMonth() + 1,
            0,
          ).getUTCDate();
  const days = Array.from({ length: count }, (_, i) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + i);
    return day.toISOString().slice(0, 10);
  });
  async function drop(id: string, date: string) {
    const job = data.jobs.find((j) => j.id === id);
    if (!job || !editable) return;
    const nextDue = new Date(
      date + "T" + (job.due_at?.slice(11, 19) ?? "09:00:00") + "Z",
    );
    const difference = job.due_at
      ? nextDue.getTime() - Date.parse(job.due_at)
      : 0;
    const nextStart = job.start_at
      ? new Date(Date.parse(job.start_at) + difference).toISOString()
      : null;
    const candidate = {
      ...job,
      due_at: nextDue.toISOString(),
      start_at: nextStart,
    };
    const conflicts = jobConflict(candidate, data.jobs);
    if (
      conflicts.length &&
      !confirmTranslated(
        `Има конфликт с ${conflicts.map((j) => "#" + j.number).join(", ")}. Да запазя преместването?`,
      )
    )
      return;
    try {
      await mutate("save_work_order", {
        p_workspace: workspace,
        p_id: id,
        p_data: candidate,
      });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Panel title="Сервизен календар">
      <div className="am-toolbar">
        <input
          aria-label="Дата на календара"
          type="date"
          value={anchor}
          onChange={(e) => setAnchor(e.target.value)}
        />
        <Select
          label="Изглед на календара"
          value={view}
          onChange={setView}
          options={[
            { id: "day", name: "Ден" },
            { id: "week", name: "Седмица" },
            { id: "month", name: "Месец" },
          ]}
        />
        <Select
          label="Машина в календара"
          value={machine}
          onChange={setMachine}
          options={data.assets.map((a) => ({ id: a.id, name: a.name }))}
          empty="Всички машини"
        />
        <Select
          label="Служител в календара"
          value={assignee}
          onChange={setAssignee}
          options={data.members.map((m) => ({
            id: m.user_id,
            name: m.display_name,
          }))}
          empty="Всички служители"
        />
        <Select
          label="Вид събитие"
          value={kind}
          onChange={setKind}
          options={Object.entries({
            repair: "Ремонт",
            preventive: "Профилактика",
            inspection: "Проверка",
            warranty: "Гаранция",
            delivery: "Доставка",
          }).map(([id, name]) => ({ id, name }))}
          empty="Всички дейности"
        />
      </div>
      {error && <Note tone="error">{error}</Note>}
      <p className="micro muted">
        Фабрика: избраната от основното меню. Преместването на задача е достъпно
        чрез Drag & Drop или полетата за начало/срок в самата задача.
      </p>
      <div className={`am-calendar view-${view}`}>
        {days.map((day) => (
          <section
            key={day}
            onDragOver={(e) => {
              if (editable) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              void drop(e.dataTransfer.getData("text/plain"), day);
            }}
          >
            <h3>
              {new Date(day + "T00:00:00Z").toLocaleDateString("bg-BG", {
                weekday: "short",
                day: "numeric",
                month: "short",
                timeZone: "UTC",
              })}
            </h3>
            {events
              .filter((e) => e.date === day)
              .map((e) => (
                <button
                  key={e.id}
                  draggable={editable && !!e.job}
                  onDragStart={(event) =>
                    event.dataTransfer.setData("text/plain", e.id)
                  }
                  className={`calendar-event priority-${e.priority}`}
                  onClick={() => {
                    if (e.job) onJob(e.job);
                    else if (e.asset) onAsset(e.asset);
                    else if (e.kind === "delivery") onDelivery();
                  }}
                >
                  <strong>{e.title}</strong>
                  <small>
                    {priorities[e.priority]}
                    {e.job ? " · " + localDate(e.job.due_at) : ""}
                  </small>
                </button>
              ))}
          </section>
        ))}
      </div>
    </Panel>
  );
}
