import { describe, it, expect } from "vitest";
import { missingPasswordRules, validateNewPassword } from "./password";
const ids = (p: string) => missingPasswordRules(p).map((r) => r.id);
describe("New-password policy", () => {
  it("lists every missing rule in Bulgarian", () => {
    expect(ids("")).toEqual(["length", "lower", "upper", "digit", "symbol"]);
    expect(validateNewPassword("abcdefgh")).toBe(
      "Паролата трябва да съдържа: главна буква, цифра, символ (напр. ! ? # -).",
    );
    expect(validateNewPassword("Abc1!xy")).toBe(
      "Паролата трябва да съдържа: минимум 8 символа.",
    );
  });
  it("accepts a password that meets every rule and preserves whitespace", () => {
    expect(validateNewPassword("Abcdef1!")).toBeNull();
    expect(validateNewPassword(" Abc de1! ")).toBeNull();
  });
  it("counts Unicode code points and Cyrillic letters", () => {
    expect(ids("😀😀😀😀")).toContain("length");
    expect(validateNewPassword("Парола12!")).toBeNull();
    expect(ids("парола12!")).toEqual(["upper"]);
  });
  it("does not count spaces as a symbol", () => {
    expect(ids("Abcdef 12")).toEqual(["symbol"]);
  });
  it("refuses passwords that bcrypt would cut at 72 bytes", () => {
    expect(validateNewPassword("Aa1!" + "x".repeat(68))).toBeNull();
    expect(validateNewPassword("Aa1!" + "x".repeat(69))).toContain("твърде дълга");
    expect(validateNewPassword("Aa1!" + "я".repeat(35))).toContain("твърде дълга");
  });
  it("requires matching confirmation when it is supplied", () => {
    expect(validateNewPassword("Abcdef1!", "")).toBe(
      "Потвърдете новата парола.",
    );
    expect(validateNewPassword("Abcdef1!", "Abcdef1?")).toBe(
      "Паролите не съвпадат.",
    );
    expect(validateNewPassword("Abcdef1!", "Abcdef1!")).toBeNull();
  });
});
