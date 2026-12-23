import { MoreButton, PlayerCell, Shortened } from "@/components/database/cells";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DatabaseGameRowDto, DatabaseSearchDto } from "@/engine/types";
import { resultText } from "@/lib/format";

/** A table with smaller text and closer columns where the panel is narrow. */
const COMPACT_TABLE = "@max-lg:text-xs @max-lg:[&_td]:px-1 @max-lg:[&_th]:px-1";

/** "2026-12-24" as "26-12-24"; a year alone stays as it is. */
function shortDate(date: string): string {
  return date.replace(/^\d\d(?=\d\d-)/, "");
}

/** The games found, newest first; a row shows its game over the board. */
export function GamesTable({
  result,
  previewIndex,
  onSelect,
  onLoadMore,
}: {
  result: DatabaseSearchDto;
  /** The game shown over the board, if any. */
  previewIndex: number | null;
  onSelect: (row: DatabaseGameRowDto) => void;
  onLoadMore: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-md border">
        <Table className={COMPACT_TABLE}>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Black</TableHead>
              <TableHead className="text-center">Result</TableHead>
              <TableHead>White</TableHead>
              <TableHead className="text-right">Moves</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.games.map((g) => (
              <TableRow
                key={g.index}
                className="cursor-pointer"
                data-state={g.index === previewIndex ? "selected" : undefined}
                title={`${g.tournament}${g.round ? ` (${g.round})` : ""} · ${g.rule} · #${g.id}`}
                onClick={() => onSelect(g)}
              >
                <TableCell className="tabular-nums text-muted-foreground">
                  <Shortened text={g.date} short={shortDate(g.date)} />
                </TableCell>
                <PlayerCell name={g.black} />
                <TableCell className="text-center tabular-nums">
                  {resultText(g.result)}
                </TableCell>
                <PlayerCell name={g.white} />
                <TableCell className="text-right tabular-nums">
                  {g.moves}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <MoreButton
        left={result.total - result.games.length}
        onClick={onLoadMore}
      />
    </div>
  );
}
