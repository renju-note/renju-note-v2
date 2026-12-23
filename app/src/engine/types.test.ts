import { describe, expect, it } from "vitest";
import { formatCount } from "./types";

describe("formatCount", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1_000, "1.0k"],
    [1_234, "1.2k"],
    [999_949, "999.9k"],
    // Rounds up to the next unit, not to "1000.0k".
    [999_950, "1.0m"],
    [2_345_678, "2.3m"],
    [1_234_567_890, "1234.6m"],
  ])("shortens %d to %s", (n, text) => {
    expect(formatCount(n)).toBe(text);
  });
});
