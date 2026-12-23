import {
  advanceSimulation,
  createSimulation,
  runSimulation,
  type SimConfig,
  type SimState,
} from "../domain/simulation";
import {
  goodWithoutStop,
  LAST_STOP_SECOND,
  line,
  type Move,
  moves,
  REPAIR_MINUTES,
  stopMachine,
  TOTAL_SECONDS,
  undisturbed,
  waiting,
} from "./game";

const images = import.meta.glob<string>("./img/*.{webp,mp4}", {
  eager: true,
  query: "?url",
  import: "default",
});
const $ = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const stage = $("stage"),
  panel = $("panel"),
  strip = $("line"),
  film = $<HTMLVideoElement>("film");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const pieces = (n: number) => (n === 1 ? "1\u00a0бройка" : `${n}\u00a0бройки`);
const machines = (n: number) => (n === 1 ? "1\u00a0машина" : `${n}\u00a0машини`);

const moveText: Record<Move, { title: string; detail: string }> = {
  repair: { title: "По-бърз ремонт", detail: "1:30 вместо 3 минути" },
  speed: { title: "По-бърза машина", detail: "20% повече капацитет" },
  buffer: { title: "Повече място", detail: "двойни буфери по линията" },
};

let picked: number | null = null;
let config: SimConfig = line;
let state: SimState = createSimulation(line);
let stopAt = 0;
let firstGood = 0;
let timer = 0;
let tried = new Map<Move, number>();

/* The strip: one button per machine, one buffer between each pair. */
line.machines.forEach((m, i) => {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = m.name;
  button.onclick = () => pick(i);
  item.append(button);
  if (i < line.machines.length - 1) {
    const buffer = document.createElement("i");
    buffer.append(document.createElement("em"));
    item.append(buffer);
  }
  strip.append(item);
});
const stripButtons = [...strip.querySelectorAll("button")];
const stripBuffers = [...strip.querySelectorAll<HTMLElement>("em")];

function showPanel(...nodes: (Node | string)[]) {
  panel.replaceChildren(...nodes);
}
function text(tag: string, content: string, className = "") {
  const node = document.createElement(tag);
  node.textContent = content;
  node.className = className;
  return node;
}
function action(label: string, className: string, run: () => void) {
  const button = text("button", label, className) as HTMLButtonElement;
  button.type = "button";
  button.onclick = run;
  return button;
}

/** The film starts on the still picture's pose, so it can take over from it and hand back. */
function roll(on: boolean) {
  if (!on || calm.matches) {
    film.pause();
    return;
  }
  film.currentTime = 0;
  // A phone that saves power may refuse; the still picture is behind the film.
  film.play().catch(() => {});
}
film.onplaying = () => stage.classList.add("live");
stage.onclick = stop;

function draw() {
  const lost = Math.max(0, undisturbed[state.seconds] - state.good);
  if (lost > Number($("lost").textContent) && !calm.matches)
    $("lost").animate({ scale: [1.14, 1] }, 260);
  $("clock").textContent = `${clock(state.seconds)} от ${clock(TOTAL_SECONDS)}`;
  $("good").textContent = String(state.good);
  $("lost").textContent = String(lost);
  $("lost").parentElement!.classList.toggle("on", lost > 0);
  const own = picked === null ? null : state.machines[picked];
  const down = own?.state === "breakdown";
  if (down !== stage.classList.contains("down")) {
    stage.classList.toggle("down", down);
    roll(!down);
  }
  if (down)
    $("repair").style.scale =
      `${1 - own.repairRemaining / (config.scenarioBreakdown!.repairMinutes * 60)} 1`;
  $("status").textContent =
    down
      ? `Спряна, още ${clock(own.repairRemaining)}`
      : state.seconds === 0
        ? ""
        : state.seconds === TOTAL_SECONDS
          ? "Край"
          : "Работи";
  state.machines.forEach((m, i) => {
    stripButtons[i].dataset.state = state.seconds ? m.state : "";
    stripButtons[i].setAttribute("aria-pressed", String(i === picked));
  });
  stripBuffers.forEach((el, i) => {
    const full = state.buffers[i] / config.machines[i].buffer;
    el.style.transform = `scaleY(${full})`;
    el.dataset.full = String(full > 0.8);
  });
}

/** Plays the current config; `speed` is simulated seconds per tick (20 ticks a second). */
function play(speed: () => number, each: () => void, done: () => void) {
  clearInterval(timer);
  timer = window.setInterval(() => {
    state = advanceSimulation(config, state, speed());
    draw();
    each();
    if (state.seconds >= TOTAL_SECONDS) {
      clearInterval(timer);
      roll(false);
      done();
    }
  }, 50);
}

function pick(i: number) {
  picked = i;
  tried = new Map();
  stopAt = 0;
  const { id, name } = line.machines[i];
  $<HTMLImageElement>("normal").src = images[`./img/${id}.webp`];
  $<HTMLImageElement>("stopped").src = images[`./img/${id}-stop.webp`];
  stage.classList.remove("live");
  film.src = images[`./img/${id}-run.mp4`];
  roll(true);
  $("name").textContent = name;
  $("hint").textContent = `Натисни и спри „${name}“`;
  document.body.dataset.phase = "run";
  config = line;
  state = createSimulation(line);
  draw();
  scrollTo(0, 0);
  const message = text("p", "Линията работи. Спри машината, когато решиш.");
  showPanel(
    message,
    action(`Спри „${name}“`, "stop", stop),
  );
  play(
    () => 1,
    () => {
      if (state.seconds < LAST_STOP_SECOND) return;
      clearInterval(timer);
      message.textContent = "Линията чака теб. Натисни машината или бутона.";
    },
    finish,
  );
}

function stop() {
  if (picked === null || stopAt) return;
  stopAt = state.seconds + 1;
  config = stopMachine(line.machines[picked].id, stopAt);
  document.body.dataset.phase = "down";
  navigator.vibrate?.(120);
  const message = text("p", "");
  // Changes many times a second; the result below is what gets announced.
  message.setAttribute("aria-live", "off");
  showPanel(message);
  const end = stopAt + REPAIR_MINUTES * 60;
  play(
    () => (state.seconds < end ? 2 : 4),
    () => {
      const { blocked, starved } = waiting(state);
      const parts = [
        blocked && `${machines(blocked)} без място за изделията`,
        starved && `${machines(starved)} без материал`,
      ].filter(Boolean);
      message.textContent =
        state.seconds < end
          ? parts.length
            ? `Чакат: ${parts.join(", ")}.`
            : "Другите машини още работят със запаса между тях."
          : "Ремонтът свърши. Линията опитва да навакса.";
    },
    finish,
  );
}

function finish() {
  firstGood = state.good;
  document.body.dataset.phase = "result";
  showPanel(
    text("h1", `Изгубени: ${pieces(goodWithoutStop - firstGood)}`),
    text(
      "p",
      `${REPAIR_MINUTES} минути авария свалиха линията от ${goodWithoutStop} на ${firstGood} годни бройки. Кой ход ще спаси най-много?`,
    ),
    moveButtons(),
  );
}

function moveButtons() {
  const list = document.createElement("div");
  list.className = "moves";
  for (const move of moves) {
    if (tried.has(move)) continue;
    const button = action("", "move", () => tryMove(move));
    button.append(
      text("b", moveText[move].title),
      text("span", moveText[move].detail),
    );
    list.append(button);
  }
  return list;
}

function tryMove(move: Move) {
  const id = line.machines[picked!].id;
  config = stopMachine(id, stopAt, move);
  state = createSimulation(config);
  roll(true);
  document.body.dataset.phase = "replay";
  showPanel(
    text("p", `Същата авария в същия момент. ${moveText[move].title}…`),
  );
  play(
    () => 8,
    () => {},
    () => {
      tried.set(move, runSimulation(config).good);
      showMove(move);
    },
  );
}

function showMove(move: Move) {
  const { name } = line.machines[picked!];
  const saved = tried.get(move)! - firstGood;
  const why: Record<Move, string> = {
    repair:
      "Всяка минута по-кратък ремонт се връща направо като готова продукция.",
    speed: saved
      ? `След ремонта „${name}“ наваксва част от натрупаното, но темпото на другите машини я ограничава.`
      : `„${name}“ не е тясното място. По-бърза машина там не променя нищо.`,
    buffer: saved
      ? "Допълнителното място поема част от спирането."
      : "Има повече място между машините, но скоростта им е същата. За 10 минути линията не наваксва нищо.",
  };
  document.body.dataset.phase = "result";
  const table = document.createElement("dl");
  const row = (label: string, good: number, kind = "") => {
    const bar = text("dd", String(good), kind);
    bar.style.setProperty("--part", String(good / goodWithoutStop));
    table.append(text("dt", label), bar);
  };
  row("Без авария", goodWithoutStop);
  row("С твоята авария", firstGood, "bad");
  for (const [m, good] of tried) row(moveText[m].title, good, "try");

  const all = tried.size === moves.length;
  const link = text("a", "Отвори FactoryMind", "cta") as HTMLAnchorElement;
  link.href = "/";
  showPanel(
    text(
      "h1",
      saved ? `Спасени: ${pieces(saved)}` : "Нито една спасена бройка",
    ),
    text("p", why[move]),
    table,
    ...(all ? [] : [text("h2", "Пробвай друг ход"), moveButtons()]),
    text(
      "p",
      "В публични данни от тухларна подреждането носи 39,6% от непланирания престой. FactoryMind намира такива места и проверява промяната, преди да платиш за нея.",
      "real",
    ),
    link,
    action("Спри друга машина", "again", choose),
  );
}

function choose() {
  clearInterval(timer);
  roll(false);
  picked = null;
  stopAt = 0;
  config = line;
  state = createSimulation(line);
  document.body.dataset.phase = "choose";
  draw();
  const list = document.createElement("div");
  list.className = "choices";
  line.machines.forEach((m, i) => {
    const button = action("", "choice", () => pick(i));
    const image = document.createElement("img");
    image.src = images[`./img/${m.id}.webp`];
    image.alt = "";
    button.append(image, text("span", m.name));
    list.append(button);
  });
  showPanel(
    text("h1", "Коя машина ще спреш?"),
    text("p", "Натисни една. Когато тя спре, спират и останалите."),
    list,
  );
  scrollTo(0, 0);
}

choose();
