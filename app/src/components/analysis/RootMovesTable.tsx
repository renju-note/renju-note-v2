import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PointDto, RootMoveDto } from "@/engine/types";
import {
  compareRootMoves,
  dotMoveFn,
  formatMoveValue,
  formatWinRate,
} from "@/lib/evaluation";
import { formatCount } from "@/lib/format";
import { pointToNotation } from "@/lib/points";
import { canHover } from "@/lib/pointer";
import { cn } from "@/lib/utils";

const MAX_CANDIDATE_ROWS = 10;

export interface RootMovesTableProps {
  rootMoves: RootMoveDto[];
  /** The position's only move: the one row when there are no root moves. */
  onlyMove: PointDto | null;
  /** Whether the search read several root moves exactly (`multipv`). */
  multipv: boolean;
  /** The hovered candidate, to mark on the board. */
  onHoverMove: (point: PointDto | null) => void;
  /** The board point under the cursor: its row, if any, is shown as
   * hovered, with its popup over the table. */
  boardFocus: PointDto | null;
}

interface Row {
  rank: number;
  point: PointDto;
  /** What the search found of the move; `null` for an only move, which is
   * not searched. */
  move: RootMoveDto | null;
}

const pointKey = (p: PointDto) => `${p.x}-${p.y}`;

/**
 * Whether the engine said how a move's nodes split (external alpha-beta
 * engines do not).
 */
const hasSplit = (m: RootMoveDto) =>
  m.split.tree + m.split.quiescence + m.split.mate > 0;

/**
 * The root candidates the board draws with a label (`dotMoveFn`), ranked by
 * `compareRootMoves`. A hovered row shows the candidate's
 * details next to the cursor and marks its point on the board. On touch, a
 * tap on a row opens and closes the details its columns lack, under it.
 * An only move the engine did not search is a row without figures.
 */
export function RootMovesTable({
  rootMoves,
  onlyMove,
  multipv,
  onHoverMove,
  boardFocus,
}: RootMovesTableProps) {
  /** The hovered row by position, so it follows reordering under the cursor. */
  const [hovered, setHovered] = useState<{
    index: number;
    x: number;
    y: number;
  } | null>(null);

  /** The row opened by a tap, by point, so it stays open when reordered. */
  const [expanded, setExpanded] = useState<string | null>(null);
  /** Whether a finger pressed last: not every browser says so on a click. */
  const touched = useRef(false);

  const isDot = dotMoveFn(rootMoves, multipv);
  const ranked = rootMoves
    .filter((m) => !isDot(m))
    .sort(compareRootMoves(multipv));
  const rows: Row[] = ranked.slice(0, MAX_CANDIDATE_ROWS).map((m, i) => ({
    rank: i + 1,
    point: m.point,
    move: m,
  }));
  if (rootMoves.length === 0 && onlyMove) {
    rows.push({ rank: 1, point: onlyMove, move: null });
  }
  const hoveredRow = hovered ? rows[hovered.index] : undefined;
  const hoveredPoint = hoveredRow?.point ?? null;

  /** The row of the board's hovered point, while no row is hovered. */
  const focusedIndex =
    hovered || !boardFocus
      ? -1
      : rows.findIndex(
          (r) => r.point.x === boardFocus.x && r.point.y === boardFocus.y,
        );
  const focusedRow = focusedIndex >= 0 ? rows[focusedIndex] : undefined;
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);
  const [focusedRect, setFocusedRect] = useState<DOMRect | null>(null);

  useLayoutEffect(() => {
    const el = focusedIndex >= 0 ? rowRefs.current[focusedIndex] : null;
    setFocusedRect(el ? el.getBoundingClientRect() : null);
  }, [focusedIndex]);

  useEffect(() => {
    onHoverMove(hoveredPoint);
  }, [hoveredPoint?.x, hoveredPoint?.y, onHoverMove]);

  useEffect(() => () => onHoverMove(null), [onHoverMove]);

  const totalNodes = rootMoves.reduce((s, m) => s + m.nodes, 0);

  return (
    <>
      <Table
        containerClassName="@container max-h-full overflow-y-auto rounded-md border portrait:max-h-none portrait:overflow-visible"
        className="table-fixed @max-md:text-xs @max-md:[&_td]:px-1 @max-md:[&_th]:px-1"
      >
        <TableHeader className="sticky top-0 z-10 bg-background">
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-[8%] @max-md:w-[7%] text-right">
              #
            </TableHead>
            <TableHead className="w-[12%] @max-md:w-[12%]">Move</TableHead>
            <TableHead className="w-[11%] @max-md:w-[13%] text-right">
              Depth
            </TableHead>
            <TableHead className="w-[15%] @max-md:w-[17%] text-right">
              Rate
            </TableHead>
            <TableHead className="w-[16%] @max-md:w-[17%] text-right">
              Value
            </TableHead>
            <TableHead className="w-[19%] @max-md:w-[17%] text-right">
              <NodesLabel of="tr" />
            </TableHead>
            <TableHead className="w-[19%] @max-md:w-[17%] text-right">
              <NodesLabel of="qs" />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={7}
                className="text-center text-muted-foreground"
              >
                —
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, i) => {
              const key = pointKey(row.point);
              const open = key === expanded;
              return (
                <Fragment key={key}>
                  <TableRow
                    ref={(el) => {
                      rowRefs.current[i] = el;
                    }}
                    className={cn(
                      "font-mono tabular-nums",
                      i === focusedIndex && "bg-muted/50",
                      open && row.move && "border-b-0",
                    )}
                    onPointerEnter={(e) =>
                      canHover(e) &&
                      setHovered({ index: i, x: e.clientX, y: e.clientY })
                    }
                    onPointerMove={(e) =>
                      canHover(e) &&
                      setHovered({ index: i, x: e.clientX, y: e.clientY })
                    }
                    onPointerLeave={() => setHovered(null)}
                    onPointerDown={(e) => {
                      touched.current = !canHover(e);
                    }}
                    // A mouse has the popup: it only closes what a tap opened.
                    onClick={() => {
                      if (open) setExpanded(null);
                      else if (touched.current) setExpanded(key);
                    }}
                  >
                    <CandidateCells row={row} />
                  </TableRow>
                  {open && row.move && (
                    <CandidateDetails move={row.move} totalNodes={totalNodes} />
                  )}
                </Fragment>
              );
            })
          )}
        </TableBody>
      </Table>
      {hoveredRow?.move && hovered && (
        <CandidatePopup
          rank={hoveredRow.rank}
          move={hoveredRow.move}
          totalNodes={totalNodes}
          position={cursorPosition(hovered.x, hovered.y)}
        />
      )}
      {focusedRow?.move && focusedRect && (
        <CandidatePopup
          rank={focusedRow.rank}
          move={focusedRow.move}
          totalNodes={totalNodes}
          position={rowPosition(focusedRect)}
        />
      )}
    </>
  );
}

/** The header of a column of nodes, shorter where the table is narrow. */
function NodesLabel({ of }: { of: string }) {
  return (
    <>
      <span className="@max-md:hidden">Nodes ({of})</span>
      <span className="@md:hidden">N ({of})</span>
    </>
  );
}

/** A count of nodes, rounded where the table is narrow. */
function NodeCount({ count }: { count: number }) {
  return (
    <>
      <span className="@max-md:hidden">{count.toLocaleString()}</span>
      <span className="@md:hidden">{formatCount(count)}</span>
    </>
  );
}

function CandidateCells({ row }: { row: Row }) {
  const m = row.move;
  return (
    <>
      <TableCell className="text-right text-muted-foreground">
        {row.rank}
      </TableCell>
      <TableCell className="font-medium">
        {pointToNotation(row.point)}
      </TableCell>
      {m ? <FigureCells move={m} /> : <OnlyMoveCell />}
    </>
  );
}

/** In place of the figures of a move the engine did not search. */
function OnlyMoveCell() {
  return (
    <TableCell
      colSpan={5}
      className="text-center font-sans text-muted-foreground"
    >
      Only move
    </TableCell>
  );
}

function FigureCells({ move: m }: { move: RootMoveDto }) {
  return (
    <>
      <TableCell className="text-right">{m.depth}</TableCell>
      <TableCell className="text-right">
        {formatWinRate(m.winRate, m.upperBound)}%
      </TableCell>
      <TableCell className="text-right">
        {formatMoveValue(m.value, m.upperBound)}
      </TableCell>
      <TableCell className="text-right">
        {hasSplit(m) ? <NodeCount count={m.split.tree} /> : "—"}
      </TableCell>
      <TableCell className="text-right">
        {hasSplit(m) ? <NodeCount count={m.split.quiescence} /> : "—"}
      </TableCell>
    </>
  );
}

/** The share of the search's nodes spent on a move. */
function nodeShare(m: RootMoveDto, totalNodes: number): string {
  return totalNodes > 0 ? `${((m.nodes / totalNodes) * 100).toFixed(1)}%` : "—";
}

/** The details of a candidate that its row's columns lack, as a row under
 * it. */
function CandidateDetails({
  move: m,
  totalNodes,
}: {
  move: RootMoveDto;
  totalNodes: number;
}) {
  const items: [string, string][] = [
    ["Nodes", m.nodes.toLocaleString()],
    ["Node share", nodeShare(m, totalNodes)],
  ];
  if (hasSplit(m)) items.push(["Leaves (qs)", m.split.leaves.toLocaleString()]);
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={7} className="pt-0 whitespace-normal">
        <dl className="flex flex-wrap justify-end gap-x-4 gap-y-0.5 text-xs tabular-nums">
          {items.map(([k, v]) => (
            <div key={k} className="flex gap-1.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-mono">{v}</dd>
            </div>
          ))}
        </dl>
      </TableCell>
    </TableRow>
  );
}

type PopupPosition = Pick<
  React.CSSProperties,
  "top" | "bottom" | "left" | "right"
>;

/** Next to the cursor at (`x`, `y`), left of it near the window's edge. */
function cursorPosition(x: number, y: number): PopupPosition {
  const flip = x > window.innerWidth - 240;
  return {
    top: y + 16,
    ...(flip ? { right: window.innerWidth - x + 12 } : { left: x + 12 }),
  };
}

/** Over the table, just below the row, or above it near the window's
 * bottom. */
function rowPosition(rect: DOMRect): PopupPosition {
  const left = rect.left + rect.width * 0.25;
  return rect.bottom > window.innerHeight - 240
    ? { bottom: window.innerHeight - rect.top + 4, left }
    : { top: rect.bottom + 4, left };
}

/** A candidate's details at `position`. */
function CandidatePopup({
  rank,
  move: m,
  totalNodes,
  position,
}: {
  rank: number;
  move: RootMoveDto;
  totalNodes: number;
  position: PopupPosition;
}) {
  const items: [string, string][] = [
    ["Depth", String(m.depth)],
    ["Win rate", `${formatWinRate(m.winRate, m.upperBound)}%`],
    ["Value", formatMoveValue(m.value, m.upperBound)],
    ["Nodes", m.nodes.toLocaleString()],
    ["Node share", nodeShare(m, totalNodes)],
  ];
  if (hasSplit(m)) {
    items.push(
      ["  Tree", m.split.tree.toLocaleString()],
      ["  Quiescence", m.split.quiescence.toLocaleString()],
      ["    Of which leaves", m.split.leaves.toLocaleString()],
    );
  }
  return (
    <div
      className="pointer-events-none fixed z-50 min-w-48 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
      style={position}
    >
      <div className="mb-1 text-sm font-semibold">
        #{rank} {pointToNotation(m.point)}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 font-mono tabular-nums">
        {items.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="whitespace-pre text-muted-foreground">{k}</dt>
            <dd className="text-right">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
