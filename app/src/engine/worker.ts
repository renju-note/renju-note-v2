import type { HelloDto } from "@/engine/qai";
import type {
  DatabaseQueryDto,
  EngineReportDto,
  SetupDto,
  MateQueryDto,
  ParamOverrides,
  PointDto,
} from "@/engine/types";
import { QAI_VERSION, parseQaiLine } from "@/engine/qai";
import { errorText } from "../lib/error-text";
import type { Notebook } from "../lib/notebook";

type WorkerRequest =
  | { reqId: number; op: "hello" }
  | { reqId: number; op: "parseRecords"; text: string }
  | { reqId: number; op: "formatMoves"; moves: PointDto[] }
  | { reqId: number; op: "parseNotebook"; text: string }
  | { reqId: number; op: "formatNotebook"; notebook: Notebook }
  | {
      reqId: number;
      op: "gameSnapshot";
      allMoves: PointDto[];
      setup: SetupDto;
      ply: number;
    }
  | {
      reqId: number;
      op: "playMove";
      moves: PointDto[];
      setup: SetupDto;
      x: number;
      y: number;
    }
  | {
      reqId: number;
      op: "search";
      jobId: number;
      moves: PointDto[];
      params: ParamOverrides;
      maxNodes: number;
      timeMs: number;
    }
  | { reqId: number; op: "databaseLoad"; bytes: ArrayBuffer }
  | { reqId: number; op: "databaseSearch"; query: DatabaseQueryDto }
  | { reqId: number; op: "databaseSuggest"; text: string; limit: number }
  | {
      reqId: number;
      op: "databaseGame";
      index: number;
      position: PointDto[] | null;
    }
  | {
      reqId: number;
      op: "mate";
      jobId: number;
      moves: PointDto[];
      setup: SetupDto;
      query: MateQueryDto;
    };

/** The GUI's own logic: rules, records, quintet calls. */
type GuiModule = typeof import("../wasm-pkg/quintet_ai_wasm");
/** The engine: a piskvork session with the QAI extension. */
type EngineModule = typeof import("../engine-pkg/quintet_ai_engine_wasm");

let guiReady: Promise<GuiModule> | null = null;
let engineReady: Promise<EngineModule> | null = null;
let hello: HelloDto | null = null;

function loadGui(): Promise<GuiModule> {
  if (!guiReady) {
    guiReady = (async () => {
      const mod = await import("../wasm-pkg/quintet_ai_wasm");
      await mod.default();
      return mod;
    })();
  }
  return guiReady;
}

function loadEngine(): Promise<EngineModule> {
  if (!engineReady) {
    engineReady = (async () => {
      const mod = await import("../engine-pkg/quintet_ai_engine_wasm");
      await mod.default();
      return mod;
    })();
  }
  return engineReady;
}

/** The engine's answer to `QAI HELLO`, asked once per worker. */
async function engineHello(): Promise<HelloDto> {
  if (hello) return hello;
  const engine = await loadEngine();
  engine.feed("QAI HELLO", (line: string) => {
    const m = parseQaiLine(line);
    if (m?.type === "hello") hello = m;
  });
  if (!hello) throw new Error("the engine did not answer QAI HELLO");
  const h: HelloDto = hello;
  if (h.protocol !== QAI_VERSION) {
    throw new Error(
      `the engine speaks version ${h.protocol} of the QAI extension, this GUI ${QAI_VERSION}`,
    );
  }
  return h;
}

function reply(reqId: number, value: unknown) {
  self.postMessage({ kind: "reply", reqId, ok: true, value });
}

function report(report: EngineReportDto) {
  self.postMessage({ kind: "report", report });
}

/** Answers a job's request with its id at once, then runs it: what it
 * finds, and why it failed if it did, comes as its reports. */
async function runJob(
  msg: { reqId: number; jobId: number },
  run: () => Promise<void>,
) {
  reply(msg.reqId, msg.jobId);
  try {
    await run();
  } catch (err) {
    report({ kind: "failed", id: msg.jobId, error: errorText(err) });
  }
}

/** Calls the GUI's module and parses the JSON it answers. */
async function guiJson<T>(f: (gui: GuiModule) => string): Promise<T> {
  return JSON.parse(f(await loadGui())) as T;
}

/** Runs one search: every offered parameter, the clock, the position,
 * then the engine's lines as reports. */
async function search(msg: Extract<WorkerRequest, { op: "search" }>) {
  const gui = await loadGui();
  const engine = await loadEngine();
  const h = await engineHello();
  const id = msg.jobId;
  const lines: string[] = h.params.map(
    (p) => `INFO qai.${p.name} ${msg.params[p.name] ?? p.defaultValue}`,
  );
  lines.push(
    `INFO timeout_turn ${msg.timeMs > 0 ? Math.max(1, Math.round(msg.timeMs)) : 0}`,
    `INFO max_node ${msg.maxNodes}`,
    "BOARD",
    ...(JSON.parse(gui.board_lines(JSON.stringify(msg.moves))) as string[]),
    "DONE",
  );
  let done = false;
  let result: Extract<EngineReportDto, { kind: "done" }> | null = null;
  const onLine = (line: string) => {
    const m = parseQaiLine(line);
    if (m === null) {
      if (line.startsWith("ERROR")) {
        done = true;
        report({ kind: "failed", id, error: line.slice(5).trim() });
      } else if (/^\d+,\d+$/.test(line.trim()) && !done) {
        done = true;
        report(
          result ?? { kind: "failed", id, error: "the engine gave no result" },
        );
      }
      return;
    }
    switch (m.type) {
      case "root":
        report({
          kind: "root",
          id,
          analysis: m.analysis,
          elapsedMs: m.elapsedMs,
        });
        break;
      case "rootMoves":
        report({ kind: "rootMoves", id, moves: m.moves });
        break;
      case "iteration":
        report({
          kind: "progress",
          id,
          result: m.result,
          elapsedMs: m.elapsedMs,
        });
        break;
      case "result":
        result = { kind: "done", id, result: m.result, elapsedMs: m.elapsedMs };
        break;
      case "hello":
        break;
    }
  };
  report({ kind: "engine", id, name: h.name, version: h.version });
  for (const line of lines) engine.feed(line, onLine);
  // The engine answers within `feed`: no move by now is none at all.
  if (!done) report({ kind: "failed", id, error: "the engine gave no move" });
}

/** Asks quintet's mate solver, which answers in one report. */
async function mate(msg: Extract<WorkerRequest, { op: "mate" }>) {
  report(
    await guiJson<EngineReportDto>((gui) =>
      gui.run_mate(
        BigInt(msg.jobId),
        JSON.stringify(msg.moves),
        JSON.stringify(msg.setup),
        JSON.stringify(msg.query),
      ),
    ),
  );
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    switch (msg.op) {
      case "hello":
        reply(msg.reqId, await engineHello());
        break;
      case "parseRecords":
        reply(msg.reqId, await guiJson((gui) => gui.parse_records(msg.text)));
        break;
      case "formatMoves":
        reply(
          msg.reqId,
          (await loadGui()).format_moves(JSON.stringify(msg.moves)),
        );
        break;
      case "parseNotebook":
        reply(msg.reqId, await guiJson((gui) => gui.parse_notebook(msg.text)));
        break;
      case "formatNotebook":
        reply(
          msg.reqId,
          (await loadGui()).format_notebook(JSON.stringify(msg.notebook)),
        );
        break;
      case "gameSnapshot":
        reply(
          msg.reqId,
          await guiJson((gui) =>
            gui.game_snapshot(
              JSON.stringify(msg.allMoves),
              JSON.stringify(msg.setup),
              msg.ply,
            ),
          ),
        );
        break;
      case "playMove":
        reply(
          msg.reqId,
          await guiJson((gui) =>
            gui.play_move(
              JSON.stringify(msg.moves),
              JSON.stringify(msg.setup),
              msg.x,
              msg.y,
            ),
          ),
        );
        break;
      case "search":
        await runJob(msg, () => search(msg));
        break;
      case "mate":
        await runJob(msg, () => mate(msg));
        break;
      case "databaseLoad":
        reply(
          msg.reqId,
          await guiJson((gui) => gui.database_load(new Uint8Array(msg.bytes))),
        );
        break;
      case "databaseSearch":
        reply(
          msg.reqId,
          await guiJson((gui) =>
            gui.database_search(JSON.stringify(msg.query)),
          ),
        );
        break;
      case "databaseSuggest":
        reply(
          msg.reqId,
          await guiJson((gui) => gui.database_suggest(msg.text, msg.limit)),
        );
        break;
      case "databaseGame":
        reply(
          msg.reqId,
          await guiJson((gui) =>
            gui.database_game(
              msg.index,
              msg.position === null ? undefined : JSON.stringify(msg.position),
            ),
          ),
        );
        break;
    }
  } catch (err) {
    self.postMessage({
      kind: "reply",
      reqId: msg.reqId,
      ok: false,
      error: errorText(err),
    });
  }
};
