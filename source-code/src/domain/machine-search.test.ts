import { it, expect } from "vitest";
import { machineSearch } from "./machine-search";
it("waits for an exact model and safely encodes machine identity", () => {
  expect(machineSearch("Maker", "")).toEqual([]);
  const links = machineSearch("A & B", "Model #12");
  expect(links).toHaveLength(3);
  expect(new URL(links[0].google).searchParams.get("q")).toContain(
    '"A & B Model #12"',
  );
  expect(links[0].google).toMatch(/^https:\/\/www.google.com\/search\?q=/);
});
