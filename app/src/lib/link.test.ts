import { describe, expect, it } from "vitest";
import { linkMoves } from "./link";

describe("linkMoves", () => {
  it.each([
    ["#/h8h9h7", "h8h9h7"],
    ["#/H8H9H7", "H8H9H7"],
    ["#/h8%2Ch9%2ch7", "h8,h9,h7"],
    ["#/H8,H9,H7", "H8,H9,H7"],
    // Left for the loading to report.
    ["#/h8z9", "h8z9"],
    ["#/h8%", "h8%"],
  ])("takes the moves of %s", (hash, moves) => {
    expect(linkMoves(hash)).toBe(moves);
  });

  it("takes the game's moves of a Renju Note v1 link", () => {
    expect(linkMoves("#g:H8I9J10,c:2")).toBe("H8I9J10");
  });

  it.each(["", "#", "#/", "#g:", "#c:2", "#section"])(
    "finds no moves in %j",
    (hash) => {
      expect(linkMoves(hash)).toBeNull();
    },
  );
});
