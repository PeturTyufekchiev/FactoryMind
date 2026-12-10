import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  buildBusinessProfile,
  parseBusinessFiles,
  detectedMachines,
  newMachine,
  validateBusinessProfileData,
  type BusinessFiles,
} from "./onboarding";
import { verdeFactory, lumosFactory } from "./factories";
const files = (base = "lumos-led", prefix = "LumosAuto"): BusinessFiles =>
  Object.fromEntries(
    ["before", "after"].flatMap((period) =>
      ["Oee", "Downtime"].map((kind) => [
        period + kind,
        {
          name: `${prefix}_${kind === "Oee" ? "OEE" : kind}_SYNTHETIC_${period}.csv`,
          text: readFileSync(
            new URL(
              `../../public/data/${base}/${prefix}_${kind === "Oee" ? "OEE" : kind}_SYNTHETIC_${period}.csv`,
              import.meta.url,
            ),
            "utf8",
          ),
        },
      ]),
    ),
  );
describe("business onboarding and data provenance", () => {
  it("activates own CSV records and derives equipment without inventing historical observations", () => {
    const source = files();
    const profile = buildBusinessProfile({
      id: "new-company",
      name: "Моя фабрика",
      product: "LED модули",
      templateId: "custom",
      files: source,
    });
    const data = parseBusinessFiles(source);
    expect(profile.source.kind).toBe("synthetic");
    expect(profile.sourceFactoryId).toBe("lumos-led");
    expect(profile.baseline.machines.map((m) => m.name)).toEqual(
      detectedMachines(data).map((m) => m.name),
    );
    expect(data.before.shifts.data).toHaveLength(20);
    expect(() => validateBusinessProfileData(profile, data)).not.toThrow();
    expect(profile.baseline.machines.every((m) => m.mtbfMinutes === 0)).toBe(
      true,
    );
  });
  it("keeps the optional comparison period empty and needs shifts for its stops", () => {
    const f = files();
    delete f.afterOee;
    delete f.afterDowntime;
    expect(parseBusinessFiles(f).after.shifts.data).toHaveLength(0);
    f.afterDowntime = files().afterDowntime;
    expect(() => parseBusinessFiles(f)).toThrow("втория период");
    delete f.afterDowntime;
    f.afterOee = files().afterOee;
    expect(parseBusinessFiles(f).after.stops.data).toHaveLength(0);
  });
  it("accepts a shift file alone and starts with stations to name by hand", () => {
    const f: BusinessFiles = { beforeOee: files().beforeOee };
    const data = parseBusinessFiles(f);
    expect(data.before.shifts.data).toHaveLength(20);
    expect(data.before.stops.data).toHaveLength(0);
    const profile = buildBusinessProfile({
      id: "shift-only",
      name: "Стъкларски завод",
      product: "Буркани",
      templateId: "custom",
      files: f,
    });
    expect(profile.baseline.machines).toHaveLength(3);
    expect(new Set(profile.baseline.machines.map((m) => m.id)).size).toBe(3);
    expect(profile.assumptions).toContain("ръчно");
    expect(() => validateBusinessProfileData(profile, data)).not.toThrow();
  });
  it("gives a new station an id that no other station uses", () => {
    const list = [{ id: "station-1" }, { id: "station-3" }];
    expect(newMachine(list).id).toBe("station-4");
    expect(newMachine([]).name).toBe("Машина 1");
  });
  it("blocks missing, malformed, rejected and cross-factory files", () => {
    expect(() => parseBusinessFiles({})).toThrow();
    const wrong = files();
    wrong.beforeOee = { name: "bad.csv", text: "date,value\n2026-11-25,4" };
    expect(() => parseBusinessFiles(wrong)).toThrow();
    const mixed = files();
    mixed.afterDowntime = files("verde-pack", "VerdePack").afterDowntime;
    expect(() => parseBusinessFiles(mixed)).toThrow("различни FactoryId");
  });
  it("clones a reference without changing the original profile or source attribution", () => {
    const p = buildBusinessProfile({
      id: "client-lumos",
      name: "Клиент",
      product: "Крушки",
      templateId: "lumos-led",
    });
    expect(p.baseline.factoryId).toBe("client-lumos");
    expect(p.sourceFactoryId).toBe("lumos-led");
    expect(lumosFactory.id).toBe("lumos-led");
    expect(p.source).toEqual(lumosFactory.source);
  });
  it("validates the separate paper-packaging demonstration and checksums", () => {
    const f = files("verde-pack", "VerdePack"),
      data = parseBusinessFiles(f);
    expect(data.before.shifts.data).toHaveLength(20);
    expect(data.after.stops.data).toHaveLength(80);
    expect(verdeFactory.productVisual).toBe("part");
    expect(verdeFactory.baseline.machines[0].name).toBe("Подаване на хартия");
    const manifest = JSON.parse(
      readFileSync(
        new URL("../../public/data/verde-pack/manifest.json", import.meta.url),
        "utf8",
      ),
    );
    for (const file of manifest.files) {
      expect(
        createHash("sha256")
          .update(
            readFileSync(
              new URL(
                `../../public/data/verde-pack/${file.name}`,
                import.meta.url,
              ),
            ),
          )
          .digest("hex"),
      ).toBe(file.sha256);
    }
  });
});
