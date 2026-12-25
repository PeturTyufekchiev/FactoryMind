import { expect, test } from "vitest";
import { csvText } from "./data";
import { storable } from "../lib/pdf";

test("a CSV is read in the encoding Excel saved it with", async () => {
  const utf16 = new Uint16Array([0xfeff, ...[..."Пещ"].map((c) => c.charCodeAt(0))]);
  const windows1251 = new Uint8Array([0xcf, 0xe5, 0xf9]);
  expect(await csvText(new Blob(["Пещ"]))).toBe("Пещ");
  expect(await csvText(new Blob(["\uFEFFПещ"]))).toBe("Пещ");
  expect(await csvText(new Blob([utf16]))).toBe("Пещ");
  expect(await csvText(new Blob([windows1251]))).toBe("Пещ");
});

test("the text of a PDF loses only what the database cannot store", () => {
  expect(storable("Пе\0щ 😀\ud83d")).toBe("Пещ 😀");
});
