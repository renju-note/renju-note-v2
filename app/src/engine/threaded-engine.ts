/** The engine's build with threads: workers on one shared memory. */
export type ThreadedEngineModule =
  typeof import("../engine-pkg/threads/quintet_ai_engine_wasm");

// A glob, since engines before the one with threads come without the build.
const builds = import.meta.glob<ThreadedEngineModule>(
  "../engine-pkg/threads/quintet_ai_engine_wasm.js",
);

/** Loads the build with threads; `null` where the engine has none or the
 * page may not share memory between workers (it is not cross-origin
 * isolated). */
export function threadedEngine(): (() => Promise<ThreadedEngineModule>) | null {
  if (!self.crossOriginIsolated) return null;
  return Object.values(builds)[0] ?? null;
}
