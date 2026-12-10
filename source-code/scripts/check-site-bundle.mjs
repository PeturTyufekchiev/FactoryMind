// Refuses a site bundle that was built without the Supabase connection.
// Such a build still loads, but nobody can sign in (it happened on 2026-12-09).
// Usage: node scripts/check-site-bundle.mjs [folder]   (default: dist)
// Prints only yes/no findings, never the values themselves.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const folder = process.argv[2] ?? "dist";
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith(".js")) files.push(path);
  }
})(join(folder, "assets"));

const text = files.map((f) => readFileSync(f, "utf8")).join("\n");
const checks = [
  ["Supabase project address", /https:\/\/[a-z0-9]{20}\.supabase\.co/.test(text)],
  ["Supabase publishable key", /sb_publishable_[A-Za-z0-9_-]{20,}|eyJhbGciOi[A-Za-z0-9_-]{20,}/.test(text)],
  ["No secret (service role) key", !/sb_secret_[A-Za-z0-9_-]{10,}|service_role/.test(text)],
];
let ok = files.length > 0;
if (!ok) console.error(`No JavaScript found in ${folder}/assets. Build first.`);
for (const [name, pass] of checks) {
  console.log(`${pass ? "ok  " : "FAIL"} ${name}`);
  ok &&= pass;
}
if (!ok) {
  console.error(
    "\nDo not publish this build. Build again with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set.",
  );
  process.exit(1);
}
console.log(`\n${folder} is ready to publish.`);
