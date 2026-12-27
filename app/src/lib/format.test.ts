import { describe, expect, it, test } from "vitest";
import { countOf, formatCount, formatProbability } from "./format";

test("counts one thing in the singular and any other number in the plural", () => {
  expect(countOf(1, "move")).toBe("1 move");
  expect(countOf(0, "move")).toBe("0 moves");
  expect(countOf(1234, "game")).toBe(`${(1234).toLocaleString()} games`);
});

describe("formatProbability", () => {
  it.each([
    [0, "<1%"],
    [0.0099, "<1%"],
    [0.01, "1%"],
    [0.416, "42%"],
    [1, "100%"],
  ])("%d is %s", (p, text) => {
    expect(formatProbability(p)).toBe(text);
  });
});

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
