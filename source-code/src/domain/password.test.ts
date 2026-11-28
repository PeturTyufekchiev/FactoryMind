import { describe, it, expect } from "vitest";
import { PASSWORD_LENGTH_MESSAGE, validateNewPassword } from "./password";
describe("New-password policy", () => {
  it("rejects empty and seven-character passwords with the Bulgarian message", () => {
    expect(validateNewPassword("")).toBe(PASSWORD_LENGTH_MESSAGE);
    expect(validateNewPassword("1234567")).toBe(PASSWORD_LENGTH_MESSAGE);
  });
  it("accepts exactly eight characters and preserves whitespace in passwords", () => {
    expect(validateNewPassword("12345678")).toBeNull();
    expect(validateNewPassword(" abcdef ")).toBeNull();
  });
  it("counts Unicode code points rather than UTF-16 units", () => {
    expect(validateNewPassword("😀😀😀😀")).toBe(PASSWORD_LENGTH_MESSAGE);
    expect(validateNewPassword("парола12")).toBeNull();
  });
  it("requires matching confirmation when it is supplied", () => {
    expect(validateNewPassword("12345678", "")).toBe(
      "Потвърдете новата парола.",
    );
    expect(validateNewPassword("12345678", "12345679")).toBe(
      "Паролите не съвпадат.",
    );
    expect(validateNewPassword("12345678", "12345678")).toBeNull();
  });
});
