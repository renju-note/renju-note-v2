/** The arrows under the board, and their keys. */
export type NavKind = "first" | "undo" | "redo" | "last";

/** The step of `kind` from `step` on a line of `length` moves. */
export function navTarget(kind: NavKind, step: number, length: number): number {
  switch (kind) {
    case "first":
      return 0;
    case "undo":
      return step - 1;
    case "redo":
      return step + 1;
    case "last":
      return length;
  }
}
