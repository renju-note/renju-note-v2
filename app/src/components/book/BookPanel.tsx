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
import {
  type BookPosition,
  type Choice,
  type Opening,
  type OtherMove,
  REPLIES_SHOWN,
} from "@/lib/book";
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
  difficulty?: number | null;
  verdict?: string;
}

const VERDICTS: Record<OtherMove["verdict"], string> = {
  mate: "Also wins",
  good: "Looks winning",
  slip: "No win seen",
};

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
      return position.choice
        ? [
            { ...position.move, verdict: "Proven win" },
            ...position.choice.others.map(({ point, verdict }) => ({
              point,
              verdict: VERDICTS[verdict],
            })),
          ]
        : [position.move];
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
      return `${winnerOf(position.opening)}'s winning move.${
        position.choice ? ` ${explainChoice(position.choice)}` : ""
      }`;
    case "replies":
      return explainReplies(
        position.moves.length,
        position.far,
        position.moves.some((m) => m.difficulty !== null),
      );
    case "mate":
      return `${winnerOf(position.opening)} has a mate by fours or threats here: find it in the Mate tab.`;
    default: {
      const names = openings.map((o) => `${o.japanese} ${o.name}`).join(", ");
      return `This position is not in the book. It has the winning lines of ${names}.`;
    }
  }
}

/** How easily the winner goes wrong. */
function explainChoice({ slip, others }: Choice): string {
  const only = others.every((o) => o.verdict === "slip");
  const said = [
    only && slip > 0 && "No other winning move was found.",
    slip > 0
      ? `At a first look, about ${slip}% would take a move with no win seen.`
      : "It is hard to go wrong here.",
  ];
  return said.filter(Boolean).join(" ");
}

/** What to say of `near` replies to list and `far` ones left out. */
function explainReplies(
  near: number,
  far: number,
  measured: boolean,
): string {
  if (near + far === 0) {
    return "Every reply loses to a mate by fours or threats: find it in the Mate tab.";
  }
  const said: string[] = [];
  if (near > 0) {
    said.push(
      measured
        ? "The hardest replies. Difficulty is how many 50:50 choices in a row the winner then has to get right."
        : "The hardest replies, by how many positions the winner then has to know.",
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
  const judged = rows.some((r) => r.verdict);
  const counted = !judged && rows.some((r) => r.longest !== undefined);
  const measured = counted && rows.some((r) => r.difficulty != null);
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Move</TableHead>
            {named && <TableHead>Opening</TableHead>}
            {named && <TableHead className="text-right">Winner</TableHead>}
            {judged && <TableHead>Result</TableHead>}
            {measured && (
              <TableHead className="text-right">Difficulty</TableHead>
            )}
            {counted && <TableHead className="text-right">Positions</TableHead>}
            {counted && (
              <TableHead className="text-right">Longest line</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody onPointerLeave={() => onHover(null)}>
          {rows.map(({ point, opening, verdict, ...row }) => (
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
              {judged && <TableCell>{verdict}</TableCell>}
              {measured && (
                <TableCell className="text-right tabular-nums">
                  {row.difficulty?.toFixed(1)}
                </TableCell>
              )}
              {counted && (
                <TableCell className="text-right tabular-nums">
                  {row.positions}
                </TableCell>
              )}
              {counted && (
                <TableCell className="text-right tabular-nums">
                  {row.longest} moves
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
