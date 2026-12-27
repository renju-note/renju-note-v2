import type { GameResultDto } from "@/engine/types";

/** `n` things, such as `1 move` and `1,234 moves`: `noun` is the singular,
 * whose plural takes an s. */
export function countOf(n: number, noun: string): string {
  return `${n.toLocaleString()} ${n === 1 ? noun : `${noun}s`}`;
}

/** A count in short: as it is below 1,000, then in thousands (`1.2k`) and
 * millions (`2.3m`). */
export function formatCount(n: number): string {
  if (n < 1_000) return String(n);
  // From 999,950 on, thousands would round to "1000.0k".
  return n < 999_950
    ? `${(n / 1_000).toFixed(1)}k`
    : `${(n / 1_000_000).toFixed(1)}m`;
}

export function abbreviateNodes(n: number): string {
  if (n < 1_000) return String(n);
  if (n < 1_000_000) return `${Math.floor(n / 1_000)}k`;
  return `${Math.floor(n / 1_000_000)}m`;
}

/** A count in at most three characters: `987`, `12k`. */
export function compactCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${Math.round(n / 1000)}k`;
}

/** The share of `part` in `total`, as a whole percentage. */
export function percent(part: number, total: number): string {
  return total > 0 ? `${Math.round((100 * part) / total)}%` : "–";
}

/** A probability (0 to 1) as a whole percentage, `<1%` when it is less. */
export function formatProbability(p: number): string {
  return p < 0.01 ? "<1%" : `${Math.round(100 * p)}%`;
}

/** A game's result as records have it. */
export function resultText(r: GameResultDto): string {
  switch (r) {
    case "black":
      return "1–0";
    case "white":
      return "0–1";
    case "draw":
      return "½–½";
    default:
      return "?";
  }
}
