import type { ReactNode } from "react";
import { GitBranch, Goal, Rocket } from "lucide-react";
import { BestMove } from "@/components/analysis/BestMove";
import { SearchStats } from "@/components/analysis/SearchStats";
import { ActionMenu } from "@/components/notebook/ActionMenu";
import { CommentInput } from "@/components/notebook/CommentInput";
import { Stone } from "@/components/common/Stone";
import { Card } from "@/components/ui/card";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { formatValueBare, formatWinRate } from "@/lib/evaluation";
import { solveModeLabel } from "@/lib/mate";
import {
  blackWinRate,
  turnAt,
  type NotebookAnalysis,
  type NotebookColor,
  type NotebookMate,
  type NotebookPoint,
  type NotebookPosition,
} from "@/lib/notebook";
import { colorName } from "@/lib/points";
import { countOf } from "@/lib/format";

/** What the notebook has of one position: the comment, the engines' results
 * and the mates found. */
export function PositionNotes({
  ply,
  position,
  onChangeComment,
  onAnalyze,
  onShowMate,
  hasLine,
  onAddLine,
  actions,
}: {
  ply: number;
  position: NotebookPosition | undefined;
  onChangeComment: (comment: string) => void;
  /** Analyses the position in the Engine tab. */
  onAnalyze: () => void;
  /** Shows a mate in the Mate tab. */
  onShowMate: (mate: NotebookMate) => void;
  /** Whether a line from the position is among the game's variations. */
  hasLine: (line: NotebookPoint[]) => boolean;
  /** Adds a line from the position as a variation. */
  onAddLine: (line: NotebookPoint[]) => void;
  /** What can be done with the move that leads to the position. */
  actions?: ReactNode;
}) {
  const addLine = (line: NotebookPoint[]) => (
    <ActionMenu label="Result actions" variant="ghost">
      <DropdownMenuItem
        disabled={hasLine(line)}
        onSelect={() => onAddLine(line)}
      >
        <GitBranch />
        Add as variation
      </DropdownMenuItem>
    </ActionMenu>
  );
  return (
    // Room for the comment's focus ring, which the fold clips.
    <div className="flex flex-col gap-3 p-1 text-xs">
      <div className="flex items-start gap-1.5">
        <CommentInput
          aria-label="Comment"
          placeholder="Comment"
          value={position?.comment ?? ""}
          onChange={(e) => onChangeComment(e.target.value)}
        />
        {/* As high as the comment's first line, to be centered on it. */}
        {actions && (
          <div className="flex h-10.5 items-center md:h-9.5">{actions}</div>
        )}
      </div>
      {position?.analyses?.map((a) => (
        <AnalysisNote
          key={`${a.engine.name} ${a.engine.version}`}
          analysis={a}
          ply={ply}
          onAnalyze={onAnalyze}
          menu={a.pv.length > 0 && addLine(a.pv)}
        />
      ))}
      {position?.mates?.map((m, i) => (
        <MateNote
          key={i}
          mate={m}
          onShow={() => onShowMate(m)}
          // Only a mate that can be played from the position is a variation.
          menu={
            m.attacker === turnAt(ply) &&
            m.addedStones.black.length + m.addedStones.white.length === 0 &&
            addLine(m.line)
          }
        />
      ))}
    </div>
  );
}

/** One result, an engine's or a mate: a click anywhere but on the menu
 * opens it. */
function ResultCard({
  label,
  title,
  onOpen,
  menu,
  children,
}: {
  /** What a click does. */
  label: string;
  title?: string;
  onOpen: () => void;
  /** At the top right. */
  menu: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="relative min-w-0 flex-row items-start gap-2 rounded-md p-3 text-muted-foreground shadow-none transition-colors has-[>button:hover]:bg-accent">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
      {/* Over the whole card but the menu, which cannot be within it. */}
      <button
        type="button"
        aria-label={label}
        title={title}
        className="absolute inset-0 cursor-pointer rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        onClick={onOpen}
      />
      {menu && <div className="relative -mt-1.5 -mr-1.5 flex">{menu}</div>}
    </Card>
  );
}

/** A result's evaluation: Black's, as the list has it, or whose the mate is. */
function evaluationOf(
  a: NotebookAnalysis,
  ply: number,
): { color: NotebookColor; text: string } | null {
  if (a.mateIn !== undefined) {
    const wins = a.mateIn > 0 === (turnAt(ply) === "black");
    return {
      color: wins ? "black" : "white",
      text: `mate in ${Math.abs(a.mateIn)}`,
    };
  }
  const rate = blackWinRate(a, ply);
  const parts = [];
  if (rate !== null) parts.push(`${formatWinRate(rate, false)}%`);
  if (a.value !== undefined) {
    const value = turnAt(ply) === "black" ? a.value : -a.value;
    parts.push(`(${formatValueBare(value)})`);
  }
  return parts.length > 0 ? { color: "black", text: parts.join(" ") } : null;
}

/** A line of a card, laid out as the Engine and Mate tabs' summaries. */
const SUMMARY_CLASS = "flex flex-wrap items-center gap-x-3";

function AnalysisNote({
  analysis: a,
  ply,
  onAnalyze,
  menu,
}: {
  analysis: NotebookAnalysis;
  ply: number;
  onAnalyze: () => void;
  menu: ReactNode;
}) {
  const evaluation = evaluationOf(a, ply);
  return (
    <ResultCard
      label="Analyse in the Engine tab"
      title={[
        a.analyzedAt && `Found ${new Date(a.analyzedAt).toLocaleString()}`,
        a.nodes > 0 && countOf(a.nodes, "node"),
      ]
        .filter(Boolean)
        .join("\n")}
      onOpen={onAnalyze}
      menu={menu}
    >
      <span className="flex items-center gap-1 font-medium text-foreground">
        <Rocket aria-hidden="true" className="size-3.5 shrink-0" />
        {[a.engine.name, a.engine.version].filter(Boolean).join(" ")}
      </span>
      <div className={SUMMARY_CLASS}>
        <span className="flex items-center gap-1 font-medium text-foreground tabular-nums">
          {evaluation === null ? (
            "—"
          ) : (
            <>
              <Stone color={evaluation.color} />
              <span className="sr-only">{colorName(evaluation.color)}</span>
              {evaluation.text}
            </>
          )}
        </span>
        {a.best !== undefined && <BestMove move={a.best} />}
        {a.depth > 0 && <span className="tabular-nums">depth {a.depth}</span>}
        <SearchStats
          elapsedMs={a.elapsedMs}
          nodes={a.nodes > 0 ? a.nodes : null}
          secondsDigits={1}
        />
      </div>
      {a.pv.length > 1 && <span>{a.pv.join(" ")}</span>}
    </ResultCard>
  );
}

function MateNote({
  mate,
  onShow,
  menu,
}: {
  mate: NotebookMate;
  onShow: () => void;
  menu: ReactNode;
}) {
  const { black, white } = mate.addedStones;
  const added = [
    black.length > 0 && `Black ${black.join(" ")}`,
    white.length > 0 && `White ${white.join(" ")}`,
  ].filter(Boolean);
  return (
    <ResultCard
      label="Show in the Mate tab"
      title={countOf(mate.nodes, "node")}
      onOpen={onShow}
      menu={menu}
    >
      <div className={SUMMARY_CLASS}>
        <span className="flex items-center gap-1 font-medium text-foreground">
          <Goal aria-hidden="true" className="size-3.5 shrink-0" />
          <Stone color={mate.attacker} />
          {solveModeLabel(mate.query.mode)}
          <span className="text-green-600 dark:text-green-400">
            {countOf(mate.line.length, "move")}
          </span>
        </span>
        <SearchStats
          elapsedMs={mate.elapsedMs}
          nodes={mate.nodes}
          secondsDigits={2}
        />
      </div>
      {added.length > 0 && <span>With {added.join(", ")} added</span>}
      <span>{mate.line.join(" ")}</span>
    </ResultCard>
  );
}
