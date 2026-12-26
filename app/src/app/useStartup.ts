import { useEffect } from "react";
import type { GameFileState } from "@/app/useGameFile";
import type { PlayersState } from "@/app/usePlayers";
import type { EngineClient } from "@/engine/client";
import { OVERLAY_MENU, type BoardOverlay } from "@/lib/board-marks";
import { errorText } from "@/lib/error-text";
import { clearLink } from "@/lib/link";
import { playerFromPreset, shownPresets } from "@/lib/players";

/** On the app's start: reads the presets and the engine's parameters, and
 * follows the options of the command line or the URL. */
export function useStartup({
  client,
  settings,
  files,
  setOverlay,
  setMovesText,
  setStatus,
}: {
  client: EngineClient;
  settings: PlayersState;
  files: GameFileState;
  setOverlay: (overlay: BoardOverlay) => void;
  /** Sets the text that Paste moves opens with. */
  setMovesText: (text: string) => void;
  setStatus: (status: string) => void;
}) {
  useEffect(() => {
    let cancelled = false;

    const start = async () => {
      const [presets, engineParams, startup] = await Promise.all([
        client.listPresets().then(shownPresets),
        client.listEngineParams(),
        client.getStartupArgs(),
      ]);
      if (cancelled) return;
      // Not before: in development the effect runs twice, and the run that
      // goes on must still find the link.
      clearLink();

      settings.setPresets(presets);
      settings.setEngineParams(engineParams);
      const preset =
        presets.find((p) => p.name === startup.preset) ?? presets[0];
      if (preset) {
        const player = playerFromPreset(preset, startup.external ?? "");
        if (startup.external) player.engine = "external";
        settings.setPlayers([player, { ...player }]);
      }

      const overlay = OVERLAY_MENU.find((o) => o.id === startup.overlay);
      if (overlay) setOverlay(overlay.id);

      const { moves, open: path } = startup;
      if (moves) {
        setMovesText(moves);
        await files.loadPasted(moves);
      } else if (path && client.openFile) {
        await files.loadFile(async () => ({
          path,
          text: await client.openFile!(path),
        }));
      }
    };

    start().catch((err) => {
      if (!cancelled) setStatus(errorText(err));
    });
    return () => {
      cancelled = true;
    };
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
