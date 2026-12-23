import { expect, test } from "vitest";
import { countOf } from "./format";

test("counts one thing in the singular and any other number in the plural", () => {
  expect(countOf(1, "move")).toBe("1 move");
  expect(countOf(0, "move")).toBe("0 moves");
  expect(countOf(1234, "game")).toBe(`${(1234).toLocaleString()} games`);
});
