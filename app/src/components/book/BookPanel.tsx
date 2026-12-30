import type { ReactNode } from "react";
import type { BookPage } from "@/app/useBookTab";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PointDto } from "@/engine/types";
import { type BookMoves, formatBookValue, OFFERS } from "@/lib/book";
import { canHover } from "@/lib/pointer";
import { pointToNotation } from "@/lib/points";

interface BookPanelProps {
  page: BookPage;
  /** Plays a move of the book on the board. */
  onPlay: (p: PointDto) => void;
  /** The hovered move, to mark on the board. */
  onHover: (p: PointDto | null) => void;
}

/** A table's columns after the move's, and each move's cells in them. */
interface Columns {
  heads: string[];
  rows: { point: PointDto; name?: ReactNode; cells: string[] }[];
}

/** The Playbook tab: the opening on the board and what the book's sources say of
 * the moves from here. */
export function BookPanel({ page, onPlay, onHover }: BookPanelProps) {
  const { opening, position, moves, sources } = page;
  const columns = moves && columnsOf(moves, sources.map((s) => s.name));
  return (
    <div className="flex flex-col gap-3">
      {opening && (
        <p className="px-2 text-sm">
          <span className="font-medium">
            {opening.japanese} {opening.name}
          </span>{" "}
          <span className="text-muted-foreground">{opening.id}</span>
        </p>
      )}
      {position && (
        <p className="px-2 text-sm">
          Black&apos;s chance here:{" "}
          {sources
            .map((s, i) => `${s.name} ${formatBookValue(position[i])}`)
            .join(", ")}
        </p>
      )}
      {moves && (
        <p className="px-2 text-sm text-muted-foreground">
          {EXPLANATIONS[moves.kind]}
        </p>
      )}
      {columns && (
        <MovesTable columns={columns} onPlay={onPlay} onHover={onHover} />
      )}
      {!moves && !position && (
        <p className="px-2 text-sm text-muted-foreground">
          This position is not in the book. It has the 26 openings from Black
          H8, White&apos;s fourth moves in the central 7×7 and Black&apos;s
          strongest fifth moves.
        </p>
      )}
      <p className="px-2 text-xs text-muted-foreground">
        Values by {sources.map((s) => `${s.name} (${s.reading})`).join(" and ")}
        . They are engines&apos; estimates, not results of games.
      </p>
    </div>
  );
}

const EXPLANATIONS: Record<BookMoves["kind"], string> = {
  first: "The book starts from Black H8 and White H9 or I9.",
  third: `How many of White's fourth moves keep Black at 50% or less when Black offers ${OFFERS} fifth moves.`,
  fourth: `Black's chance after the tenth best fifth move, which is what offering ${OFFERS} leaves Black, and after the best one.`,
  fifth: "Black's chance after each fifth move.",
};

function columnsOf(book: BookMoves, sources: string[]): Columns {
  switch (book.kind) {
    case "first":
      return {
        heads: [],
        rows: book.moves.map(({ point }) => ({ point, cells: [] })),
      };
    case "third":
      return {
        heads: sources,
        rows: book.moves.map(({ point, opening, holds }) => ({
          point,
          name: `${opening.japanese} ${opening.name}`,
          cells: holds.map((n) => (n === null ? "–" : String(n))),
        })),
      };
    case "fourth":
      return {
        heads: sources.flatMap((s) => [`${s} 10th`, "Best"]),
        rows: book.moves.map(({ point, values }) => ({
          point,
          cells: values.flatMap((v) => [
            formatBookValue(v?.tenth),
            formatBookValue(v?.best),
          ]),
        })),
      };
    case "fifth":
      return {
        heads: sources,
        rows: book.moves.map(({ point, values }) => ({
          point,
          cells: values.map(formatBookValue),
        })),
      };
  }
}

function MovesTable({
  columns: { heads, rows },
  onPlay,
  onHover,
}: { columns: Columns } & Pick<BookPanelProps, "onPlay" | "onHover">) {
  const named = rows.some((r) => r.name !== undefined);
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Move</TableHead>
            {named && <TableHead>Opening</TableHead>}
            {heads.map((h, i) => (
              <TableHead key={i} className="text-right">
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody onPointerLeave={() => onHover(null)}>
          {rows.map(({ point, name, cells }) => (
            <TableRow
              key={pointToNotation(point)}
              className="cursor-pointer"
              onPointerEnter={(e) => canHover(e) && onHover(point)}
              onClick={() => onPlay(point)}
            >
              <TableCell className="font-medium">
                {pointToNotation(point)}
              </TableCell>
              {named && <TableCell>{name}</TableCell>}
              {cells.map((c, i) => (
                <TableCell key={i} className="text-right tabular-nums">
                  {c}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
