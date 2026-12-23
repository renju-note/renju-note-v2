import { Stone } from "@/components/database/Stone";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatWinRate, solveModeLabel } from "@/engine/types";
import {
  blackWinRate,
  turnAt,
  type NotebookAnalysis,
  type NotebookMate,
  type NotebookPosition,
} from "@/lib/notebook";

/** What the notebook has of one position: the comment, the engines' results
 * and the mates found. */
export function PositionNotes({
  ply,
  position,
  onChangeComment,
  onShowMate,
}: {
  ply: number;
  position: NotebookPosition | undefined;
  onChangeComment: (comment: string) => void;
  /** Shows a mate in the Mate tab. */
  onShowMate: (mate: NotebookMate) => void;
}) {
  return (
    // Room for the comment's focus ring, which the fold clips.
    <div className="flex flex-col gap-3 p-1 text-xs">
      <Textarea
        aria-label="Comment"
        className="text-foreground"
        placeholder="Comment"
        value={position?.comment ?? ""}
        onChange={(e) => onChangeComment(e.target.value)}
      />
      {position?.analyses?.map((a) => (
        <AnalysisNote
          key={`${a.engine.name} ${a.engine.version}`}
          analysis={a}
          ply={ply}
        />
      ))}
      {position?.mates?.map((m, i) => (
        <MateNote key={i} mate={m} onShow={() => onShowMate(m)} />
      ))}
    </div>
  );
}

/** A result's evaluation for Black, as the list has it. */
function evaluationText(a: NotebookAnalysis, ply: number): string {
  if (a.mateIn !== undefined) {
    const wins = a.mateIn >= 0 === (turnAt(ply) === "black");
    return `${wins ? "Black" : "White"} mates in ${Math.abs(a.mateIn)}`;
  }
  const rate = blackWinRate(a, ply);
  const parts = [];
  if (rate !== null) parts.push(`${formatWinRate(rate, false)}%`);
  if (a.value !== undefined) {
    const value = turnAt(ply) === "black" ? a.value : -a.value;
    parts.push(`(${value > 0 ? "+" : ""}${value})`);
  }
  return parts.length > 0 ? `Black ${parts.join(" ")}` : "—";
}

function AnalysisNote({
  analysis: a,
  ply,
}: {
  analysis: NotebookAnalysis;
  ply: number;
}) {
  const figures = [
    a.nodes > 0 && `${a.nodes.toLocaleString()} nodes`,
    `${(a.elapsedMs / 1000).toFixed(1)} s`,
    a.depth > 0 && `depth ${a.depth}`,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-medium text-foreground">
        {a.engine.name}
        {a.engine.version !== null && ` ${a.engine.version}`}
      </span>
      <span className="tabular-nums">
        {evaluationText(a, ply)}
        {a.best !== undefined && ` · best ${a.best}`}
      </span>
      <span
        className="tabular-nums"
        title={
          a.analyzedAt && `Found ${new Date(a.analyzedAt).toLocaleString()}`
        }
      >
        {figures.join(" · ")}
      </span>
      {a.pv.length > 1 && <span>{a.pv.join(" ")}</span>}
    </div>
  );
}

function MateNote({ mate, onShow }: { mate: NotebookMate; onShow: () => void }) {
  const { black, white } = mate.addedStones;
  const added = [
    black.length > 0 && `Black ${black.join(" ")}`,
    white.length > 0 && `White ${white.join(" ")}`,
  ].filter(Boolean);
  return (
    <div className="flex items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1 font-medium text-foreground">
          <Stone color={mate.attacker} />
          {solveModeLabel(mate.query.mode)}, {mate.line.length}{" "}
          {mate.line.length === 1 ? "move" : "moves"}
        </span>
        {added.length > 0 && <span>With {added.join(", ")} added</span>}
        <span className="tabular-nums">
          {mate.nodes.toLocaleString()} nodes ·{" "}
          {(mate.elapsedMs / 1000).toFixed(1)} s
        </span>
        <span>{mate.line.join(" ")}</span>
      </div>
      <Button variant="outline" size="sm" onClick={onShow}>
        Show
      </Button>
    </div>
  );
}
