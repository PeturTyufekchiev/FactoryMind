import { describe, expect, it } from "vitest";
import { parseDowntime, parseOee } from "./data";
import {
  appendRows,
  mergeRows,
  savedShifts,
  newPeriods,
  periodFiles,
  parsePastedShifts,
  lastTypedShift,
  nextEntry,
  missingShifts,
  openingShift,
  withoutRow,
  today,
  shiftsAlreadyOn,
  emptyShift,
  emptyStop,
  evaluateShift,
  evaluateStop,
  shiftsCsv,
  stopsCsv,
  type ManualShift,
} from "./manual-entry";

const sample: ManualShift = {
  ...emptyShift(),
  date: "2026-12-10",
  plannedMinutes: 480,
  speed: 400,
  total: 172800,
  good: null,
};

describe("manual entry", () => {
  it("takes today's shift and stop, but not tomorrow's", () => {
    const day = (n: number) => today(new Date(Date.now() + n * 86_400_000));
    expect(evaluateShift({ ...sample, date: day(0) }).errors.date).toBeUndefined();
    expect(evaluateShift({ ...sample, date: day(1) }).errors.date).toBe("Тази дата още не е дошла.");
    expect(evaluateStop({ ...emptyStop("Тухла"), date: day(0) }).errors.date).toBeUndefined();
    expect(evaluateStop({ ...emptyStop("Тухла"), date: day(1) }).errors.date).toBe("Тази дата още не е дошла.");
  });
  it("turns a typed shift into a file the importer accepts", () => {
    const parsed = parseOee(shiftsCsv([sample]));
    expect(parsed.data).toHaveLength(1);
    const s = parsed.data[0];
    expect(s.date).toBe("2026-12-10");
    expect(s.idealQuantity).toBe(192000);
    expect(s.performance).toBeCloseTo(0.9, 5);
    expect(s.availability).toBe(1);
    expect(parsed.report.issues.filter((i) => i.severity === "error")).toEqual([]);
  });

  it("counts stops against availability, not performance", () => {
    const v = evaluateShift({ ...sample, unplannedStopMinutes: 45 }).values!;
    expect(v.availability).toBeCloseTo(435 / 480, 6);
    expect(v.idealQuantity).toBe(400 * 435);
  });

  it("rejects impossible values with a message on the field", () => {
    const r = evaluateShift({ ...sample, good: 200000, unplannedStopMinutes: 500 });
    expect(r.values).toBeUndefined();
    expect(r.errors.good).toMatch(/Годните/);
    expect(r.errors.unplannedStopMinutes).toBeTruthy();
  });

  it("warns when output is above what the speed allows", () => {
    expect(evaluateShift({ ...sample, total: 250000 }).warnings.total).toBeTruthy();
  });

  it("turns a stop past midnight into a file the importer accepts", () => {
    const stop = {
      ...emptyStop("Буркан"),
      machine: "Автомат 1",
      date: "2026-12-10",
      startTime: "23:50",
      endTime: "00:05",
      cause: "Смяна на калъп, ред 2",
    };
    expect(evaluateStop(stop).minutes).toBe(15);
    const parsed = parseDowntime(stopsCsv([stop]));
    expect(parsed.data[0].minutes).toBe(15);
    expect(parsed.data[0].end).toBe("2026-12-11T00:05");
    expect(parsed.data[0].cause).toBe("Смяна на калъп, ред 2");
  });
});

describe("adding typed shifts to a factory's data", () => {
  const existing =
    "Note,shiftDate,OEE,Availability,Performance,Quality,Sumof goodProductionTimeSec,Sum of slowProductionTimeSec,Sumof plannedTime,Sumof idealProductionQuantity,Sum of plannedStopsTimeSec,Sum of unplannedStopsTimeSec,Sum of goodQty,Sum of totalQty\r\n" +
    "first,12/9/2026,0.9,1,0.9,1,28800,0,28800,192000,0,0,172800,172800\r\n";

  it("keeps the old rows and column order", () => {
    const merged = appendRows(existing, "oee", shiftsCsv([sample]));
    expect(merged.split("\r\n")[1]).toBe(
      "first,12/9/2026,0.9,1,0.9,1,28800,0,28800,192000,0,0,172800,172800,",
    );
    const rows = parseOee(merged).data;
    expect(rows.map((r) => r.date)).toEqual(["2026-12-09", "2026-12-10"]);
    expect(rows[1].totalQuantity).toBe(172800);
  });

  it("accepts another shift on the same date but not the same shift twice", () => {
    const other = { ...sample, date: "2026-12-09", total: 170000 };
    expect(parseOee(appendRows(existing, "oee", shiftsCsv([other]))).data).toHaveLength(2);
    const twin = { ...sample, date: "2026-12-09", total: 172800, good: 172800 };
    const twin2 = { ...twin, total: 175000, good: 175000 };
    const once = mergeRows(existing, "oee", shiftsCsv([twin2]));
    const again = mergeRows(once.text, "oee", shiftsCsv([twin2]));
    expect([once.added, again.added, again.skipped]).toEqual([1, 0, 1]);
    expect(again.text).toBe(once.text);
    expect(shiftsAlreadyOn(existing, ["2026-12-09"]).get("2026-12-09")).toBe(1);
  });

  it("keeps shift B when it made exactly as much as shift A", () => {
    const a = { ...sample, shift: "A" as const },
      b = { ...sample, shift: "B" as const },
      nextDay = { date: "2026-12-11" };
    const saved = shiftsCsv([a]);
    const names = (text: string) => savedShifts(text).map((s) => s.name).sort();
    const later = mergeRows(saved, "oee", shiftsCsv([b]));
    expect([later.added, later.skipped]).toEqual([1, 0]);
    expect(names(later.text)).toEqual(["Смяна A", "Смяна B"]);
    const together = mergeRows(saved, "oee", shiftsCsv([{ ...a, ...nextDay }, { ...b, ...nextDay }]));
    expect([together.added, together.skipped]).toEqual([2, 0]);
    // The same shift, once from an operator's phone and once from the administrator.
    const fromPhone = saved.replace("Смяна A", "Смяна A · Иван");
    expect(mergeRows(fromPhone, "oee", saved)).toMatchObject({ added: 0, skipped: 1 });
    // An uploaded file does not say which shift it was: equal numbers are the same one.
    const unnamed = saved.replace(",ShiftName", "").replace(",Смяна A", "");
    expect(mergeRows(unnamed, "oee", saved)).toMatchObject({ added: 0, skipped: 1 });
  });
});

describe("shift names and pasted rows", () => {
  it("needs A, B or C when a date has several shifts", () => {
    const a = { ...sample, shift: "A" as const };
    expect(() => shiftsCsv([a, { ...sample, shift: "" as const }])).toThrow(/A, B или C/);
    expect(() => shiftsCsv([a, { ...a, id: "x", total: 1 }])).toThrow(/вече е въведена/);
    expect(parseOee(shiftsCsv([a, { ...sample, shift: "B" as const }])).data).toHaveLength(2);
  });

  it("moves A to B on the same day and C to the next day", () => {
    const b = emptyShift({ ...sample, shift: "A" });
    expect([b.date, b.shift]).toEqual(["2026-12-10", "B"]);
    const next = emptyShift({ ...sample, shift: "C" });
    expect([next.date, next.shift]).toEqual(["2026-12-11", "A"]);
  });

  it("reads rows pasted from a Bulgarian Excel sheet", () => {
    const { shifts, errors } = parsePastedShifts(
      "Дата\tСмяна\tПланирано\tСкорост\tПроизведени\tГодни\tПрестой\n" +
        "10.12.2026\tB\t480\t400\t172 800\t\t45\n" +
        "11.12.2026\tА\t480\t400,5\t180000\t179000\t\n" +
        "вчера\t\t480\n",
    );
    expect(shifts).toHaveLength(2);
    expect(shifts[0]).toMatchObject({ date: "2026-12-10", shift: "B", total: 172800, good: null, unplannedStopMinutes: 45 });
    expect(shifts[1]).toMatchObject({ shift: "A", speed: 400.5, good: 179000 });
    expect(errors).toEqual([expect.stringMatching(/Ред 4/)]);
  });

  it("finds the header under blank rows, and never drops a row without a word", () => {
    const header = "Произведени\tДата\tСкорост\tПланирано\n";
    const read = parsePastedShifts(`\n\t\t\t\n${header}1000\t10.12.2026\t3\t480\n`);
    expect(read.errors).toEqual([]);
    expect(read.shifts).toEqual([expect.objectContaining({ date: "2026-12-10", total: 1000, speed: 3 })]);
    const undated = parsePastedShifts("\tA\t480\t3\t1000\n10.12.2026\tB\t480\t3\t900");
    expect(undated.shifts).toHaveLength(1);
    expect(undated.errors).toEqual([expect.stringMatching(/Ред 1/)]);
    expect(parsePastedShifts("вчера\tA\t480\t3\t1000").errors).toHaveLength(1);
    expect(parsePastedShifts("Кога\tКоя\n10.12.2026\tB\t480\t3\t900")).toMatchObject({ errors: [], shifts: [{ total: 900 }] });
  });
});

describe("periods", () => {
  it("adds the comparison period only when it has data", () => {
    const p = newPeriods();
    p.before.shifts = [sample];
    expect(Object.keys(periodFiles(p).files)).toEqual(["beforeOee"]);
    p.after.shifts = [{ ...sample, date: "2026-12-20" }];
    expect(Object.keys(periodFiles(p).files).sort()).toEqual(["afterOee", "beforeOee"]);
  });

  it("names the period in an error", () => {
    const p = newPeriods();
    p.before.shifts = [sample];
    p.after.shifts = [{ ...sample, speed: null }];
    expect(() => periodFiles(p)).toThrow(/Период за сравнение/);
  });
});

describe("names and identical shifts", () => {
  it("keeps the shift name and lists saved shifts newest first", () => {
    const a = { ...sample, shift: "A" as const, name: "Нощна, екип 2" };
    const b = { ...sample, shift: "B" as const, name: "" };
    const text = shiftsCsv([a, b]);
    expect(parseOee(text).report.issues).toEqual([]);
    expect(savedShifts(text).map((s) => s.name)).toEqual(["Смяна B", "Нощна, екип 2"]);
  });

  it("saves an identical shift typed twice only once", () => {
    const a = { ...sample, shift: "A" as const };
    expect(parseOee(shiftsCsv([a, { ...a, id: "other" }])).data).toHaveLength(1);
  });
});

describe("typing the next shift quickly", () => {
  it("takes the date from the local clock, not from UTC", () => {
    expect(today(new Date(2026, 11, 10, 0, 30))).toBe("2026-12-10");
    expect(today(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("carries time and speed over from the last typed shift", () => {
    const typed = {
      ...sample,
      shift: "B" as const,
      speed: 400.5,
      total: 1000,
      unplannedStopMinutes: 45,
      plannedStopMinutes: 30,
    };
    const last = lastTypedShift(shiftsCsv([typed]));
    expect(last).toEqual({ date: "2026-12-10", shift: "B", plannedMinutes: 480, speed: 400.5 });
    expect(emptyShift(last)).toMatchObject({ date: "2026-12-10", shift: "C", speed: 400.5, total: null });
  });

  it("opens on the next shift, or on today after days off and when today is done", () => {
    const opens = (shift: "" | "A" | "C", now: string) => {
      const s = openingShift(shiftsCsv([{ ...sample, shift }]), now);
      return [s.date, s.shift, s.speed];
    };
    expect(opens("", "2026-12-11")).toEqual(["2026-12-11", "", 400]);
    expect(opens("A", "2026-12-11")).toEqual(["2026-12-10", "B", 400]);
    expect(opens("", "2026-12-14")).toEqual(["2026-12-14", "", 400]);
    expect(opens("A", "2026-12-14")).toEqual(["2026-12-14", "A", 400]);
    expect(opens("C", "2026-12-10")).toEqual(["2026-12-10", "A", 400]);
    expect(opens("", "2026-12-10")).toEqual(["2026-12-10", "", 400]);
  });

  it("continues after the latest letter, in whatever order colleagues enter their shifts", () => {
    const text = shiftsCsv(
      (["B", "A"] as const).map((shift) => ({ ...sample, id: shift, shift })),
    );
    expect(lastTypedShift(text)?.shift).toBe("B");
    expect(openingShift(text, "2026-12-11")).toMatchObject({ date: "2026-12-10", shift: "C" });
  });

  describe("missing shifts", () => {
    // 2026-12-23 is a Wednesday.
    const noon = new Date(2026, 11, 23, 12);
    const file = (skip: string[], letters: ManualShift["shift"][] = ["A", "B"], from = 1) =>
      shiftsCsv(
        Array.from({ length: 23 - from }, (_, i) => `2026-12-${String(from + i).padStart(2, "0")}`)
          .filter((date) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()))
          .flatMap((date) => letters.map((shift) => ({ ...sample, id: date + shift, date, shift })))
          .filter((s) => !skip.includes(`${s.date}${s.shift}`)),
      );

    it("finds the usual shift nobody entered, and stays quiet otherwise", () => {
      expect(missingShifts(file([]), noon)).toEqual([]);
      expect(missingShifts(file(["2026-12-21B", "2026-12-22A", "2026-12-22B"]), noon)).toEqual([
        { date: "2026-12-21", shift: "B" },
        { date: "2026-12-22", shift: "A" },
        { date: "2026-12-22", shift: "B" },
      ]);
      // Older than three days: asked for only when a longer look back is wanted.
      const old = file(["2026-12-17A"]);
      expect(missingShifts(old, noon)).toEqual([]);
      expect(missingShifts(old, noon, 7)).toEqual([{ date: "2026-12-17", shift: "A" }]);
    });

    it("does not ask for days off, a night shift still running, or a factory without a habit", () => {
      // Monday morning: the weekend before was never worked.
      expect(missingShifts(file([]), new Date(2026, 11, 21, 12))).toEqual([]);
      const nights = file(["2026-12-22C"], ["A", "B", "C"]);
      expect(missingShifts(nights, new Date(2026, 11, 23, 6))).toEqual([]);
      expect(missingShifts(nights, noon)).toEqual([{ date: "2026-12-22", shift: "C" }]);
      expect(missingShifts(file([], ["A"], 22), noon)).toEqual([]);
      expect(missingShifts(undefined, noon)).toEqual([]);
    });
  });

  it("offers no shift C to a factory that works in two", () => {
    const text = (days: [string, "A" | "B" | "C"][]) =>
      shiftsCsv(days.map(([date, shift], i) => ({ ...sample, id: `${i}`, date, shift })));
    const opens = (days: [string, "A" | "B" | "C"][]) => {
      const s = openingShift(text(days), "2026-12-11");
      return [s.date, s.shift];
    };
    expect(opens([["2026-12-09", "A"], ["2026-12-09", "B"], ["2026-12-10", "A"], ["2026-12-10", "B"]])).toEqual(["2026-12-11", "A"]);
    expect(opens([["2026-12-09", "B"], ["2026-12-09", "C"], ["2026-12-10", "A"], ["2026-12-10", "B"]])).toEqual(["2026-12-10", "C"]);
    expect(opens([["2026-12-10", "A"], ["2026-12-10", "B"]])).toEqual(["2026-12-10", "C"]);
  });

  it("takes one wrong shift out and leaves the rest as they were", () => {
    const text = shiftsCsv([
      sample,
      { ...sample, id: "2", date: "2026-12-11", total: 1, good: 1 },
      { ...sample, id: "3", date: "2026-12-12" },
    ]);
    // A blank line in an uploaded file must not shift the numbering.
    const gap = text.replace(/\n/, "\n\n");
    for (const file of [text, gap]) {
      const rows = savedShifts(file);
      const wrong = rows.find((r) => r.total === 1)!;
      const left = savedShifts(withoutRow(file, wrong.sourceRow));
      const plain = (r: (typeof rows)[number]) => ({ ...r, sourceRow: 0 });
      expect(left.map(plain)).toEqual(rows.filter((r) => r !== wrong).map(plain));
    }
  });

  it("does not guess a speed from an uploaded file", () => {
    const uploaded = shiftsCsv([sample]).replace("ShiftName", "Note");
    expect(lastTypedShift(uploaded)).toBeUndefined();
    expect(lastTypedShift(undefined)).toBeUndefined();
  });

  it("skips a card left blank and keeps the numbering of the others", () => {
    const blank = emptyShift(sample);
    expect(parseOee(shiftsCsv([sample, blank])).data).toHaveLength(1);
    expect(() => shiftsCsv([blank, { ...sample, total: -1 }])).toThrow(/Смяна 2/);
    expect(() => shiftsCsv([blank])).toThrow(/Произведени общо/);
  });

  it("adds a comparison shift alone although the main card carries a speed", () => {
    const main = shiftsCsv([sample]);
    const p = newPeriods({ beforeOee: { name: "a.csv", text: main } });
    expect(p.before.shifts[0].speed).toBe(400);
    p.after.shifts = [{ ...sample, date: "2026-12-20" }];
    const r = periodFiles(p, { beforeOee: { name: "a.csv", text: main } });
    expect([r.added, r.files.beforeOee?.text]).toEqual([1, main]);
  });

  it("adds stops alone to a period that has shifts, once", () => {
    const existing = { beforeOee: { name: "a.csv", text: shiftsCsv([sample]) } };
    const p = newPeriods(existing);
    p.before.stops = [
      { ...emptyStop("Буркан", undefined, "2026-12-10"), machine: "A1", startTime: "10:00", endTime: "10:20", cause: "Спиране" },
    ];
    const once = periodFiles(p, existing);
    expect([once.added, once.stops]).toEqual([0, 1]);
    expect(parseDowntime(once.files.beforeDowntime!.text).data[0].date).toBe("2026-12-10");
    expect(periodFiles(p, once.files).stops).toBe(0);
    expect(() => periodFiles(p, {})).toThrow(/Произведени общо/);
  });

  it("continues after the last filled card, and leaves an unused period as it was", () => {
    const unused = { shifts: [emptyShift(sample)], stops: [] };
    expect(nextEntry(unused).shifts).toBe(unused.shifts);
    const next = nextEntry({ shifts: [sample, emptyShift(sample)], stops: [] });
    expect(next.shifts[0].date).toBe("2026-12-11");
  });
});

describe("rows pasted from someone's own table", () => {
  it("follows the header when the columns are in another order", () => {
    const { shifts, errors } = parsePastedShifts(
      "Произведени, бр.\tГодни\tДата\tБележка\tНепланиран престой\tПланирано време\tСкорост\n" +
        "172800\t171500\t10.12.2026 г.\tвсичко наред\t45\t480\t400\n",
    );
    expect(errors).toEqual([]);
    expect(shifts[0]).toMatchObject({
      date: "2026-12-10",
      shift: "",
      total: 172800,
      good: 171500,
      unplannedStopMinutes: 45,
      plannedMinutes: 480,
      speed: 400,
    });
  });

  it("reads short years and reports a bad first row instead of dropping it", () => {
    expect(parsePastedShifts("10.12.26\t\t480\t400\t100").shifts[0].date).toBe("2026-12-10");
    const bad = parsePastedShifts("32.12.2026\t\t480\t400\t100");
    expect(bad.shifts).toEqual([]);
    expect(bad.errors).toEqual([expect.stringMatching(/Ред 1/)]);
  });
});
