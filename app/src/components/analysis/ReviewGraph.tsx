import { useEffect, useRef, useState } from "react";
import type { ReviewedMove, ReviewedPosition } from "@/lib/review";
import { formatWinRate } from "@/lib/evaluation";
import { turnAt } from "@/lib/notebook";
import { colorName } from "@/lib/points";
import { cn } from "@/lib/utils";

const HEIGHT = 112;
/** Around the plot: room for the marks at its ends and the axis' labels. */
const PAD = { left: 30, right: 8, top: 8, bottom: 18 };

/** The width of an element, kept up to date. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** What a move did, in words: what it cost, and the engine's instead. */
function moveVerdict(move: ReviewedMove): string {
  return [
    `−${formatWinRate(move.loss, false)}%`,
    move.missedMate !== null && `missed mate in ${move.missedMate}`,
    move.best !== null && `best ${move.best}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Black's win rate after each move of the game, its mistakes and blunders
 * marked. A click shows the position; the table of the
 * mistakes has the same figures. */
export function ReviewGraph({
  positions,
  ply,
  onSelectPly,
}: {
  positions: ReviewedPosition[];
  /** The board's place in the game; `null` off its moves. */
  ply: number | null;
  onSelectPly: (ply: number) => void;
}) {
  const { ref, width } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const last = positions.length - 1;
  const plotWidth = Math.max(1, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (p: number) => PAD.left + (p / Math.max(1, last)) * plotWidth;
  const y = (rate: number) => PAD.top + (1 - rate) * plotHeight;

  // A line for each run of known positions: a gap is not drawn over.
  let path = "";
  let open = false;
  for (const { ply: p, blackRate } of positions) {
    if (blackRate === null) {
      open = false;
      continue;
    }
    path += `${open ? "L" : "M"}${x(p).toFixed(1)} ${y(blackRate).toFixed(1)}`;
    open = true;
  }

  const plyAt = (e: React.PointerEvent | React.MouseEvent) => {
    const left = e.currentTarget.getBoundingClientRect().left;
    const p = ((e.clientX - left - PAD.left) / plotWidth) * last;
    return Math.max(0, Math.min(last, Math.round(p)));
  };
  const step = last > 60 ? 20 : last > 20 ? 10 : 5;
  const ticks = Array.from(
    { length: Math.floor(last / step) + 1 },
    (_, i) => i * step,
  );
  const shown = hover === null ? null : positions[hover];

  return (
    <div ref={ref} className="relative w-full" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label="Black's win rate after each move"
          className="block cursor-pointer touch-pan-y select-none"
          onPointerMove={(e) => setHover(plyAt(e))}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => onSelectPly(plyAt(e))}
        >
          {/* The whole plot takes the pointer, not only what is drawn. */}
          <rect width={width} height={HEIGHT} fill="transparent" />
          {[0, 0.5, 1].map((rate) => (
            <g key={rate}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(rate)}
                y2={y(rate)}
                className="stroke-border"
              />
              <text
                x={PAD.left - 6}
                y={y(rate)}
                textAnchor="end"
                dominantBaseline="central"
                className="fill-muted-foreground text-[10px] tabular-nums"
              >
                {rate * 100}
              </text>
            </g>
          ))}
          {ticks.map((t) => (
            <text
              key={t}
              x={x(t)}
              y={HEIGHT - 4}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px] tabular-nums"
            >
              {t}
            </text>
          ))}
          {ply !== null && (
            <line
              x1={x(ply)}
              x2={x(ply)}
              y1={PAD.top}
              y2={HEIGHT - PAD.bottom}
              strokeWidth={2}
              className="stroke-purple-500/60"
            />
          )}
          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={HEIGHT - PAD.bottom}
              className="stroke-muted-foreground/60"
            />
          )}
          <path
            d={path}
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="stroke-foreground"
          />
          {positions.map(
            ({ ply: p, blackRate, move }) =>
              move?.grade &&
              blackRate !== null && (
                <circle
                  key={p}
                  cx={x(p)}
                  cy={y(blackRate)}
                  r={move.grade === "blunder" ? 5 : 4}
                  strokeWidth={2}
                  className={cn(
                    "stroke-background",
                    move.grade === "blunder"
                      ? "fill-destructive"
                      : "fill-amber-500",
                  )}
                />
              ),
          )}
        </svg>
      )}
      {shown && (
        <div
          className={cn(
            "pointer-events-none absolute top-0 z-10 rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-sm",
            x(shown.ply) > width / 2 ? "-translate-x-full" : "",
          )}
          style={{
            left: x(shown.ply) + (x(shown.ply) > width / 2 ? -8 : 8),
          }}
        >
          <div className="font-medium tabular-nums">
            {shown.ply === 0
              ? "Start position"
              : `Move ${shown.ply}, ${colorName(turnAt(shown.ply - 1))}`}
          </div>
          <div className="text-muted-foreground tabular-nums">
            {shown.blackRate === null
              ? "Not analysed"
              : `Black ${formatWinRate(shown.blackRate, false)}%`}
          </div>
          {shown.move?.grade && <div>{moveVerdict(shown.move)}</div>}
        </div>
      )}
    </div>
  );
}
