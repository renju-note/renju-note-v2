import type { PlayerDto, PointDto, StoneDto } from "@/engine/types";
import type { BoardSegment } from "@/lib/mate";
import { opponentOf } from "@/lib/points";
import { CELL, posX, posY, STONE_RADIUS } from "./board-geometry";

/** The stones of a line not played, to a stone's. */
const LINE_SCALE = 0.85;

/** Under the stones: the last move's halo, and that of the first move of a
 * line when `lineFirst` is given. */
export function MoveHalos({
  lastMove,
  lineFirst,
}: {
  lastMove: PointDto | null;
  lineFirst: PointDto | null;
}) {
  return (
    <>
      {lastMove && (
        <circle
          cx={posX(lastMove.x)}
          cy={posY(lastMove.y)}
          r={CELL * 0.5}
          fill="rgba(255, 176, 96, 0.75)"
        />
      )}
      {lineFirst && (
        <circle
          cx={posX(lineFirst.x)}
          cy={posY(lineFirst.y)}
          r={CELL * 0.5 * LINE_SCALE}
          fill="rgba(192, 152, 240, 0.9)"
        />
      )}
    </>
  );
}

/** The stones played, and those added outside the moves. */
export function PlacedStones({
  stones,
  showNumbers,
}: {
  stones: StoneDto[];
  showNumbers: boolean;
}) {
  return (
    <g filter="url(#stone-shadow)">
      {stones.map((s) => {
        const cx = posX(s.point.x);
        const cy = posY(s.point.y);
        const isBlack = s.player === "black";
        return (
          <g key={`${s.point.x}-${s.point.y}`}>
            <circle
              cx={cx}
              cy={cy}
              r={STONE_RADIUS}
              fill={isBlack ? "url(#stone-black)" : "url(#stone-white)"}
              stroke={isBlack ? "#050505" : "#2b2b2b"}
              strokeWidth={isBlack ? 0.6 : 1.1}
            />
            {/* Stones added outside the moves (numbered 0) have none. */}
            {showNumbers && s.moveNumber > 0 && (
              <text
                x={cx}
                y={cy}
                fill={isBlack ? "#f8f8f8" : "#141414"}
                fontSize={s.moveNumber >= 100 ? CELL * 0.33 : CELL * 0.4}
                fontWeight={600}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {s.moveNumber}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** The ring around the last move, with a dot in its middle where it has no
 * number. */
export function LastMoveRing({
  lastMove,
  showNumbers,
}: {
  lastMove: PointDto;
  showNumbers: boolean;
}) {
  return (
    <g pointerEvents="none">
      <circle
        cx={posX(lastMove.x)}
        cy={posY(lastMove.y)}
        r={STONE_RADIUS + CELL * 0.04}
        fill="none"
        stroke="#ffb060"
        strokeWidth={CELL * 0.08}
      />
      {!showNumbers && (
        <circle
          cx={posX(lastMove.x)}
          cy={posY(lastMove.y)}
          r={STONE_RADIUS * 0.28}
          fill="#e03030"
        />
      )}
    </g>
  );
}

/** The crosses on Black's forbidden points. */
export function ForbiddenPoints({ points }: { points: PointDto[] }) {
  return (
    <g
      stroke="#e03030"
      strokeWidth={2.2}
      strokeLinecap="round"
      pointerEvents="none"
    >
      {points.map((p) => {
        const cx = posX(p.x);
        const cy = posY(p.y);
        const d = CELL * 0.2;
        return (
          <g key={`f-${p.x}-${p.y}`}>
            <line x1={cx - d} y1={cy - d} x2={cx + d} y2={cy + d} />
            <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} />
          </g>
        );
      })}
    </g>
  );
}

/** A line from the board's position (a principal variation or a mate), as
 * stones to be seen through. */
export function LineStones({
  line,
  first,
  start,
}: {
  line: PointDto[];
  /** Who plays the first move. */
  first: PlayerDto;
  /** The first move's number. */
  start: number;
}) {
  return (
    <g pointerEvents="none">
      {line.map((p, idx) => {
        const player = idx % 2 === 0 ? first : opponentOf(first);
        const isBlack = player === "black";
        const cx = posX(p.x);
        const cy = posY(p.y);
        const num = start + idx;
        return (
          <g key={`line-${idx}-${p.x}-${p.y}`}>
            <circle
              cx={cx}
              cy={cy}
              r={STONE_RADIUS * LINE_SCALE}
              fill={
                isBlack ? "rgba(16, 16, 16, 0.62)" : "rgba(248, 248, 248, 0.72)"
              }
              stroke={
                isBlack ? "rgba(16, 16, 16, 0.75)" : "rgba(24, 24, 24, 0.65)"
              }
              strokeWidth={1}
            />
            <text
              x={cx}
              y={cy}
              fill={isBlack ? "#ffffff" : "#111111"}
              fontSize={CELL * 0.38}
              fontWeight={600}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {num}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Where a mate ends: its straight four or five struck through. */
export function MateFinish({ segments }: { segments: BoardSegment[] }) {
  return (
    <g
      stroke="rgba(160, 112, 240, 0.6)"
      strokeWidth={CELL * 0.2}
      strokeLinecap="round"
      pointerEvents="none"
    >
      {segments.map((seg) => (
        <line
          key={`finish-${seg.from.x}-${seg.from.y}-${seg.to.x}-${seg.to.y}`}
          x1={posX(seg.from.x)}
          y1={posY(seg.from.y)}
          x2={posX(seg.to.x)}
          y2={posY(seg.to.y)}
        />
      ))}
    </g>
  );
}

/** The stone a click would play or add. */
export function HoverStone({
  point,
  player,
}: {
  point: PointDto;
  player: PlayerDto;
}) {
  const isBlack = player === "black";
  return (
    <circle
      cx={posX(point.x)}
      cy={posY(point.y)}
      r={STONE_RADIUS}
      fill={isBlack ? "rgba(16, 16, 16, 0.35)" : "rgba(248, 248, 248, 0.45)"}
      stroke={isBlack ? "rgba(16, 16, 16, 0.4)" : "rgba(32, 32, 32, 0.4)"}
      strokeWidth={1}
      pointerEvents="none"
    />
  );
}

/** A point pointed out: a stone to be seen through, in a ring. */
export function FocusedStone({
  point,
  player,
}: {
  point: PointDto;
  player: PlayerDto;
}) {
  return (
    <g pointerEvents="none">
      <circle
        cx={posX(point.x)}
        cy={posY(point.y)}
        r={STONE_RADIUS}
        fill={
          player === "black"
            ? "rgba(16, 16, 16, 0.55)"
            : "rgba(248, 248, 248, 0.7)"
        }
      />
      <circle
        cx={posX(point.x)}
        cy={posY(point.y)}
        r={STONE_RADIUS + 3}
        fill="none"
        stroke="#2563eb"
        strokeWidth={3}
      />
    </g>
  );
}
