import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { PlayerSettings } from "@/lib/players";

/** Which engine plays the colour, or a person. */
export function EngineSection({
  onPickExternal,
  player,
  onChange,
}: {
  onPickExternal?: () => Promise<string | null>;
  player: PlayerSettings;
  onChange: (next: PlayerSettings) => void;
}) {
  const manual = player.manual === true;
  const external = !manual && player.engine === "external";
  const builtin = !manual && !external;
  const remembered = player.externalCommand !== "";
  // Coming back from Default or Manual reuses the engine chosen before; the
  // dialog opens when there is none yet, or when External is already selected
  // (to choose another). Selected while the dialog is open. Cancelling goes
  // back to what was selected before.
  const pickExternal = async () => {
    if (!onPickExternal) return;
    if (!external && remembered) {
      onChange({ ...player, engine: "external", manual: false });
      return;
    }
    onChange({ ...player, engine: "external", manual: false });
    const path = await onPickExternal().catch(() => null);
    if (path !== null) {
      onChange({
        ...player,
        engine: "external",
        manual: false,
        externalCommand: path,
      });
    } else {
      onChange(
        external || remembered ? player : { ...player, engine: "alphabeta" },
      );
    }
  };

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Engine</h3>
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              className="w-24"
              variant={builtin ? "default" : "outline"}
              onClick={() =>
                onChange({ ...player, engine: "alphabeta", manual: false })
              }
            >
              Default
            </Button>
          </TooltipTrigger>
          <TooltipContent>The built-in AlphaBeta engine</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              className="w-24"
              variant={manual ? "default" : "outline"}
              onClick={() => onChange({ ...player, manual: true })}
            >
              Manual
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            You play this colour on the board, also after Start
          </TooltipContent>
        </Tooltip>
      </div>
      {/* External engines run only in the desktop app. */}
      {onPickExternal && (
        <div className="flex min-w-0 items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                className="w-24 shrink-0"
                variant={external ? "default" : "outline"}
                onClick={() => void pickExternal()}
              >
                External
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {external
                ? "Choose another piskvork engine"
                : remembered
                  ? "Use the piskvork engine chosen before"
                  : "Choose a piskvork engine to run as a child process"}
            </TooltipContent>
          </Tooltip>
          {external && player.externalCommand && (
            <PathField path={player.externalCommand} />
          )}
        </div>
      )}
    </section>
  );
}

/** A read-only path that keeps its end in view: a long one is cut off at
 * the start. Shown in full on hover or focus. */
function PathField({ path }: { path: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Right-to-left so that overflow cuts the start; the path itself
            stays left-to-right inside. */}
        <div
          dir="rtl"
          tabIndex={0}
          role="textbox"
          aria-readonly
          aria-label="External engine path"
          className="flex h-8 min-w-0 flex-1 items-center justify-end rounded-md border border-input px-3 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
        >
          <span className="min-w-0 truncate">
            <bdi dir="ltr">{path}</bdi>
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-96 font-mono break-all">
        {path}
      </TooltipContent>
    </Tooltip>
  );
}
