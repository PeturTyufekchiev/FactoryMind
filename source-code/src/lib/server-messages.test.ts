import { describe, expect, it } from "vitest";
import { plainMessage } from "./server-messages";

describe("what a person reads when the server refuses", () => {
  it("names what it knows and leaves its own sentences alone", () => {
    expect(plainMessage("Insufficient stock for part 3")).toBe("Няма толкова свободна наличност от тази част.");
    expect(plainMessage("Попълнете основните полета.")).toBe("Попълнете основните полета.");
    expect(plainMessage("")).toBe("");
  });
  it("explains an unknown answer and keeps the reason", () => {
    const text = plainMessage("internal failure");
    expect(text).toBe("Нещо се обърка. Опитайте отново. (internal failure)");
    // Passing twice, once where it is thrown and once where it is shown, changes nothing.
    expect(plainMessage(text)).toBe(text);
  });
});
