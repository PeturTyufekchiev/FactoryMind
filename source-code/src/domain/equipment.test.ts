import { it, expect } from "vitest";
import {
  equipmentMode,
  genericSignature,
  readManual,
  sameName,
} from "./equipment";
import { defaultConfig } from "./simulation";
it("defaults to generic and requires a new acknowledgment for changed assumptions", () => {
  const m = defaultConfig.machines[0];
  expect(equipmentMode(m)).toBe("generic");
  expect(equipmentMode({ ...m, model: "M1" })).toBe("exact");
  expect(equipmentMode({ ...m, model: "M1", equipmentMode: "generic" })).toBe(
    "generic",
  );
  expect(genericSignature([m])).not.toBe(
    genericSignature([{ ...m, rate: m.rate + 1 }]),
  );
});
it("rejects wrong files and oversized manuals", async () => {
  await expect(readManual(new File(["text"], "bad.pdf"))).rejects.toThrow(
    "PDF",
  );
  await expect(readManual(new File(["%PDF-1.4"], "bad.txt"))).rejects.toThrow(
    "PDF",
  );
  await expect(
    readManual(new File([new Uint8Array(2097153)], "big.pdf")),
  ).rejects.toThrow("2 MB");
});
it("names a known machine only when the typed model says which one it is", () => {
  for (const typed of ["SIPLACE TX2i", "tx2i", "Siplace TX2i / 2024"])
    expect(sameName(typed, "SIPLACE TX2i")).toBe(true);
  for (const typed of ["", "s", "TX", "SIPLACE X4"])
    expect(sameName(typed, "SIPLACE TX2i")).toBe(false);
  expect(sameName("106", "NOVACUT 106 ER")).toBe(false);
  expect(sameName("Rehm", "Rehm Thermal Systems")).toBe(true);
});
