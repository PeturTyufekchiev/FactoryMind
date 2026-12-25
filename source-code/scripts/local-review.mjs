// Local review of the app with trial people and data. Never connects to Supabase.
//   node scripts/local-review.mjs            build, then http://localhost:5190/review
//   node scripts/local-review.mjs --no-build use the last build
// The real migrations run on a PostgreSQL inside this process, so roles and
// limits behave as on the real base. A restart puts the trial data back.
import { spawnSync } from "node:child_process";
import { createHmac, randomUUID, scryptSync } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { letterWeek, weeklyLetter } from "../supabase/functions/weekly-letter/letter.js";

const PORT = Number(process.env.REVIEW_PORT ?? 5190);
const ORIGIN = `http://localhost:${PORT}`;
// The address is built in, so every port keeps its own build.
const OUT = `node_modules/.cache/local-review-${PORT}`;

if (!process.argv.includes("--no-build") || !existsSync(`${OUT}/index.html`)) {
  const build = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", OUT, "--emptyOutDir", "--logLevel", "warn"], {
    stdio: "inherit",
    env: { ...process.env, VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: "local-review" },
  });
  if (build.status) process.exit(build.status);
}

/* ---------- database ---------- */
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users(id uuid primary key, email text unique, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
  create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, status text);
  create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
  create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
  grant usage on schema public,auth to anon,authenticated;`);
for (const file of readdirSync("supabase/migrations").sort())
  await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));

/** One request, one transaction, one identity: nobody inherits another's role. */
const as = (id, run) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify(id ? { sub: id, aal: "aal1" } : {})]);
    await tx.exec(`set local role ${id ? "authenticated" : "anon"}`);
    return run(tx);
  });

/* ---------- trial people and company ---------- */
const PEOPLE = {
  admin: { name: "Мария Иванова", title: "Администратор", note: "вижда и променя всичко във фабриката", id: "00000000-0000-4000-a000-000000000001" },
  operator: { name: "Георги Петров", title: "Оператор", note: "въвежда смяната си от телефона", id: "00000000-0000-4000-a000-000000000002" },
  editor: { name: "Елена Димова", title: "Редактор", note: "променя линията и въвежда смени", id: "00000000-0000-4000-a000-000000000003" },
  two: { name: "Николай Стоянов", title: "Управител на две фабрики", note: "вижда отговора над двете си фабрики", id: "00000000-0000-4000-a000-000000000005" },
  owner: { name: "Собственик на FactoryMind", title: "Собственик на платформата", note: "одобрява новите фирми", id: "00000000-0000-4000-a000-000000000004" },
};
const seen = { factorymind_onboarding_v1: "skipped" };
for (const [key, p] of Object.entries(PEOPLE))
  await db.query("insert into auth.users values($1,$2,now(),$3)", [p.id, `${key}@example.invalid`, JSON.stringify({ display_name: p.name, ...seen })]);
await db.query("update profiles set role='administrator' where id=any($1)", [[PEOPLE.admin.id, PEOPLE.two.id]]);
await db.query("insert into platform_owners(user_id) values($1)", [PEOPLE.owner.id]);

const day = (back) => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
const us = (iso) => iso.split("-").map(Number).map((v, i, a) => a[(i + 1) % 3]).join("/");
const sample = JSON.parse(readFileSync("src/generated/factory.lumos-led.json", "utf8"));
const empty = { oee: "/data/empty-oee.csv", downtime: "/data/empty-downtime.csv" };
const stops = [
  "Date,Productcode,StopGroup,Stop,StopType,StopLocation,ExtraText,StopStartTime,StopEndTime,StopDuration(min)",
  ...[[1, 45, "Драйвер", "Спрял транспортьор"], [2, 20, "LED монтаж", "Липса на материал"], [4, 60, "Драйвер", "Повреден сензор"], [7, 25, "Корпус", "Заяждане"], [9, 35, "Драйвер", "Спрял транспортьор"], [13, 15, "Опаковане", "Смяна на ролка"]]
    .map(([back, minutes, machine, cause]) => [us(day(back)), "LED-10W", "FAILURE", cause, "Unplanned", machine, "-", `${day(back)} 10:00`, `${day(back)} ${minutes === 60 ? "11:00" : `10:${minutes}`}`, minutes].join(",")),
].join("\r\n") + "\r\n";
const addCompany = async (owner, name, product, files) => {
  const slug = "firm-" + owner.replaceAll("-", "");
  return (await db.query(
  "insert into business_workspaces(slug,profile,csv_files,owner_id,approval_status) values($1,$2,$3,$4,'approved') returning id",
  [slug, JSON.stringify({
    ...sample, id: slug, name, lineName: "Линия 1", product,
    source: { kind: "user", label: "Потребителски данни", attribution: "Пробни данни за преглед.", license: "User provided" },
    datasets: { before: { label: "Основен период", ...empty }, after: { label: "Сравнителен период", ...empty } },
    baseline: { ...sample.baseline, factoryId: slug },
    assumptions: "Пробна фабрика за преглед на компютъра.",
  }), JSON.stringify(files), owner])).rows[0].id;
};
const company = await addCompany(PEOPLE.admin.id, "Пробна фабрика", "LED крушки", { beforeDowntime: { name: "престои.csv", text: stops } });
const second = await addCompany(PEOPLE.two.id, "Втора фабрика", "Опаковки", {});
for (const [where, who, role] of [[company, "admin", "administrator"], [company, "operator", "operator"], [company, "editor", "editor"], [company, "two", "administrator"], [second, "two", "administrator"]])
  await db.query("insert into business_members(workspace_id,user_id,role) values($1,$2,$3) on conflict do nothing", [where, PEOPLE[who].id, role]);
// Two weeks of shifts through the same function a member's phone calls.
for (let back = 14; back >= 1; back--)
  for (const [shift, who] of [["A", "operator"], ["B", "editor"]]) {
    if (back === 2 && shift === "B") continue; // Nobody entered this one: the app asks for it.
    const n = back * 7 + (shift === "A" ? 0 : 3), stop = 15 + ((n * 5) % 50), total = Math.round((480 - stop) * 12 * (0.86 + (n % 9) / 100));
    // Days without stops typed one by one get a reason from the phone.
    const [reason, machine] = [1, 2, 4, 7, 9, 13].includes(back) ? ["", ""] : [["FAILURE", "Драйвер"], ["MATERIAL", ""], ["CHANGEOVER", "Опаковане"]][n % 3];
    await as(PEOPLE[who].id, (tx) => tx.query("select add_shift($1,$2::date,$3,480,12,$4,$5,$6,$7,$8)", [company, day(back), shift, total, Math.round(total * (0.01 + (n % 4) / 200)), stop, reason, machine]));
  }
for (let back = 9; back >= 1; back--)
  await as(PEOPLE.two.id, (tx) => tx.query("select add_shift($1,$2::date,'A',480,30,$3,$4,20)", [second, day(back), 12600 - back * 40, 700 + back * 10]));
// A few notices for the bell: a part that ran out, a late task and one for tomorrow.
await as(PEOPLE.admin.id, async (tx) => {
  const { rows: [asset] } = await tx.query("select id from asset_passports where workspace_id=$1 order by name limit 1", [company]);
  await tx.query("select save_spare_part($1,$2)", [company, { name: "Лагер 6204", catalogue: "6204-2RS", minimum: 4 }]);
  for (const [title, back] of [["Смяна на филтър", 1], ["Проверка на ремъка", -1]])
    await tx.query("select save_work_order($1,$2)", [company, { asset_id: asset.id, title, type: "preventive", priority: "medium", status: "planned", due_at: `${day(back)}T09:00:00Z` }]);
  await tx.query("select refresh_maintenance_alerts($1)", [company]);
});
await db.exec("delete from business_role_notices").catch(() => {});

/* ---------- sign-in, as the app's client expects it ---------- */
const passwords = new Map(); // Only what someone types on this computer while it runs.
const hash = (id, password) => scryptSync(password, id, 32).toString("hex");
const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const sign = (body) => createHmac("sha256", "local-review-only").update(body).digest("base64url");
const token = (id) => {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: id, aud: "authenticated", role: "authenticated", aal: "aal1", amr: [{ method: "password", timestamp: now }], session_id: id, iat: now, exp: now + 86400 })}`;
  return `${body}.${sign(body)}`;
};
const whoIs = (req) => {
  const [head, claims, signature] = (req.headers.authorization ?? "").replace(/^Bearer /, "").split(".");
  if (!signature || sign(`${head}.${claims}`) !== signature) return null;
  return JSON.parse(Buffer.from(claims, "base64url")).sub;
};
async function userOf(id) {
  const u = (await db.query("select * from auth.users where id=$1", [id])).rows[0];
  return u && { id, email: u.email, aud: "authenticated", role: "authenticated", email_confirmed_at: u.email_confirmed_at, created_at: u.email_confirmed_at, app_metadata: { provider: "email" }, user_metadata: u.raw_user_meta_data, identities: [], factors: [] };
}
const session = async (id) => ({ access_token: token(id), refresh_token: id, token_type: "bearer", expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: await userOf(id) });

async function auth(path, url, req, body) {
  const id = whoIs(req);
  if (path === "signup") {
    const email = body.email.toLowerCase();
    if ((await db.query("select 1 from auth.users where email=$1", [email])).rows.length)
      return [422, { code: "user_already_exists", error_code: "user_already_exists", msg: "User already registered" }];
    const fresh = randomUUID();
    await db.query("insert into auth.users values($1,$2,now(),$3)", [fresh, email, JSON.stringify(body.data ?? {})]);
    passwords.set(fresh, hash(fresh, body.password));
    return [200, await session(fresh)]; // No letter is sent here: the address counts as confirmed.
  }
  if (path === "token" && url.searchParams.get("grant_type") === "refresh_token")
    return (await userOf(body.refresh_token)) ? [200, await session(body.refresh_token)] : [400, { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" }];
  if (path === "token") {
    const found = (await db.query("select id from auth.users where email=$1", [String(body.email).toLowerCase()])).rows[0]?.id;
    return found && passwords.get(found) === hash(found, body.password) ? [200, await session(found)] : [400, { error_code: "invalid_credentials", msg: "Invalid login credentials" }];
  }
  if (path === "logout") return [204];
  if (path === "resend" || path === "recover") return [200, {}];
  if (path === "user") {
    if (!id || !(await userOf(id))) return [403, { error_code: "user_not_found", msg: "User not found" }];
    if (req.method === "PUT") {
      if (body.data) await db.query("update auth.users set raw_user_meta_data=raw_user_meta_data||$2::jsonb where id=$1", [id, JSON.stringify(body.data)]);
      if (body.password) passwords.set(id, hash(id, body.password));
    }
    return [200, await userOf(id)];
  }
}

/* ---------- tables and functions: the part of PostgREST the app uses ---------- */
const name = (v) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(v)) throw Error(`Unsupported name: ${v}`);
  return `"${v}"`;
};
const jsonParam = new Set(["json", "jsonb"]);
async function rpc(tx, fn, body) {
  const found = (await tx.query(
    `select p.proretset, t.typname, p.proargnames[1:p.pronargs] args, array(select format_type(x,null) from unnest(p.proargtypes) with ordinality a(x,n) order by n) types
     from pg_proc p join pg_type t on t.oid=p.prorettype where p.pronamespace='public'::regnamespace and p.proname=$1`, [fn])).rows[0];
  if (!found) return [404, { code: "PGRST202", message: `Could not find the function public.${fn}` }];
  const keys = Object.keys(body ?? {});
  const args = keys.map((k, i) => `${name(k)} => $${i + 1}::text::${found.types[found.args.indexOf(k)]}`).join(", ");
  const values = keys.map((k) => {
    const v = body[k];
    return v === null ? null : jsonParam.has(found.types[found.args.indexOf(k)]) ? JSON.stringify(v) : String(v);
  });
  const call = `public.${name(fn)}(${args})`;
  if (found.typname === "void") { await tx.query(`select ${call}`, values); return [204]; }
  const text = (await tx.query(found.proretset ? `select coalesce(json_agg(r),'[]')::text v from ${call} r` : `select to_json(${call})::text v`, values)).rows[0].v;
  return [200, text ?? "null"];
}
/** `*,parent!inner(workspace_id)`: rows whose parent row belongs to one company. */
const PARENT = /^\*,([a-z_]+)!inner\(workspace_id\)$/;
async function parentKey(tx, target, picked) {
  const parent = PARENT.exec(picked)?.[1];
  if (!parent) return;
  const found = await tx.query(
    "select a.attname k from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1] where c.contype='f' and c.conrelid=$1::regclass and c.confrelid=$2::regclass",
    [`public.${name(target)}`, `public.${name(parent)}`]);
  return { parent, key: found.rows[0].k };
}
/** `*,child(column)`: each row with its child rows, as the person may see them. */
const CHILD = /^\*,([a-z_]+)\(([a-z_]+)\)$/;
async function childColumn(tx, target, picked) {
  const [, child, column] = CHILD.exec(picked) ?? [];
  if (!child) return;
  const { key } = await parentKey(tx, child, `*,${target}!inner(workspace_id)`);
  return `*,(select coalesce(json_agg(json_build_object('${name(column)}',c.${name(column)})),'[]') from public.${name(child)} c where c.${name(key)}=${name(target)}.id) ${name(child)}`;
}
function filters(url, values, up) {
  const list = [];
  for (const [key, raw] of url.searchParams) {
    if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(key)) continue;
    if (up && key === `${up.parent}.workspace_id`) {
      values.push(raw.replace(/^eq\./, ""));
      list.push(`${name(up.key)} in (select id from public.${name(up.parent)} where workspace_id::text=$${values.length})`);
      continue;
    }
    const [column, path] = key.split("->>");
    const target = path ? `${name(column)}->>${`'${name(path.toLowerCase()) && path}'`}` : `${name(column)}::text`;
    const [, op, value] = /^(eq|in|gt)\.(.*)$/s.exec(raw) ?? [];
    if (!op) throw Error(`Unsupported filter: ${key}=${raw}`);
    if (op === "gt") {
      values.push(value);
      list.push(`${name(column)}>$${values.length}`);
      continue;
    }
    values.push(op === "eq" ? value : value.slice(1, -1).split(",").map((v) => v.replace(/^"|"$/g, "")));
    list.push(op === "eq" ? `${target}=$${values.length}` : `${target}=any($${values.length}::text[])`);
  }
  return list.length ? ` where ${list.join(" and ")}` : "";
}
async function table(tx, req, url, target, body) {
  const t = `public.${name(target)}`, values = [];
  const picked = url.searchParams.get("select") ?? "*";
  const up = await parentKey(tx, target, picked);
  const columns = (await childColumn(tx, target, picked)) ?? (picked === "*" || up ? "*" : picked.split(",").map((c) => name(c.trim())).join(","));
  let rows;
  if (req.method === "GET") {
    const where = filters(url, values, up);
    const order = (url.searchParams.get("order") ?? "").split(",").filter(Boolean).map((o) => { const [c, dir] = o.split("."); return `${name(c)} ${dir === "desc" ? "desc" : "asc"}`; }).join(",");
    const part = ["limit", "offset"].map((k) => (url.searchParams.has(k) ? ` ${k} ${Number(url.searchParams.get(k))}` : "")).join("");
    rows = `select ${columns} from ${t}${where}${order ? ` order by ${order}` : ""}${part}`;
  } else {
    const keep = Object.keys(Array.isArray(body) ? (body[0] ?? {}) : (body ?? {})).map(name).join(",");
    if (req.method === "POST") {
      values.push(JSON.stringify(Array.isArray(body) ? body : [body]));
      const conflict = url.searchParams.get("on_conflict");
      const merge = /merge-duplicates/.test(req.headers.prefer ?? "") && conflict;
      rows = `insert into ${t}(${keep}) select ${keep} from json_populate_recordset(null::${t},$1::text::json)${merge ? ` on conflict (${conflict.split(",").map(name).join(",")}) do update set (${keep})=row(${keep.split(",").map((k) => `excluded.${k}`).join(",")})` : ""}`;
    } else if (req.method === "PATCH") {
      values.push(JSON.stringify(body));
      rows = `update ${t} set (${keep})=(select ${keep} from json_populate_record(null::${t},$1::text::json))${filters(url, values)}`;
    } else rows = `delete from ${t}${filters(url, values)}`;
    // Reading back needs the right to read; the app asks for it only sometimes.
    if (!/return=representation/.test(req.headers.prefer ?? "")) { await tx.query(rows, values); return [req.method === "POST" ? 201 : 204]; }
    rows += ` returning ${columns}`;
  }
  const text = (await tx.query(`with r as (${rows}) select coalesce(json_agg(r),'[]')::text v from r`, values)).rows[0].v;
  if (!/vnd\.pgrst\.object/.test(req.headers.accept ?? "")) return [200, text];
  const one = JSON.parse(text);
  return one.length === 1 ? [200, one[0]] : [406, { code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: `The result contains ${one.length} rows` }];
}

/* ---------- pages ---------- */
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".csv": "text/csv", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".pdf": "application/pdf", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".mjs": "text/javascript", ".wasm": "application/wasm" };
const start = `<!doctype html><html lang="bg"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FactoryMind · локален преглед</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d10;color:#eef1f4;font:16px/1.5 system-ui}main{width:min(32rem,100% - 2rem);padding:2rem 0}h1{font-size:1.6rem;margin:0 0 .25rem}p{color:#a9b2bc;margin:.25rem 0 1.5rem}a{display:block;padding:1rem 1.1rem;margin:.6rem 0;border:1px solid #2b323a;border-radius:12px;color:inherit;text-decoration:none}a:hover,a:focus-visible{border-color:#eef1f4;outline:0}small{display:block;color:#a9b2bc}</style>
<main><h1>Локален преглед</h1><p>Пробни хора и данни само на този компютър. Нищо не стига до истинската база. Рестарт на сървъра връща началото.</p>
${Object.entries(PEOPLE).map(([k, p]) => `<a href="/review/as/${k}"><b>Влез като ${p.title.toLowerCase()}</b><small>${p.name} · ${p.note}</small></a>`).join("")}
<a href="/review/email"><b>Седмичното писмо</b><small>както ще изглежда в пощата · нищо не се изпраща</small></a>
<a href="/review/out"><b>Нов клиент</b><small>екранът за вход и регистрация, без профил</small></a></main></html>`;
const enter = (value) => `<!doctype html><meta charset="utf-8"><script>localStorage.${value ? `setItem("sb-localhost-auth-token",${JSON.stringify(JSON.stringify(value)).replaceAll("<", "\\u003c")})` : `removeItem("sb-localhost-auth-token")`};location.replace("/")</script>`;

createServer(async (req, res) => {
  const url = new URL(req.url, ORIGIN);
  const send = (status, body, type = "application/json") => {
    res.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store" });
    res.end(body === undefined ? undefined : typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  try {
    if (url.pathname === "/review") return send(200, start, "text/html");
    if (url.pathname === "/review/out") return send(200, enter(null), "text/html");
    if (url.pathname === "/review/email") {
      const week = letterWeek();
      const r = (await db.query("select * from weekly_letter_recipients($1)", [week.from])).rows.find((x) => x.workspace_id === company);
      const letter = r && weeklyLetter({ ...r, week, appUrl: ORIGIN });
      return send(200, letter ? letter.html.replace("<body", `<title>${letter.subject}</title><body`) : "Няма писмо за тази седмица.", "text/html");
    }
    const who = PEOPLE[/^\/review\/as\/(\w+)$/.exec(url.pathname)?.[1]];
    if (who) return send(200, enter(await session(who.id)), "text/html");
    const [, area, path] = /^\/(auth|rest)\/v1\/(.+)$/.exec(url.pathname) ?? [];
    if (area) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString();
      const body = raw ? JSON.parse(raw) : undefined;
      const id = whoIs(req);
      const answer = area === "auth"
        ? await auth(path, url, req, body)
        : await as(id, (tx) => (path.startsWith("rpc/") ? rpc(tx, path.slice(4), body) : table(tx, req, url, path, body)));
      if (answer) return send(...answer);
      console.log(`Not imitated: ${req.method} ${req.url}`);
      return send(501, { code: "LOCAL", message: `Not imitated locally: ${path}` });
    }
    const file = normalize(join(OUT, decodeURIComponent(url.pathname)));
    const known = file.startsWith(normalize(OUT)) && extname(file) && existsSync(file);
    if (extname(file) && !known) return send(404, "Not found", "text/plain");
    return send(200, readFileSync(known ? file : `${OUT}/index.html`), known ? (TYPES[extname(file)] ?? "application/octet-stream") : "text/html");
  } catch (e) {
    const status = { 42501: 403, 23505: 409, 40001: 409 }[e.code] ?? 400;
    if (!e.code || e.code.startsWith("42")) console.log(`${req.method} ${url.pathname}: ${e.code ?? ""} ${e.message}`);
    return send(status, { code: e.code ?? "LOCAL", message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Преглед: ${ORIGIN}/review`));
