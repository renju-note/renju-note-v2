import type { SegmentPoint, SegmentRun, SegmentsView } from "@/lib/segments";
import type { BoardTheme } from "./board-theme";
import { CELL, posX, posY } from "./board-geometry";

/** A run's width by its number of stones: two, three, four and more. */
function runWidth(stones: number): number {
  if (stones <= 2) return CELL * 0.11;
  return stones === 3 ? CELL * 0.23 : CELL * 0.35;
}

/** A point's worth drawn in full size. */
const FULL_POINT = 40;
const MAX_POINT_RADIUS = CELL * 0.42;
/** Points smaller than this are left out. */
const MIN_POINT_RADIUS = CELL * 0.075;
/** Points smaller than this are too small to read as a pie: in the colour
 * worth more alone. */
const MIN_PIE_RADIUS = CELL * 0.18;

/** The segments overlay, under the stones: the lines where a five can still
 * be made, wider with more stones, and what the empty points are worth. */
export function BoardSegments({
  segments,
  theme,
}: {
  segments: SegmentsView;
  theme: BoardTheme;
}) {
  return (
    <g pointerEvents="none">
      {segments.runs.map((run) => (
        <Run
          key={`${run.player}-${run.from.x}-${run.from.y}-${run.to.x}-${run.to.y}`}
          run={run}
          colors={theme.segments}
        />
      ))}
      <g opacity={0.8}>
        {segments.points.map((p) => (
          <Point
            key={`${p.point.x}-${p.point.y}`}
            worth={p}
            colors={theme.segments}
          />
        ))}
      </g>
    </g>
  );
}

function Run({
  run,
  colors,
}: {
  run: SegmentRun;
  colors: BoardTheme["segments"];
}) {
  const x1 = posX(run.from.x);
  const y1 = posY(run.from.y);
  const x2 = posX(run.to.x);
  const y2 = posY(run.to.y);
  const width = runWidth(run.stones);
  // Beside the other colour's run where both have one: each on its side.
  const length = Math.hypot(x2 - x1, y2 - y1);
  const side = run.player === "black" ? 1 : -1;
  const offset = run.shared ? (side * (width + 1)) / 2 : 0;
  const ox = (-(y2 - y1) / length) * offset;
  const oy = ((x2 - x1) / length) * offset;
  return (
    <line
      x1={x1 + ox}
      y1={y1 + oy}
      x2={x2 + ox}
      y2={y2 + oy}
      stroke={colors[run.player]}
      strokeOpacity={run.several ? 0.9 : 0.55}
      strokeWidth={width}
    />
  );
}

function Point({
  worth: { point, black, white },
  colors,
}: {
  worth: SegmentPoint;
  colors: BoardTheme["segments"];
}) {
  const total = black + white;
  const r = MAX_POINT_RADIUS * Math.min(1, Math.sqrt(total / FULL_POINT));
  if (r < MIN_POINT_RADIUS) return null;
  const cx = posX(point.x);
  const cy = posY(point.y);
  const pie = black > 0 && white > 0 && r >= MIN_PIE_RADIUS;
  // Black's share clockwise from the top, over a circle of White's.
  const share = black / total;
  const angle = 2 * Math.PI * share;
  const x = cx + r * Math.sin(angle);
  const y = cy - r * Math.cos(angle);
  return (
    <>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={!pie && black >= white ? colors.black : colors.white}
      />
      {pie && (
        <path
          d={`M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`}
          fill={colors.black}
        />
      )}
    </>
  );
}
