// Refuses a site bundle that was built without the Supabase connection, or whose
// legal pages do not say who runs the service (without them it passes only if the app does not mention them).
// Such a build still loads, but nobody can sign in (it happened on 2026-12-09).
// Usage: node scripts/check-site-bundle.mjs [folder]   (default: dist)
// Prints only yes/no findings, never the values themselves.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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
// Either both pages name the operator, or neither is there and nobody is asked to accept them.
const legal = ["privacy.html", "terms.html"].map((page) => join(folder, page));
const present = legal.filter((path) => existsSync(path));
checks.push([
  present.length
    ? "privacy.html and terms.html name the operator (no [ПОПЪЛНИ: …] left)"
    : "No legal pages, and the app does not mention them",
  present.length
    ? present.length === 2 && !present.some((path) => readFileSync(path, "utf8").includes("[ПОПЪЛНИ"))
    : !text.includes("terms_version"),
]);
let ok = files.length > 0;
if (!ok) console.error(`No JavaScript found in ${folder}/assets. Build first.`);
for (const [name, pass] of checks) {
  console.log(`${pass ? "ok  " : "FAIL"} ${name}`);
  ok &&= pass;
}
if (!ok) {
  console.error(
    "\nDo not publish this build. Fix every FAIL above and build again (the Supabase values come from .env.local).",
  );
  process.exit(1);
}
console.log(`\n${folder} is ready to publish.`);
