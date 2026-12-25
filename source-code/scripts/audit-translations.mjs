// Which Bulgarian texts of the interface stay Bulgarian when the language is English.
import fs from "node:fs";
import path from "node:path";
import { parseSync, runnerImport } from "vite";
const { module } = await runnerImport(path.resolve("src/i18n/translate.ts"));
const cyrillic = /[А-Яа-я]/;
/** text -> where it stands first */
const phrases = new Map();
const add = (raw, where) => {
  const value = raw.trim().replace(/\s+/g, " ");
  if (cyrillic.test(value) && !phrases.has(value)) phrases.set(value, where);
};
function visit(node, file, line) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach((n) => visit(n, file, line));
  // An example is translated only as an example: typed for real, the same words are data.
  if (node.type === "Property" && node.key?.name === "sample" && typeof node.value?.value === "string")
    return add(`напр. ${node.value.value}`, `${file}:${line(node.start)}`);
  if (node.type === "Literal" && typeof node.value === "string")
    add(node.value, `${file}:${line(node.start)}`);
  if (node.type === "JSXText") add(node.value, `${file}:${line(node.start)}`);
  if (node.type === "TemplateLiteral")
    // A number in place of what is inserted; the translator splits a text on its numbers.
    add(
      node.quasis.map((q) => q.value.cooked).join("1"),
      `${file}:${line(node.start)}`,
    );
  for (const [key, value] of Object.entries(node))
    if (key !== "type") visit(value, file, line);
}
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!["generated", "i18n", "brochure"].includes(entry.name)) scan(file);
    } else if (/\.tsx?$/.test(file) && !/\.test\.|(report|weekly-letter|spoken-shift)\.ts$/.test(file)) {
      const code = fs.readFileSync(file, "utf8");
      const { program, errors } = parseSync(file, code);
      if (errors.length) throw Error(`${file}: ${errors[0].message}`);
      visit(program, file, (at) => code.slice(0, at).split("\n").length);
    }
  }
}
scan("src");
const missing = [...phrases].filter(([p]) => cyrillic.test(module.translate(p)));
fs.mkdirSync("reports", { recursive: true });
fs.writeFileSync(
  "reports/translation-coverage.json",
  JSON.stringify(
    {
      staticPhrases: phrases.size,
      translated: phrases.size - missing.length,
      missing: Object.fromEntries(missing),
    },
    null,
    2,
  ),
);
console.log(`${phrases.size} phrases; ${missing.length} missing`);
for (const [text, where] of missing)
  console.log(`${where}  ${JSON.stringify(text)} -> ${JSON.stringify(module.translate(text))}`);
