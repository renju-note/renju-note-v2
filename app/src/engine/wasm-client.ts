import { legacyLinkMoves } from "../lib/legacy-link";
import type { Notebook } from "../lib/notebook";
import type { EngineClient, MateParams, SearchParams } from "./client";
import type { HelloDto } from "@/engine/qai";
import type {
  DatabaseGameDto,
  DatabaseInfoDto,
  DatabaseQueryDto,
  DatabaseSearchDto,
  DatabaseSuggestionDto,
  EngineParamDto,
  EngineReportDto,
  SetupDto,
  GameSnapshotDto,
  PointDto,
  PresetDto,
  RecordDto,
  StartupArgsDto,
} from "@/engine/types";
import { NO_SETUP } from "@/engine/types";

interface PendingReply {
  /** The worker asked: its replies are lost when it is terminated. */
  worker: Worker;
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

type WorkerResponse =
  | { kind: "reply"; reqId: number; ok: true; value: unknown }
  | { kind: "reply"; reqId: number; ok: false; error: string }
  | { kind: "report"; report: EngineReportDto }
  /** The search can be stopped by writing its number at `address`. */
  | { kind: "stoppable"; jobId: number; memory: WebAssembly.Memory; address: number }
  /** The search is over and the worker free. */
  | { kind: "searched"; jobId: number };

/** A running search that can be stopped without terminating its worker. */
interface Stoppable {
  jobId: number;
  memory: WebAssembly.Memory;
  address: number;
  /** Called when the search is over. */
  onEnd: (() => void) | null;
}

/** How long a stopped search may take to end before its worker is
 * terminated. */
const STOP_TIMEOUT_MS = 1000;

/**
 * Browser client backed by two Web Workers, each with the GUI's own module
 * (`wasm-pkg`) and, when it needs it, the engine's (`engine-pkg`, a piskvork
 * session with the QAI extension):
 * - `stateWorker`: fast rule checks (game snapshot, play move, record parsing)
 *   so board interaction stays responsive even while a search runs; it also
 *   asks the engine for its parameters and presets (`QAI HELLO`).
 * - `searchWorker`: dedicated to CPU-bound search / mate jobs. Where the
 *   page is cross-origin isolated and the engine has a build with threads,
 *   it starts helper workers on the engine's memory, and a search is stopped
 *   through that memory. Stopping anything else terminates and respawns it
 *   (its helpers end with it).
 * - `databaseWorker`, once a games database is opened: holds it, so that
 *   its searches wait for neither of the others.
 */
export class WasmEngineClient implements EngineClient {
  readonly isNative = false;
  private stateWorker: Worker;
  private searchWorker: Worker;
  private databaseWorker: Worker | null = null;
  private nextReqId = 1;
  private nextJobId = 1;
  private pending = new Map<number, PendingReply>();
  private reportListeners = new Map<
    number,
    (report: EngineReportDto) => void
  >();
  private hello: Promise<HelloDto> | null = null;
  private stoppable: Stoppable | null = null;
  private stopping: Promise<void> | null = null;

  constructor() {
    this.stateWorker = this.spawnWorker();
    this.searchWorker = this.spawnWorker();
  }

  private spawnWorker(): Worker {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.kind === "reply") {
        const entry = this.pending.get(msg.reqId);
        if (!entry) return;
        this.pending.delete(msg.reqId);
        if (msg.ok) {
          entry.resolve(msg.value);
        } else {
          entry.reject(new Error(msg.error));
        }
      } else if (msg.kind === "report") {
        const listener = this.reportListeners.get(msg.report.id);
        if (listener) {
          listener(msg.report);
          if (
            msg.report.kind === "done" ||
            msg.report.kind === "failed" ||
            msg.report.kind === "mate"
          ) {
            this.reportListeners.delete(msg.report.id);
          }
        }
      } else if (worker === this.searchWorker) {
        if (msg.kind === "stoppable") {
          const { jobId, memory, address } = msg;
          this.stoppable = { jobId, memory, address, onEnd: null };
        } else if (this.stoppable?.jobId === msg.jobId) {
          this.stoppable.onEnd?.();
          this.stoppable = null;
        }
      }
    };
    return worker;
  }

  private call<T>(
    worker: Worker,
    payload: Record<string, unknown>,
    transfer: Transferable[] = [],
  ): Promise<T> {
    const reqId = this.nextReqId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(reqId, {
        worker,
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      worker.postMessage({ reqId, ...payload }, transfer);
    });
  }

  /** Terminates `worker`, failing what was asked of it: its replies will
   * never come. */
  private terminate(worker: Worker, why: string) {
    worker.terminate();
    for (const [reqId, entry] of this.pending) {
      if (entry.worker !== worker) continue;
      this.pending.delete(reqId);
      entry.reject(new Error(why));
    }
  }

  /** The worker holding the games database, if one is open. */
  private database(): Worker {
    if (!this.databaseWorker) throw new Error("no database is open");
    return this.databaseWorker;
  }

  loadDatabase(bytes: ArrayBuffer): Promise<DatabaseInfoDto> {
    // A fresh worker: the old database's memory goes with the old one.
    if (this.databaseWorker) {
      this.terminate(this.databaseWorker, "another database was opened");
    }
    this.databaseWorker = this.spawnWorker();
    return this.call<DatabaseInfoDto>(
      this.databaseWorker,
      { op: "databaseLoad", bytes },
      [bytes],
    );
  }

  async searchDatabase(query: DatabaseQueryDto): Promise<DatabaseSearchDto> {
    return this.call<DatabaseSearchDto>(this.database(), {
      op: "databaseSearch",
      query,
    });
  }

  async suggestDatabase(
    text: string,
    limit: number,
  ): Promise<DatabaseSuggestionDto[]> {
    return this.call<DatabaseSuggestionDto[]>(this.database(), {
      op: "databaseSuggest",
      text,
      limit,
    });
  }

  async databaseGame(
    index: number,
    position: PointDto[] | null,
  ): Promise<DatabaseGameDto> {
    return this.call<DatabaseGameDto>(this.database(), {
      op: "databaseGame",
      index,
      position,
    });
  }

  async closeDatabase(): Promise<void> {
    if (this.databaseWorker) {
      this.terminate(this.databaseWorker, "the database was closed");
    }
    this.databaseWorker = null;
  }

  async getStartupArgs(): Promise<StartupArgsDto> {
    const params = new URLSearchParams(window.location.search);
    let moves = params.get("moves");
    if (moves === null) {
      moves = legacyLinkMoves(window.location.hash);
      // The fragment is v1's; it means nothing once the moves are loaded.
      if (moves !== null) {
        history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
      }
    }
    return {
      moves,
      open: null,
      external: null,
      preset: params.get("preset"),
      overlay: params.get("overlay"),
    };
  }

  private engineHello(): Promise<HelloDto> {
    if (!this.hello) {
      this.hello = this.call<HelloDto>(this.stateWorker, { op: "hello" });
    }
    return this.hello;
  }

  async listPresets(): Promise<PresetDto[]> {
    return (await this.engineHello()).presets;
  }

  async listEngineParams(): Promise<EngineParamDto[]> {
    return (await this.engineHello()).params;
  }

  parseRecords(text: string): Promise<RecordDto[]> {
    return this.call<RecordDto[]>(this.stateWorker, {
      op: "parseRecords",
      text,
    });
  }

  formatMoves(moves: PointDto[]): Promise<string> {
    return this.call<string>(this.stateWorker, { op: "formatMoves", moves });
  }

  parseNotebook(text: string): Promise<Notebook> {
    return this.call<Notebook>(this.stateWorker, { op: "parseNotebook", text });
  }

  formatNotebook(notebook: Notebook): Promise<string> {
    return this.call<string>(this.stateWorker, {
      op: "formatNotebook",
      notebook,
    });
  }

  gameSnapshot(
    allMoves: PointDto[],
    ply: number,
    setup: SetupDto = NO_SETUP,
  ): Promise<GameSnapshotDto> {
    return this.call<GameSnapshotDto>(this.stateWorker, {
      op: "gameSnapshot",
      allMoves,
      setup,
      ply,
    });
  }

  playMove(
    moves: PointDto[],
    x: number,
    y: number,
    setup: SetupDto = NO_SETUP,
  ): Promise<GameSnapshotDto> {
    return this.call<GameSnapshotDto>(this.stateWorker, {
      op: "playMove",
      moves,
      setup,
      x,
      y,
    });
  }

  async startSearch(
    params: SearchParams,
    onReport: (report: EngineReportDto) => void,
  ): Promise<number> {
    await this.stopSearch();
    const jobId = this.nextJobId++;
    if (params.engineKind === "external") {
      onReport({
        kind: "failed",
        id: jobId,
        error:
          "External piskvork engines are only available in the desktop app.",
      });
      return jobId;
    }
    this.reportListeners.set(jobId, onReport);
    await this.call<number>(this.searchWorker, {
      op: "search",
      jobId,
      moves: params.moves,
      params: params.params,
      maxNodes: params.maxNodes,
      timeMs: params.timeMs ?? 0,
    });
    return jobId;
  }

  async startMate(
    params: MateParams,
    onReport: (report: EngineReportDto) => void,
  ): Promise<number> {
    await this.stopSearch();
    const jobId = this.nextJobId++;
    this.reportListeners.set(jobId, onReport);
    await this.call<number>(this.searchWorker, {
      op: "mate",
      jobId,
      moves: params.moves,
      setup: params.setup ?? NO_SETUP,
      query: params.query,
    });
    return jobId;
  }

  async stopSearch(): Promise<void> {
    if (this.stopping) return this.stopping;
    if (this.reportListeners.size === 0) return;
    this.reportListeners.clear();
    this.stopping = this.stopWorker().finally(() => {
      this.stopping = null;
    });
    return this.stopping;
  }

  /** Frees the search worker: by stopping its search if it can be, else by
   * replacing it. */
  private async stopWorker(): Promise<void> {
    if (this.stoppable && (await stopThroughMemory(this.stoppable))) return;
    this.stoppable = null;
    this.terminate(this.searchWorker, "the search was stopped");
    this.searchWorker = this.spawnWorker();
  }
}

/** Asks the search to stop; `false` if it does not end in time. */
function stopThroughMemory(search: Stoppable): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), STOP_TIMEOUT_MS);
    search.onEnd = () => {
      clearTimeout(timer);
      resolve(true);
    };
    const words = new Uint32Array(search.memory.buffer);
    Atomics.store(words, search.address / 4, search.jobId);
  });
}
