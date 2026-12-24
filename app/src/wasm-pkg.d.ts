declare module "*/wasm-pkg/quintet_ai_wasm" {
  export default function init(): Promise<unknown>;
  export function parse_records(text: string): string;
  export function format_moves(moves_json: string): string;
  export function parse_notebook(text: string): string;
  export function format_notebook(notebook_json: string): string;
  export function game_snapshot(
    all_moves_json: string,
    setup_json: string,
    ply: number,
  ): string;
  export function play_move(
    moves_json: string,
    setup_json: string,
    x: number,
    y: number,
  ): string;
  export function board_lines(moves_json: string): string;
  export function run_mate(
    job_id: bigint,
    moves_json: string,
    setup_json: string,
    query_json: string,
  ): string;
  export function database_load(bytes: Uint8Array): string;
  export function database_search(query_json: string): string;
  export function database_suggest(text: string, limit: number): string;
  export function database_game(
    index: number,
    position_json?: string | null,
  ): string;
}

declare module "*/engine-pkg/threads/quintet_ai_engine_wasm" {
  export default function init(options?: {
    memory?: WebAssembly.Memory;
  }): Promise<{ memory: WebAssembly.Memory }>;
  export function feed(line: string, out: (line: string) => void): void;
  /** Offers `threads` in `QAI HELLO`; before the first `feed`. */
  export function offer_threads(byDefault: number, max: number): void;
  /** Numbers the search that the next lines start; numbers grow from 1. */
  export function begin_search(number: number): void;
  /** Where in the memory (a `u32`) to write a search's number to stop it,
   * and all before it. */
  export function stop_address(): number;
  /** Helps with the searches on this memory; does not return. */
  export function help(): void;
}

declare module "*/engine-pkg/quintet_ai_engine_wasm" {
  export default function init(): Promise<unknown>;
  /** One piskvork line in; `out` gets each line of the answer. */
  export function feed(line: string, out: (line: string) => void): void;
}
