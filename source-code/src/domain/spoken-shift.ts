/**
 * "Произведени четири хиляди и петстотин, брак 20, престой половин час, повреда"
 * → the numbers of the shift form. Only fills the form; the person checks and saves.
 */
export interface SpokenShift {
  total?: number;
  scrap?: number;
  stop?: number;
  /** A code of stopReasons. */
  reason?: string;
}

const words = new Map<string, number>();
const teach = (list: string, value: (i: number) => number) =>
  list.split(" ").forEach((names, i) => names.split("/").forEach((n) => words.set(n, value(i))));
teach("нула един/една/едно два/две три четири пет шест седем осем девет десет", (i) => i);
["един", "два", "три", "четири", "пет", "шест", "седем", "осем", "девет"].forEach((stem, i) => {
  words.set(`${stem}${i ? "н" : ""}адесет`, 11 + i);
  words.set(`${stem}${i ? "н" : ""}айсет`, 11 + i);
  if (i) words.set(`${stem}десет`, (i + 1) * 10);
  if (i > 2) words.set(`${stem}стотин`, (i + 1) * 100);
});
teach("двайсет трийсет четирийсет", (i) => 20 + i * 10);
teach("шейсет сто двеста триста", (i) => [60, 100, 200, 300][i]);

interface Heard {
  value: number;
  /** Position among the words. */
  at: number;
}

/** "Престой час и двайсет минути": an hour without a number before it is one. */
const lone = /^(прест|стоя|спря|спир|около|почти|цял|от$)/;
function numbers(tokens: string[]): Heard[] {
  const found: Heard[] = [];
  let open: Heard | null = null,
    group = 0, // what is said after the last "хиляди"
    joins = false, // the next digits continue this number
    half = 0; // what "и половина" adds: 500 after "хиляда", 30 after "час"
  const close = () => {
    if (open) found.push(open);
    open = null;
    group = 0;
    joins = false;
    half = 0;
  };
  tokens.forEach((token, at) => {
    if (token === "и") return;
    const thousand = /^хиляд[аи]$/.test(token),
      hour = /^часа?$/.test(token),
      digits = /^\d+$/.test(token),
      value = digits ? Number(token) : words.get(token);
    if (thousand) {
      open ??= { value: 1, at };
      open.value *= 1000;
      group = 0;
      joins = true;
      half = 500;
    } else if (hour && (open || lone.test(tokens[at - 1] ?? ""))) {
      open ??= { value: 1, at };
      open.value *= 60;
      group = 0;
      joins = true;
      half = 30;
    } else if (token === "половина" && open && joins) {
      open.value += half;
      close();
    } else if (value === undefined) {
      close();
    } else {
      // "двеста двайсет" is one number; "двайсет трийсет" and digits after digits are two.
      const fits =
        open && (joins || (!digits && group > 0 && group % 10 ** String(value).length === 0));
      if (!fits) close();
      open ??= { value: 0, at };
      open.value += value;
      group = digits ? 0 : (joins ? 0 : group) + value;
      joins = false;
    }
  });
  close();
  return found;
}

const names: [keyof Omit<SpokenShift, "reason">, RegExp][] = [
  ["total", /^(произвед|изкар|направ|общо)/],
  ["scrap", /^(брак|бракув|дефект)/],
  ["stop", /^(прест|стоя|спря|спир)/],
];
const reasons: [string, RegExp][] = [
  ["FAILURE", /повред|авари|счуп/],
  ["MATERIAL", /материал/],
  ["CHANGEOVER", /настройк|пренастр/],
  ["CLEANING", /почист/],
  ["QUALITY", /качеств/],
];

export function parseSpokenShift(speech: string): SpokenShift {
  const text = speech
    .toLowerCase()
    .replace(/(\d)[\s.,\u00a0](?=\d{3}(?!\d))/g, "$1") // 4 500, 4.500
    .replace(/половин час/g, "30");
  const tokens = text.match(/\d+|\p{L}+/gu) ?? [];
  const heard = numbers(tokens);
  const said = tokens.flatMap((token, at) => {
    const name = names.find(([, stem]) => stem.test(token))?.[0];
    return name ? [{ name, at, none: /^(без|няма|никакъв)$/.test(tokens[at - 1] ?? "") }] : [];
  });
  const result: SpokenShift = {},
    used = new Set<Heard>();
  // "брак 20" or "20 брак": the last name tells which way this person speaks.
  const lastName = said.filter((s) => !s.none).at(-1)?.at ?? -1;
  const after = heard.some((n) => n.at > lastName);
  said.forEach((s, i) => {
    if (result[s.name] !== undefined) return;
    if (s.none) {
      result[s.name] = 0;
      return;
    }
    const from = said[i - 1]?.at ?? -1,
      to = said[i + 1]?.at ?? Infinity;
    const number = after
      ? heard.find((n) => n.at > s.at && n.at < to)
      : heard.filter((n) => n.at < s.at && n.at > from).at(-1);
    if (!number || used.has(number)) return;
    used.add(number);
    result[s.name] = number.value;
  });
  // "Брак 12 от 4500 произведени" says one name before its number and one after.
  said.forEach((s, i) => {
    if (result[s.name] !== undefined) return;
    const from = said[i - 1]?.at ?? -1,
      to = said[i + 1]?.at ?? Infinity;
    const number = heard.find((n) => !used.has(n) && n.at > from && n.at < to);
    if (!number) return;
    used.add(number);
    result[s.name] = number.value;
  });
  const rest = heard.filter((n) => !used.has(n));
  if (!said.length) [result.total, result.scrap, result.stop] = rest.map((n) => n.value);
  else result.total ??= rest[0]?.value;
  result.reason = reasons.find(([, stem]) => stem.test(text))?.[0];
  return result;
}
