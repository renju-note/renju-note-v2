import type { EngineState } from "@/app/useEngine";
import type { PlayersState } from "@/app/usePlayers";
import { PositionSummary } from "@/components/analysis/PositionSummary";
import { RootMovesTable } from "@/components/analysis/RootMovesTable";
import { PresetBar } from "@/components/settings/PresetBar";
import type { PointDto } from "@/engine/types";
import { onlyMove } from "@/lib/analyses";

/** The Engine tab: its time control, what it says of the board's position,
 * and its candidates. */
export function EngineTab({
  engine,
  settings,
  onOpenSettings,
  boardHover,
  onHoverMove,
}: {
  engine: EngineState;
  settings: PlayersState;
  onOpenSettings: () => void;
  /** The board point under the cursor: its row is pointed out. */
  boardHover: PointDto | null;
  onHoverMove: (p: PointDto | null) => void;
}) {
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
      <div className="min-h-0 flex-1 portrait:flex-none">
        <RootMovesTable
          rootMoves={engine.latestAnalysis?.rootMoves ?? []}
          onlyMove={onlyMove(engine.latestAnalysis)}
          multipv={engine.latestAnalysis?.multipv ?? false}
          onHoverMove={onHoverMove}
          boardFocus={boardHover}
        />
      </div>
    </>
  );
}
