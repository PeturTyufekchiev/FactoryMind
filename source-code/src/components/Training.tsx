import { useEffect, useState } from "react";
import { celebrate } from "../lib/motion";
import { DataGuide } from "./DataGuide";
import {
  GraduationCap,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  X,
  Play,
  RotateCcw,
} from "lucide-react";
import { trainingLessons, type Lesson } from "../domain/training";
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
  const [progress, setProgress] = useState<{
    key: string;
    index: number;
    complete: boolean;
  }>(() => read(key));
  const [active, setActive] = useState(false);
  useEffect(() => {
    setProgress(read(key));
    setActive(false);
  }, [key, role]);
  const state =
    progress.key === key ? progress : { key, index: 0, complete: false };
  const index = Math.min(state.index, lessons.length - 1);
  function store(next: number, complete = false) {
    const value = { key, index: next, complete };
    localStorage.setItem(key, JSON.stringify(value));
    setProgress(value);
  }
  function open(i = index) {
    onDecision?.("started");
    store(i);
    setActive(true);
    onNavigate(lessons[i].page, lessons[i].section);
  }
  function next() {
    if (index === lessons.length - 1) {
      celebrate();
      store(0, true);
      onDecision?.("completed");
      setActive(false);
      onNavigate("training");
    } else open(index + 1);
  }
  return {
    lessons,
    index,
    active,
    complete: state.complete,
    open,
    next,
    previous: () => open(Math.max(0, index - 1)),
    pause: () => setActive(false),
    restart: () => open(0),
  };
}
function read(key: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (saved && Number.isInteger(saved.index) && saved.index >= 0)
      return { key, index: saved.index, complete: saved.complete === true };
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
      <div className="training-lessons">
        {training.lessons.map((lesson, i) => (
          <button
            className="training-lesson"
            key={lesson.id}
            onClick={() => training.open(i)}
          >
            <span className="lesson-number">
              {training.complete || i < training.index ? (
                <CheckCircle2 size={20} />
              ) : (
                String(i + 1).padStart(2, "0")
              )}
            </span>
            <div>
              <h3>{lesson.title}</h3>
              <p>{lesson.goal}</p>
            </div>
            <ArrowRight size={17} />
          </button>
        ))}
      </div>
      <DataGuide />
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
    let target: Element | null = null;
    const locate = () => {
      if (target) return;
      target = document.querySelector(lesson.target);
      if (target) {
        target.classList.add("training-target");
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
          target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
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
