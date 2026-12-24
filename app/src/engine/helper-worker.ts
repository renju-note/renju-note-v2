import { threadedEngine } from "./threaded-engine";

/** A thread of the engine's searches: instantiates the engine on the memory
 * the search worker shares, says that it is ready (or has failed), and helps
 * until it is terminated with that worker. */
self.onmessage = async (event: MessageEvent<WebAssembly.Memory>) => {
  try {
    const engine = await threadedEngine()!();
    await engine.default({ memory: event.data });
    self.postMessage("ready");
    engine.help();
  } catch (err) {
    console.warn("a helper of the engine failed:", err);
    self.postMessage("failed");
  }
};
