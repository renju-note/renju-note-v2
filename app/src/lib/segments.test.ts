import { describe, expect, it } from "vitest";
import type { PlayerDto, StoneDto } from "@/engine/types";
import { pointToNotation } from "@/lib/points";
import { segmentsView } from "./segments";

/** Stones as "H8 I8", of each colour. */
function stones(black: string, white = ""): StoneDto[] {
  const parse = (text: string, player: PlayerDto): StoneDto[] =>
    text
      .split(" ")
      .filter(Boolean)
      .map((s) => ({
        point: { x: s.charCodeAt(0) - 65, y: Number(s.slice(1)) - 1 },
        player,
        moveNumber: 0,
      }));
  return [...parse(black, "black"), ...parse(white, "white")];
}

/** The runs as "black E8-L8 2", with "+" where several segments overlap
 * and "=" where the other colour has a run too. */
function runs(position: StoneDto[]): string[] {
  return segmentsView(position)
    .runs.map(
      (r) =>
        `${r.player} ${pointToNotation(r.from)}-${pointToNotation(r.to)} ${r.stones}` +
        (r.several ? "+" : "") +
        (r.shared ? "=" : ""),
    )
    .sort();
}

function point(position: StoneDto[], at: string) {
  const found = segmentsView(position).points.find(
    (p) => pointToNotation(p.point) === at,
  );
  return found && [found.black, found.white];
}

describe("runs", () => {
  it("has none for stones alone on their lines", () => {
    expect(runs(stones("H8", "I10"))).toEqual([]);
  });

  it("spans every five an open two can become, denser in the middle", () => {
    expect(runs(stones("H8 I8"))).toEqual([
      "black E8-F8 2",
      "black F8-K8 2+",
      "black K8-L8 2",
    ]);
  });

  it("stops at the other colour's stones", () => {
    expect(runs(stones("H8 I8 J8", "G8"))).toEqual(["black H8-L8 3"]);
  });

  it("has none where no five fits", () => {
    expect(runs(stones("H8 I8", "G8 K8"))).toEqual([]);
  });

  it("stops at the edge of the board", () => {
    expect(runs(stones("A1 B1"))).toEqual(["black A1-E1 2"]);
  });

  it("follows the diagonals both ways", () => {
    expect(runs(stones("A1 B2", "A15 B14"))).toEqual([
      "black A1-E5 2",
      "white A15-E11 2",
    ]);
  });

  it("leaves out Black's overlines, not White's", () => {
    // E8-I8 has J8 right after it, and F8-J8 has E8 right before it.
    expect(runs(stones("E8 J8 I8", "D8 K8"))).toEqual([]);
    expect(runs(stones("D8 K8", "E8 J8 I8"))).toEqual([
      "white E8-F8 2",
      "white F8-I8 2+",
      "white I8-J8 2",
    ]);
  });

  it("marks where both colours have a run", () => {
    expect(runs(stones("A8 B8", "G8 H8"))).toContain("black D8-E8 2=");
  });
});

describe("points", () => {
  it("counts the squares of the stones, over empty points only", () => {
    const three = stones("H8 I8 J8", "G8");
    expect(point(three, "K8")?.[0]).toBeGreaterThanOrEqual(9);
    expect(point(three, "H8")).toBeUndefined();
  });

  it("counts both colours at a point", () => {
    // Through E1: A1-E1 with two black stones, and E1-E5 with a white one.
    expect(point(stones("A1 B1", "E5"), "E1")).toEqual([4, 1]);
  });

  it("has none far from any stone", () => {
    expect(point(stones("A1"), "O15")).toBeUndefined();
  });
});
