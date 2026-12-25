import { confirmTranslated, uiLocale } from "../../i18n/translate";
import { Fragment, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ShieldCheck,
  TriangleAlert,
  Truck,
  Wrench,
} from "lucide-react";
import { Field, Panel, Note } from "../ui";
import {
  calendarDays,
  jobConflict,
  priorities,
  serviceDueDate,
  stepCalendar,
  weekday,
  type CalendarView,
  type WorkOrder,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import type { Mutate } from "./AssetPassport";
import { Select, dateInput, localDay } from "./shared";
const kinds = {
  repair: { name: "Ремонт", Icon: Wrench },
  preventive: { name: "Профилактика", Icon: CalendarCheck },
  inspection: { name: "Проверка", Icon: ClipboardCheck },
  warranty: { name: "Гаранция", Icon: ShieldCheck },
  delivery: { name: "Доставка", Icon: Truck },
};
type Kind = keyof typeof kinds;
const views: Record<CalendarView, string> = {
  day: "Ден",
  week: "Седмица",
  month: "Месец",
};
/** Cards a day of the month shows before "+N"; the opened day shows them all. */
const CARDS = 3;
interface CalendarEvent {
  id: string;
  date: string;
  time?: string;
  title: string;
  kind: Kind;
  asset?: string;
  job?: WorkOrder;
  urgent?: boolean;
  late: boolean;
}
/** What must not hide behind "+N": urgent tasks, then what is late. */
const rank = (e: CalendarEvent) => (e.urgent ? 0 : e.late ? 1 : 2);
const spoken = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(day).toLocaleDateString(uiLocale(), { ...options, timeZone: "UTC" });
/** What the shown days are called: "декември 2026 г.", "21 – 27 декември 2026 г.", "сряда, 23 декември". */
function periodName(view: CalendarView, days: string[]) {
  if (view === "month")
    return spoken(days[0], { month: "long", year: "numeric" });
  if (view === "day")
    return spoken(days[0], { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return new Intl.DateTimeFormat(uiLocale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).formatRange(new Date(days[0]), new Date(days[6]));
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
  const today = localDay();
  const [view, setView] = useState<CalendarView>("month"),
    [anchor, setAnchor] = useState(today),
    [back, setBack] = useState(false),
    [open, setOpen] = useState(true),
    [over, setOver] = useState(""),
    [machine, setMachine] = useState(""),
    [assignee, setAssignee] = useState(""),
    [kind, setKind] = useState(""),
    [error, setError] = useState("");
  const touch = useRef({ x: 0, y: 0 });
  const chosen = anchor || today,
    days = calendarDays(chosen, view);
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
        date: localDay(j.due_at!),
        time: dateInput(j.due_at).slice(11),
        title: j.title,
        kind: j.type as Kind,
        asset: j.asset_id,
        job: j,
        urgent: ["high", "critical"].includes(j.priority),
        late: Date.parse(j.due_at!) < Date.now(),
      }));
    for (const a of data.assets.filter((a) => a.active)) {
      for (const [key, type] of [
        ["nextService", "preventive"],
        ["warrantyEnd", "warranty"],
      ] as const) {
        const value = key === "nextService" ? serviceDueDate(a) : a.data[key];
        if (typeof value === "string" && value)
          list.push({
            id: a.id + key,
            date: value,
            title: `${kinds[type].name} · ${a.name}`,
            kind: type,
            asset: a.id,
            late: value < today,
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
          late: p.expected_at < today,
        });
    return list
      .filter((e) => !machine || e.asset === machine)
      .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  }, [data, machine, assignee, today]);
  const byDay = new Map<string, CalendarEvent[]>(),
    counts: Partial<Record<Kind, number>> = {};
  for (const e of events) {
    if (e.date < days[0] || e.date > days[days.length - 1]) continue;
    counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    if (!kind || e.kind === kind)
      byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  }
  // The opened day unfolds under its own week, on every screen.
  const at = days.indexOf(chosen),
    unfoldAfter =
      view === "month" && open
        ? Math.min(at + 6 - weekday(chosen), days.length - 1)
        : -1;
  function show(day: string) {
    setBack(day < chosen);
    setAnchor(day);
  }
  function press(day: string) {
    if (view === "week") {
      show(day);
      setView("day");
    } else if (day === chosen) setOpen(!open);
    else {
      show(day);
      setOpen(true);
    }
  }
  async function drop(id: string, date: string) {
    const job = data.jobs.find((j) => j.id === id);
    if (!job?.due_at || !editable) return;
    // Whole days on the local clock, so the hour stays when the clocks change.
    const days =
      (Date.parse(date) - Date.parse(localDay(job.due_at))) / 86400000;
    if (!days) return;
    const move = (time: string) => {
      const moved = new Date(time);
      moved.setDate(moved.getDate() + days);
      return moved.toISOString();
    };
    const candidate = {
      ...job,
      due_at: move(job.due_at),
      start_at: job.start_at && move(job.start_at),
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
  /** `full` is the wide card of an opened day; without it, one line inside the box of a month day. */
  function card(e: CalendarEvent, full: boolean) {
    const { name, Icon } = kinds[e.kind],
      machineName = e.job && data.assets.find((a) => a.id === e.asset)?.name,
      person =
        e.job?.assignee_id &&
        data.members.find((m) => m.user_id === e.job!.assignee_id)
          ?.display_name;
    return (
      <button
        key={e.id}
        draggable={editable && !!e.job}
        onDragStart={(event) => event.dataTransfer.setData("text/plain", e.id)}
        className={`calendar-event kind-${e.kind} ${full ? "full" : ""} ${e.urgent ? "urgent" : ""}`}
        onClick={() => {
          if (e.job) onJob(e.job);
          else if (e.asset) onAsset(e.asset);
          else if (e.kind === "delivery") onDelivery();
        }}
      >
        <Icon className="calendar-icon" size={full ? 18 : 13} aria-label={name} />
        <span>
          {e.time && <time>{e.time}</time>}{" "}
          <strong>{full && e.job ? `#${e.job.number} ${e.title}` : e.title}</strong>
          {full && (machineName || person) && (
            <small>{[machineName, person].filter(Boolean).join(" · ")}</small>
          )}
        </span>
        {full && e.job && (
          <span className={`badge priority-${e.job.priority}`}>
            {priorities[e.job.priority]}
          </span>
        )}
        {e.late &&
          (full ? (
            <span className="calendar-late">
              <TriangleAlert size={14} /> Срокът мина
            </span>
          ) : (
            <TriangleAlert
              className="calendar-late"
              size={12}
              aria-label="Срокът мина"
            />
          ))}
      </button>
    );
  }
  return (
    <Panel title="Сервизен календар">
      <div className="am-cal">
        <div className="calendar-bar">
          <div className="calendar-steps">
            <button
              className="icon-button"
              aria-label="Назад в календара"
              onClick={() => show(stepCalendar(chosen, view, -1))}
            >
              <ChevronLeft size={20} />
            </button>
            <button
              className="icon-button"
              aria-label="Напред в календара"
              onClick={() => show(stepCalendar(chosen, view, 1))}
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <h3 aria-live="polite">{periodName(view, days)}</h3>
          <button
            className="button subtle"
            onClick={() => {
              show(today);
              setOpen(true);
            }}
          >
            Днес
          </button>
          <div
            className="segmented"
            role="group"
            aria-label="Изглед на календара"
          >
            {(Object.keys(views) as CalendarView[]).map((id) => (
              <button
                key={id}
                className={view === id ? "active" : ""}
                aria-pressed={view === id}
                onClick={() => setView(id)}
              >
                {views[id]}
              </button>
            ))}
          </div>
        </div>
        <div className="am-toolbar calendar-filters">
          <Field label="Дата на календара">
            <input
              aria-label="Дата на календара"
              type="date"
              value={anchor}
              onChange={(e) => show(e.target.value)}
            />
          </Field>
          <Select
            label="Машина в календара"
            value={machine}
            onChange={setMachine}
            options={data.assets.map((a) => ({ id: a.id, name: a.name }))}
            empty="Всички"
          />
          <Select
            label="Служител в календара"
            value={assignee}
            onChange={setAssignee}
            options={data.members.map((m) => ({
              id: m.user_id,
              name: m.display_name,
            }))}
            empty="Всички"
          />
        </div>
        <div className="calendar-kinds" role="group" aria-label="Вид събитие">
          {Object.entries(kinds).map(([id, { name, Icon }]) => (
            <button
              key={id}
              className={`kind-${id}`}
              aria-pressed={kind === id}
              onClick={() => setKind(kind === id ? "" : id)}
            >
              <Icon className="calendar-icon" size={15} />
              {name} <b>{counts[id as Kind] ?? 0}</b>
            </button>
          ))}
        </div>
        {error && <Note tone="error">{error}</Note>}
        <div
          key={view + days[0]}
          className={`am-calendar view-${view}`}
          data-dir={back ? "back" : "forward"}
          onTouchStart={(e) => {
            touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            const x = e.changedTouches[0].clientX - touch.current.x,
              y = e.changedTouches[0].clientY - touch.current.y;
            if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y))
              show(stepCalendar(chosen, view, x < 0 ? 1 : -1));
          }}
        >
          {view === "month" &&
            // Any whole week, Monday first.
            calendarDays("2024-01-01", "week").map((d) => (
              <div key={d} className="calendar-weekday" aria-hidden="true">
                {spoken(d, { weekday: "short" })}
              </div>
            ))}
          {days.map((day, i) => {
            const month = view === "month",
              list = [...(byDay.get(day) ?? [])];
            if (month) list.sort((a, b) => rank(a) - rank(b));
            return (
              <Fragment key={day}>
                <section
                  className={[
                    weekday(day) > 4 && "weekend",
                    day < today && "past",
                    day === today && "today",
                    month && open && day === chosen && "chosen",
                    over === day && "over",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  style={
                    {
                      "--load": Math.min(list.length, 5),
                      gridColumnStart: month && !i ? weekday(day) + 1 : undefined,
                    } as CSSProperties
                  }
                  onDragOver={(e) => {
                    if (!editable) return;
                    e.preventDefault();
                    setOver(day);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node))
                      setOver("");
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver("");
                    void drop(e.dataTransfer.getData("text/plain"), day);
                  }}
                >
                  {view !== "day" && (
                    <button
                      className="calendar-day"
                      aria-expanded={month ? open && day === chosen : undefined}
                      aria-current={day === today ? "date" : undefined}
                      aria-label={`${spoken(day, { weekday: "long", day: "numeric", month: "long" })} · ${list.length} ${list.length === 1 ? "събитие" : "събития"}`}
                      onClick={() => press(day)}
                    >
                      <b>{Number(day.slice(8))}</b>
                      {!month && <span>{spoken(day, { weekday: "long" })}</span>}
                    </button>
                  )}
                  {(month ? list.slice(0, CARDS) : list).map((e) =>
                    card(e, !month),
                  )}
                  {month && list.length > CARDS && (
                    <span className="calendar-more" aria-hidden="true">
                      +{list.length - CARDS}
                    </span>
                  )}
                  {month && !!list.length && (
                    <span className="calendar-lights" aria-hidden="true">
                      {list.slice(0, 4).map((e) => (
                        <i key={e.id} className={`kind-${e.kind}`} />
                      ))}
                    </span>
                  )}
                  {view === "day" && !list.length && (
                    <p className="muted">Няма планирано за този ден.</p>
                  )}
                </section>
                {i === unfoldAfter && (
                  <div
                    className="calendar-unfold"
                    style={{ "--col": weekday(chosen) } as CSSProperties}
                  >
                    <div>
                      <div className="calendar-details" key={chosen}>
                        <h4>
                          {spoken(chosen, {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                          })}
                        </h4>
                        {byDay.get(chosen)?.map((e) => card(e, true)) ?? (
                          <p className="muted">Няма планирано за този ден.</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
        <p className="micro muted">
          {editable
            ? "Натиснете ден, за да видите всичко за него. С мишката преместете задача върху друг ден; на телефон сменете срока в самата задача."
            : "Натиснете ден, за да видите всичко за него."}
        </p>
      </div>
    </Panel>
  );
}
