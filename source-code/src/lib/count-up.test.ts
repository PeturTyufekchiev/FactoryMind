import { describe, expect, it } from "vitest";
import { formatCountFrame, parseCountTarget } from "./count-up";

describe("count-up parsing", () => {
  it("keeps the decimal comma, prefix and suffix of a percentage", () => {
    const target = parseCountTarget("64,3%");
    expect(target).toMatchObject({
      prefix: "",
      suffix: "%",
      value: 64.3,
      decimals: 1,
    });
    expect(formatCountFrame(target!, 0)).toBe("0,0%");
    expect(formatCountFrame(target!, 64.3)).toBe("64,3%");
  });

  it("keeps the thousands separator used in the original text", () => {
    const spaced = parseCountTarget("1 299 662");
    expect(spaced?.value).toBe(1299662);
    expect(formatCountFrame(spaced!, 1299662)).toBe("1 299 662");
    expect(formatCountFrame(spaced!, 4055)).toBe("4 055");

    const narrow = parseCountTarget("12 500 бр.");
    expect(formatCountFrame(narrow!, 12500)).toBe("12 500 бр.");
  });

  it("ignores text without a figure", () => {
    expect(parseCountTarget("—")).toBeNull();
    expect(parseCountTarget("")).toBeNull();
  });

  it("formats negative values", () => {
    const target = parseCountTarget("-5,23 пр.п.");
    expect(target?.value).toBe(-5.23);
    expect(formatCountFrame(target!, -5.23)).toBe("-5,23 пр.п.");
  });
});
