import { JobAttachments } from "./JobAttachments";
import { useState } from "react";
import { Panel, Note, number } from "../ui";
import {
  statuses,
  priorities,
  jobTypes,
  jobConflict,
  stockState,
  waitingService,
  type WorkOrder,
  type Incident,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import type { Mutate } from "./AssetPassport";
import {
  ActionForm,
  Input,
  Select,
  options,
  localDate,
  dateInput,
} from "./shared";
export function WorkOrders({
  data,
  workspace,
  editable,
  admin,
  userId,
  mutate,
  seed,
  initialJob = "",
  onNew,
  onCreated,
}: {
  onNew?: () => void;
  onCreated?: () => void;
  initialJob?: string;
  data: MaintenanceData;
  workspace: string;
  editable: boolean;
  admin: boolean;
  userId?: string;
  mutate: Mutate;
  seed?: Incident;
}) {
  const [view, setView] = useState("table"),
    [filter, setFilter] = useState(""),
    [selected, setSelected] = useState(initialJob),
    [editing, setEditing] = useState<WorkOrder | undefined>(() =>
      data.jobs.find((j) => j.id === initialJob),
    );
  const selectedJob = data.jobs.find((j) => j.id === selected);
  const jobs = data.jobs.filter((j) =>
    (j.title + " " + j.number + " " + statuses[j.status])
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  const overdue = waitingService(data).overdue;
  const late = (j: WorkOrder) =>
    overdue.includes(j) && <span className="badge amber">Просрочена</span>;
  return (
    <>
      <Panel title="Сервизни задачи">
        <div className="am-toolbar">
          <input
            aria-label="Търси сервизна задача"
            placeholder="Търси номер, заглавие или статус"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <div className="segmented">
            <button
              className={view === "table" ? "active" : ""}
              onClick={() => setView("table")}
            >
              Таблица
            </button>
            <button
              className={view === "kanban" ? "active" : ""}
              onClick={() => setView("kanban")}
            >
              Kanban
            </button>
          </div>
          {editable && (
            <button
              className="button subtle"
              onClick={() => {
                setEditing(undefined);
                setSelected("");
                onNew?.();
              }}
            >
              Нова задача
            </button>
          )}
        </div>
        {view === "table" ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Номер и задача</th>
                  <th>Машина</th>
                  <th>Статус</th>
                  <th>Срок</th>
                  <th>Приоритет</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => {
                          setSelected(j.id);
                          setEditing(j);
                        }}
                      >
                        #{j.number} · {j.title}
                      </button>{" "}
                      {late(j)}
                    </td>
                    <td>
                      {data.assets.find((a) => a.id === j.asset_id)?.name}
                    </td>
                    <td>{statuses[j.status]}</td>
                    <td>{localDate(j.due_at)}</td>
                    <td>
                      <span className={`badge priority-${j.priority}`}>
                        {priorities[j.priority]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="am-kanban">
            {Object.entries(statuses).map(([status, label]) => (
              <section key={status}>
                <h3>{label}</h3>
                {jobs
                  .filter((j) => j.status === status)
                  .map((j) => (
                    <button
                      className="am-kanban-card"
                      key={j.id}
                      onClick={() => {
                        setSelected(j.id);
                        setEditing(j);
                      }}
                    >
                      <b>
                        #{j.number} {j.title}
                      </b>
                      <small>{localDate(j.due_at)}</small>
                      <span className={`badge priority-${j.priority}`}>
                        {priorities[j.priority]}
                      </span>{" "}
                      {late(j)}
                    </button>
                  ))}
              </section>
            ))}
          </div>
        )}
        {!jobs.length && (
          <p className="muted">Няма въведени сервизни задачи.</p>
        )}
      </Panel>
      {editable &&
        (!selectedJob ||
          !["completed", "cancelled"].includes(selectedJob.status)) && (
          <JobForm
            key={`${editing?.id ?? "new"}-${seed?.id ?? ""}`}
            data={data}
            workspace={workspace}
            userId={userId}
            job={editing}
            mutate={mutate}
            seed={seed}
            onCreated={onCreated}
          />
        )}
      {selectedJob && (
        <Panel title={`Задача #${selectedJob.number} · ${selectedJob.title}`}>
          <p>{selectedJob.description}</p>
          <p className="muted">
            Бележки: {selectedJob.notes || "няма"} · Отговорник:{" "}
            {data.members.find((m) => m.user_id === selectedJob.assignee_id)
              ?.display_name ??
              selectedJob.assignee_id ??
              "не е назначен"}
          </p>
          <JobAttachments
            key={selectedJob.id}
            job={selectedJob.id}
            editable={editable}
            mutate={mutate}
          />
          {selectedJob.status === "completed" ? (
            <>
              <p>Причина: {selectedJob.final_cause}</p>
              <p>Решение: {selectedJob.solution}</p>
              <small>
                Труд: {number(selectedJob.labor_hours)} ч. · ремонт:{" "}
                {number(selectedJob.duration_hours)} ч.
              </small>
              {editable && (
                <KnowledgeProposal
                  key={selectedJob.id}
                  job={selectedJob}
                  mutate={mutate}
                />
              )}
            </>
          ) : (
            editable &&
            selectedJob.status !== "cancelled" && (
              <RepairCompletion
                key={selectedJob.id}
                data={data}
                job={selectedJob}
                mutate={mutate}
                admin={admin}
              />
            )
          )}
        </Panel>
      )}
    </>
  );
}
export function JobForm({
  data,
  workspace,
  userId,
  job,
  seed,
  mutate,
  onCreated,
}: {
  data: MaintenanceData;
  workspace: string;
  userId?: string;
  job?: Partial<WorkOrder>;
  seed?: Incident;
  mutate: Mutate;
  onCreated?: () => void;
}) {
  const [chosen, setAsset] = useState(job?.asset_id ?? seed?.asset_id ?? ""),
    [incident, setIncident] = useState(
      (job ? job.incident_id : seed?.id) ?? null,
    ),
    [title, setTitle] = useState(
      job?.title ??
        (seed ? `Проверка ${seed.code || seed.description.slice(0, 60)}` : ""),
    ),
    [description, setDescription] = useState(
      job?.description ?? seed?.description ?? "",
    ),
    [type, setType] = useState(job?.type ?? "repair"),
    [priority, setPriority] = useState(
      job?.priority ?? seed?.severity ?? "medium",
    ),
    [status, setStatus] = useState(job?.status ?? "new"),
    [assignee, setAssignee] = useState(job?.assignee_id ?? ""),
    [start, setStart] = useState(dateInput(job?.start_at)),
    [due, setDue] = useState(dateInput(job?.due_at)),
    [notes, setNotes] = useState(job?.notes ?? ""),
    [repeat, setRepeat] = useState(job?.recurrence_days?.toString() ?? "");
  // The form may open before the machines have loaded.
  const asset =
    chosen ||
    ((data.assets.find((a) => a.active) ?? data.assets[0])?.id ?? "");
  /** Empty, not refilled from the incident or notice: pressing save again must not repeat the task. */
  function clear() {
    setAsset("");
    setIncident(null);
    setTitle("");
    setDescription("");
    setType("repair");
    setPriority("medium");
    setStatus("new");
    setAssignee("");
    setStart("");
    setDue("");
    setNotes("");
    setRepeat("");
  }
  const conflict = jobConflict(
    {
      id: job?.id ?? "",
      asset_id: asset,
      assignee_id: assignee || null,
      start_at: start ? new Date(start).toISOString() : null,
      due_at: due ? new Date(due).toISOString() : null,
    },
    data.jobs,
  );
  const members = [
    ...data.members.map((m) => ({ id: m.user_id, name: m.display_name })),
    ...(userId && !data.members.some((m) => m.user_id === userId)
      ? [{ id: userId, name: "Моят профил" }]
      : []),
  ];
  // The server keeps the machine and the kind of a saved task, so they are not offered for change.
  return (
    <Panel title={job?.id ? "Редактиране на задача" : "Нова сервизна задача"}>
      <ActionForm
        label="Запази сервизната задача"
        onSubmit={async () => {
          await mutate("save_work_order", {
            p_workspace: workspace,
            p_id: job?.id || null,
            p_data: {
              asset_id: asset,
              title,
              description,
              type,
              priority,
              status,
              assignee_id: assignee || null,
              start_at: start ? new Date(start).toISOString() : null,
              due_at: due ? new Date(due).toISOString() : null,
              notes,
              recurrence_days: repeat ? Number(repeat) : null,
              incident_id: incident,
            },
          });
          if (job?.id) return;
          clear();
          onCreated?.();
        }}
      >
        <div className="am-fields">
          <Select
            label="Машина за сервиз"
            value={asset}
            onChange={setAsset}
            options={data.assets
              .filter((a) => !job?.id || a.id === job.asset_id)
              .map((a) => ({ id: a.id, name: a.name }))}
          />
          <Input
            label="Заглавие на задачата"
            required
            value={title}
            onChange={setTitle}
            maxLength={200}
          />
          <Select
            label="Вид дейност"
            value={type}
            onChange={setType}
            options={options(jobTypes).filter(
              (t) => !job?.id || t.id === job.type,
            )}
          />
          <Input
            label="Описание на задачата"
            value={description}
            onChange={setDescription}
          />
          <Select
            label="Приоритет на задачата"
            value={priority}
            onChange={setPriority}
            options={options(priorities)}
          />
          <Select
            label="Статус на задачата"
            value={status}
            onChange={setStatus}
            options={options(
              Object.fromEntries(
                Object.entries(statuses).filter(([id]) => id !== "completed"),
              ),
            )}
          />
          <Select
            label="Отговорник"
            value={assignee}
            onChange={setAssignee}
            options={members}
            empty="Не е назначен"
          />
          <Input
            label="Начало на дейността"
            type="datetime-local"
            value={start}
            onChange={setStart}
          />
          <Input
            label="Краен срок"
            type="datetime-local"
            value={due}
            onChange={setDue}
          />
          <Input
            label="Повторение през дни"
            type="number"
            value={repeat}
            onChange={setRepeat}
          />
          <Input label="Бележки от техника" value={notes} onChange={setNotes} />
        </div>
        {conflict.length > 0 && (
          <Note tone="warning">
            Планиран конфликт с {conflict.map((j) => `#${j.number}`).join(", ")}
            . Проверете машината и отговорника; запазването не е блокирано, за
            да може оторизираният екип да реши.
          </Note>
        )}
      </ActionForm>
    </Panel>
  );
}
function RepairCompletion({
  data,
  job,
  mutate,
  admin,
}: {
  data: MaintenanceData;
  job: WorkOrder;
  mutate: Mutate;
  admin: boolean;
}) {
  const [hours, setHours] = useState(""),
    [duration, setDuration] = useState(""),
    [cause, setCause] = useState(""),
    [solution, setSolution] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [part, setPart] = useState(""),
    [qty, setQty] = useState(""),
    [used, setUsed] = useState<Record<string, string>>({}),
    [reservationError, setReservationError] = useState("");
  const compatible = data.parts.filter(
    (p) =>
      !p.compatible_assets.length || p.compatible_assets.includes(job.asset_id),
  );
  return (
    <>
      <h3>Резервирани и използвани части</h3>
      {data.reservations
        .filter((r) => r.job_id === job.id)
        .map((r) => (
          <p key={r.part_id}>
            {data.parts.find((p) => p.id === r.part_id)?.name} · резервирани{" "}
            {r.quantity}
          </p>
        ))}
      <div className="am-toolbar">
        <Select
          label="Част за ремонта"
          value={part}
          onChange={setPart}
          options={compatible.map((p) => ({
            id: p.id,
            name: `${p.name} · свободни ${stockState(p, data.reservations).available}`,
          }))}
          empty="Изберете част"
        />
        <Input
          label="Количество за резервиране"
          type="number"
          value={qty}
          onChange={setQty}
        />
        <button
          className="button subtle"
          disabled={!part || qty === ""}
          onClick={async () => {
            try {
              await mutate("reserve_job_part", {
                p_job: job.id,
                p_part: part,
                p_quantity: Number(qty),
              });
              setUsed({ ...used, [part]: qty });
              setReservationError("");
            } catch (e) {
              setReservationError((e as Error).message);
            }
          }}
        >
          Резервирай / освободи
        </button>
      </div>
      {reservationError && <Note tone="error">{reservationError}</Note>}
      <ActionForm
        label="Приключи ремонта и изпиши частите"
        celebrateOnSuccess
        disabled={!confirmed}
        onSubmit={async () => {
          if (!confirmed) throw Error("Потвърдете техническата проверка.");
          await mutate("complete_work_order", {
            p_job: job.id,
            p_used: Object.fromEntries(
              Object.entries(used).map(([id, count]) => [id, Number(count)]),
            ),
            p_hours: Number(hours),
            p_duration: Number(duration),
            p_cause: cause,
            p_solution: solution,
          });
        }}
      >
        <div className="am-fields">
          {compatible.map((p) => (
            <Input
              key={p.id}
              label={`Реално използвани ${p.name}`}
              type="number"
              value={used[p.id] ?? ""}
              onChange={(v) => setUsed({ ...used, [p.id]: v })}
            />
          ))}
          <Input
            label="Отработени часове труд"
            required
            type="number"
            value={hours}
            onChange={setHours}
          />
          <Input
            label="Продължителност на ремонта часове"
            required
            type="number"
            value={duration}
            onChange={setDuration}
          />
          <Input
            label="Окончателна причина"
            required
            value={cause}
            onChange={setCause}
          />
          <Input
            label="Приложено решение"
            required
            value={solution}
            onChange={setSolution}
          />
        </div>
        <label className="am-consent">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />{" "}
          Потвърждавам, че отговорен квалифициран техник е проверил ремонта и
          реално използваните части.
        </label>
        <Note>
          Записът, складовото изписване, разходите и сервизната история се
          приключват в една транзакция. Незапълнените количества не се изписват.{" "}
          {admin
            ? "Часовата ставка се задава във финансовите параметри."
            : "Финансовите стойности са видими само за Admin."}
        </Note>
      </ActionForm>
    </>
  );
}
function KnowledgeProposal({
  job,
  mutate,
}: {
  job: WorkOrder;
  mutate: Mutate;
}) {
  const [code, setCode] = useState(""),
    [category, setCategory] = useState(""),
    [confirmed, setConfirmed] = useState(false);
  return (
    <details>
      <summary>Добави решението в базата знания</summary>
      <ActionForm
        onSubmit={async () => {
          await mutate("publish_repair_knowledge", {
            p_job: job.id,
            p_code: code,
            p_category: category,
            p_confirmed: confirmed,
          });
        }}
      >
        <Input label="Код за базата знания" value={code} onChange={setCode} />
        <Input
          label="Категория на повредата"
          value={category}
          onChange={setCategory}
        />
        <label className="am-consent">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />{" "}
          Решението е проверено от отговорен техник.
        </label>
      </ActionForm>
    </details>
  );
}
