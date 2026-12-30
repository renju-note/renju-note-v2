import { useMemo } from "react";
import type { EngineState } from "@/app/useEngine";
import type { PlayersState } from "@/app/usePlayers";
import type { ReviewState } from "@/app/useReview";
import { GameReview } from "@/components/analysis/GameReview";
import { PositionSummary } from "@/components/analysis/PositionSummary";
import { RootMovesTable } from "@/components/analysis/RootMovesTable";
import { PresetBar } from "@/components/settings/PresetBar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { GameSnapshotDto, PointDto } from "@/engine/types";
import { onlyMove } from "@/lib/analyses";
import { releaseClickFocus } from "@/lib/keyboard";
import { parsePoint, type NotebookPoint } from "@/lib/notebook";
import { startsWithMoves } from "@/lib/variations";

/** The Engine tab's tabs: the candidates of the latest search, or the review
 * of the whole game. */
export type EngineView = "candidates" | "review";

/** The Engine tab: its time control, what it says of the board's position,
 * and under them its candidates or the game's review. */
export function EngineTab({
  engine,
  settings,
  view,
  onChangeView,
  review,
  game,
  mainLine,
  onSelectMoves,
  onOpenSettings,
  boardHover,
  onHoverMove,
}: {
  engine: EngineState;
  settings: PlayersState;
  view: EngineView;
  onChangeView: (view: EngineView) => void;
  review: ReviewState;
  game: GameSnapshotDto;
  /** The notebook's game, which the review is of. */
  mainLine: NotebookPoint[];
  /** Shows a position of the game on the board. */
  onSelectMoves: (moves: PointDto[]) => void;
  onOpenSettings: () => void;
  /** The board point under the cursor: its row is pointed out. */
  boardHover: PointDto | null;
  onHoverMove: (p: PointDto | null) => void;
}) {
  const line = useMemo(() => mainLine.map(parsePoint), [mainLine]);
  const { progress } = review;
  return (
    <>
      <div className="shrink-0">
        <PresetBar
          presets={settings.presets}
          preset={settings.preset}
          onSelectPreset={settings.selectPreset}
          multipv={settings.multipv}
          onMultipvChange={settings.setMultipv}
          threads={settings.threads}
          onThreadsChange={settings.setThreads}
          canUseThreads={settings.canUseThreads}
          // After the menu has closed and given focus back to its button, so
          // that the dialog keeps the focus.
          onSelectCustom={() => window.setTimeout(onOpenSettings)}
        />
      </div>
      <div className="shrink-0">
        <PositionSummary current={engine.currentAnalysis} />
      </div>
      <Tabs
        value={view}
        onValueChange={(v) => onChangeView(v as EngineView)}
        className="min-h-0 flex-1 portrait:flex-none"
      >
        <TabsList className="w-full shrink-0">
          <TabsTrigger value="candidates" onClick={releaseClickFocus}>
            Candidates
          </TabsTrigger>
          <TabsTrigger value="review" onClick={releaseClickFocus}>
            Review
            {progress && (
              <span className="text-xs tabular-nums opacity-70">
                {progress.done}/{progress.total}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="candidates" className="min-h-0 portrait:flex-none">
          <RootMovesTable
            rootMoves={engine.latestAnalysis?.rootMoves ?? []}
            onlyMove={onlyMove(engine.latestAnalysis)}
            multipv={engine.latestAnalysis?.multipv ?? false}
            onHoverMove={onHoverMove}
            boardFocus={boardHover}
          />
        </TabsContent>
        <TabsContent
          value="review"
          className="min-h-0 overflow-y-auto portrait:flex-none portrait:overflow-visible"
        >
          <GameReview
            review={review}
            moves={mainLine}
            ply={startsWithMoves(line, game.moves) ? game.ply : null}
            onSelectPly={(ply) => onSelectMoves(line.slice(0, ply))}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
