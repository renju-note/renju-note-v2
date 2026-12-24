import { useElapsedSec, type Thinking } from "@/app/useThinking";
import {
  mateParamsChanged,
  resetMateParams,
} from "@/components/analysis/mate-form";
import { MateBar } from "@/components/analysis/MateBar";
import { MatePanel } from "@/components/analysis/MatePanel";
import { MateParams } from "@/components/analysis/MateParams";
import type { MateState } from "@/components/analysis/useMate";
import type { PlayerDto } from "@/engine/types";

/** The Mate tab: the solver's settings and its answer. */
export function MateTab({
  mate,
  turn,
  thinking,
}: {
  mate: MateState;
  turn: PlayerDto;
  thinking: Thinking | null;
}) {
  const elapsedSec = useElapsedSec(mate.solving ? thinking : null);
  return (
    <>
      <div className="shrink-0">
        <MateBar
          mode={mate.form.mode}
          onSelectMode={(mode) => mate.setForm((f) => ({ ...f, mode }))}
          attacker={mate.form.attacker}
          onSelectAttacker={mate.selectAttacker}
          showParams={mate.showParams}
          onToggleParams={mate.setShowParams}
          paramsChanged={mateParamsChanged(mate.form)}
          onResetParams={() => mate.setForm(resetMateParams)}
        />
      </div>
      {mate.showParams && (
        <div className="shrink-0">
          <MateParams form={mate.form} onChangeForm={mate.setForm} />
        </div>
      )}
      <MatePanel
        form={mate.form}
        turn={turn}
        runningSec={elapsedSec}
        run={mate.shownRun}
        line={
          mate.line !== null && mate.step !== null
            ? {
                line: mate.line,
                step: mate.step,
                fromOne: mate.lineView === "fromOne",
              }
            : null
        }
        extraStones={mate.mode ? [] : mate.extraStones}
      />
    </>
  );
}
