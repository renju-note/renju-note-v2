import {
  Ban,
  Camera,
  ChartPie,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Crown,
  EllipsisVertical,
  Eye,
  Film,
  Gauge,
  GitBranch,
  GitBranchPlus,
  Hash,
  PanelLeft,
  PanelRight,
  Replace,
  Eraser,
  type LucideIcon,
  Play,
  Route,
  SkipBack,
  SkipForward,
  Square,
  Target,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  OVERLAY_LABELS,
  OVERLAY_MENU,
  type BoardOverlay,
  type PlayerDto,
} from "@/engine/types";
import { TABS, type TabId } from "@/lib/tabs";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { countOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BOARD_COLORS, type BoardColor } from "./BoardView";

/** Play and Stop share a width so the gap between them sits at the center;
 * on narrow screens they drop their labels like the navigation buttons. */
const AUTO_PAIR_BUTTON_CLASS = "w-22 max-sm:w-12";
/** On narrow screens (phones held upright) the labels drop to keep one row. */
const NAV_LABEL_CLASS = "max-sm:sr-only";
/** Purple: in Mate mode, the arrows that can walk the mate line; and a
 * button whose settings are off their defaults. */
export const PURPLE_BUTTON_CLASS =
  "border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 dark:border-purple-400/30 dark:bg-purple-500/20 dark:hover:bg-purple-500/30";
const MATE_NAV_CLASS = PURPLE_BUTTON_CLASS;
/** A toggle when on: purple, like the arrows in Mate mode. */
export const MATE_TOGGLE_ON_CLASS =
  "data-[state=on]:border-purple-500/30 data-[state=on]:bg-purple-500/10 data-[state=on]:text-foreground data-[state=on]:hover:bg-purple-500/20 dark:data-[state=on]:border-purple-400/30 dark:data-[state=on]:bg-purple-500/20 dark:data-[state=on]:hover:bg-purple-500/30";
/** Stop's colours, also Clear's in Mate mode. */
const STOP_CLASS =
  "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive dark:bg-destructive/20 dark:hover:bg-destructive/30";
/** Play's colours, in Auto mode. */
const PLAY_CLASS =
  "border-green-600/30 bg-green-600/10 text-green-700 hover:bg-green-600/20 hover:text-green-700 dark:border-green-500/30 dark:bg-green-600/20 dark:text-green-400 dark:hover:bg-green-600/30 dark:hover:text-green-400";
const OVERLAY_ICONS: Record<BoardOverlay, LucideIcon> = {
  none: Ban,
  eval: Gauge,
  pv: Route,
  candidates: Target,
};

/** How Mate mode shows the mate on the board: only its next move, or all
 * its moves numbered from 1 (the game's own moves unnumbered), or numbered
 * on from the game's moves. */
export type MateLineView = "next" | "fromOne" | "continued";

export const MATE_LINE_VIEWS: readonly { id: MateLineView; label: string }[] =
  [
    { id: "next", label: "Next move" },
    { id: "fromOne", label: "Mate numbered from 1" },
    { id: "continued", label: "Numbered after the game" },
  ];

export interface MateControls {
  /** How Mate mode shows the mate on the board. */
  lineView: MateLineView;
  onSelectLineView: (view: MateLineView) => void;
  /** The Mate tab's settings are valid and nothing runs. */
  canSolve: boolean;
  /** The solver is running: Stop is shown. */
  solving: boolean;
  /** Why Solve is off, or `null` when it is on. */
  solveBlocked: string | null;
  onSolve: () => void;
  onStop: () => void;
  /** Outside Mate mode: the colour a click on the board puts as an added
   * stone, or `null` when clicks play moves. */
  placing: PlayerDto | null;
  onSelectPlacing: (placing: PlayerDto | null) => void;
  /** Stones can be added now: nothing runs. */
  canPlace: boolean;
  /** The stones added to the position. */
  extraStones: number;
  /** Takes them all away. */
  onClearExtraStones: () => void;
}

/** In the Database tab, in Start's and the overlay's places. */
export interface DatabaseControls {
  /** The next move played most in the board's position, if any. */
  mostPlayed: string | null;
  /** Plays that move. */
  onPlayMostPlayed: () => void;
  /** The moves played next are on the board. */
  showMarks: boolean;
  onToggleMarks: () => void;
  /** A game found, shown on the board in place of the game's position:
   * its line takes the toolbar's upper row, and Replace and Add as
   * variation alone the lower. */
  preview: { label: string; result: string; moves: number } | null;
  /** Lets the game shown go, back to the board's own. */
  onClosePreview: () => void;
  /** Whether Replace is the main button rather than Add as variation: the
   * notebook has no game info of its own. */
  replaceFirst: boolean;
  /** Puts the game shown in place of the notebook's. */
  onReplaceWithPreview: () => void;
  /** Adds the game shown to the notebook's moves as a variation. */
  onAddPreview: () => void;
}

/** In the Notebook tab, in Start's place: buttons to the other tabs, the
 * Engine one being Start. */
export interface NotebookControls {
  /** Goes to the Mate tab and solves the board's position there. */
  onMate: () => void;
  onDatabase: () => void;
}

/** Mate mode: the arrows walk the current mate line from its base, and
 * Clear takes Solve's place. */
export interface MateLineControls {
  /** Clears the mate line, back to Default mode. */
  onClear: () => void;
}

/** Where the board and its controls stand in landscape: the tabs take the
 * other half. */
export type BoardSide = "left" | "right";

export interface LayoutControls {
  boardSide: BoardSide;
  onSelectBoardSide: (side: BoardSide) => void;
}

/** Options and Actions: square with the icon alone, the label beside it
 * where the toolbar is wide enough. */
const LABELLED_ICON_BUTTON =
  "w-9 has-[>svg]:px-0 @md:w-auto @md:has-[>svg]:px-3";
const BUTTON_LABEL = "hidden @md:inline";

export interface TabControls {
  tab: TabId;
  onSelectTab: (tab: TabId) => void;
}

export interface BoardControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  showNumbers: boolean;
  showForbiddens: boolean;
  showVariations: boolean;
  boardColor: BoardColor;
  /** In landscape, the choice of the board's side; `null` in portrait, where
   * the board stands above the tabs. */
  layout: LayoutControls | null;
  /** In portrait, where the tab bar is hidden: the button at the left end of
   * the lower row that shows the current tab and switches to another; `null`
   * in landscape. */
  tabs: TabControls | null;
  overlay: BoardOverlay;
  /** In the Mate tab: Solve (or Stop while it runs) takes Start's place, and
   * the mate line's toggle the overlay menu's, the engine and its overlay
   * being unused there. */
  mate: MateControls | null;
  /** In Mate mode, in `mate`'s place. */
  mateLine: MateLineControls | null;
  /** In the Database tab: Top move (plays the next move played most) takes
   * Start's place, and the next moves' toggle the overlay menu's. */
  database: DatabaseControls | null;
  /** In the Notebook tab: buttons to the other tabs take Start's place, and
   * there is no overlay menu, the engine being unused there. */
  notebook: NotebookControls | null;
  /** After Start: the engine plays both colours. */
  autoPlaying: boolean;
  /** The colours the engine plays after Start (not set to Manual). */
  engineSides: [boolean, boolean];
  /** The engine has a move ready that Play can make at once. */
  canPlayNow: boolean;
  onFirst: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onLast: () => void;
  onToggleNumbers: () => void;
  onToggleForbiddens: () => void;
  onToggleVariations: () => void;
  onSelectBoardColor: (color: BoardColor) => void;
  onStartAuto: () => void;
  onStopAuto: () => void;
  /** Plays the engine's current best move, the engine playing on. */
  onPlayNow: () => void;
  onSelectOverlay: (overlay: BoardOverlay) => void;
  /** Copies the moves to the clipboard. */
  onCopyMoves: () => void;
  /** Saves the board as shown as a PNG. */
  onScreenshot: () => void;
  /** Asks for the moves of an animation of the board and saves it. */
  onSaveAnimation: () => void;
  /** Asks for moves as text. */
  onPasteMoves: () => void;
}

/** An outline icon button named by its tooltip. */
function IconButton({
  label,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A span keeps the tooltip while the button is disabled. */}
        <span className="flex">
          <Button variant="outline" size="icon" aria-label={label} {...props} />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function BoardControls({
  canUndo,
  canRedo,
  showNumbers,
  showForbiddens,
  showVariations,
  boardColor,
  layout,
  tabs,
  overlay,
  mate,
  mateLine,
  database,
  notebook,
  autoPlaying,
  engineSides,
  canPlayNow,
  onFirst,
  onUndo,
  onRedo,
  onLast,
  onToggleNumbers,
  onToggleForbiddens,
  onToggleVariations,
  onSelectBoardColor,
  onStartAuto,
  onStopAuto,
  onPlayNow,
  onSelectOverlay,
  onCopyMoves,
  onScreenshot,
  onSaveAnimation,
  onPasteMoves,
}: BoardControlsProps) {
  /** A game found is shown on the board: the toolbar is its line and what
   * to do with it. */
  const preview = database?.preview ?? null;
  const locked = preview !== null;
  const lockClass = locked ? "invisible" : undefined;
  const navClass = (enabled: boolean) =>
    mateLine !== null && enabled ? MATE_NAV_CLASS : undefined;
  const startTooltip =
    engineSides[0] && engineSides[1]
      ? "The engine plays both colours"
      : engineSides[0]
        ? "The engine plays Black; you play White"
        : engineSides[1]
          ? "The engine plays White; you play Black"
          : "Both colours are Manual in Settings";

  return (
    <div className="@container flex w-full flex-col gap-2">
      {/* Row 1: midpoint between Undo and Redo always aligns with the board center */}
      {preview !== null && database !== null ? (
        <div className="flex h-9 min-w-0 items-center gap-2 rounded-md border bg-muted/40 pr-1 pl-3 text-sm">
          <span className="min-w-0 truncate" title={preview.label}>
            {preview.label}
          </span>
          <span className="shrink-0 font-medium tabular-nums">
            {preview.result}
          </span>
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {countOf(preview.moves, "move")}
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="ml-auto size-7 shrink-0"
                aria-label="Close the game"
                onClick={database.onClosePreview}
              >
                <X />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Back to the board (Esc)</TooltipContent>
          </Tooltip>
        </div>
      ) : (
      <div className="grid grid-cols-2 items-center gap-1">
        <div className="flex items-center justify-end gap-1">
          <div className="mr-auto flex items-center gap-1">
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      className={LABELLED_ICON_BUTTON}
                      aria-label="Display options"
                    >
                      <Eye />
                      <span className={BUTTON_LABEL}>Options</span>
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>Display options</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="start" side="top">
                {layout && (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Layout</DropdownMenuLabel>
                      <DropdownMenuRadioGroup
                        value={layout.boardSide}
                        onValueChange={(value) =>
                          layout.onSelectBoardSide(value as BoardSide)
                        }
                      >
                        <DropdownMenuRadioItem value="left">
                          <PanelLeft />
                          Board on the left
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="right">
                          <PanelRight />
                          Board on the right
                        </DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Display options</DropdownMenuLabel>
                  <DropdownMenuCheckboxItem
                    checked={showNumbers}
                    onCheckedChange={onToggleNumbers}
                  >
                    <Hash />
                    Move numbers
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem
                    checked={showForbiddens}
                    onCheckedChange={onToggleForbiddens}
                  >
                    <X />
                    Forbidden points
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem
                    checked={showVariations}
                    onCheckedChange={onToggleVariations}
                  >
                    <GitBranch />
                    Variations
                  </DropdownMenuCheckboxItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Board colour</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={boardColor}
                    onValueChange={(value) => onSelectBoardColor(value as BoardColor)}
                  >
                    {BOARD_COLORS.map((item) => (
                      <DropdownMenuRadioItem key={item.id} value={item.id}>
                        <span
                          aria-hidden="true"
                          className="size-4 shrink-0 rounded-full border border-foreground/20"
                          style={{
                            background: `linear-gradient(135deg, ${item.surface[0]}, ${item.surface[2]})`,
                          }}
                        />
                        {item.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <IconButton
            label={mateLine ? "Back to the mate's start" : "First move"}
            disabled={!canUndo}
            className={navClass(canUndo)}
            onClick={onFirst}
          >
            <SkipBack />
          </IconButton>
          <IconButton
            label="Undo"
            disabled={!canUndo}
            className={navClass(canUndo)}
            onClick={onUndo}
          >
            <ChevronLeft />
          </IconButton>
        </div>

        <div className="flex items-center justify-start gap-1">
          <IconButton
            label="Redo"
            disabled={!canRedo}
            className={navClass(canRedo)}
            onClick={onRedo}
          >
            <ChevronRight />
          </IconButton>
          <IconButton
            label={mateLine ? "The mate's end" : "Last move"}
            disabled={!canRedo}
            className={navClass(canRedo)}
            onClick={onLast}
          >
            <SkipForward />
          </IconButton>

          <div className="ml-auto flex items-center gap-1">
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      className={LABELLED_ICON_BUTTON}
                      aria-label="Actions"
                    >
                      <EllipsisVertical />
                      <span className={BUTTON_LABEL}>Actions</span>
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>Actions</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" side="top">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Moves</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={onCopyMoves}>
                    <Copy />
                    Copy moves
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onPasteMoves}>
                    <ClipboardPaste />
                    Paste moves
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Board</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={onScreenshot}>
                    <Camera />
                    Save screenshot
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onSaveAnimation}>
                    <Film />
                    Save animation
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
      )}

      {/* Row 2: center of the Start button (or of the Play/Stop pair) aligns with the board center */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
        <div className={cn("flex min-w-0 items-center justify-end gap-1", lockClass)} inert={locked}>
          <div className="mr-auto flex min-w-0 items-center gap-1">
            {tabs && <TabMenu tabs={tabs} />}
          </div>
        </div>

        {mateLine !== null ? (
          /* The arrows walk the mate: Clear alone, in Solve's place. */
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                className={cn("w-28 max-sm:w-24", STOP_CLASS)}
                onClick={mateLine.onClear}
              >
                <X />
                Clear
              </Button>
            </TooltipTrigger>
            <TooltipContent>Clear the mate and leave Mate mode</TooltipContent>
          </Tooltip>
        ) : mate !== null ? (
          mate.solving ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  className={cn("w-28 max-sm:w-24", STOP_CLASS)}
                  onClick={mate.onStop}
                >
                  <Square className="fill-current" />
                  Stop
                </Button>
              </TooltipTrigger>
              <TooltipContent>Stop the mate solver</TooltipContent>
            </Tooltip>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                {/* A span keeps the tooltip while the button is disabled. */}
                <span>
                  <Button
                    className="w-28 max-sm:w-24"
                    disabled={!mate.canSolve}
                    onClick={mate.onSolve}
                  >
                    <Play />
                    Solve
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {mate.solveBlocked ??
                  "Ask the mate solver with the Mate tab's settings"}
              </TooltipContent>
            </Tooltip>
          )
        ) : autoPlaying ? (
          /* The gap between Play and Stop aligns with the board center. */
          <div className="grid grid-cols-2 gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(AUTO_PAIR_BUTTON_CLASS, PLAY_CLASS)}
                  disabled={!canPlayNow}
                  onClick={onPlayNow}
                >
                  <Play className="fill-current" />
                  <span className={NAV_LABEL_CLASS}>Play</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Play the engine&apos;s current best move</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(AUTO_PAIR_BUTTON_CLASS, STOP_CLASS)}
                  onClick={onStopAuto}
                >
                  <Square className="fill-current" />
                  <span className={NAV_LABEL_CLASS}>Stop</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Stop the engine playing</TooltipContent>
            </Tooltip>
          </div>
        ) : database?.preview ? (
          /* The gap between the two aligns with the board center. */
          <div className="grid grid-cols-2 gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={database.replaceFirst ? "default" : "outline"}
                  onClick={database.onReplaceWithPreview}
                >
                  <Replace />
                  Replace
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Open this game in place of the notebook&apos;s
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={database.replaceFirst ? "outline" : "default"}
                  onClick={database.onAddPreview}
                >
                  <GitBranchPlus />
                  Add as variation
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Add this game to the notebook from where it leaves its moves
              </TooltipContent>
            </Tooltip>
          </div>
        ) : database !== null ? (
          <Tooltip>
            <TooltipTrigger asChild>
              {/* A span keeps the tooltip while the button is disabled. */}
              <span>
                <Button
                  className="w-28 max-sm:w-24 max-sm:gap-1"
                  disabled={database.mostPlayed === null}
                  onClick={database.onPlayMostPlayed}
                >
                  <Crown />
                  Top move
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {database.mostPlayed === null
                ? "No next move in the database for this position"
                : `Play the next move played most: ${database.mostPlayed}`}
            </TooltipContent>
          </Tooltip>
        ) : notebook !== null ? (
          <div className="grid grid-cols-3 gap-1">
            <OpenTabButton
              tab="engine"
              besideTabMenu={tabs !== null}
              tooltip={startTooltip}
              disabled={!engineSides[0] && !engineSides[1]}
              onClick={onStartAuto}
            />
            <OpenTabButton
              tab="mate"
              besideTabMenu={tabs !== null}
              tooltip="Look for a mate with the Mate tab's settings"
              onClick={notebook.onMate}
            />
            <OpenTabButton
              tab="database"
              besideTabMenu={tabs !== null}
              tooltip="Look the position up in the database"
              onClick={notebook.onDatabase}
            />
          </div>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              {/* A span keeps the tooltip while the button is disabled. */}
              <span>
                <Button
                  className="w-28 max-sm:w-24"
                  disabled={!engineSides[0] && !engineSides[1]}
                  onClick={onStartAuto}
                >
                  <Play />
                  Start
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>{startTooltip}</TooltipContent>
          </Tooltip>
        )}

        <div className={cn("flex min-w-0 items-center justify-start gap-1", lockClass)} inert={locked}>
          <div className="ml-auto min-w-0">
            {database !== null ? (
              <div className="flex items-center gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    {/* A span keeps the tooltip's data-state off the toggle,
                        whose own data-state="on" colours it. */}
                    <span className="flex">
                      <Toggle
                        variant="outline"
                        className={MATE_TOGGLE_ON_CLASS}
                        aria-label="Next moves on the board"
                        pressed={database.showMarks}
                        onPressedChange={database.onToggleMarks}
                      >
                        <ChartPie />
                      </Toggle>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {database.showMarks
                      ? "Next moves: on the board"
                      : "Next moves: not on the board"}
                  </TooltipContent>
                </Tooltip>
              </div>
            ) : mate !== null && mateLine === null ? (
              <div className="flex items-center gap-1">
                {mate.extraStones > 0 && (
                  <ClearExtraStonesButton
                    count={mate.extraStones}
                    disabled={!mate.canPlace}
                    onClear={mate.onClearExtraStones}
                  />
                )}
                {(["black", "white"] as const).map((color) => {
                  const on = mate.placing === color;
                  const name = color === "black" ? "Black" : "White";
                  return (
                    <Tooltip key={color}>
                      <TooltipTrigger asChild>
                        {/* A span keeps the tooltip's data-state off the
                            toggle, and the tooltip while it is disabled. */}
                        <span className="flex">
                          <Toggle
                            variant="outline"
                            className={MATE_TOGGLE_ON_CLASS}
                            aria-label={`Add ${name.toLowerCase()} stones`}
                            pressed={on}
                            disabled={!mate.canPlace}
                            onPressedChange={(pressed) =>
                              mate.onSelectPlacing(pressed ? color : null)
                            }
                          >
                            <StonePenIcon color={color} />
                          </Toggle>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        {on
                          ? `Adding ${name.toLowerCase()} stones: click one again to take it away`
                          : `Add ${name.toLowerCase()} stones to the position, for the Mate tab only`}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            ) : mate !== null ? (
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      {/* Purple, as the arrows that walk the mate. */}
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="Mate on the board"
                        className={PURPLE_BUTTON_CLASS}
                      >
                        <NumbersIcon />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>
                    Mate on the board:{" "}
                    {MATE_LINE_VIEWS.find((v) => v.id === mate.lineView)?.label}
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" side="top">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Mate on the board</DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={mate.lineView}
                      onValueChange={(id) =>
                        mate.onSelectLineView(id as MateLineView)
                      }
                    >
                      {MATE_LINE_VIEWS.map((v) => (
                        <DropdownMenuRadioItem key={v.id} value={v.id}>
                          {v.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : notebook !== null ? null : (
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="max-w-full">
                        <span className="truncate">
                          {OVERLAY_LABELS[overlay]}
                        </span>
                        <ChevronUp />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>On the board</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" side="top">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>On the board</DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={overlay}
                      onValueChange={(id) => onSelectOverlay(id as BoardOverlay)}
                    >
                      {OVERLAY_MENU.map((item) => {
                        const Icon = OVERLAY_ICONS[item.id];
                        return (
                          <DropdownMenuRadioItem key={item.id} value={item.id}>
                            <Icon />
                            {item.label}
                          </DropdownMenuRadioItem>
                        );
                      })}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** In the Notebook tab, a button to another tab, with the tab's icon and
 * name; the icon alone where the toolbar is narrow. */
function OpenTabButton({
  tab,
  besideTabMenu,
  tooltip,
  disabled,
  onClick,
}: {
  tab: Exclude<TabId, "notebook">;
  /** The tab menu is in the row too, and needs room for its label. */
  besideTabMenu: boolean;
  tooltip: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { label, icon: Icon } = TABS.find((t) => t.id === tab)!;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A span keeps the tooltip while the button is disabled. */}
        <span className="flex">
          <Button
            variant="outline"
            className={cn("w-9", besideTabMenu ? "@min-[38rem]:w-28" : "@md:w-28")}
            disabled={disabled}
            onClick={onClick}
          >
            <Icon />
            <span
              className={cn(
                "sr-only",
                besideTabMenu ? "@min-[38rem]:not-sr-only" : "@md:not-sr-only",
              )}
            >
              {label}
            </span>
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

/** lucide's `numbers` icon (ISC), newer than the lucide-react in use. */
function NumbersIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m10 4 2.6-1.95a.25.25 0 0 1 .4.2V10" />
      <path d="M16 14.535A4 4 0 0 1 18 14a2 2 0 0 1 0 4 2 2 0 0 1 0 4 4 4 0 0 1-2-.535" />
      <path d="M8 22H4.5a.5.5 0 0 1-.5-.5c0-2.68 4-2.932 4-5.5a2 2 0 0 0-2-2 2.5 2.5 0 0 0-2 1" />
    </svg>
  );
}

/** A stone with a pen's tip on it: adding stones of its colour. Drawn in
 * lucide's 24-unit square and stroke, to sit among its icons. */
function StonePenIcon({ color }: { color: PlayerDto }) {
  // lucide's pencil, scaled to 0.55 and moved so that its tip rests on the
  // stone; its stroke widened back to the icons' 2.
  const pencil = (
    <>
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
      <path d="m15 5 4 4" />
    </>
  );
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle
        cx={9}
        cy={15}
        r={7.5}
        fill={color === "black" ? "currentColor" : "none"}
        fillOpacity={0.8}
      />
      <g transform="translate(10.3 0.5) scale(0.55)" strokeWidth={2 / 0.55}>
        {/* A halo in the button's colour keeps the pen apart from the
            stone under it. */}
        <g stroke="var(--background)" strokeWidth={5.5 / 0.55}>
          {pencil}
        </g>
        <g fill="var(--background)">{pencil}</g>
      </g>
    </svg>
  );
}

/** Takes the stones added to the position away, once confirmed. */
function ClearExtraStonesButton({
  count,
  disabled,
  onClear,
}: {
  count: number;
  disabled: boolean;
  onClear: () => void;
}) {
  return (
    <AlertDialog>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A span keeps the tooltip while the button is disabled. */}
          <span className="flex">
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Clear the added stones"
                disabled={disabled}
              >
                <Eraser />
              </Button>
            </AlertDialogTrigger>
          </span>
        </TooltipTrigger>
        <TooltipContent>Clear the added stones</TooltipContent>
      </Tooltip>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Clear the added stones?</AlertDialogTitle>
          <AlertDialogDescription>
            {count === 1
              ? "The stone added to the position is taken away"
              : `The ${count} stones added to the position are taken away`}
            , and the moves can be walked again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onClear}>Clear</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The tab switcher of portrait, where the tab bar is hidden: the current
 * tab's icon and name on a round grey trigger, opening the list of tabs. It keeps
 * to its column, clear of the button at the toolbar's centre: the narrowest
 * phones drop the icon, and a name still too long is cut short. */
function TabMenu({ tabs }: { tabs: TabControls }) {
  const current = TABS.find((t) => t.id === tabs.tab) ?? TABS[0];
  const Icon = current.icon;
  return (
    // The div Radix puts around the list must be let shrink too.
    <NavigationMenu viewport={false} className="min-w-0 [&>div]:min-w-0">
      <NavigationMenuList className="min-w-0">
        <NavigationMenuItem className="min-w-0">
          <NavigationMenuTrigger
            aria-label={`Tab: ${current.label}`}
            className="max-w-full gap-1.5 rounded-full bg-secondary pr-2 pl-2.5 text-secondary-foreground hover:bg-secondary/80 focus:bg-secondary/80 data-[state=open]:bg-secondary/80 data-[state=open]:hover:bg-secondary/80 data-[state=open]:focus:bg-secondary/80 @max-[22rem]:pl-2 [&>svg]:shrink-0 [&>svg:last-child]:ml-0"
          >
            <Icon className="size-4 @max-[22rem]:hidden" />
            <span className="truncate">{current.label}</span>
          </NavigationMenuTrigger>
          {/* Above the trigger, as the toolbar's other menus open. */}
          <NavigationMenuContent className="absolute top-auto bottom-full z-50 w-auto min-w-40 group-data-[viewport=false]/navigation-menu:top-auto group-data-[viewport=false]/navigation-menu:mt-0 group-data-[viewport=false]/navigation-menu:mb-1.5 md:w-auto">
            <ul className="flex flex-col gap-0.5">
              {TABS.map(({ id, label, icon: TabIcon }) => (
                <li key={id}>
                  <NavigationMenuLink asChild active={id === tabs.tab}>
                    <button
                      type="button"
                      className="w-full flex-row items-center gap-2 text-left"
                      onClick={() => tabs.onSelectTab(id)}
                    >
                      <TabIcon />
                      {label}
                    </button>
                  </NavigationMenuLink>
                </li>
              ))}
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}
