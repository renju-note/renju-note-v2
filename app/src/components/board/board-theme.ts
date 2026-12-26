import type { PlayerDto } from "@/engine/types";

export type BoardColor = "kaya" | "matcha" | "washi";

export interface BoardTheme {
  id: BoardColor;
  label: string;
  /** Three-stop diagonal gradient across the board surface. */
  surface: readonly [string, string, string];
  /** Grid lines, star points and coordinate labels. */
  grid: string;
  /** Stone drop-shadow tint. */
  shadow: string;
  /** Each colour's segments (the Segments overlay). */
  segments: Readonly<Record<PlayerDto, string>>;
  /** Outer frame border class. */
  borderClass: string;
}

export const BOARD_COLORS: readonly BoardTheme[] = [
  {
    id: "kaya",
    label: "Kaya",
    surface: ["#e8c87e", "#dcb35c", "#cfa047"],
    grid: "#4a3714",
    shadow: "#2a1d08",
    segments: { black: "#2563eb", white: "#16965a" },
    borderClass: "border-amber-900/25",
  },
  {
    id: "matcha",
    label: "Matcha",
    surface: ["#7fa38d", "#6f937d", "#5f846e"],
    grid: "#1c2e23",
    shadow: "#132118",
    segments: { black: "#1e40af", white: "#a7f3a0" },
    borderClass: "border-emerald-950/25",
  },
  {
    id: "washi",
    label: "Washi",
    surface: ["#e2dacb", "#d8cfbe", "#cfc5b2"],
    grid: "#3a332a",
    shadow: "#2e261c",
    segments: { black: "#2563eb", white: "#16965a" },
    borderClass: "border-stone-700/25",
  },
];

export function boardTheme(id: BoardColor): BoardTheme {
  return BOARD_COLORS.find((c) => c.id === id) ?? BOARD_COLORS[0];
}
