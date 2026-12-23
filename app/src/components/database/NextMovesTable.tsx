import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DatabaseNextMoveDto, PointDto } from "@/engine/types";
import { percent } from "@/lib/format";
import { canHover } from "@/lib/pointer";
import { pointToNotation } from "@/lib/points";

/** The moves played next in the board's position, each with its results; a
 * row plays its move. */
export function NextMovesTable({
  moves,
  onPlay,
  onHover,
}: {
  moves: DatabaseNextMoveDto[];
  onPlay: (p: PointDto) => void;
  /** The hovered move, to mark on the board. */
  onHover: (p: PointDto | null) => void;
}) {
  return (
    <div className="rounded-md border">
      {/* Every column as wide, whatever is in it. */}
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead>Next</TableHead>
            <TableHead className="text-right">Games</TableHead>
            <TableHead className="text-right">Black</TableHead>
            <TableHead className="text-right">Draw</TableHead>
            <TableHead className="text-right">White</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody onPointerLeave={() => onHover(null)}>
          {moves.map((m) => {
            const decided = m.blackWins + m.whiteWins + m.draws;
            return (
              <TableRow
                key={`${m.point.x}-${m.point.y}`}
                className="cursor-pointer"
                onPointerEnter={(e) => canHover(e) && onHover(m.point)}
                onClick={() => onPlay(m.point)}
              >
                <TableCell className="font-medium">
                  {pointToNotation(m.point)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {m.games.toLocaleString()}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {percent(m.blackWins, decided)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {percent(m.draws, decided)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {percent(m.whiteWins, decided)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
