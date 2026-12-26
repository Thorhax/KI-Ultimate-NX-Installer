// arc-worker.js: one arcade module made in a worker (Clang takes minutes and a lot of memory; the page stays responsive).
// In: {game, c, arcH, clang (a compiled WebAssembly.Module), arcmodUrl}. Out: {log} lines, then {done: module bytes} or {error}.
import { compileArc } from './arcbuild.js';

self.onmessage = async (e) => {
  const { game, c, arcH, clang, arcmodUrl } = e.data;
  try {
    if (!globalThis.arcModule) await import(arcmodUrl);
    const so = await compileArc(clang, game, c, arcH, (t) => self.postMessage({ log: t }));
    const mod = globalThis.arcModule(so, game);
    self.postMessage({ done: mod }, [mod.buffer]);
  } catch (err) { self.postMessage({ error: String((err && err.stack) || err) }); }
};
