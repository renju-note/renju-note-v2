import type { PlayersState } from "@/app/usePlayers";
import { SettingsPanel } from "@/components/settings/SettingsPanel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** The settings of each colour, opened by "Custom" in the Engine tab. */
export function SettingsDialog({
  open,
  onOpenChange,
  portrait,
  settings,
  onPickExternal,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  portrait: boolean;
  settings: PlayersState;
  /** Asks for an external engine's file, where the system can. */
  onPickExternal?: () => Promise<string | null>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        // Focus the dialog itself: focusing its first button would pop up
        // the button's tooltip.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        className={cn(
          "flex flex-col outline-none",
          portrait
            ? "max-h-[calc(var(--app-h)-2rem)] sm:max-w-lg"
            : // As tall as the screen allows, whatever it shows, so that its
              // size stays put when its contents change.
              "h-[calc(var(--app-h)-2rem)] sm:max-w-[min(64rem,calc(100%-4rem))]",
        )}
      >
        <DialogHeader className="shrink-0 text-left">
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>
        <SettingsPanel
          layout={portrait ? "tabs" : "columns"}
          onPickExternal={onPickExternal}
          presets={settings.presets}
          engineParams={settings.shownParams}
          switchValues={settings.switchValues}
          players={settings.players}
          onChange={(idx, next) =>
            settings.setPlayer(idx === 0 ? "black" : "white", next)
          }
        />
      </DialogContent>
    </Dialog>
  );
}
