import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LEGAL_PAGES, TERMS_VERSION } from "./terms";

const folder = LEGAL_PAGES ? "public" : "legal";

it("saves the version of the terms that people can read", () => {
  const page = readFileSync(`${folder}/terms.html`, "utf8");
  const dates = [...page.matchAll(/<time datetime="([^"]+)"/g)].map((m) => m[1]);
  expect(dates).toEqual([TERMS_VERSION, TERMS_VERSION]);
});

it("publishes the legal pages only when they name the operator", () => {
  for (const page of ["terms.html", "privacy.html"]) {
    expect(existsSync(`public/${page}`)).toBe(LEGAL_PAGES);
    expect(readFileSync(`${folder}/${page}`, "utf8").includes("[ПОПЪЛНИ")).toBe(!LEGAL_PAGES);
  }
});
