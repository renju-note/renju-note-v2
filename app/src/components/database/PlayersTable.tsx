import { Stone } from "@/components/common/Stone";
import { MoreButton, PlayerCell } from "@/components/database/cells";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  DatabasePlayerStatsDto,
  DatabaseScoreDto,
  DatabaseSearchDto,
  PlayerDto,
} from "@/engine/types";
import { countOf, percent } from "@/lib/format";
import { colorName } from "@/lib/points";
import { cn } from "@/lib/utils";
import type { DatabaseTag } from "./useDatabase";

/** The Players table, closer still where the panel is narrow. */
const PLAYERS_TABLE =
  "@max-lg:text-xs @max-lg:tracking-tight @max-lg:[&_td]:px-0.5 @max-lg:[&_th]:px-0.5";

/** The players of the games found, each with their results; a row adds its
 * player to the search box. */
export function PlayersTable({
  result,
  tags,
  onChangeTags,
  onLoadMore,
}: {
  result: DatabaseSearchDto;
  /** The search box's tags. */
  tags: DatabaseTag[];
  onChangeTags: (tags: DatabaseTag[]) => void;
  onLoadMore: () => void;
}) {
  const isTagged = (p: DatabasePlayerStatsDto) =>
    tags.some((t) => t.kind === "player" && t.id === p.id);
  const addPlayer = (p: DatabasePlayerStatsDto) => {
    if (isTagged(p)) return;
    onChangeTags([
      ...tags,
      { kind: "player", id: p.id, name: p.name, color: "any" },
    ]);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-md border">
        <Table className={PLAYERS_TABLE}>
          <TableHeader>
            <TableRow>
              {/* The narrow column of the abbreviations has no name to see. */}
              <TableHead className="w-0">
                <span className="sr-only">Country</span>
              </TableHead>
              <TableHead>Player</TableHead>
              {/* As narrow as its cells, to start where their counts do. */}
              <TableHead className="w-0">Games</TableHead>
              <TableHead className="text-right">All</TableHead>
              <TableHead className="text-right">Black</TableHead>
              <TableHead className="text-right">White</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.players.map((p) => {
              const added = isTagged(p);
              return (
                <TableRow
                  key={p.id}
                  className={cn(!added && "cursor-pointer")}
                  title={`${p.name}${p.country ? ` (${p.country})` : ""} · Black ${p.black.games.toLocaleString()} · White ${p.white.games.toLocaleString()}`}
                  onClick={() => addPlayer(p)}
                >
                  <TableCell className="text-xs text-muted-foreground">
                    {p.country}
                  </TableCell>
                  <PlayerCell name={p.name} />
                  <TableCell className="text-right tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      {p.games.toLocaleString()}
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <ColorGames color="black" games={p.black.games} />
                        <ColorGames color="white" games={p.white.games} />
                      </span>
                    </span>
                  </TableCell>
                  <ScoreCell label="All" score={totalScore(p.black, p.white)} />
                  <ScoreCell label="Black" score={p.black} />
                  <ScoreCell label="White" score={p.white} />
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <MoreButton
        left={result.playerTotal - result.players.length}
        onClick={onLoadMore}
      />
    </div>
  );
}

/** A player's results with both colours. */
function totalScore(
  black: DatabaseScoreDto,
  white: DatabaseScoreDto,
): DatabaseScoreDto {
  return {
    games: black.games + white.games,
    wins: black.wins + white.wins,
    draws: black.draws + white.draws,
    losses: black.losses + white.losses,
  };
}

/** A player's results: the share of the points, a draw being half a win,
 * and in the tooltip the wins, draws and losses. */
function ScoreCell({
  label,
  score: { wins, draws, losses },
}: {
  /** Whose results: the column's name. */
  label: string;
  score: DatabaseScoreDto;
}) {
  return (
    <TableCell
      className="text-right tabular-nums"
      title={`${label}: ${countOf(wins, "win")}, ${countOf(draws, "draw")}, ${losses.toLocaleString()} ${losses === 1 ? "loss" : "losses"}`}
    >
      {percent(wins + draws / 2, wins + draws + losses)}
    </TableCell>
  );
}

/** How many games a player played with one colour. */
function ColorGames({ color, games }: { color: PlayerDto; games: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      <Stone color={color} className="size-2.5" />
      <span className="sr-only">{colorName(color)}</span>
      {games.toLocaleString()}
    </span>
  );
}
