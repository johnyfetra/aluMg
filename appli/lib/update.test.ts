import { describe, expect, it } from "vitest";
import { olderThan } from "./update";

describe("olderThan", () => {
  it("compare les versions nombre par nombre", () => {
    expect(olderThan("1.9", "1.12")).toBe(true);
    expect(olderThan("1.12", "1.12")).toBe(false);
    expect(olderThan("1.12.1", "1.12")).toBe(false);
    expect(olderThan("1.11", "1.12.0")).toBe(true);
    expect(olderThan("2", "1.12")).toBe(false);
  });
});
