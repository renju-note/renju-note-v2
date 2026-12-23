import { useEffect, useRef } from "react";
import { mateQueryOf, type MateForm } from "@/components/analysis/mate-form";
import { SearchStats } from "@/components/analysis/SearchStats";
import { Stone } from "@/components/common/Stone";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ExtraStoneDto, PointDto, PlayerDto } from "@/engine/types";
import { solveModeLabel, type MateLine, type MateRun } from "@/lib/mate";
import { opponentOf, pointToNotation } from "@/lib/points";
import { countOf } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface MatePanelProps {
  form: MateForm;
  turn: PlayerDto;
  /** Seconds since the running quintet call started, or `null`. */
  runningSec: number | null;
  /** The latest call, when it was on the board's position and attacker. */
  run: MateRun | null;
  /** In Mate mode: the current mate line, shown in the card's place, the
   * moves the board has gone past its base, and whether its moves are
   * numbered from 1 (else on from the game's). */
  line: { line: MateLine; step: number; fromOne: boolean } | null;
  /** Outside Mate mode: the stones added to the position. */
  extraStones: ExtraStoneDto[];
}

/** The Mate tab: the latest answer in one line, and under it the mate's
 * moves. The mode is in the menu above it; the solver's settings, Solve and
 * Stop are below the board. */
export function MatePanel({
  form,
  turn,
  runningSec,
  run,
  line,
  extraStones,
}: MatePanelProps) {
  const query = mateQueryOf(form, turn);

  // The line and the moves: the current mate line in Mate mode, or else
  // the latest call's.
  const summary =
    line !== null ? (
      <RunSummary run={line.line.run} mate={line.line.path} />
    ) : (
      run !== null && <RunSummary run={run} />
    );
  const moves =
    line !== null
      ? {
          path: line.line.path,
          attacker: line.line.run.query.attacker,
          firstPly: line.fromOne ? 1 : firstPlyOf(line.line.run),
          step: line.step,
        }
      : run !== null && run.answer.status === "found"
        ? {
            path: run.answer.path,
            attacker: run.query.attacker,
            firstPly: firstPlyOf(run),
            step: undefined,
          }
        : null;

  return (
    <div className="flex flex-col gap-3">
      {extraStones.length > 0 && <ExtraStonesLine stones={extraStones} />}
      {summary}
      {runningSec !== null && (
        <p className="text-sm text-muted-foreground">
          Solving… {runningSec.toFixed(1)} s
        </p>
      )}
      {typeof query === "string" && (
        <p className="text-sm text-destructive">{query}</p>
      )}
      {moves !== null && <MateMovesTable {...moves} />}
    </div>
  );
}

/** The stones added to the position, counted by colour. They are cleared
 * from the toolbar. */
function ExtraStonesLine({ stones }: { stones: ExtraStoneDto[] }) {
  const count = (color: PlayerDto) =>
    stones.filter((s) => s.player === color).length;
  return (
    <div className="flex h-9 items-center gap-3 rounded-md border bg-muted/40 px-3 text-sm">
      <span className="font-medium">Added stones</span>
      {(["black", "white"] as const).map((color) => (
        <span key={color} className="flex items-center gap-1 tabular-nums">
          <Stone color={color} />
          {count(color)}
        </span>
      ))}
      <span className="min-w-0 truncate text-muted-foreground">
        The game's moves are locked in this tab while they are on the board
      </span>
    </div>
  );
}

/** The move number of the first move of `run`'s mate. */
function firstPlyOf(run: MateRun): number {
  return run.ply + (run.query.attacker === run.turn ? 1 : 2);
}

/** The mate's moves in a framed table, one attacker's move and the
 * defender's reply a row. In Mate mode, the moves played are dimmed and the
 * next one is marked. */
function MateMovesTable({
  path,
  attacker,
  firstPly,
  step,
}: {
  path: PointDto[];
  attacker: PlayerDto;
  firstPly: number;
  step: number | undefined;
}) {
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);
  useEffect(() => {
    if (step === undefined) return;
    rowRefs.current[
      Math.floor(Math.min(step, path.length - 1) / 2)
    ]?.scrollIntoView({ block: "nearest" });
  }, [step, path]);

  const rows: number[] = [];
  for (let i = 0; i < path.length; i += 2) rows.push(i);
  const cell = (i: number) =>
    i < path.length ? (
      <TableCell
        className={cn(
          "py-1",
          step !== undefined && i < step && "opacity-50",
          step === i && "bg-muted font-semibold",
        )}
      >
        <span className="flex items-center gap-2">
          <span className="w-6 text-right text-muted-foreground">
            {firstPly + i}
          </span>
          {pointToNotation(path[i])}
        </span>
      </TableCell>
    ) : (
      <TableCell className="py-1" />
    );

  return (
    <div className="rounded-md border">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="border-r">
              <span className="flex items-center gap-2">
                <Stone color={attacker} />
                Attack
              </span>
            </TableHead>
            <TableHead>
              <span className="flex items-center gap-2">
                <Stone color={opponentOf(attacker)} />
                Defend
              </span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((i) => (
            <TableRow
              key={i}
              ref={(el) => {
                rowRefs.current[i / 2] = el;
              }}
              className="font-mono tabular-nums hover:bg-transparent [&>td:first-child]:border-r"
            >
              {cell(i)}
              {cell(i + 1)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** `run`'s answer in one line, like the Database tab's count of games:
 * the mode, the attacker and the verdict, then at the right the time and
 * nodes. Its query's limits are in the line's tooltip. */
function RunSummary({
  run,
  mate,
}: {
  run: MateRun;
  /** The current mate line in the answer's place, in Mate mode. */
  mate?: PointDto[];
}) {
  const { query, answer } = run;
  const found = mate ?? (answer.status === "found" ? answer.path : null);
  // The answer's word coloured.
  const [verdict, verdictClass] = found
    ? [countOf(found.length, "move"), "text-green-600 dark:text-green-400"]
    : answer.status === "none"
      ? ["no mate", "text-red-600 dark:text-red-400"]
      : ["unknown (budget ran out)", "text-muted-foreground"];
  const limits = [
    `limit: ${query.limit}${query.shortest ? ", shortest" : ""}`,
    ...(query.mode !== "vcf" ? [`threat: ${query.threatLimit}`] : []),
    `time limit: ${query.timeMs === null ? "none" : `${query.timeMs / 1000} s`}`,
    `node limit: ${query.maxNodes === null ? "none" : query.maxNodes.toLocaleString()}`,
    `drop redundant four: ${query.dropRedundantFour ? "on" : "off"}`,
  ].join("\n");
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 pl-2 text-sm"
      title={limits}
    >
      <span className="flex items-center gap-1 font-medium">
        <Stone color={query.attacker} />
        {solveModeLabel(query.mode)}
        <span className={verdictClass}>{verdict}</span>
      </span>
      <SearchStats
        elapsedMs={run.elapsedMs}
        nodes={run.nodes}
        secondsDigits={2}
        nodesTitle={`total: ${run.nodes.toLocaleString()}`}
      />
    </div>
  );
}
