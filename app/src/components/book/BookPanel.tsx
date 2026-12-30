import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PointDto } from "@/engine/types";
import { type BookPosition, type Opening, REPLIES_SHOWN } from "@/lib/book";
import { canHover } from "@/lib/pointer";
import { pointToNotation } from "@/lib/points";

interface BookPanelProps {
  /** The openings the book has. */
  openings: Opening[];
  /** What it has of the board's position. */
  position: BookPosition | null;
  /** Plays a move of the book on the board. */
  onPlay: (p: PointDto) => void;
  /** The hovered move, to mark on the board. */
  onHover: (p: PointDto | null) => void;
}

interface Row {
  point: PointDto;
  opening?: Opening | null;
  longest?: number;
  positions?: number;
}

/** The Playbook tab: the opening on the board, its winner, and the winner's
 * move or the replies to it. */
export function BookPanel({
  openings,
  position,
  onPlay,
  onHover,
}: BookPanelProps) {
  const opening =
    position === null || position.kind === "start" ? null : position.opening;
  const rows = rowsOf(position);
  return (
    <div className="flex flex-col gap-3">
      {opening && (
        <p className="px-2 text-sm">
          <span className="font-medium">
            {opening.japanese} {opening.name}
          </span>{" "}
          <span className="text-muted-foreground">
            {opening.id}, {winnerOf(opening)} wins
          </span>
        </p>
      )}
      <p className="px-2 text-sm text-muted-foreground">
        {explain(openings, position)}
      </p>
      {rows.length > 0 && (
        <MovesTable rows={rows} onPlay={onPlay} onHover={onHover} />
      )}
    </div>
  );
}

function winnerOf(opening: Opening): string {
  return opening.winner === "black" ? "Black" : "White";
}

function rowsOf(position: BookPosition | null): Row[] {
  switch (position?.kind) {
    case "start":
      return position.moves;
    case "win":
      return [position.move];
    case "replies":
      return position.moves.slice(0, REPLIES_SHOWN);
    default:
      return [];
  }
}

function explain(
  openings: Opening[],
  position: BookPosition | null,
): ReactNode {
  switch (position?.kind) {
    case "start":
      return "Openings that one side wins when the loser may play anywhere (no swaps, no offered moves).";
    case "win":
      return `${winnerOf(position.opening)}'s winning move.`;
    case "replies":
      return explainReplies(position.moves.length, position.far);
    case "mate":
      return `${winnerOf(position.opening)} has a mate by fours or threats here: find it in the Mate tab.`;
    default: {
      const names = openings.map((o) => `${o.japanese} ${o.name}`).join(", ");
      return `This position is not in the book. It has the winning lines of ${names}.`;
    }
  }
}

/** What to say of `near` replies to list and `far` ones left out. */
function explainReplies(near: number, far: number): string {
  if (near + far === 0) {
    return "Every reply loses to a mate by fours or threats: find it in the Mate tab.";
  }
  const said: string[] = [];
  if (near > 0) {
    said.push(
      "The hardest replies, by how many positions the winner then has to know.",
    );
  }
  const unlisted = [
    near > REPLIES_SHOWN && `${near - REPLIES_SHOWN} easier`,
    far > 0 && `${far} far from the stones`,
  ].filter(Boolean);
  if (unlisted.length > 0) {
    said.push(
      `Not listed: ${unlisted.join(" and ")}. Play one to see its answer.`,
    );
  }
  said.push("Any other reply loses to a mate by fours or threats.");
  return said.join(" ");
}

function MovesTable({
  rows,
  onPlay,
  onHover,
}: { rows: Row[] } & Pick<BookPanelProps, "onPlay" | "onHover">) {
  const named = rows.some((r) => r.opening);
  const counted = rows.some((r) => r.longest !== undefined);
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Move</TableHead>
            {named && <TableHead>Opening</TableHead>}
            {named && <TableHead className="text-right">Winner</TableHead>}
            {counted && <TableHead className="text-right">Positions</TableHead>}
            {counted && (
              <TableHead className="text-right">Longest line</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody onPointerLeave={() => onHover(null)}>
          {rows.map(({ point, opening, longest, positions }) => (
            <TableRow
              key={pointToNotation(point)}
              className="cursor-pointer"
              onPointerEnter={(e) => canHover(e) && onHover(point)}
              onClick={() => onPlay(point)}
            >
              <TableCell className="font-medium">
                {pointToNotation(point)}
              </TableCell>
              {named && (
                <TableCell>
                  {opening && `${opening.japanese} ${opening.name}`}
                </TableCell>
              )}
              {named && (
                <TableCell className="text-right">
                  {opening && winnerOf(opening)}
                </TableCell>
              )}
              {counted && (
                <TableCell className="text-right tabular-nums">
                  {positions}
                </TableCell>
              )}
              {counted && (
                <TableCell className="text-right tabular-nums">
                  {longest} moves
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
