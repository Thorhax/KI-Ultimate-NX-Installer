// arcpool.js: the arcade modules made in workers (lib/arc-worker.js), with Clang downloaded and compiled once and shared.
// Both modules at once where the computer has the memory for it (Clang takes ~1 GB or more for each), else one after
// the other.
//   const makeArc = arcPool({ rel, base (URL of the release folder), workerUrl, say(text), status(text) })
//   await makeArc(game, cText) -> the module's bytes
export async function fetchBytes(url, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ': ' + r.status);
  const total = +r.headers.get('content-length') || 0, reader = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onProgress?.(n, total); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

export function arcPool({ rel, base, workerUrl, say = () => {}, status = () => {}, parallel }) {
  let clangP = null, chain = Promise.resolve(), arcH = null;
  parallel ??= (navigator.deviceMemory || 8) >= 8 && (navigator.hardwareConcurrency || 4) >= 4;
  const clang = () => (clangP ||= (async () => {
    const size = rel.manifest.clang_size;
    say('Downloading the compiler (' + (size / 1048576).toFixed(0) + ' MB, once: your browser keeps it)...');
    const b = await fetchBytes(new URL(rel.manifest.clang, base), (n, t) => status('Downloading the compiler: ' + Math.round(100 * n / (t || size)) + '%'));
    say('Preparing the compiler...'); return WebAssembly.compile(b);
  })());
  const run = async (game, c) => {
    const mod = await clang(); arcH ||= new TextDecoder().decode(await rel.bytes('arc.h'));
    return new Promise((ok, no) => {
      const w = new Worker(workerUrl, { type: 'module' });
      w.onmessage = (e) => { const d = e.data; if (d.log) say(d.log); else if (d.done) { w.terminate(); ok(d.done); } else if (d.error) { w.terminate(); no(new Error(d.error)); } };
      w.onerror = (e) => { w.terminate(); no(new Error(e.message || 'the compiler\'s worker failed (out of memory?)')); };
      w.postMessage({ game, c, arcH, clang: mod, arcmodUrl: new URL('arcmod.js', base).href });
    });
  };
  return (game, c) => { if (parallel) return run(game, c); const p = chain.then(() => run(game, c)); chain = p.catch(() => {}); return p; };
}
