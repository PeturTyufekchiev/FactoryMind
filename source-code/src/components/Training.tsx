import { useEffect, useState, type CSSProperties } from "react";
import {
  afterWorkspaceTransition,
  celebrate,
  prefersReducedMotion,
} from "../lib/motion";
import { DataGuide } from "./DataGuide";
import {
  GraduationCap,
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  Play,
  RotateCcw,
} from "lucide-react";
import { trainingLessons, type Lesson } from "../domain/training";
import { uiText } from "../i18n/translate";
import { roleLabels, type Role } from "../lib/auth";
import { Panel } from "./ui";
import { PageHeading } from "./HistoricalPages";
export function useTraining(
  role: Role | null,
  scope: string,
  onNavigate: (page: string, section?: string) => void,
  onDecision?: (choice: "started" | "completed") => void,
) {
  const lessons = trainingLessons(role);
  const key = `factorymind.training.v1.${scope}`;
  const [progress, setProgress] = useState<Progress>(() => read(key));
  const [active, setActive] = useState(false);
  useEffect(() => {
    setProgress(read(key));
    setActive(false);
  }, [key, role]);
  const state: Progress =
    progress.key === key ? progress : { key, index: 0, complete: false };
  // By name: another role has other lessons, and the place in the list means another one there.
  const place = lessons.findIndex((l) => l.id === state.lesson);
  const index = place < 0 ? Math.min(state.index, lessons.length - 1) : place;
  const done =
    state.done ??
    lessons.slice(0, state.complete ? undefined : index).map((l) => l.id);
  function store(next: number, complete = false, read = done) {
    const value = { key, index: next, complete, lesson: lessons[next].id, done: read };
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Without storage the training still runs, only for this visit. */
    }
    setProgress(value);
  }
  function open(i = index, complete = state.complete, read = done) {
    // Reading a lesson again does not take a finished training away.
    if (!complete) onDecision?.("started");
    store(i, complete, read);
    setActive(true);
    const { page, section, tab } = lessons[i];
    onNavigate(tab ? `${page}?tab=${tab}` : page, section);
  }
  function next() {
    const read = [...new Set([...done, lessons[index].id])];
    if (index === lessons.length - 1) {
      celebrate();
      store(0, true, read);
      onDecision?.("completed");
      setActive(false);
      onNavigate("training");
    } else open(index + 1, state.complete, read);
  }
  return {
    lessons,
    index,
    done,
    active,
    complete: state.complete,
    open,
    next,
    previous: () => open(Math.max(0, index - 1)),
    pause: () => setActive(false),
    restart: () => open(0, false, []),
  };
}
interface Progress {
  key: string;
  index: number;
  complete: boolean;
  /** The lesson at that place, and the ones already read. Missing in what older versions saved. */
  lesson?: string;
  done?: string[];
}
function read(key: string): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (saved && Number.isInteger(saved.index) && saved.index >= 0)
      return {
        key,
        index: saved.index,
        complete: saved.complete === true,
        lesson: saved.lesson,
        done: Array.isArray(saved.done) ? saved.done : undefined,
      };
  } catch {}
  return { key, index: 0, complete: false };
}
type TrainingState = ReturnType<typeof useTraining>;
export function TrainingPage({
  training,
  role,
  firstVisit = false,
  onSkip,
  onEnterShifts,
}: {
  training: TrainingState;
  role: Role | null;
  firstVisit?: boolean;
  onSkip?: () => void;
  /** Given while the factory has no shifts and this person may add them. */
  onEnterShifts?: () => void;
}) {
  const started =
    training.complete || training.index > 0 || training.done.length > 0;
  const chapters = [...new Set(training.lessons.map((l) => l.chapter))];
  return (
    <>
      {firstVisit && (
        <Panel title="Добре дошли във FactoryMind">
          <p>
            Нека ви преведем през първите стъпки според вашата роля. Можете да
            пропуснете сега и да се върнете от „Още“ → „Първи стъпки“.
          </p>
          <div className="button-group">
            {onEnterShifts && (
              <button className="button primary" onClick={onEnterShifts}>
                Въведи първата смяна <ArrowRight size={14} />
              </button>
            )}
            <button className="button subtle" onClick={onSkip}>
              Пропусни засега
            </button>
          </div>
        </Panel>
      )}
      <PageHeading
        eyebrow="ОБУЧЕНИЕ"
        title="От първи вход до първи извод"
        description="Кратко обучение с конкретни задачи. Водачът отваря нужната страница; вие пробвате действията със собствено темпо."
      />
      <section className="training-hero">
        <span className="training-symbol">
          <GraduationCap size={30} />
        </span>
        <div>
          <span className="badge">
            {role ? roleLabels[role] : "Публична референция"} ·{" "}
            {training.lessons.length} стъпки
          </span>
          <h2>
            {training.complete
              ? "Първото обучение е завършено."
              : "Вашият първи производствен експеримент."}
          </h2>
          <p>
            Изберете данни, открийте загуба и проверете една промяна в
            симулацията.
          </p>
          {started && (
            <div className="training-path">
              <div aria-hidden="true">
                {training.lessons.map((lesson, i) => (
                  <i
                    key={lesson.id}
                    className={
                      training.done.includes(lesson.id)
                        ? "done"
                        : i === training.index
                          ? "now"
                          : undefined
                    }
                    style={{ "--step": i } as CSSProperties}
                  />
                ))}
              </div>
              {!training.complete && (
                <strong>{`Стъпка ${training.index + 1} от ${training.lessons.length}`}</strong>
              )}
            </div>
          )}
        </div>
        <button
          className="button primary"
          onClick={training.complete ? training.restart : () => training.open()}
        >
          {training.complete ? <RotateCcw size={16} /> : <Play size={16} />}{" "}
          {training.complete
            ? "Повтори обучението"
            : training.index
              ? "Продължи обучението"
              : "Започни обучението"}
        </button>
      </section>
      <Panel className="training-course">
        {chapters.map((chapter) => (
          <section key={chapter}>
            <h2>{chapter}</h2>
            <ol>
              {training.lessons.map((lesson, i) => {
                if (lesson.chapter !== chapter) return null;
                const read = training.done.includes(lesson.id);
                return (
                  <li key={lesson.id} className={read ? "done" : undefined}>
                    <button
                      className="training-lesson"
                      aria-current={
                        started && !training.complete && i === training.index
                          ? "step"
                          : undefined
                      }
                      onClick={() => training.open(i)}
                    >
                      <span className="lesson-number">
                        {read ? (
                          <Check
                            size={16}
                            role="img"
                            aria-label={uiText("Прочетена стъпка")}
                          />
                        ) : (
                          i + 1
                        )}
                      </span>
                      <span>
                        <strong>{lesson.title}</strong>
                        <small>{lesson.goal}</small>
                      </span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </Panel>
      {(!role || role === "administrator") && <DataGuide folded />}
      <Panel title="Думите, които ще срещнете">
        <dl className="training-glossary">
          <div>
            <dt>Исторически данни</dt>
            <dd>
              Измервания от минал период. Синтетичните примери са обозначени
              отделно.
            </dd>
          </div>
          <div>
            <dt>Базов сценарий</dt>
            <dd>Отправна конфигурация, с която сравнявате промяната си.</dd>
          </div>
          <div>
            <dt>Капацитет и буфер</dt>
            <dd>
              Капацитетът е скоростта на машината; буферът е мястото за изделия
              между две станции.
            </dd>
          </div>
          <div>
            <dt>Ефективност (OEE)</dt>
            <dd>
              Показател, който съчетава наличност, производителност и качество.
            </dd>
          </div>
        </dl>
      </Panel>
    </>
  );
}
export function TrainingCoach({
  training,
  page,
}: {
  training: TrainingState;
  page: string;
}) {
  const lesson: Lesson = training.lessons[training.index];
  useEffect(() => {
    if (!training.active) return;
    let target: Element | null = null,
      choice = lesson.target.length;
    const locate = () => {
      if (!target?.isConnected) choice = lesson.target.length;
      // The later ones only stand in for the first, while its data is on the way.
      let found: Element | undefined;
      for (let i = 0; i < choice && !found; i++) {
        found = [...document.querySelectorAll(lesson.target[i])].find((el) => {
          const box = el.getBoundingClientRect();
          return box.width > 0 && box.right > 0;
        });
        if (found) choice = i;
      }
      if (!found) return;
      target?.classList.remove("training-target");
      target = found;
      target.classList.add("training-target");
      // Opening the page puts it back at its top: show the place only after that,
      // and high enough for the guide's card not to cover it.
      afterWorkspaceTransition(() =>
        requestAnimationFrame(() => {
          if (found === target && found.classList.contains("training-target"))
            found.scrollIntoView({
              behavior: prefersReducedMotion() ? "instant" : "smooth",
              block: "start",
            });
        }),
      );
    };
    locate();
    const observer = new MutationObserver(locate);
    observer.observe(document.getElementById("main-content") ?? document.body, {
      childList: true,
      subtree: true,
    });
    return () => {
      observer.disconnect();
      target?.classList.remove("training-target");
    };
  }, [training.active, lesson.id, page]);
  if (!training.active) return null;
  return (
    <aside className="training-coach" aria-label="Водач за обучение">
      <header>
        <span>
          <GraduationCap size={16} /> СТЪПКА {training.index + 1} /{" "}
          {training.lessons.length}
        </span>
        <button
          className="icon-button"
          aria-label="Продължи обучението по-късно"
          onClick={training.pause}
        >
          <X size={17} />
        </button>
      </header>
      <progress
        value={training.index + 1}
        max={training.lessons.length}
        aria-label="Напредък на обучението"
      />
      <div className="coach-content" aria-live="polite">
        <h2>{lesson.title}</h2>
        <p>{lesson.task}</p>
        <div className="coach-tip">{lesson.tip}</div>
      </div>
      {page !== lesson.page && (
        <button className="text-button" onClick={() => training.open()}>
          Отвори страницата за тази стъпка <ArrowRight size={14} />
        </button>
      )}
      <footer>
        <button
          className="button subtle"
          disabled={!training.index}
          onClick={training.previous}
        >
          <ArrowLeft size={14} /> Назад
        </button>
        <button className="button primary" onClick={training.next}>
          {training.index === training.lessons.length - 1
            ? "Завърши"
            : "Следваща стъпка"}
          <ArrowRight size={14} />
        </button>
      </footer>
    </aside>
  );
}
