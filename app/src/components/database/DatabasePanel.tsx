import type { ReactNode } from "react";
import { ExternalLink, FolderOpen, LoaderCircle } from "lucide-react";
import { Stone } from "@/components/common/Stone";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  DatabaseGameRowDto,
  DatabaseInfoDto,
  DatabaseSearchDto,
  DatabaseSuggestionDto,
  PointDto,
} from "@/engine/types";
import { countOf, percent } from "@/lib/format";
import { releaseClickFocus } from "@/lib/keyboard";
import { cn } from "@/lib/utils";
import { DatabaseConditions } from "./DatabaseConditions";
import { GamesTable } from "./GamesTable";
import { NextMovesTable } from "./NextMovesTable";
import { PlayersTable } from "./PlayersTable";
import { SearchBar } from "./SearchBar";
import type { DatabaseFilters } from "./useDatabase";

/** The Database tab's tabs: the games found, the moves played next, or the
 * players of the games found. */
export type DatabaseView = "games" | "moves" | "players";

export interface DatabasePanelProps {
  info: DatabaseInfoDto | null;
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
      <SearchBar
        menu={props.menu}
        filters={props.filters}
        onChangeFilters={props.onChangeFilters}
        onSuggest={props.onSuggest}
        showConditions={props.showConditions}
        onToggleConditions={props.onToggleConditions}
      />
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
          <TabsTrigger value="games" onClick={releaseClickFocus}>
            Games
          </TabsTrigger>
          <TabsTrigger value="moves" onClick={releaseClickFocus}>
            Moves
          </TabsTrigger>
          <TabsTrigger value="players" onClick={releaseClickFocus}>
            Players
          </TabsTrigger>
        </TabsList>
        <TabsContent value="games">
          {r.games.length > 0 ? (
            <GamesTable
              result={r}
              previewIndex={props.previewIndex}
              onSelect={props.onLoadGame}
              onLoadMore={props.onLoadMore}
            />
          ) : (
            <Empty>No games</Empty>
          )}
        </TabsContent>
        <TabsContent value="moves">
          {!props.filters.usePosition ? (
            <Empty>The moves played next are counted with Position on.</Empty>
          ) : r.nextMoves.length > 0 ? (
            <NextMovesTable
              moves={r.nextMoves}
              onPlay={props.onPlayMove}
              onHover={props.onHoverMove}
            />
          ) : (
            <Empty>No next moves</Empty>
          )}
        </TabsContent>
        <TabsContent value="players">
          {r.players.length > 0 ? (
            <PlayersTable
              result={r}
              tags={props.filters.tags}
              onChangeTags={(tags) =>
                props.onChangeFilters({ ...props.filters, tags })
              }
              onLoadMore={props.onLoadMorePlayers}
            />
          ) : (
            <Empty>No players</Empty>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-muted-foreground">{children}</p>;
}
