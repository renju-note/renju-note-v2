import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { EngineClient } from "@/engine/client";
import type {
  DatabaseInfoDto,
  DatabaseQueryDto,
  DatabaseSearchDto,
  DatabaseSuggestionDto,
  GameResultDto,
  PointDto,
} from "@/engine/types";
import {
  forgetDatabase,
  rememberFile,
  rememberPath,
  rememberedDatabase,
  rememberedFile,
} from "./remembered";
import { errorText } from "@/lib/error-text";
import { countOf } from "@/lib/format";

/** The rules a search keeps: all, RenjuNet's categories, or one rule's id. */
export type RuleFilter = "all" | RuleCategory | `${number}`;

type RuleCategory = "renju" | "gomoku";

/** RenjuNet's categories of rules, by their number in its files. */
export const RULE_CATEGORIES: {
  value: RuleCategory;
  label: string;
  category: number;
}[] = [
  { value: "renju", label: "Renju rules", category: 1 },
  { value: "gomoku", label: "Gomoku rules", category: 2 },
];

/** The colour a player's tag asks for. */
export type PlayerColor = "any" | "black" | "white";

/** One tag of the search box: a player or tournament picked from the
 * suggestions, or text kept as a keyword. */
export type DatabaseTag =
  | { kind: "player"; id: number; name: string; color: PlayerColor }
  | { kind: "event"; id: number; name: string }
  | { kind: "keyword"; text: string };

/** The Database tab's search, as set. */
export interface DatabaseFilters {
  /** Only the games that reach the board's position. */
  usePosition: boolean;
  /** The search box's tags: every player's and keyword's must hold, and
   * any one event's. */
  tags: DatabaseTag[];
  yearFrom: string;
  yearTo: string;
  rule: RuleFilter;
  /** Any of these results; none for any. */
  results: DecidedResult[];
}

/** A result a search can ask for. */
export type DecidedResult = Exclude<GameResultDto, "unknown">;

export const DEFAULT_DATABASE_FILTERS: DatabaseFilters = {
  usePosition: true,
  tags: [],
  yearFrom: "",
  yearTo: "",
  rule: "all",
  results: [],
};

/** Whether the search conditions are the defaults, as typed or not. */
export function filtersAreDefault(f: DatabaseFilters): boolean {
  const d = DEFAULT_DATABASE_FILTERS;
  return (
    f.usePosition === d.usePosition &&
    f.tags.length === 0 &&
    f.yearFrom.trim() === d.yearFrom &&
    f.yearTo.trim() === d.yearTo &&
    f.rule === d.rule &&
    f.results.length === 0
  );
}

const PAGE = 100;
/** How long typing pauses before a search. */
const DEBOUNCE_MS = 200;

export interface DatabaseState {
  info: DatabaseInfoDto | null;
  /** The file's name. */
  name: string;
  /** Whether a file is being read. */
  opening: boolean;
  filters: DatabaseFilters;
  setFilters: (f: DatabaseFilters) => void;
  /** Up to `limit` players and tournaments whose names hold `text`. */
  suggest: (text: string, limit: number) => Promise<DatabaseSuggestionDto[]>;
  /** The latest search's result, if it was for the position searched for
   * now (or for none, with `usePosition` off): while the conditions alone
   * change, the last one stays until the next comes. */
  result: DatabaseSearchDto | null;
  searching: boolean;
  open: () => void;
  openFile: (file: File) => Promise<void>;
  close: () => void;
  /** The next page of the result's games. */
  loadMore: () => void;
  /** The next page of the result's players. */
  loadMorePlayers: () => void;
}

/** A search's result and the position it was for (`queryKey`). */
interface Found {
  key: string | null;
  result: DatabaseSearchDto;
}

function year(s: string): number | null {
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
}

/** The ids of the rules `rule` keeps; none for all. */
function ruleIds(info: DatabaseInfoDto, rule: RuleFilter): number[] {
  if (rule === "all") return [];
  const category = RULE_CATEGORIES.find((c) => c.value === rule)?.category;
  if (category === undefined) return [Number(rule)];
  return info.rules.filter((r) => r.category === category).map((r) => r.id);
}

/** The ids of the tags of `kind` (and, for players, `color`). */
function tagIds(
  tags: DatabaseTag[],
  kind: "player" | "event",
  color?: PlayerColor,
): number[] {
  return tags.flatMap((t) =>
    t.kind === kind && (t.kind !== "player" || t.color === color) ? [t.id] : [],
  );
}

/** The search of `filters` in the database of `info`: its first page of
 * games and of players. */
function queryOf(
  info: DatabaseInfoDto,
  filters: DatabaseFilters,
  position: PointDto[] | null,
): DatabaseQueryDto {
  return {
    position,
    playerIds: tagIds(filters.tags, "player", "any"),
    blackIds: tagIds(filters.tags, "player", "black"),
    whiteIds: tagIds(filters.tags, "player", "white"),
    tournamentIds: tagIds(filters.tags, "event"),
    keywords: filters.tags.flatMap((t) =>
      t.kind === "keyword" ? [t.text] : [],
    ),
    yearFrom: year(filters.yearFrom),
    yearTo: year(filters.yearTo),
    rules: ruleIds(info, filters.rule),
    results: filters.results,
    offset: 0,
    limit: PAGE,
    playerOffset: 0,
    playerLimit: PAGE,
  };
}

function searchFailed(err: unknown) {
  toast.error("Could not search the database", { description: errorText(err) });
}

/**
 * The games database the user opened, and the search of the Database tab:
 * run again whenever the form or, with `usePosition`, the board's position
 * (`moves`, named by `movesKey`) changes.
 */
export function useDatabase(
  client: EngineClient,
  moves: PointDto[],
  movesKey: string,
  /** Whether the Database tab is shown: only then is the database searched. */
  active: boolean,
  /** Asks for the browser's file picker. */
  pickFile: () => void,
): DatabaseState {
  const [info, setInfo] = useState<DatabaseInfoDto | null>(null);
  const [name, setName] = useState("");
  const [opening, setOpening] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_DATABASE_FILTERS);
  const [found, setFound] = useState<Found | null>(null);
  const [searching, setSearching] = useState(false);
  /** Each search's number: an answer to an older one is dropped. */
  const seq = useRef(0);
  /** Whether a next page is being read. */
  const loadingMore = useRef(false);

  const queryKey = filters.usePosition ? movesKey : null;
  const query = useMemo(
    () =>
      info === null
        ? null
        : queryOf(info, filters, filters.usePosition ? moves : null),
    // `moves` changes with `movesKey` (`queryKey`).
    [info, filters, queryKey],
  );
  const result = found !== null && found.key === queryKey ? found.result : null;

  useEffect(() => {
    if (query === null || !active) return;
    const n = ++seq.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      client
        .searchDatabase(query)
        .then((r) => {
          if (n === seq.current) setFound({ key: queryKey, result: r });
        })
        .catch((err) => {
          if (n !== seq.current) return;
          setFound(null);
          searchFailed(err);
        })
        .finally(() => {
          if (n === seq.current) setSearching(false);
        });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [client, query, queryKey, active]);

  /** Reads the next page of `result`'s games or players onto it. */
  const loadNext = useCallback(
    (page: "games" | "players") => {
      if (query === null || result === null || searching) return;
      if (loadingMore.current) return;
      loadingMore.current = true;
      const n = seq.current;
      const next =
        page === "games"
          ? { ...query, offset: result.games.length }
          : { ...query, playerOffset: result.players.length };
      client
        .searchDatabase(next)
        .then((more) => {
          if (n !== seq.current) return;
          setFound(
            (prev) =>
              prev && {
                key: prev.key,
                result:
                  page === "games"
                    ? {
                        ...prev.result,
                        games: [...prev.result.games, ...more.games],
                      }
                    : {
                        ...prev.result,
                        players: [...prev.result.players, ...more.players],
                      },
              },
          );
        })
        .catch(searchFailed)
        .finally(() => {
          loadingMore.current = false;
        });
    },
    [client, query, result, searching],
  );
  const loadMore = useCallback(() => loadNext("games"), [loadNext]);
  const loadMorePlayers = useCallback(() => loadNext("players"), [loadNext]);

  const suggest = useCallback(
    (text: string, limit: number) => client.suggestDatabase(text, limit),
    [client],
  );

  /** Shows no database: none open, or the last one let go for another
   * that could not be read. */
  const reset = useCallback(() => {
    seq.current++;
    setInfo(null);
    setName("");
    setFound(null);
    setSearching(false);
  }, []);

  const opened = useCallback(
    (next: DatabaseInfoDto, fileName: string, again = false) => {
      seq.current++;
      setFound(null);
      setInfo(next);
      setName(fileName);
      // The players, events and rules picked are the last database's.
      setFilters((f) => ({
        ...DEFAULT_DATABASE_FILTERS,
        usePosition: f.usePosition,
      }));
      toast.success(
        again ? "Opened the last games database" : "Opened the games database",
        { description: `${fileName}: ${countOf(next.games, "game")}` },
      );
    },
    [],
  );

  /** The database could not be read; the one open before is let go too. */
  const openFailed = useCallback(
    (err: unknown) => {
      reset();
      toast.error("Could not open the database", {
        description: errorText(err),
      });
    },
    [reset],
  );

  /** Whether the database opened last has been opened again, or tried. */
  const reopened = useRef(false);
  useEffect(() => {
    if (!active || reopened.current || info !== null || opening) return;
    reopened.current = true;
    const last = rememberedDatabase();
    if (last === null) return;
    setOpening(true);
    (async () => {
      if (last.kind === "path") {
        if (!client.openDatabasePath)
          throw new Error("cannot read a path here");
        return client.openDatabasePath(last.path);
      }
      const bytes = await rememberedFile();
      if (bytes === null) throw new Error("the kept file is gone");
      return client.loadDatabase(bytes);
    })()
      .then((next) => opened(next, last.name, true))
      .catch((err) => {
        void forgetDatabase();
        toast.error("Could not open the last games database", {
          description: `${last.name}: ${errorText(err)}`,
        });
      })
      .finally(() => setOpening(false));
  }, [active, client, info, opened, opening]);

  const openFile = useCallback(
    async (file: File) => {
      setOpening(true);
      try {
        opened(await client.loadDatabase(await file.arrayBuffer()), file.name);
        // Kept to open again at the next start: the browser cannot read
        // the file again by itself.
        rememberFile(file, file.name).catch((err) =>
          toast.warning("This database will not be opened at the next start", {
            description: errorText(err),
          }),
        );
      } catch (err) {
        openFailed(err);
      } finally {
        setOpening(false);
      }
    },
    [client, opened, openFailed],
  );

  const open = useCallback(() => {
    const dialog = client.openDatabaseFile;
    if (!dialog) {
      pickFile();
      return;
    }
    setOpening(true);
    dialog()
      .then((next) => {
        if (next === null) return;
        opened(next.info, next.name);
        void rememberPath(next.path, next.name);
      })
      .catch(openFailed)
      .finally(() => setOpening(false));
  }, [client, opened, openFailed, pickFile]);

  const close = useCallback(() => {
    void forgetDatabase();
    void client.closeDatabase();
    reset();
  }, [client, reset]);

  return {
    info,
    name,
    opening,
    filters,
    setFilters,
    suggest,
    result,
    searching,
    open,
    openFile,
    close,
    loadMore,
    loadMorePlayers,
  };
}
