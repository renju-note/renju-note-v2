import type {
  EngineParamDto,
  PresetDto,
  RootAnalysisDto,
  RootMoveDto,
  SearchResultDto,
} from "@/engine/types";

/** An engine's answer to `QAI HELLO` (`crates/protocol/src/qai.rs`). */
export interface HelloDto {
  protocol: number;
  name: string;
  version: string;
  params: EngineParamDto[];
  presets: PresetDto[];
}

/** The version of the QAI extension this GUI speaks. */
export const QAI_VERSION = 1;

/** One `MESSAGE QAI <json>` line of an engine. */
export type QaiMessage =
  | ({ type: "hello" } & HelloDto)
  | { type: "root"; analysis: RootAnalysisDto; elapsedMs: number }
  | { type: "rootMoves"; moves: RootMoveDto[] }
  | { type: "iteration"; result: SearchResultDto; elapsedMs: number }
  | { type: "result"; result: SearchResultDto; elapsedMs: number };

/** The message a line carries, or `null` for a line that is not one. */
export function parseQaiLine(line: string): QaiMessage | null {
  const prefix = "MESSAGE QAI ";
  if (!line.startsWith(prefix)) return null;
  return JSON.parse(line.slice(prefix.length)) as QaiMessage;
}
