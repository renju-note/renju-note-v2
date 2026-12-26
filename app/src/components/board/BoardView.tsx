import { useEffect, useState } from "react";
import type { PlayerDto, PointDto, StoneDto } from "@/engine/types";
import type { BoardMark } from "@/lib/board-marks";
import type { BoardSegment } from "@/lib/mate";
import { canHover } from "@/lib/pointer";
import { samePoint } from "@/lib/points";
import type { SegmentsView } from "@/lib/segments";
import { cn } from "@/lib/utils";
import { pointAt, VIEW_SIZE } from "./board-geometry";
import { boardTheme, type BoardColor } from "./board-theme";
import { BoardMarks, MarkHalos } from "./BoardMarks";
import { BoardSegments } from "./BoardSegments";
import {
  FocusedStone,
  ForbiddenPoints,
  HoverStone,
  LastMoveRing,
  LineStones,
  MateFinish,
  MoveHalos,
  PlacedStones,
} from "./BoardStones";
import { BoardDefs, BoardSurface } from "./BoardSurface";

export interface BoardViewProps {
  stones: StoneDto[];
  lastMove: PointDto | null;
  showNumbers: boolean;
  boardColor?: BoardColor;
  forbiddens: PointDto[];
  line: PointDto[];
  lineFirst: PlayerDto;
  lineStart: number;
  highlightFirst: boolean;
  /** Runs struck through in the colour of the line's first move: where a
   * mate on the board ends in a straight four or a five. */
  finish: BoardSegment[];
  marks: BoardMark[];
  /** The segments to draw under the stones, if any. */
  segments?: SegmentsView | null;
  hoverStone: PlayerDto | null;
  /** A point to point out (a hovered candidate), with the stone that would go there. */
  focus: { point: PointDto; player: PlayerDto } | null;
  onPlay: (p: PointDto) => void;
  /** The point under the cursor, as it changes (`null` off the board, and
   * always on touch). */
  onHoverPoint?: (p: PointDto | null) => void;
  /** The board itself (surface, grid and coordinates) blurred under a
   * white veil, the stones sharp over it: a position shown apart from the
   * game's. */
  veil?: boolean;
  /** The board's surface in its middle colour throughout, without the
   * gradient: for an image of few colours, such as a GIF's. */
  flat?: boolean;
}

/** The board as an SVG, which Save screenshot and Save animation render
 * too: each layer over those before it. */
export function BoardView({
  stones,
  lastMove,
  showNumbers,
  boardColor = "kaya",
  forbiddens,
  line,
  lineFirst,
  lineStart,
  highlightFirst,
  finish,
  marks,
  segments = null,
  hoverStone,
  focus,
  onPlay,
  onHoverPoint,
  veil = false,
  flat = false,
}: BoardViewProps) {
  const [hovered, setHovered] = useState<PointDto | null>(null);
  const theme = boardTheme(boardColor);

  useEffect(() => {
    onHoverPoint?.(hovered);
    // `hovered` is a new object on every move: report only a new point.
  }, [hovered?.x, hovered?.y, onHoverPoint]);

  const occupied = (p: PointDto) => stones.some((s) => samePoint(s.point, p));

  return (
    // The board colour under the translucent border: without it the page shows
    // through as a pale line at the board's edge.
    <div
      className={cn(
        "relative aspect-square w-full select-none overflow-hidden rounded-lg border shadow-sm",
        theme.borderClass,
      )}
      style={{ backgroundColor: theme.surface[1] }}
    >
      <svg
        viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
        className="block h-full w-full cursor-pointer touch-manipulation"
        onPointerMove={(e) => canHover(e) && setHovered(pointAt(e))}
        onPointerLeave={() => setHovered(null)}
        onClick={(e) => {
          const point = pointAt(e);
          if (point) onPlay(point);
        }}
        role="img"
        aria-label="15 by 15 Renju board"
      >
        <BoardDefs theme={theme} />
        <BoardSurface theme={theme} veil={veil} flat={flat} />

        {segments && <BoardSegments segments={segments} theme={theme} />}
        <MoveHalos
          lastMove={lastMove}
          lineFirst={highlightFirst ? (line[0] ?? null) : null}
        />
        <MarkHalos marks={marks} />

        <PlacedStones stones={stones} showNumbers={showNumbers} />
        {lastMove && (
          <LastMoveRing lastMove={lastMove} showNumbers={showNumbers} />
        )}
        {forbiddens.length > 0 && <ForbiddenPoints points={forbiddens} />}

        <LineStones line={line} first={lineFirst} start={lineStart} />
        {finish.length > 0 && <MateFinish segments={finish} />}
        <BoardMarks marks={marks} />

        {hoverStone && hovered && !occupied(hovered) && (
          <HoverStone point={hovered} player={hoverStone} />
        )}
        {focus && <FocusedStone {...focus} />}
      </svg>
    </div>
  );
}
