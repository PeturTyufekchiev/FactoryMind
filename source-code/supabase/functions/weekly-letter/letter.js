import Papa from "papaparse";
// src/domain/data.ts
var oeeAliases = {
	date: ["shiftDate"],
	oee: ["OEE"],
	availability: ["Availability"],
	performance: ["Performance"],
	quality: ["Quality"],
	goodSeconds: ["Sumof goodProductionTimeSec", "Sum of goodProdction"],
	slowSeconds: ["Sum of slowProductionTimeSec", "Sum of slowProduction"],
	plannedSeconds: ["Sumof plannedTime", "Sum of plannedTime"],
	idealQuantity: ["Sumof idealProductionQuantity", "Sum of idealQty"],
	plannedStopSeconds: ["Sum of plannedStopsTimeSec"],
	unplannedStopSeconds: ["Sum of unplannedStopsTimeSec"],
	goodQuantity: ["Sum of goodQty"],
	totalQuantity: ["Sum of totalQty"]
};
var downtimeAliases = {
	date: ["Date"],
	product: ["Productcode", "Product code"],
	group: ["StopGroup", "Stop group"],
	cause: ["Stop"],
	type: ["StopType", "Stop type"],
	location: ["StopLocation", "Stop Location"],
	note: ["ExtraText", "Extra text"],
	start: ["StopStartTime", "Stop start time"],
	end: ["StopEndTime", "Stop end time"],
	minutes: ["StopDuration(min)", "Stop duration (min) (TTR)"]
};
function normalizeDate(value) {
	const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value.trim());
	if (!match) throw Error("Очаквана дата M/D/YY или M/D/YYYY.");
	const month = Number(match[1]), day = Number(match[2]), year = Number(match[3]) + (match[3].length === 2 ? 2e3 : 0);
	const result = new Date(Date.UTC(year, month - 1, day));
	if (result.getUTCFullYear() !== year || result.getUTCMonth() !== month - 1 || result.getUTCDate() !== day) throw Error("Невалидна календарна дата.");
	return result.toISOString().slice(0, 10);
}
function normalizeNumber(value) {
	const trimmed = value.trim();
	if (!trimmed) throw Error("Липсва числова стойност.");
	const percent = trimmed.endsWith("%");
	const numeric = (percent ? trimmed.slice(0, -1) : trimmed).trim().replace(",", ".");
	if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(numeric)) throw Error("Невалидно число.");
	const result = Number(numeric) / (percent ? 100 : 1);
	if (!Number.isFinite(result)) throw Error("Числото трябва да е крайно.");
	return result;
}
/** Which shift of the day a typed row is: "Смяна B · Елена" is B. */
var shiftLetter = (name) => /^Смяна ([ABC])(?: ·|$)/.exec(name.trim())?.[1] ?? "";
/** Written by public.add_shift: the minutes of a whole shift, without the hour. */
var wholeShift = (r) => r.start === r.end && r.note.startsWith("Смяна");
function timestamp(value) {
	const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(value);
	if (!m || Number(m[4]) > 23 || Number(m[5]) > 59) throw Error("Невалидна времева отметка.");
	normalizeDate(`${Number(m[2])}/${Number(m[3])}/${m[1]}`);
	return value.replace(" ", "T");
}
function parse(text, kind) {
	const parsed = Papa.parse(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false });
	const rows = parsed.data;
	if (/(?:\r\n|\n|\r)$/.test(text) && rows.at(-1)?.length === 1 && rows.at(-1)?.[0] === "") rows.pop();
	const header = rows.shift()?.map((v) => v.trim());
	if (!header?.length) throw Error("CSV файлът е празен.");
	const report = {
		records: 0,
		blankRows: 0,
		emptyColumns: 0,
		duplicates: 0,
		issues: [],
		rejected: 0
	};
	const problem = (row, field, message, severity = "warning") => report.issues.push({
		row,
		field,
		message,
		severity
	});
	if (parsed.errors.length) throw Error(`Невалиден CSV: ${parsed.errors[0].message}`);
	header.forEach((h, index) => {
		if (!h && rows.every((row) => !row[index]?.trim())) report.emptyColumns++;
		else if (!h) throw Error(`Колона ${index + 1} съдържа данни, но няма име.`);
	});
	const aliases = kind === "oee" ? oeeAliases : downtimeAliases;
	const indices = {};
	for (const [key, names] of Object.entries(aliases)) {
		const matches = header.flatMap((h, i) => names.includes(h) ? [i] : []);
		if (matches.length !== 1) throw Error(`Липсваща или повторена колона: ${names.join(" / ")}`);
		indices[key] = matches[0];
	}
	header.forEach((h, i) => {
		if (h && ![
			"DataOrigin",
			"FactoryId",
			"ShiftName"
		].includes(h) && !Object.values(indices).includes(i)) problem(1, h, "Допълнителна колона: запазена в оригинала, не участва в KPI.");
	});
	const seen = /* @__PURE__ */ new Set();
	const data = [];
	rows.forEach((row, i) => {
		const sourceRow = i + 2;
		if (row.every((value) => !value.trim())) {
			report.blankRows++;
			return;
		}
		const key = JSON.stringify(row.map((value) => value.trim()));
		if (seen.has(key)) {
			report.duplicates++;
			problem(sourceRow, "*", "Дублиран запис: запазен и включен; прегледайте преди импорт.");
		}
		seen.add(key);
		try {
			if (row.length !== header.length) throw Error("Броят на полетата се различава от заглавието.");
			const fields = Object.fromEntries(Object.entries(indices).map(([field, index]) => [field, row[index]?.trim() ?? ""]));
			const date = normalizeDate(fields.date);
			const provenance = header.includes("DataOrigin") ? { provenance: row[header.indexOf("DataOrigin")].trim().toLowerCase() === "synthetic" ? "synthetic" : "unverified" } : {};
			if (header.includes("FactoryId")) provenance.factoryId = row[header.indexOf("FactoryId")].trim();
			if (kind === "oee") {
				const n = Object.fromEntries(Object.entries(fields).filter(([k]) => k !== "date").map(([k, v]) => [k, normalizeNumber(v)]));
				for (const [field, value] of Object.entries(n)) {
					if (value < 0) throw Error(`Отрицателна стойност: ${field}`);
					if ([
						"oee",
						"availability",
						"performance",
						"quality"
					].includes(field) && value > 1) problem(sourceRow, field, `${value * 100}% е над очаквания диапазон; стойността е запазена.`);
				}
				if (![n.goodQuantity, n.totalQuantity].every(Number.isInteger) || n.goodQuantity > n.totalQuantity) throw Error("Невалидни произведени количества.");
				if (Math.abs(n.oee - n.availability * n.performance * n.quality) > 2e-4) problem(sourceRow, "oee", "Записаната ефективност (OEE) се разминава с A × P × Q над толеранса 0.0002.");
				const shift = shiftLetter(row[header.indexOf("ShiftName")] ?? "");
				data.push({
					...n,
					date,
					...shift && { shift },
					sourceRow,
					...provenance
				});
			} else {
				const minutes = normalizeNumber(fields.minutes);
				if (minutes < 0) throw Error("Отрицателна продължителност.");
				if (![
					"Unplanned",
					"Planned - Included in OEE",
					"Planned - Not included in OEE"
				].includes(fields.type)) throw Error("Непознат тип престой.");
				const start = timestamp(fields.start), end = timestamp(fields.end);
				if (end < start) throw Error("Краят на престоя е преди началото.");
				const delta = (Date.parse(end + "Z") - Date.parse(start + "Z")) / 6e4;
				const byShift = wholeShift({
					start,
					end,
					note: fields.note
				});
				if (Math.abs(delta - minutes) > 1.01 && !byShift) problem(sourceRow, "minutes", "Продължителността се разминава с времевите отметки.");
				if ((!fields.location || fields.location === "-") && !byShift) problem(sourceRow, "location", "Неизвестна машина.");
				if (!fields.note) problem(sourceRow, "note", "Липсва бележка на оператора; записът е запазен.");
				for (const field of [
					"product",
					"group",
					"cause"
				]) if (!fields[field]) throw Error(`Липсва ${field}.`);
				data.push({
					...fields,
					date,
					minutes,
					start,
					end,
					sourceRow,
					...provenance
				});
			}
		} catch (error) {
			report.rejected++;
			problem(sourceRow, "*", error instanceof Error ? error.message : "Невалиден запис.", "error");
		}
	});
	report.records = data.length;
	if (header.includes("DataOrigin")) report.sourceKind = data.length > 0 && data.every((r) => r.provenance === "synthetic") ? "synthetic" : "unverified";
	if (header.includes("FactoryId")) report.factoryIds = [...new Set(data.map((r) => r.factoryId).filter((id) => !!id))];
	return {
		data,
		report
	};
}
var parseOee = (text) => parse(text, "oee");
var parseDowntime = (text) => parse(text, "downtime");
// src/domain/analytics.ts
/** The name pareto() gives to stops without a recorded machine. */
var unknownLocation = "Неизвестно местоположение";
var safeRatio = (a, b) => b > 0 ? a / b : null;
var sum = (rows, get) => rows.reduce((total, row) => total + get(row), 0);
function metrics(rows) {
	const planned = sum(rows, (r) => r.plannedSeconds), operating = sum(rows, (r) => r.goodSeconds + r.slowSeconds);
	const good = sum(rows, (r) => r.goodQuantity), total = sum(rows, (r) => r.totalQuantity);
	return {
		count: rows.length,
		planned,
		operating,
		good,
		total,
		scrap: total - good,
		meanOee: safeRatio(sum(rows, (r) => r.oee), rows.length),
		weightedOee: safeRatio(sum(rows, (r) => r.oee * r.plannedSeconds), planned),
		availability: safeRatio(operating, planned),
		performance: safeRatio(total, sum(rows, (r) => r.idealQuantity)),
		quality: safeRatio(good, total),
		goodPerHour: safeRatio(good, planned / 3600),
		plannedStops: sum(rows, (r) => r.plannedStopSeconds),
		unplannedStops: sum(rows, (r) => r.unplannedStopSeconds),
		unplannedPerHour: safeRatio(sum(rows, (r) => r.unplannedStopSeconds) / 60, planned / 3600)
	};
}
/**
* Where the planned time went, as shares of it, the biggest first: the line
* stood still, ran below its speed, or made pieces that were thrown away.
*/
function losses(rows) {
	const m = metrics(rows);
	const part = (v) => Math.min(1, Math.max(0, v ?? 1));
	if (m.availability === null) return [];
	const a = part(m.availability), p = part(m.performance), q = part(m.quality);
	return [
		{
			kind: "stops",
			share: 1 - a
		},
		{
			kind: "speed",
			share: a * (1 - p)
		},
		{
			kind: "scrap",
			share: a * p * (1 - q)
		}
	].sort((x, y) => y.share - x.share);
}
function pareto(rows, by) {
	const grouped = /* @__PURE__ */ new Map();
	for (const row of rows) {
		const name = row[by] === "-" ? unknownLocation : row[by];
		const entry = grouped.get(name) ?? {
			name,
			minutes: 0,
			count: 0
		};
		entry.minutes += row.minutes;
		entry.count++;
		grouped.set(name, entry);
	}
	const result = [...grouped.values()].sort((a, b) => b.minutes - a.minutes);
	const total = sum(result, (r) => r.minutes);
	let running = 0;
	return result.map((row) => {
		running += row.minutes;
		return {
			...row,
			cumulative: total ? running / total * 100 : 0,
			share: total ? row.minutes / total : 0
		};
	});
}
// src/domain/simulation.ts
var defaultConfig = {
	durationMinutes: 60,
	scrapRate: .02,
	seed: 42,
	machines: [
		{
			id: "extruder",
			name: "Екструзия",
			rate: 48,
			buffer: 80,
			mtbfMinutes: 120,
			repairMinutes: 4
		},
		{
			id: "cutter",
			name: "Рязане",
			rate: 52,
			buffer: 60,
			mtbfMinutes: 100,
			repairMinutes: 3
		},
		{
			id: "hacking",
			name: "Подреждане",
			rate: 44,
			buffer: 100,
			mtbfMinutes: 75,
			repairMinutes: 5
		},
		{
			id: "dryer",
			name: "Сушене",
			rate: 46,
			buffer: 80,
			mtbfMinutes: 180,
			repairMinutes: 6
		},
		{
			id: "kiln",
			name: "Изпичане",
			rate: 48,
			buffer: 60,
			mtbfMinutes: 240,
			repairMinutes: 8
		},
		{
			id: "packaging",
			name: "Опаковане",
			rate: 50,
			buffer: 0,
			mtbfMinutes: 150,
			repairMinutes: 3
		}
	]
};
({ ...structuredClone(defaultConfig) }), defaultConfig.machines.map((m, i) => ({
	...m,
	...m.id === "extruder" ? {
		manufacturer: "HÄNDLE",
		model: "Futura II E 56B/50",
		equipmentMode: "generic"
	} : m.id === "packaging" ? {
		manufacturer: "FANUC",
		model: "M-410iC/185",
		equipmentMode: "generic"
	} : {},
	visual: [
		"extruder",
		"cutter",
		"robot",
		"dryer",
		"kiln",
		"packaging"
	][i]
}));
// src/domain/manual-entry.ts
/** The name kept with the shift: the typed name, else its letter. */
var nameOf = (s) => s.name.trim() || (s.shift ? `Смяна ${s.shift}` : "");
function addDays(date, days) {
	const d = /* @__PURE__ */ new Date(`${date}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}
/** Today by the local clock; toISOString would say yesterday after midnight. */
function today(now = /* @__PURE__ */ new Date()) {
	const two = (n) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
/** The shifts already in a factory's file, newest first, with their names. */
function savedShifts(text) {
	if (!text?.trim()) return [];
	const rows = Papa.parse(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false }).data;
	const nameColumn = rows[0]?.map((h) => h.trim()).indexOf("ShiftName") ?? -1;
	return parseOee(text).data.map((r) => ({
		...r,
		date: r.date,
		name: nameColumn >= 0 ? (rows[r.sourceRow - 1]?.[nameColumn] ?? "").trim() : "",
		total: r.totalQuantity,
		good: r.goodQuantity,
		oee: r.oee
	})).reverse();
}
/**
* Usual shifts of the last days that nobody entered. The habit comes from the
* factory's own three weeks: a weekday counts when it was worked one or two
* weeks earlier (Monday to Friday while there is no such history), a letter
* when at least half of the worked days have it.
*/
function missingShifts(oee, now = /* @__PURE__ */ new Date(), days = 3) {
	if (!oee?.split(/\r?\n/, 1)[0].includes("ShiftName")) return [];
	const last = addDays(today(now), -1), since = addDays(last, -20);
	const worked = /* @__PURE__ */ new Map();
	let first = last;
	for (const r of savedShifts(oee)) {
		if (r.date < first) first = r.date;
		if (r.date < since || r.date > last) continue;
		worked.set(r.date, (worked.get(r.date) ?? /* @__PURE__ */ new Set()).add(shiftLetter(r.name)));
	}
	if (worked.size < 2) return [];
	const usual = [
		"A",
		"B",
		"C",
		""
	].filter((l) => [...worked.values()].filter((d) => d.has(l)).length * 2 >= worked.size);
	const missing = [];
	for (let back = days - 1; back >= 0; back--) {
		const date = addDays(last, -back), there = worked.get(date), weekday = (/* @__PURE__ */ new Date(`${date}T00:00:00Z`)).getUTCDay();
		if (date < first || there?.has("")) continue;
		if (!(there || (addDays(date, -7) < first ? weekday > 0 && weekday < 6 : worked.has(addDays(date, -7)) || worked.has(addDays(date, -14))))) continue;
		for (const shift of usual) if (!there?.has(shift) && !(shift === "C" && !back && now.getHours() < 8)) missing.push({
			date,
			shift
		});
	}
	return missing;
}
// src/domain/weekly-summary.ts
var DAY$1 = 864e5;
function day(value) {
	return Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
}
/**
* The last seven days of the loaded data against the seven days before them.
* "Last" means the newest date in the data, not today, so older datasets still
* get a summary; the Monday letter names the last day itself. Reuses the standard indicators; nothing new is calculated.
*/
function weeklySummary(shifts, stops, lastDay) {
	const dates = shifts.map((s) => day(s.date)).filter(Number.isFinite);
	if (!dates.length) return null;
	const end = lastDay ? day(lastDay) : Math.max(...dates);
	const weekStart = end - 6 * DAY$1, previousStart = end - 13 * DAY$1;
	const inRange = (value, from, to) => {
		const d = day(value);
		return d >= from && d <= to;
	};
	const week = shifts.filter((s) => inRange(s.date, weekStart, end));
	const previous = shifts.filter((s) => inRange(s.date, previousStart, weekStart - DAY$1));
	const weekStops = stops.filter((s) => s.type === "Unplanned" && inRange(s.date, weekStart, end));
	const now = metrics(week), before = metrics(previous);
	const topCause = pareto(weekStops, "cause")[0] ?? null;
	const topLocation = pareto(weekStops, "location").find((l) => l.name !== "Неизвестно местоположение") ?? null;
	return {
		from: new Date(weekStart).toISOString().slice(0, 10),
		to: new Date(end).toISOString().slice(0, 10),
		shifts: now.count,
		oee: now.meanOee,
		oeeChange: now.meanOee !== null && before.meanOee !== null && before.count ? now.meanOee - before.meanOee : null,
		good: now.good,
		goodChange: before.count ? now.good - before.good : null,
		unplannedMinutes: weekStops.reduce((total, s) => total + s.minutes, 0),
		topCause,
		topLocation
	};
}
// src/domain/weekly-letter.ts
var DAY = 864e5;
var iso = (ms) => new Date(ms).toISOString().slice(0, 10);
/** The last whole week before `now`, Monday to Sunday. */
function letterWeek(now = /* @__PURE__ */ new Date()) {
	const monday = Date.parse(iso(now.getTime())) - (now.getUTCDay() + 6) % 7 * DAY;
	return {
		from: iso(monday - 7 * DAY),
		to: iso(monday - DAY)
	};
}
var escape = (value) => value.replace(/[&<>"']/g, (c) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
})[c]);
var number = (v, digits = 0) => v.toLocaleString("bg-BG", { maximumFractionDigits: digits });
var percent = (v) => `${number(v * 100, 1)}%`;
var short = (date) => date.split("-").reverse().slice(0, 2).join(".");
var advice = {
	stops: ["Престой", "Започнете от причината, която спира линията най-дълго."],
	speed: ["Бавна работа", "Линията работи под планираната си скорост. Проверете коя машина бави останалите."],
	scrap: ["Брак", "Вижте в кои смени бракът е най-голям."]
};
/** Null when there is nothing worth a letter: two weeks without a single shift. */
function weeklyLetter({ workspace_id, company, oee, stops, week, appUrl }) {
	const all = parseOee(oee).data.filter((s) => s.date <= week.to);
	const shifts = all.filter((s) => s.date >= week.from);
	const recent = iso(Date.parse(week.from) - 7 * DAY);
	if (!all.some((s) => s.date >= recent)) return null;
	const period = `${short(week.from)} – ${short(week.to)}`;
	const address = (page) => escape(`${appUrl}/#${page}?workspace=${workspace_id}`);
	const link = (page, label) => `<p style="margin:24px 0"><a href="${address(page)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1f1f21;color:#ffffff;text-decoration:none;font-weight:600">${label}</a></p>`;
	const letter = (subject, body) => ({
		subject: `${company}: ${subject}`,
		html: `<!doctype html><html lang="bg"><meta charset="utf-8"><body style="margin:0;padding:24px;background:#ffffff;color:#1f1f21;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Arial,sans-serif"><div style="max-width:520px;margin:0 auto"><p style="margin:0;color:#55555a">${escape(company)} · ${period}</p>${body}<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #dddddd;font-size:13px;color:#55555a">Получавате това писмо всеки понеделник, защото сте администратор на фабриката във FactoryMind. Спирате го от <a href="${address("settings")}" style="color:#1f1f21">Настройки → Моят профил</a>.</p></div></body></html>`
	});
	if (!shifts.length) return letter("миналата седмица няма въведени смени", `<h1 style="margin:8px 0 12px;font-size:26px;line-height:1.25">Миналата седмица няма въведени смени</h1><p style="margin:0">Без тях не може да се види къде губи линията. Три числа за смяна са достатъчни.</p>${link("data", "Въведи смяна")}`);
	const s = weeklySummary(all, stops?.trim() ? parseDowntime(stops).data : [], week.to);
	const [worst] = losses(shifts);
	const [name, text] = advice[worst.kind];
	const missing = missingShifts(oee, new Date(Date.parse(week.to) + 1.5 * DAY), 7);
	const change = s.oeeChange === null ? "" : ` (${s.oeeChange > 0 ? "+" : ""}${number(s.oeeChange * 100, 1)} п.п. спрямо предишната седмица)`;
	const row = (label, value) => `<tr><td style="padding:8px 0;border-top:1px solid #dddddd;color:#55555a">${label}</td><td style="padding:8px 0;border-top:1px solid #dddddd;text-align:right;font-weight:600">${value}</td></tr>`;
	const lost = worst.share >= .005;
	return letter(`ефективност ${percent(s.oee ?? 0)} за ${period}`, `<h1 style="margin:8px 0 4px;font-size:26px;line-height:1.25">${lost ? `Най-много губите от: ${name.toLowerCase()}` : "Линията работи почти без загуби"}</h1>
<p style="margin:0 0 20px">${lost ? `${percent(worst.share)} от планираното време. ${text}` : "Няма голяма загуба за изтеклата седмица."}</p>
<table style="width:100%;border-collapse:collapse">
${row("Ефективност", percent(s.oee ?? 0) + change)}
${row("Добра продукция", `${number(s.good)} бр.`)}
${row("Непланиран престой", `${number(shifts.reduce((sum, r) => sum + r.unplannedStopSeconds, 0) / 60)} мин.`)}
${s.topCause ? row("Главна причина", `${escape(s.topCause.name)}, ${number(s.topCause.minutes)} мин.`) : ""}
${row("Въведени смени", String(shifts.length))}
${missing.length ? row("Невъведени смени", missing.map((m) => [short(m.date), nameOf({
		name: "",
		...m
	})].filter(Boolean).join(" ")).join(", ")) : ""}
</table>${link("overview", "Виж подробно")}`);
}
export { letterWeek, weeklyLetter };
