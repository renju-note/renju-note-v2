import { expect, it } from "vitest";
import { bookMarks } from "./board-marks";
import type { BookPosition, OtherMove } from "./book";

it("draws each kind of winner's move in the playbook apart", () => {
  const other = (x: number, verdict: OtherMove["verdict"]) => ({
    point: { x, y: 0 },
    verdict,
  });
  const book: BookPosition = {
    kind: "win",
    opening: { id: "D4", japanese: "花月", name: "Kagetsu", winner: "black" },
    move: { point: { x: 0, y: 0 }, longest: 9, positions: 2, difficulty: 1 },
    choice: {
      miss: 50,
      others: [other(1, "mate"), other(2, "good"), other(3, "none")],
    },
  };
  const [proven, mate, good, none] = bookMarks(book, "black");
  expect([proven, mate, good, none].map((m) => m.text)).toEqual([
    "",
    "",
    "?",
    "!",
  ]);
  expect([proven, mate, good, none].map((m) => m.warning)).toEqual([
    false,
    false,
    false,
    true,
  ]);
  for (const other of [mate, good, none]) {
    expect(other.size).toBeLessThan(proven.size);
  }
});
