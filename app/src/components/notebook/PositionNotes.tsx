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
  turnAt,
  type NotebookAnalysis,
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

/** One result, an engine's or a mate: a header row, with the menu at its
 * right end, over the details. A click anywhere but on the menu opens it. */
function ResultCard({
  label,
  title,
  onOpen,
  header,
  menu,
  children,
}: {
  /** What a click does. */
  label: string;
  title?: string;
  onOpen: () => void;
  header: ReactNode;
  menu: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="relative min-w-0 gap-1 rounded-md p-3 text-muted-foreground shadow-none transition-colors has-[>button:hover]:bg-accent">
      {/* Over the whole card but the menu, which comes after it. */}
      <button
        type="button"
        aria-label={label}
        title={title}
        className="absolute inset-0 cursor-pointer rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        onClick={onOpen}
      />
      <div className="flex items-center gap-2 text-sm">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
          {header}
        </div>
        {/* The margins keep the button from making the row higher, and put
            its icon near the card's edge. */}
        {menu && <div className="relative -my-1.5 -mr-1.5 flex">{menu}</div>}
      </div>
      {children}
    </Card>
  );
}

/** A result's evaluation for the side to move: its win rate and value, or
 * the plies to a mate. */
function evaluationOf(a: NotebookAnalysis): string {
  if (a.mateIn !== undefined) {
    return `${a.mateIn > 0 ? "mate" : "mated"} in ${Math.abs(a.mateIn)}`;
  }
  const parts = [];
  if (a.winRate !== undefined) {
    parts.push(`${formatWinRate(a.winRate, false)}%`);
  }
  if (a.value !== undefined) parts.push(`(${formatValueBare(a.value)})`);
  return parts.join(" ") || "—";
}

/** The first line under a card's header, the search's figures at its right. */
const STATS_CLASS = "flex flex-wrap items-center gap-x-3";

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
  const turn = turnAt(ply);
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
      header={
        <>
          <span className="flex items-center gap-1 font-medium text-foreground tabular-nums">
            <Rocket aria-hidden="true" className="size-3.5 shrink-0" />
            <Stone color={turn} />
            <span className="sr-only">{colorName(turn)}</span>
            {evaluationOf(a)}
          </span>
          {a.best !== undefined && <BestMove move={a.best} />}
        </>
      }
      menu={menu}
    >
      <div className={STATS_CLASS}>
        <span>
          {[a.engine.name, a.engine.version].filter(Boolean).join(" ")}
        </span>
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
      header={
        <span className="flex items-center gap-1 font-medium text-foreground">
          <Goal aria-hidden="true" className="size-3.5 shrink-0" />
          <Stone color={mate.attacker} />
          {solveModeLabel(mate.query.mode)}
          <span className="text-green-600 dark:text-green-400">
            {countOf(mate.line.length, "move")}
          </span>
        </span>
      }
      menu={menu}
    >
      <div className={STATS_CLASS}>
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
