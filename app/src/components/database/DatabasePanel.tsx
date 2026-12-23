import type { ReactNode } from "react";
import {
  ExternalLink,
  FolderOpen,
  Grid3x3,
  LoaderCircle,
  SearchX,
  SlidersHorizontal,
} from "lucide-react";
import {
  MATE_TOGGLE_ON_CLASS,
  PURPLE_BUTTON_CLASS,
} from "@/components/board/BoardControls";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  percent,
  pointToNotation,
  resultText,
  type DatabaseGameRowDto,
  type DatabaseInfoDto,
  type DatabasePlayerStatsDto,
  type DatabaseScoreDto,
  type DatabaseSearchDto,
  type DatabaseSuggestionDto,
  type PlayerDto,
  type PointDto,
} from "@/engine/types";
import { countOf } from "@/lib/format";
import { releaseClickFocus } from "@/lib/keyboard";
import { canHover } from "@/lib/pointer";
import { cn } from "@/lib/utils";
import {
  DatabaseConditions,
  detailedConditionsSet,
} from "./DatabaseConditions";
import { DatabaseTagsInput } from "./DatabaseTagsInput";
import { Stone } from "./Stone";
import {
  DEFAULT_DATABASE_FILTERS,
  filtersAreDefault,
  type DatabaseFilters,
} from "./useDatabase";

/** The Database tab's tabs: the games found, the moves played next, or the
 * players of the games found. */
export type DatabaseView = "games" | "moves" | "players";

export interface DatabasePanelProps {
  info: DatabaseInfoDto | null;
  name: string;
  opening: boolean;
  filters: DatabaseFilters;
  onChangeFilters: (f: DatabaseFilters) => void;
  /** Up to `limit` players and tournaments whose names hold `text`. */
  onSuggest: (text: string, limit: number) => Promise<DatabaseSuggestionDto[]>;
  /** Whether the detailed conditions are shown under the search box. */
  showConditions: boolean;
  onToggleConditions: (show: boolean) => void;
  /** The search's result for the board's position, or for no position. */
  result: DatabaseSearchDto | null;
  searching: boolean;
  turn: PlayerDto;
  onOpen: () => void;
  view: DatabaseView;
  onChangeView: (view: DatabaseView) => void;
  /** Plays a next move on the board. */
  onPlayMove: (p: PointDto) => void;
  /** The hovered next move, to mark on the board. */
  onHoverMove: (p: PointDto | null) => void;
  /** Shows a game found over the board. */
  onLoadGame: (row: DatabaseGameRowDto) => void;
  /** The game shown over the board, if any. */
  previewIndex: number | null;
  onLoadMore: () => void;
  onLoadMorePlayers: () => void;
  /** The file's menu, at the start of the search row. */
  menu?: ReactNode;
}

/** Where RenjuNet offers its database of games as a RIF file. */
const RENJUNET_GAMES_URL = "https://www.renju.net/game/";

/** The Database tab: the games of a RIF file the user opens that meet the
 * players and events of its search box and the conditions under it, the
 * moves played next in the board's position, and the players of the games
 * found. With a file open, the menu at the start of the
 * search row (`DatabaseMenu`) opens another or closes it. */
export function DatabasePanel(props: DatabasePanelProps) {
  const { info } = props;
  if (info === null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Button onClick={props.onOpen} disabled={props.opening}>
          {props.opening ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <FolderOpen />
          )}
          {props.opening ? "Reading…" : "Open RIF file"}
        </Button>
        <p className="text-sm text-muted-foreground">
          No RIF file yet? Download RenjuNet&apos;s games database from{" "}
          <a
            href={RENJUNET_GAMES_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-foreground underline underline-offset-4 hover:no-underline"
          >
            renju.net/game
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>{" "}
          (XML.GZ or XML) and open it here.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <SearchBar {...props} />
      {props.showConditions && (
        <DatabaseConditions
          info={info}
          filters={props.filters}
          onChangeFilters={props.onChangeFilters}
        />
      )}
      <Results {...props} />
    </div>
  );
}

function Results(props: DatabasePanelProps) {
  const r = props.result;
  if (r === null) {
    return props.searching ? (
      <p className="text-sm text-muted-foreground">Searching…</p>
    ) : null;
  }
  const decided = r.blackWins + r.whiteWins + r.draws;
  return (
    <div
      className={cn(
        "@container flex flex-col gap-3 transition-opacity",
        props.searching && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 px-2 text-sm">
        <span className="font-medium">{countOf(r.total, "game")}</span>
        {decided > 0 && (
          <div className="ml-auto flex items-center gap-x-3">
            {(
              [
                ["black", "Black wins", r.blackWins],
                ["draw", "Draws", r.draws],
                ["white", "White wins", r.whiteWins],
              ] as const
            ).map(([color, label, n]) => (
              <span
                key={color}
                className="flex items-center gap-1 text-muted-foreground tabular-nums"
                title={label}
              >
                <Stone color={color} />
                {percent(n, decided)}
              </span>
            ))}
          </div>
        )}
      </div>
      <Tabs
        value={props.view}
        onValueChange={(v) => props.onChangeView(v as DatabaseView)}
      >
        <TabsList className="w-full">
          <TabsTrigger value="games" onClick={releaseClickFocus}>Games</TabsTrigger>
          <TabsTrigger value="moves" onClick={releaseClickFocus}>Moves</TabsTrigger>
          <TabsTrigger value="players" onClick={releaseClickFocus}>Players</TabsTrigger>
        </TabsList>
        <TabsContent value="games">
          {r.games.length > 0 ? (
            <Games {...props} result={r} />
          ) : (
            <Empty>No games</Empty>
          )}
        </TabsContent>
        <TabsContent value="moves">
          {!props.filters.usePosition ? (
            <Empty>
              The moves played next are counted with Position on.
            </Empty>
          ) : r.nextMoves.length > 0 ? (
            <NextMoves {...props} result={r} />
          ) : (
            <Empty>No next moves</Empty>
          )}
        </TabsContent>
        <TabsContent value="players">
          {r.players.length > 0 ? (
            <Players {...props} result={r} />
          ) : (
            <Empty>No players</Empty>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** A toggle with a tooltip; the span keeps the tooltip's data-state off the
 * toggle, whose own data-state="on" colours it. */
function TooltipToggle({
  tooltip,
  ...props
}: React.ComponentProps<typeof Toggle> & { tooltip: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="flex">
          <Toggle
            variant="outline"
            aria-label={tooltip}
            {...props}
            className={cn(MATE_TOGGLE_ON_CLASS, props.className)}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

/** The search box, between the position's toggle and the buttons of the
 * detailed conditions and of Reset. */
function SearchBar(props: DatabasePanelProps) {
  const f = props.filters;
  const detailed = detailedConditionsSet(f);
  const conditionsTooltip = props.showConditions
    ? "Hide the rule, years and result"
    : "Rule, years and result";
  return (
    <div className="flex items-start gap-1.5">
      {props.menu}
      <TooltipToggle
        tooltip={
          f.usePosition
            ? "Position: the games that reach the board's position"
            : "Position: off, the games in any position"
        }
        pressed={f.usePosition}
        onPressedChange={(usePosition) =>
          props.onChangeFilters({ ...f, usePosition })
        }
      >
        <Grid3x3 />
      </TooltipToggle>
      <div className="min-w-0 flex-1">
        <DatabaseTagsInput
          tags={f.tags}
          onChangeTags={(tags) => props.onChangeFilters({ ...f, tags })}
          onSuggest={props.onSuggest}
        />
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            aria-label={conditionsTooltip}
            aria-expanded={props.showConditions}
            // Purple while some condition is set, shown or not.
            className={cn(detailed && PURPLE_BUTTON_CLASS)}
            onClick={() => props.onToggleConditions(!props.showConditions)}
          >
            <SlidersHorizontal />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{conditionsTooltip}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A span keeps the tooltip while the button is disabled. */}
          <span className="flex">
            <Button
              variant="outline"
              size="icon"
              aria-label="Reset the search conditions"
              disabled={filtersAreDefault(f)}
              onClick={() => props.onChangeFilters(DEFAULT_DATABASE_FILTERS)}
            >
              <SearchX />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>Reset the search conditions</TooltipContent>
      </Tooltip>
    </div>
  );
}

/** "Shotaro Tanaka" as "S. Tanaka": the first name by its initial. */
function shortName(name: string): string {
  const space = name.indexOf(" ");
  if (space <= 0) return name;
  const first = [...name.slice(0, space)][0];
  return `${first}. ${name.slice(space + 1).trim()}`;
}

/** The width of a player's name: a longer one is cut short. */
const NAME_CELL = "max-w-36 truncate @max-lg:max-w-20";

/** A table with smaller text and closer columns where the panel is narrow. */
const COMPACT_TABLE =
  "@max-lg:text-xs @max-lg:[&_td]:px-1 @max-lg:[&_th]:px-1";

/** The Players table, closer still where the panel is narrow. */
const PLAYERS_TABLE =
  "@max-lg:text-xs @max-lg:tracking-tight @max-lg:[&_td]:px-0.5 @max-lg:[&_th]:px-0.5";

/** A text, and a shorter one where the panel is narrow. */
function Shortened({ text, short }: { text: string; short: string }) {
  return (
    <>
      <span className="@max-lg:hidden">{text}</span>
      <span className="hidden @max-lg:inline">{short}</span>
    </>
  );
}

/** A player's name; where the panel is narrow, the first name by its
 * initial. */
function PlayerCell({ name }: { name: string }) {
  return (
    <TableCell className={NAME_CELL} title={name}>
      <Shortened text={name} short={shortName(name)} />
    </TableCell>
  );
}

/** "2026-12-24" as "26-12-24"; a year alone stays as it is. */
function shortDate(date: string): string {
  return date.replace(/^\d\d(?=\d\d-)/, "");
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
      <span className="sr-only">{color === "black" ? "Black" : "White"}</span>
      {games.toLocaleString()}
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-muted-foreground">{children}</p>;
}

function NextMoves(props: DatabasePanelProps & { result: DatabaseSearchDto }) {
  const moves = props.result.nextMoves;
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
        <TableBody onPointerLeave={() => props.onHoverMove(null)}>
          {moves.map((m) => {
            const decided = m.blackWins + m.whiteWins + m.draws;
            return (
              <TableRow
                key={`${m.point.x}-${m.point.y}`}
                className="cursor-pointer"
                onPointerEnter={(e) =>
                  canHover(e) && props.onHoverMove(m.point)
                }
                onClick={() => props.onPlayMove(m.point)}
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

/** Whether `p` is one of the search box's players, in any colour. */
function tagged(props: DatabasePanelProps, p: DatabasePlayerStatsDto): boolean {
  return props.filters.tags.some((t) => t.kind === "player" && t.id === p.id);
}

/** The players of the games found, each with their results; a row adds its
 * player to the search box. */
function Players(props: DatabasePanelProps & { result: DatabaseSearchDto }) {
  const r = props.result;
  const addPlayer = (p: DatabasePlayerStatsDto) => {
    if (tagged(props, p)) return;
    const f = props.filters;
    props.onChangeFilters({
      ...f,
      tags: [
        ...f.tags,
        { kind: "player", id: p.id, name: p.name, color: "any" },
      ],
    });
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
            {r.players.map((p) => {
              const added = tagged(props, p);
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
                  <ScoreCell
                    label="All"
                    score={totalScore(p.black, p.white)}
                  />
                  <ScoreCell label="Black" score={p.black} />
                  <ScoreCell label="White" score={p.white} />
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {r.players.length < r.playerTotal && (
        <Button
          size="sm"
          variant="outline"
          className="self-center"
          onClick={props.onLoadMorePlayers}
        >
          More ({(r.playerTotal - r.players.length).toLocaleString()} left)
        </Button>
      )}
    </div>
  );
}

function Games(props: DatabasePanelProps & { result: DatabaseSearchDto }) {
  const r = props.result;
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
            {r.games.map((g) => (
              <TableRow
                key={g.index}
                className="cursor-pointer"
                data-state={
                  g.index === props.previewIndex ? "selected" : undefined
                }
                title={`${g.tournament}${g.round ? ` (${g.round})` : ""} · ${g.rule} · #${g.id}`}
                onClick={() => props.onLoadGame(g)}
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
      {r.games.length < r.total && (
        <Button
          size="sm"
          variant="outline"
          className="self-center"
          onClick={props.onLoadMore}
        >
          More ({(r.total - r.games.length).toLocaleString()} left)
        </Button>
      )}
    </div>
  );
}
