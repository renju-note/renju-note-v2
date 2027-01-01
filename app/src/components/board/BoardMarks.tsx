import type { PlayerDto } from "@/engine/types";
import type { BoardMark } from "@/lib/board-marks";
import { CELL, posX, posY, STONE_RADIUS } from "./board-geometry";

const DOT_RADIUS = CELL * 0.12;

/** The marks' halos (the Engine's candidates' backgrounds): blue for
 * Black's moves, green for White's. */
const HALO_RGB: Record<PlayerDto, string> = {
  black: "96, 168, 255",
  white: "96, 208, 128",
};

/** A mark's own circle, over its halo: the stone colour of the player it
 * is for. */
const MARK_RGB: Record<PlayerDto, [number, number, number]> = {
  black: [16, 16, 16],
  white: [248, 248, 248],
};

/** The opacity of a mark's circle at `strength` (0 to 1). */
function markAlpha(strength: number): number {
  return (40 + 110 * strength) / 255;
}

/** The colour a mark for `player` shows at full strength: its circle over
 * its opaque halo, as the Engine's best candidate looks. */
function strongestMarkColor(player: PlayerDto): string {
  const a = markAlpha(1);
  const halo = HALO_RGB[player].split(",").map(Number);
  const rgb = MARK_RGB[player].map((c, i) =>
    Math.round(a * c + (1 - a) * halo[i]),
  );
  return `rgb(${rgb.join(", ")})`;
}

/** The halos of the marks with a strength, under the stones. */
export function MarkHalos({ marks }: { marks: BoardMark[] }) {
  return marks.map((m) => {
    if (m.strength === null) return null;
    const alpha = 0.3 + 0.7 * m.strength;
    const fill = `rgba(${HALO_RGB[m.player]}, ${alpha.toFixed(3)})`;
    const r = m.dot ? DOT_RADIUS : CELL * 0.5 * m.size;
    return (
      <circle
        key={`halo-${m.point.x}-${m.point.y}`}
        cx={posX(m.point.x)}
        cy={posY(m.point.y)}
        r={r}
        fill={fill}
      />
    );
  });
}

/** An engine's candidates, the notebook's variations or the database's next
 * moves on the board. */
export function BoardMarks({ marks }: { marks: BoardMark[] }) {
  return (
    <g pointerEvents="none">
      {marks.map((m) => (
        <Mark key={`mark-${m.point.x}-${m.point.y}`} mark={m} />
      ))}
    </g>
  );
}

function Mark({ mark }: { mark: BoardMark }) {
  const cx = posX(mark.point.x);
  const cy = posY(mark.point.y);
  const base = mark.strength === null ? 0.47 : markAlpha(mark.strength);
  // A dot is small: drawn darker to stay visible.
  const alpha = mark.dot ? base + 0.25 : base;
  const isBlack = mark.player === "black";
  const fill = `rgba(${MARK_RGB[mark.player].join(", ")}, ${alpha.toFixed(3)})`;
  if (mark.dot) {
    return <circle cx={cx} cy={cy} r={DOT_RADIUS} fill={fill} />;
  }
  const r = STONE_RADIUS * mark.size;
  if (mark.pie) {
    return <PieMark cx={cx} cy={cy} r={r} pie={mark.pie} text={mark.text} />;
  }
  if (mark.outline) {
    return <OutlineMark cx={cx} cy={cy} r={r} mark={mark} />;
  }
  const textColor = isBlack ? "#ffffff" : "#101010";
  // A rate ("1.2", "≤12.3") in the size of "12.3"; a short label
  // (a candidate's number) larger.
  const mainSize =
    mark.text.length > 3 || mark.text.includes(".") ? CELL * 0.29 : CELL * 0.39;
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={fill}
        stroke={isBlack ? "none" : `rgba(16, 16, 16, ${alpha.toFixed(3)})`}
        strokeWidth={1}
      />
      {mark.sub ? (
        <>
          <text
            x={cx}
            y={cy - CELL * 0.1}
            fill={textColor}
            fontSize={mainSize}
            fontWeight={600}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {mark.text}
          </text>
          <text
            x={cx}
            y={cy + CELL * 0.21}
            fill={textColor}
            fontSize={CELL * 0.23}
            fontWeight={500}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {mark.sub}
          </text>
        </>
      ) : (
        <text
          x={cx}
          y={cy}
          fill={textColor}
          fontSize={mainSize}
          fontWeight={600}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {mark.text}
        </text>
      )}
    </g>
  );
}

const CROSS_COLOR = "#dc2626";

/** A ring in the player's colour, or a red cross; edged, to stand out from
 * any board. */
function OutlineMark({
  cx,
  cy,
  r,
  mark,
}: {
  cx: number;
  cy: number;
  r: number;
  mark: BoardMark;
}) {
  const cross = mark.outline === "cross";
  const arm = r * 0.8;
  const d = cross
    ? `M ${cx - arm} ${cy - arm} L ${cx + arm} ${cy + arm} M ${cx - arm} ${cy + arm} L ${cx + arm} ${cy - arm}`
    : `M ${onCircle(cx, cy, r, 0)} A ${r} ${r} 0 1 1 ${onCircle(cx, cy, r, 0.5)} A ${r} ${r} 0 1 1 ${onCircle(cx, cy, r, 0)} Z`;
  const edge =
    cross || mark.player === "black"
      ? "rgba(255, 255, 255, 0.7)"
      : "rgba(16, 16, 16, 0.6)";
  const width = CELL * 0.09;
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={edge} strokeWidth={width + CELL * 0.05} />
      <path
        d={d}
        stroke={cross ? CROSS_COLOR : strongestMarkColor(mark.player)}
        strokeWidth={width}
      />
    </g>
  );
}

/** A mark by itself, as it is on the board: for a legend beside text. */
export function MarkIcon({ mark }: { mark: BoardMark }) {
  const x = posX(mark.point.x) - CELL / 2;
  const y = posY(mark.point.y) - CELL / 2;
  return (
    <svg
      viewBox={`${x} ${y} ${CELL} ${CELL}`}
      className="size-6 shrink-0"
      aria-hidden
    >
      <MarkHalos marks={[mark]} />
      <BoardMarks marks={[mark]} />
    </svg>
  );
}

/** The colours of a pie mark's results: Black's wins and White's in the
 * colours of the Engine's best candidate for Black and for White; draws
 * grey. */
const PIE_COLORS = {
  black: strongestMarkColor("black"),
  draw: "rgb(150, 150, 150)",
  white: strongestMarkColor("white"),
} as const;

/** The point at `turn` (a fraction of a turn, clockwise from the top) on
 * the circle of radius `r` around (`cx`, `cy`). */
function onCircle(cx: number, cy: number, r: number, turn: number): string {
  const a = 2 * Math.PI * turn;
  return `${(cx + r * Math.sin(a)).toFixed(2)} ${(cy - r * Math.cos(a)).toFixed(2)}`;
}

/** A pie of results, clockwise from the top: Black's wins, draws, White's
 * wins; with `text` (a number of games) in the middle when it fits. */
function PieMark({
  cx,
  cy,
  r,
  pie,
  text,
}: {
  cx: number;
  cy: number;
  r: number;
  pie: { black: number; draw: number; white: number };
  text: string;
}) {
  const total = pie.black + pie.draw + pie.white;
  const parts = (["black", "draw", "white"] as const)
    .map((k) => ({ k, share: total > 0 ? pie[k] / total : 0 }))
    .filter((p) => p.share > 0);
  let from = 0;
  const wedges = parts.map(({ k, share }) => {
    const to = from + share;
    const d =
      share >= 1
        ? null
        : `M ${cx} ${cy} L ${onCircle(cx, cy, r, from)} A ${r} ${r} 0 ${
            share > 0.5 ? 1 : 0
          } 1 ${onCircle(cx, cy, r, to)} Z`;
    from = to;
    return d === null ? (
      <circle key={k} cx={cx} cy={cy} r={r} fill={PIE_COLORS[k]} />
    ) : (
      <path key={k} d={d} fill={PIE_COLORS[k]} />
    );
  });
  // Large enough for three characters.
  const fontSize = Math.min(CELL * 0.3, r * 0.75);
  return (
    <g>
      {total > 0 ? (
        wedges
      ) : (
        // No result known: an empty pie.
        <circle cx={cx} cy={cy} r={r} fill="rgba(248, 248, 248, 0.6)" />
      )}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="rgba(16, 16, 16, 0.55)"
        strokeWidth={1}
      />
      {text && r >= CELL * 0.27 && (
        <text
          x={cx}
          y={cy}
          fill="#ffffff"
          stroke="rgba(16, 16, 16, 0.75)"
          strokeWidth={2.4}
          paintOrder="stroke"
          fontSize={fontSize}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {text}
        </text>
      )}
    </g>
  );
}
