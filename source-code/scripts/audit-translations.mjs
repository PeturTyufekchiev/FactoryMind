import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
const dictionary = JSON.parse(fs.readFileSync("src/i18n/en.json", "utf8")),
  phrases = new Set();
function scan(dir) {
  for (const file of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, file.name);
    if (file.isDirectory()) {
      if (!["generated", "i18n"].includes(file.name)) scan(p);
    } else if (
      /\.tsx?$/.test(p) &&
      !p.includes(".test.") &&
      (p.includes("/components/") ||
        p.endsWith("/App.tsx") ||
        p.endsWith("/training.ts"))
    ) {
      const source = ts.createSourceFile(
        p,
        fs.readFileSync(p, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        p.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      function visit(node) {
        if (
          (ts.isStringLiteral(node) ||
            ts.isNoSubstitutionTemplateLiteral(node) ||
            ts.isJsxText(node)) &&
          /[А-Яа-я]/.test(node.text)
        ) {
          const value = node.text.trim().replace(/\s+/g, " ");
          if (value) phrases.add(value);
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
    }
  }
}
scan("src");
const missing = [...phrases]
  .filter((p) => !dictionary[p])
  .sort((a, b) => a.length - b.length);
fs.writeFileSync(
  "reports/translation-coverage.json",
  JSON.stringify(
    {
      staticPhrases: phrases.size,
      translated: [...phrases].filter((p) => dictionary[p]).length,
      missing,
    },
    null,
    2,
  ),
);
console.log(phrases.size + " static phrases; " + missing.length + " missing");
console.log(missing.slice(0, 145).join("\n"));
