import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { startAnalytics } from "@/analytics";
import { BoardArea } from "@/app/BoardArea";
import { BoardToaster } from "@/app/BoardToaster";
import { BoardToolbar } from "@/app/BoardToolbar";
import { BookTab } from "@/app/BookTab";
import { DatabaseTab } from "@/app/DatabaseTab";
import { EngineTab } from "@/app/EngineTab";
import { FileInput } from "@/app/FileInput";
import { MateTab } from "@/app/MateTab";
import { SettingsDialog } from "@/app/SettingsDialog";
import { useBoardExport } from "@/app/useBoardExport";
import { useBookTab } from "@/app/useBookTab";
import { useDatabaseTab, warnIllegal } from "@/app/useDatabaseTab";
import { useEngine } from "@/app/useEngine";
import { useGame } from "@/app/useGame";
import { useGameFile } from "@/app/useGameFile";
import { useKeyboard } from "@/app/useKeyboard";
import { useLinks } from "@/app/useLinks";
import { usePlayers } from "@/app/usePlayers";
import { useStartup } from "@/app/useStartup";
import { useVariations } from "@/app/useVariations";
import { useMate } from "@/components/analysis/useMate";
import { DEFAULT_MATE_FORM } from "@/components/analysis/mate-form";
import { canStart } from "@/components/board/EngineControls";
import {
  DEFAULT_DISPLAY_OPTIONS,
  type DisplayOptions,
} from "@/components/board/OptionsMenu";
import { AnimationDialog } from "@/components/file/AnimationDialog";
import {
  DiscardChangesDialog,
  PasteMovesDialog,
  PickGameDialog,
} from "@/components/file/FileDialogs";
import { NotebookPanel } from "@/components/notebook/NotebookPanel";
import { useNotebook } from "@/components/notebook/useNotebook";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getEngineClient, isTauriRuntime } from "@/engine";
import type { DatabaseGameDto, PointDto } from "@/engine/types";
import type { BoardOverlay } from "@/lib/board-marks";
import { releaseClickFocus } from "@/lib/keyboard";
import type { MateLine } from "@/lib/mate";
import { navTarget, type NavKind } from "@/lib/navigation";
import { databaseGameInfo, notebookOf, withGame } from "@/lib/notebook";
import type { Players } from "@/lib/players";
import { pointToNotation } from "@/lib/points";
import { TABS, type TabId } from "@/lib/tabs";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";

/** The files the Database tab opens: a game's are not XML, or compressed. */
const DATABASE_FILE = /\.(rif|xml|gz)$/i;

export function App() {
  const client = useMemo(() => getEngineClient(), []);
  const portrait = useMediaQuery("(orientation: portrait)");

  const [tab, setTab] = useState<TabId>("notebook");
  const [options, setOptions] = useState<DisplayOptions>(
    DEFAULT_DISPLAY_OPTIONS,
  );
  /** What of the engine's search is on the board, on the Engine tab. */
  const [overlay, setOverlay] = useState<BoardOverlay>("eval");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [movesText, setMovesText] = useState("");
  /** The move whose row is hovered in the Playbook, the Engine or the Database
   * tab. */
  const [rowHover, setRowHover] = useState<PointDto | null>(null);
  /** The board point under the cursor. */
  const [boardHover, setBoardHover] = useState<PointDto | null>(null);
  /** Wraps the board. */
  const boardRef = useRef<HTMLDivElement>(null);

  const board = useGame();
  const { game, gameRef, status, setStatus } = board;
  const settings = usePlayers();
  const { players, engineParams } = settings;
  /** While the per-colour settings, opened by "Custom" in the Engine tab, are
   * open: the players as they were, which the engine goes on with until the
   * dialog closes. */
  const [heldPlayers, setHeldPlayers] = useState<Players | null>(null);
  const notebook = useNotebook();
  const engine = useEngine({
    client,
    board,
    players: heldPlayers ?? players,
    engineParams,
    notebook,
  });
  const mate = useMate({
    client,
    game,
    gameRef,
    showGame: board.showGame,
    setStatus,
    active: tab === "mate",
    thinking: engine.thinking,
    thinkingRef: engine.thinkingRef,
    stopSearch: engine.stopSearch,
    startMateCall: engine.startMateCall,
    lines: notebook.lines,
    keepLine: notebook.keepMate,
    dropLine: notebook.dropMate,
  });
  const files = useGameFile({
    client,
    board,
    engine,
    notebook,
    forgetMates: mate.forgetGame,
  });
  const variations = useVariations({ client, board, engine, notebook });
  const book = useBookTab(game, tab === "playbook");
  const database = useDatabaseTab(client, game, tab === "database");
  const boardExport = useBoardExport(client, boardRef, options);

  useStartup({ client, settings, files, setOverlay, setMovesText, setStatus });
  useLinks(async (moves) => {
    if (!(await files.mayDiscard())) return;
    database.closePreview();
    setMovesText(moves);
    await files.loadPasted(moves);
  });

  // From here rather than main.tsx: its notice needs the mounted toaster.
  useEffect(() => {
    if (!import.meta.env.PROD || isTauriRuntime()) return;
    // Offline or blocked, the app does without.
    startAnalytics().catch(() => {});
  }, []);

  // --- Between the tabs ---

  /** Leaving the Engine tab stops the engine: it runs only where its search
   * is shown. Leaving the Mate tab stops the mate solver and ends Mate mode,
   * the board back as it was before. */
  const changeTab = (next: TabId) => {
    if (next === tab) return;
    if (tab === "engine") engine.stop();
    if (tab === "mate") mate.leave();
    if (tab === "database") database.closePreview();
    setTab(next);
  };

  /** The colours the engine plays after Start: those not set to Manual. */
  const engineSides: [boolean, boolean] = [
    !players[0].manual,
    !players[1].manual,
  ];

  /** Start, in the Engine tab. */
  const startEngine = () => {
    changeTab("engine");
    engine.start();
  };

  /** Goes to the Engine tab and starts the engine there; with both colours
   * set to Manual there is no engine to start. */
  const openEngine = () => {
    if (canStart(engineSides)) startEngine();
    else changeTab("engine");
  };

  /** Starts the engine on the position after `moves`, in the Engine tab. */
  const analyzePosition = async (moves: PointDto[]) => {
    await variations.showMoves(moves);
    openEngine();
  };

  /** Goes to the Mate tab and solves the board's position there. */
  const solvePosition = () => {
    mate.solveOnEntry();
    changeTab("mate");
  };

  /** The same, with a VCT: where the playbook leaves the winner one. */
  const solveVct = () => {
    mate.setForm((f) =>
      f.mode === "vcf" ? { ...f, mode: DEFAULT_MATE_FORM.mode } : f,
    );
    solvePosition();
  };

  /** Shows a mate kept for a position of the game in the Mate tab. */
  const showMate = async (line: MateLine) => {
    await variations.showMoves(line.baseMoves);
    mate.recall(line);
    changeTab("mate");
  };

  // --- The games found in the database ---

  /** Plays a move of the Playbook or the Database tab, whose row goes with it. */
  const playFoundMove = (p: PointDto) => {
    setRowHover(null);
    void engine.playMove(p);
  };

  /** Puts a game found in place of the notebook's and shows it in the
   * Notebook tab. */
  const replaceWithFound = async (found: DatabaseGameDto) => {
    if (!(await files.mayDiscard())) return;
    database.closePreview();
    const loaded = await files.loadGame(
      {
        label: found.label,
        moves: found.moves,
        data: withGame(notebookOf(found.moves), databaseGameInfo(found)),
      },
      found.ply,
    );
    if (!loaded) return;
    changeTab("notebook");
    warnIllegal(found);
  };

  /** Adds a game found to the notebook as a variation. The Database tab and
   * the board's position stay, to go on with the search. */
  const addFound = (found: DatabaseGameDto) => {
    database.closePreview();
    const { at, added } = notebook.addGame(
      found.moves,
      databaseGameInfo(found),
    );
    if (added) {
      variations.refreshLine();
      toast.success("Added the game as a variation", {
        description: `From move ${at.length}, ${pointToNotation(at[at.length - 1])}`,
      });
    } else {
      toast.info("The notebook already has all the moves of this game");
    }
    warnIllegal(found);
  };

  const dropFile = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (!file) return;
    if (DATABASE_FILE.test(file.name)) {
      changeTab("database");
      database.closePreview();
      void database.openFile(file);
    } else if (await files.mayDiscard()) {
      await files.loadBrowserFile(file);
    }
  };

  // --- The arrows and the keys ---

  /** Goes along the game's moves, or what the Mate tab walks instead:
   * false when there is nowhere to go. */
  const { navigateTo, boardLine } = engine;
  const navigate = useCallback(
    (kind: NavKind): boolean => {
      const inMate = mate.navigate(kind);
      if (inMate !== null) return inMate;
      // From where a press just before this one is still going.
      const { line, ply } = boardLine();
      const target = navTarget(kind, ply, line.length);
      if (target < 0 || target > line.length || target === ply) return false;
      void navigateTo(line, target);
      return true;
    },
    [boardLine, mate.navigate, navigateTo],
  );

  // In Mate mode or with stones added, the board's moves are not the game's
  // own to walk.
  const boardIsMates = mate.mode || mate.editing;
  const { showSibling } = variations;
  useKeyboard({
    navigate,
    showSibling: useCallback(
      (step: 1 | -1) => !boardIsMates && showSibling(step),
      [boardIsMates, showSibling],
    ),
    closePreview: database.preview && database.closePreview,
  });

  return (
    <TooltipProvider>
      <div className="app-stage">
        <div
          className="app-frame mx-auto h-(--app-h) max-h-[720px] w-full max-w-[1280px] overflow-hidden portrait:flex portrait:max-h-none portrait:flex-col"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => void dropFile(e)}
        >
          {/* Portrait (phones and tablets held upright): the two areas stack,
              the board on top spanning the width and the tabs filling the
              rest. The page itself never scrolls: the board and its controls
              stay put and only the tab contents scroll. A page scrolled under
              the status bar would also get the system's blur on iOS. */}
          <main className="grid h-full w-full grid-cols-2 portrait:flex portrait:min-h-0 portrait:flex-1 portrait:flex-col">
            {/* The board and its toolbar, sharing their width, on the side
                chosen in Display options. The border divides it from the
                tabs: vertical beside them, horizontal above them. */}
            <section
              className={cn(
                "flex h-full min-h-0 flex-col items-center justify-center p-4 portrait:order-none portrait:h-auto portrait:shrink-0 portrait:border-x-0 portrait:border-b portrait:px-2 portrait:pb-3 portrait:pt-2",
                options.boardSide === "left"
                  ? "border-r"
                  : "order-last border-l",
              )}
            >
              <div className="flex w-[min(600px,100%,calc(var(--app-h)-7.5rem))] flex-col gap-2 portrait:w-full">
                <BoardArea
                  boardRef={boardRef}
                  tab={tab}
                  game={game}
                  engine={engine}
                  mate={mate}
                  book={book}
                  database={database}
                  notebook={notebook}
                  options={options}
                  overlay={overlay}
                  focus={rowHover}
                  onHover={setBoardHover}
                />
                <BoardToolbar
                  tab={tab}
                  onSelectTab={changeTab}
                  portrait={portrait}
                  game={game}
                  engine={engine}
                  engineSides={engineSides}
                  onStartEngine={startEngine}
                  onOpenEngine={openEngine}
                  mate={mate}
                  onOpenMate={solvePosition}
                  onOpenVct={solveVct}
                  book={book}
                  database={database}
                  onPlayMove={playFoundMove}
                  onGoToPly={(ply) =>
                    void navigateTo(boardLine().line, ply)
                  }
                  // With no game info of its own, the notebook is likely
                  // there to be replaced.
                  onReplaceGame={(found) => void replaceWithFound(found)}
                  onAddGame={addFound}
                  onNavigate={navigate}
                  options={options}
                  onChangeOptions={setOptions}
                  overlay={overlay}
                  onSelectOverlay={setOverlay}
                  actions={{
                    onCopyMoves: () => void boardExport.copyMoves(game.moves),
                    onPasteMoves: () => setPasteOpen(true),
                    onScreenshot: () => void boardExport.saveScreenshot(),
                    // The moves the board walks, as the Mate tab has them.
                    onSaveAnimation: () =>
                      boardExport.setAnimation(mate.animationSource()),
                  }}
                />
              </div>
            </section>

            {/* The tabs, beside the board, below it in portrait. */}
            <section className="flex h-full min-h-0 flex-col gap-4 overflow-hidden p-4 portrait:h-auto portrait:flex-1 portrait:px-2 portrait:pt-3">
              <Tabs
                value={tab}
                onValueChange={(v) => changeTab(v as TabId)}
                className="min-h-0 flex-1"
              >
                {/* In portrait the toolbar's buttons, to the other tabs and
                    back, stand in for the bar, leaving the tab its height. */}
                <TabsList
                  variant="line"
                  className="w-full border-b p-0 max-[840px]:gap-0 portrait:hidden [&_[data-slot=tabs-trigger]]:h-full [&_[data-slot=tabs-trigger]]:after:bottom-[-1px]"
                >
                  {TABS.map(({ id, label, icon: Icon }) => (
                    <TabsTrigger
                      key={id}
                      value={id}
                      className="min-w-0 px-0 max-[1100px]:[&>svg]:hidden max-[840px]:text-xs"
                      onClick={releaseClickFocus}
                    >
                      <Icon />
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent
                  value="notebook"
                  className="min-h-0 overflow-y-auto"
                >
                  <NotebookPanel
                    moves={game.moves}
                    line={game.allMoves}
                    data={notebook.data}
                    onChangeGame={notebook.setGame}
                    onChangeComment={notebook.setComment}
                    onAnalyze={(moves) => void analyzePosition(moves)}
                    onShowMate={(line) => void showMate(line)}
                    onSelectMoves={(moves) => void variations.showMoves(moves)}
                    onSetMainLine={variations.setMainLine}
                    onDeleteMoves={variations.deleteMoves}
                    onAddVariation={(moves, line) =>
                      void variations.add(moves, line)
                    }
                    file={notebook.file?.path ?? null}
                    changed={notebook.changed}
                    canSave={notebook.canSave}
                    onClose={files.close}
                    onReset={files.reset}
                    onOpenFile={() => void files.openFile()}
                    onSaveFile={() => void files.save()}
                    showInfo={notebook.showInfo}
                    onToggleInfo={notebook.setShowInfo}
                  />
                </TabsContent>

                <TabsContent
                  value="playbook"
                  className="min-h-0 overflow-y-auto"
                >
                  <BookTab
                    book={book}
                    onPlayMove={playFoundMove}
                    onHoverMove={setRowHover}
                  />
                </TabsContent>

                <TabsContent
                  value="engine"
                  // In portrait the space is short: the summary scrolls away
                  // with the table instead of squeezing it.
                  className="flex min-h-0 flex-col gap-3 overflow-hidden portrait:overflow-y-auto"
                >
                  <EngineTab
                    engine={engine}
                    settings={settings}
                    onOpenSettings={() => setHeldPlayers(players)}
                    boardHover={boardHover}
                    onHoverMove={setRowHover}
                  />
                </TabsContent>

                <TabsContent
                  value="mate"
                  // gap-3 as in the Database tab, between its top row and the
                  // conditions under it.
                  className="flex min-h-0 flex-col gap-3 overflow-y-auto"
                >
                  <MateTab
                    mate={mate}
                    turn={game.turn}
                    thinking={engine.thinking}
                  />
                </TabsContent>

                <TabsContent
                  value="database"
                  className="min-h-0 overflow-y-auto"
                >
                  <DatabaseTab
                    database={database}
                    onPlayMove={playFoundMove}
                    onHoverMove={setRowHover}
                  />
                </TabsContent>
              </Tabs>

              {status && (
                <p className="text-sm text-muted-foreground">{status}</p>
              )}
            </section>
          </main>
        </div>
      </div>

      <SettingsDialog
        open={heldPlayers !== null}
        onOpenChange={(open) => setHeldPlayers(open ? players : null)}
        portrait={portrait}
        settings={settings}
        onPickExternal={client.pickEngineFile}
      />
      <PasteMovesDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        text={movesText}
        onChangeText={setMovesText}
        onLoad={async (text) =>
          (await files.mayDiscard()) && files.loadPasted(text)
        }
      />
      <PickGameDialog
        records={files.choice}
        onPick={files.pick}
        onCancel={files.cancelChoice}
      />
      <DiscardChangesDialog
        open={files.discardQuestion !== null}
        onAnswer={(discard) => files.discardQuestion?.answer(discard)}
      />
      <AnimationDialog
        source={boardExport.animation}
        onClose={() => boardExport.setAnimation(null)}
        onSave={boardExport.saveAnimation}
      />
      <FileInput
        inputRef={files.fileInputRef}
        accept=".json,.txt,.tsv,.psq,.renju,application/json,text/plain"
        onPick={(file) => void files.loadBrowserFile(file)}
      />
      <FileInput
        inputRef={database.fileInputRef}
        accept=".rif,.gz,.xml,application/gzip,application/xml,text/xml"
        onPick={(file) => void database.openFile(file)}
      />
      <BoardToaster boardRef={boardRef} />
    </TooltipProvider>
  );
}

export default App;
