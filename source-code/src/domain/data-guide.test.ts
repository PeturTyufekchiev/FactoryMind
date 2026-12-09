import { describe, expect, it } from "vitest";
import { csvTemplate, guideColumns } from "./data-guide";
import { csvHeaders } from "./onboarding";
import { parseDowntime, parseOee } from "./data";

describe("data guide", () => {
  it("explains every column the importer expects, in order", () => {
    expect(guideColumns.oee.map((c) => c.name)).toEqual(csvHeaders.oee);
    expect(guideColumns.downtime.map((c) => c.name)).toEqual(
      csvHeaders.downtime,
    );
  });

  it("offers templates the importer accepts without errors", () => {
    const oee = parseOee(csvTemplate("oee"));
    expect(oee.data).toHaveLength(1);
    expect(oee.report.rejected).toBe(0);

    const downtime = parseDowntime(csvTemplate("downtime"));
    expect(downtime.data).toHaveLength(1);
    expect(downtime.report.rejected).toBe(0);
  });
});
