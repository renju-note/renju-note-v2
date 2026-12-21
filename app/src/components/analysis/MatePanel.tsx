import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Stone } from "@/components/database/Stone";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  nodesPerSecond,
  opponentOf,
  type ExtraStoneDto,
  pointToNotation,
  solveModeLabel,
  type MateLine,
  type MateQueryDto,
  type MateRun,
  type PointDto,
  type PlayerDto,
  type SolveModeDto,
} from "@/engine/types";
import { cn } from "@/lib/utils";

/** Who attacks: the side to move of the position shown, or a colour. */
export type MateAttacker = "auto" | PlayerDto;

export const MATE_ATTACKERS: readonly { id: MateAttacker; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "black", label: "Black" },
  { id: "white", label: "White" },
];

/** The Mate tab's form, kept by the caller so that it survives tab switches. */
export interface MateForm {
  mode: SolveModeDto;
  attacker: MateAttacker;
  vcfLimit: string;
  vctLimit: string;
  threatLimit: string;
  maxNodes: string;
  timeSec: string;
  shortest: boolean;
  dropRedundantFour: boolean;
}

export const DEFAULT_MATE_FORM: MateForm = {
  mode: "vctDfpns",
  attacker: "auto",
  vcfLimit: "100",
  vctLimit: "20",
  threatLimit: "5",
  maxNodes: "",
  timeSec: "10",
  shortest: false,
  dropRedundantFour: false,
};

/** The query `form` asks on a position with `turn` to move, or an error. */
export function mateQueryOf(
  form: MateForm,
  turn: PlayerDto,
): MateQueryDto | string {
  const depth = (label: string, text: string): number | string => {
    const n = Number(text);
    return Number.isInteger(n) && n >= 0 && n <= 255
      ? n
      : `${label} must be an integer from 0 to 255`;
  };
  const optional = (label: string, text: string, scale: number) => {
    if (text.trim() === "") return null;
    const n = Number(text);
    return Number.isFinite(n) && n > 0
      ? Math.round(n * scale)
      : `${label} must be positive, or empty for none`;
  };
  const vcf = form.mode === "vcf";
  const limit = depth("Limit", vcf ? form.vcfLimit : form.vctLimit);
  const threatLimit = depth("Threat limit", form.threatLimit);
  const maxNodes = optional("Max nodes", form.maxNodes, 1);
  const timeMs = optional("Time", form.timeSec, 1000);
  for (const v of [limit, threatLimit, maxNodes, timeMs]) {
    if (typeof v === "string") return v;
  }
  return {
    mode: form.mode,
    attacker: form.attacker === "auto" ? turn : form.attacker,
    limit: limit as number,
    threatLimit: threatLimit as number,
    maxNodes: maxNodes as number | null,
    timeMs: timeMs as number | null,
    shortest: form.shortest,
    dropRedundantFour: form.dropRedundantFour,
  };
}

export interface MatePanelProps {
  form: MateForm;
  turn: PlayerDto;
  /** Seconds since the running quintet call started, or `null`. */
  runningSec: number | null;
  /** The latest call, shown as one card. */
  run: MateRun | null;
  /** In Mate mode: the current mate line, shown in the card's place, and the
   * moves the board has gone past its base. */
  line: { line: MateLine; step: number } | null;
  currentKey: string;
  /** Outside Mate mode: the stones added to the position. */
  extraStones: ExtraStoneDto[];
  /** Takes the added stones away; not given while the solver runs. */
  onClearExtraStones?: () => void;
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
  currentKey,
  extraStones,
  onClearExtraStones,
}: MatePanelProps) {
  const query = mateQueryOf(form, turn);

  // The line: the current mate line in Mate mode, or else the latest call.
  // The moves shown: the current mate line in Mate mode, or else the mate
  // found on the board's position.
  const summary =
    line !== null ? (
      <RunSummary run={line.line.run} stale={false} mate={line.line.path} />
    ) : (
      run !== null && (
        <RunSummary run={run} stale={run.movesKey !== currentKey} />
      )
    );
  const moves =
    line !== null
      ? {
          path: line.line.path,
          attacker: line.line.run.query.attacker,
          firstPly: firstPlyOf(line.line.run),
          step: line.step,
        }
      : run !== null &&
          run.movesKey === currentKey &&
          run.answer.status === "found"
        ? {
            path: run.answer.path,
            attacker: run.query.attacker,
            firstPly: firstPlyOf(run),
            step: undefined,
          }
        : null;

  return (
    <div className="flex flex-col gap-3">
      {extraStones.length > 0 && (
        <ExtraStonesLine
          stones={extraStones}
          onClear={onClearExtraStones}
        />
      )}
      {summary}
      {runningSec !== null && (
        <p className="text-sm text-muted-foreground">
          solving… {runningSec.toFixed(1)} s
        </p>
      )}
      {typeof query === "string" && (
        <p className="text-sm text-destructive">{query}</p>
      )}
      {moves !== null && <MateMovesTable {...moves} />}
    </div>
  );
}

/** The stones added to the position, counted by colour, and their Clear. */
function ExtraStonesLine({
  stones,
  onClear,
}: {
  stones: ExtraStoneDto[];
  onClear: (() => void) | undefined;
}) {
  const count = (color: PlayerDto) =>
    stones.filter((s) => s.player === color).length;
  return (
    <div className="flex items-center gap-3 rounded-md border bg-muted/40 py-1 pr-1 pl-3 text-sm">
      <span className="font-medium">Added stones</span>
      {(["black", "white"] as const).map((color) => (
        <span key={color} className="flex items-center gap-1 tabular-nums">
          <Stone color={color} />
          {count(color)}
        </span>
      ))}
      <span className="min-w-0 truncate text-muted-foreground">
        Moves are locked until they are cleared
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="ml-auto h-7 shrink-0"
        disabled={onClear === undefined}
        onClick={onClear}
      >
        <X />
        Clear
      </Button>
    </div>
  );
}

/** The move number of the first move of `run`'s mate. */
function firstPlyOf(run: MateRun): number {
  return run.ply + (run.query.attacker === run.turn ? 1 : 2);
}

/** One row of the parameters: a text field, or `shortest`'s checkbox. */
type ParamRow = {
  name: string;
  summary: string;
  disabled?: boolean;
} & (
  | {
      kind: "text";
      value: string;
      defaultValue: string;
      placeholder?: string;
      set: (v: string) => void;
    }
  | {
      kind: "check";
      value: boolean;
      defaultValue: boolean;
      set: (v: boolean) => void;
    }
);

/** The solver's parameters as rows, those `form`'s mode does not use
 * disabled. */
function paramRows(
  form: MateForm,
  onChangeForm: (form: MateForm) => void,
): ParamRow[] {
  const set = (patch: Partial<MateForm>) => onChangeForm({ ...form, ...patch });
  const vcf = form.mode === "vcf";
  const d = DEFAULT_MATE_FORM;
  return [
    {
      kind: "check",
      name: "shortest",
      summary: "The mate at the smallest limit; costs further searches",
      value: form.shortest,
      defaultValue: d.shortest,
      set: (shortest) => set({ shortest }),
    },
    {
      kind: "check",
      name: "drop_redundant_four",
      summary: "Drop the attacker's fours the mate does not need from its moves",
      value: form.dropRedundantFour,
      defaultValue: d.dropRedundantFour,
      set: (dropRedundantFour) => set({ dropRedundantFour }),
    },
    {
      kind: "text",
      name: "limit",
      summary: `Attacker moves in the main line, for ${solveModeLabel(form.mode)}`,
      value: vcf ? form.vcfLimit : form.vctLimit,
      defaultValue: vcf ? d.vcfLimit : d.vctLimit,
      set: (v) => set(vcf ? { vcfLimit: v } : { vctLimit: v }),
    },
    {
      kind: "text",
      name: "threat",
      summary: vcf
        ? "Not used by VCF"
        : "Attacker moves in the VCF that tells a threat from an ordinary move",
      value: form.threatLimit,
      defaultValue: d.threatLimit,
      disabled: vcf,
      set: (threatLimit) => set({ threatLimit }),
    },
    {
      kind: "text",
      name: "seconds",
      summary: "Time limit; empty for none",
      value: form.timeSec,
      defaultValue: d.timeSec,
      placeholder: "none",
      set: (timeSec) => set({ timeSec }),
    },
    {
      kind: "text",
      name: "nodes",
      summary: "Node limit; empty for none",
      value: form.maxNodes,
      defaultValue: d.maxNodes,
      placeholder: "none",
      set: (maxNodes) => set({ maxNodes }),
    },
  ];
}

const modified = (r: ParamRow) => !r.disabled && r.value !== r.defaultValue;

/** Some parameter that `form`'s mode uses is off its default. */
export function mateParamsChanged(form: MateForm): boolean {
  return paramRows(form, () => {}).some(modified);
}

/** `form` with the parameters back to their defaults, its mode and
 * attacker kept. */
export function resetMateParams(form: MateForm): MateForm {
  return { ...DEFAULT_MATE_FORM, mode: form.mode, attacker: form.attacker };
}

/** The solver's parameters, in a frame under the Mate tab's top row, laid
 * out like the Settings' Parameters. */
export function MateParams({
  form,
  onChangeForm,
}: {
  form: MateForm;
  onChangeForm: (form: MateForm) => void;
}) {
  const rows = paramRows(form, onChangeForm);
  return (
    <section className="rounded-md border p-3" aria-label="Mate solver parameters">
      {/* Three rows of two, each cell a label at the left and its field at
        the right: the switches, the limits, then the budgets. */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        {rows.map((r) => (
          <div key={r.name} className="flex min-w-0 items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate font-mono text-xs",
                    modified(r) &&
                      "font-semibold text-blue-700 dark:text-blue-300",
                    r.disabled && "text-muted-foreground",
                  )}
                >
                  {r.name}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">{r.summary}</TooltipContent>
            </Tooltip>
            {r.kind === "text" ? (
              <Input
                inputMode="numeric"
                className="h-7 w-16 shrink-0 text-right font-mono text-xs md:text-xs"
                value={r.value}
                placeholder={r.placeholder}
                disabled={r.disabled}
                onChange={(e) => r.set(e.target.value)}
              />
            ) : (
              <span className="flex h-7 shrink-0 items-center">
                <Switch
                  aria-label={r.name}
                  checked={r.value}
                  onCheckedChange={r.set}
                />
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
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
    rowRefs.current[Math.floor(Math.min(step, path.length - 1) / 2)]
      ?.scrollIntoView({ block: "nearest" });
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
 * the mode, the attacker and the verdict, then the time and nodes. Its
 * query's limits are in the line's tooltip. */
function RunSummary({
  run,
  stale,
  mate,
}: {
  run: MateRun;
  stale: boolean;
  /** The current mate line in the answer's place, in Mate mode. */
  mate?: PointDto[];
}) {
  const { query, answer } = run;
  const found = mate ?? (answer.status === "found" ? answer.path : null);
  // The answer's word coloured.
  const [verdict, verdictClass] = found
    ? [
        `${found.length} ${found.length === 1 ? "move" : "moves"}`,
        "text-green-600 dark:text-green-400",
      ]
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
      className={cn(
        "flex flex-wrap items-center gap-x-3 pl-2 text-sm",
        stale && "opacity-60",
      )}
      title={limits}
    >
      <span className="flex items-center gap-1 font-medium">
        <Stone color={query.attacker} />
        {solveModeLabel(query.mode)}
        <span className={verdictClass}>{verdict}</span>
      </span>
      <span className="text-muted-foreground tabular-nums">
        {(run.elapsedMs / 1000).toFixed(2)} s
      </span>
      <span className="text-muted-foreground tabular-nums">
        {run.nodes.toLocaleString()} nodes
      </span>
      <span className="text-muted-foreground tabular-nums">
        {nodesPerSecond(run.nodes, run.elapsedMs).toLocaleString()} nodes/s
      </span>
      {stale && (
        <span className="text-muted-foreground">move {run.ply}</span>
      )}
    </div>
  );
}
