import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  builtinFactories,
  clayFactory,
  licenseOf,
  lumosFactory,
  validateFactoryProfile,
} from "./factories";
import { parseOee, parseDowntime, loadHistorical } from "./data";
import { runSimulation, conservation } from "./simulation";
const read = (name: string) =>
  readFileSync(new URL(`../../public/data/lumos-led/${name}`, import.meta.url));
describe("Factory profiles and explicitly synthetic LED data", () => {
  it("keeps the measured reference and synthetic factory separate", () => {
    expect(builtinFactories.map((p) => p.source.kind)).toEqual([
      "measured",
      "synthetic",
      "synthetic",
    ]);
    expect(clayFactory.baseline.machines[0].name).toBe("Екструзия");
    expect(lumosFactory.baseline.machines.map((m) => m.name)).not.toContain(
      "Екструзия",
    );
    expect(validateFactoryProfile(lumosFactory).id).toBe("lumos-led");
  });
  it("parses all 40 shifts and 160 events while retaining provenance", () => {
    for (const period of ["before", "after"]) {
      const shifts = parseOee(
        read(`LumosAuto_OEE_SYNTHETIC_${period}.csv`).toString(),
      );
      const events = parseDowntime(
        read(`LumosAuto_Downtime_SYNTHETIC_${period}.csv`).toString(),
      );
      expect(shifts.data).toHaveLength(20);
      expect(events.data).toHaveLength(80);
      for (const parsed of [shifts, events]) {
        expect(parsed.report.rejected).toBe(0);
        expect(parsed.report.duplicates).toBe(0);
        expect(parsed.report.sourceKind).toBe("synthetic");
        expect(parsed.report.factoryIds).toEqual(["lumos-led"]);
        expect(parsed.data.every((r) => r.provenance === "synthetic")).toBe(
          true,
        );
      }
      for (const r of shifts.data) {
        expect(
          Math.abs(r.oee - r.availability * r.performance * r.quality),
        ).toBeLessThan(0.0000001);
        expect(r.goodQuantity).toBeLessThanOrEqual(r.totalQuantity);
        expect(
          events.data
            .filter((e) => e.date === r.date && e.type === "Unplanned")
            .reduce((n, e) => n + e.minutes * 60, 0),
        ).toBe(r.unplannedStopSeconds);
        const included = events.data
          .filter(
            (e) => e.date === r.date && e.type === "Planned - Included in OEE",
          )
          .reduce((n, e) => n + e.minutes * 60, 0);
        expect(
          r.goodSeconds + r.slowSeconds + included + r.unplannedStopSeconds,
        ).toBe(r.plannedSeconds);
      }
    }
  });
  it("matches every generated CSV checksum in the manifest", () => {
    const manifest = JSON.parse(read("manifest.json").toString());
    expect(manifest.dataOrigin).toBe("synthetic");
    for (const f of manifest.files)
      expect(createHash("sha256").update(read(f.name)).digest("hex")).toBe(
        f.sha256,
      );
  });
  it("loads only the chosen factory files", async () => {
    const paths: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string) => {
        paths.push(path);
        return {
          ok: true,
          text: async () => read(path.split("/").pop()!).toString(),
        };
      }),
    );
    try {
      const data = await loadHistorical(lumosFactory.datasets);
      expect(data.after.shifts.data).toHaveLength(20);
      expect(paths).toHaveLength(4);
      expect(paths.every((p) => p.startsWith("/data/lumos-led/"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("runs a different topology without altering the engine", () => {
    const profile = structuredClone(lumosFactory);
    profile.id = "another-factory";
    profile.productVisual = "part";
    profile.baseline.factoryId = profile.id;
    profile.baseline.machines = profile.baseline.machines
      .slice(0, 3)
      .map((m, i) => ({ ...m, visual: "generic", buffer: i === 2 ? 0 : 10 }));
    const valid = validateFactoryProfile(profile);
    const result = runSimulation(valid.baseline);
    expect(result.machines).toHaveLength(3);
    expect(conservation(result)).toBe(true);
  });
  it("rejects invalid topology, executable links and remote CSV paths", () => {
    const p = structuredClone(lumosFactory);
    p.baseline.machines[0].rate = -1;
    expect(() => validateFactoryProfile(p)).toThrow();
    const remote = structuredClone(lumosFactory);
    remote.datasets.after.oee = "https://example.invalid/data.csv";
    expect(() => validateFactoryProfile(remote)).toThrow();
    const script = structuredClone(lumosFactory);
    script.source.url = "javascript:alert(1)";
    expect(() => validateFactoryProfile(script)).toThrow();
    const unknown = structuredClone(lumosFactory);
    unknown.baseline.machines[0].visual = "unknown" as never;
    expect(() => validateFactoryProfile(unknown)).toThrow();
  });
  it("says which field and which machine are wrong", () => {
    const wrong = (change: (p: typeof clayFactory) => void) => {
      const p = structuredClone(clayFactory);
      change(p);
      return () => validateFactoryProfile(p);
    };
    expect(wrong((p) => (p.product = " "))).toThrow("поле: Продукт.");
    expect(wrong((p) => (p.baseline.machines[1].name = ""))).toThrow("Машина 2");
    expect(
      wrong((p) => {
        p.baseline.machines[1].equipmentMode = "exact";
        p.baseline.machines[1].model = "";
      }),
    ).toThrow(`„${clayFactory.baseline.machines[1].name}“`);
    expect(
      wrong(
        (p) =>
          (p.baseline.machines[1].transport = {
            lengthMeters: 5,
            speedMetersPerMinute: 0,
          }),
      ),
    ).toThrow(`лента след „${clayFactory.baseline.machines[1].name}“`);
  });
  it("tells the licence of older companies in Bulgarian and leaves a real one alone", () => {
    const own = structuredClone(lumosFactory);
    own.source.license = "User provided — verify rights";
    expect(licenseOf(own)).toBe("Посочва се от собственика на данните");
    expect(licenseOf(clayFactory)).toBe("CC BY 4.0");
  });
});
