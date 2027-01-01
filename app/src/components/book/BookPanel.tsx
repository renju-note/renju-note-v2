import {
  BookSummary,
  DIFFICULTY_TITLE,
  POSITIONS_TITLE,
} from "@/components/book/BookSummary";
import { MarkIcon } from "@/components/board/BoardMarks";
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
  type Opening,
  type OtherMove,
  REPLIES_SHOWN,
} from "@/lib/book";
import { type BoardMark, winnerMoveMark } from "@/lib/board-marks";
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
  /** The move's mark on the board. */
  mark?: BoardMark;
}

const VERDICTS: Record<OtherMove["verdict"], string> = {
  mate: "Also wins",
  good: "Looks winning",
  none: "No win seen",
};

/** The order of the other moves in the table, the surest win first. */
const VERDICT_ORDER: OtherMove["verdict"][] = ["mate", "good", "none"];

/** `others` by verdict, and of one verdict the most tempting first. */
function byVerdict(others: OtherMove[]): OtherMove[] {
  return VERDICT_ORDER.flatMap((verdict) =>
    others.filter((other) => other.verdict === verdict),
  );
}

/** The Playbook tab: the opening on the board, its winner, and the winner's
 * move or the replies to it. */
export function BookPanel({
  openings,
  position,
  onPlay,
  onHover,
}: BookPanelProps) {
  const rows = rowsOf(position);
  return (
    <div className="flex flex-col gap-3">
      <BookSummary openings={openings} position={position} />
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
            {
              ...position.move,
              verdict: "Proven win",
              mark: winnerMoveMark(
                position.move.point,
                position.opening.winner,
                "proven",
              ),
            },
            ...byVerdict(position.choice.others).map(({ point, verdict }) => ({
              point,
              verdict: VERDICTS[verdict],
              mark: winnerMoveMark(point, position.opening.winner, verdict),
            })),
          ]
        : [position.move];
    case "replies":
      return position.moves.slice(0, REPLIES_SHOWN);
    default:
      return [];
  }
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
            {judged && (
              <TableHead className="w-10">
                <span className="sr-only">Mark</span>
              </TableHead>
            )}
            <TableHead>Move</TableHead>
            {named && <TableHead>Opening</TableHead>}
            {named && <TableHead className="text-right">Winner</TableHead>}
            {judged && <TableHead>Result</TableHead>}
            {measured && (
              <TableHead className="text-right" title={DIFFICULTY_TITLE}>
                Difficulty
              </TableHead>
            )}
            {counted && (
              <TableHead className="text-right" title={POSITIONS_TITLE}>
                Positions
              </TableHead>
            )}
            {counted && (
              <TableHead className="text-right">Longest line</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody onPointerLeave={() => onHover(null)}>
          {rows.map(({ point, opening, verdict, mark, ...row }) => (
            <TableRow
              key={pointToNotation(point)}
              className="cursor-pointer"
              onPointerEnter={(e) => canHover(e) && onHover(point)}
              onClick={() => onPlay(point)}
            >
              {judged && (
                <TableCell>{mark && <MarkIcon mark={mark} />}</TableCell>
              )}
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
