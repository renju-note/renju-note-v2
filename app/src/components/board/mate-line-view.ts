/** How Mate mode shows the mate on the board: only its next move, or all
 * its moves numbered from 1 (the game's own moves unnumbered), or numbered
 * on from the game's moves. */
export type MateLineView = "next" | "fromOne" | "continued";

export const MATE_LINE_VIEWS: readonly { id: MateLineView; label: string }[] = [
  { id: "next", label: "Next move" },
  { id: "fromOne", label: "Mate numbered from 1" },
  { id: "continued", label: "Numbered after the game" },
];
