// nxpack.mjs: the installer's build (build.js) run by Node for the Windows setup program (installer/windows/Setup.cs): the
// same code as the page, with the player's KI Ultimate folder read from disk and the package written straight into a
// folder (an SD card's root, or any folder) or into a zip file.
//   node nxpack.mjs --src <KI Ultimate folder> --rel <release folder> (--out <folder> | --zip <file>) [--icon <jpeg>]
//                   [--no-packs] [--serial] [--check]
// --out    the files go to <folder>/switch/ki-ultimate/... A file that is already there with the same bytes is not written
//          again (a second run or an update rewrites only what changed); a new or changed file is written as <name>.part,
//          then renamed, so a stopped run never leaves a cut-off file under the real name.
// --zip    one zip, as the page makes (written as <file>.part, renamed when complete).
// --check  only checks the KI Ultimate folder: exit code 2 with @problem lines if it cannot be used.
// --serial the two arcade modules one after the other (Clang takes about 1 GB or more for each); the default on PCs with
//          less than 12 GB of memory.
// It prints one line per event, for the setup program:
//   @log <text>   @progress <done> <total> <what>   @problem <text>   @done <files> <bytes> <written>   @error <text>
// Exit code: 0 done, 1 failed, 2 the folder cannot be used.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';


// one arcade module, in a worker thread: {game, c, arcH, clang (WebAssembly.Module), arcmod (URL)} -> {log} lines, {done} or {error}
async function arcWorker() {
  const { game, c, arcH, clang, arcmod } = workerData;
  try {
    const { compileArc } = await import('./arcbuild.js');
    if (!globalThis.arcModule) await import(arcmod);
    const so = await compileArc(clang, game, c, arcH, (t) => parentPort.postMessage({ log: t }));
    const mod = globalThis.arcModule(so, game);
    parentPort.postMessage({ done: mod }, [mod.buffer]);
  } catch (e) { parentPort.postMessage({ error: String((e && e.stack) || e) }); }
}

function say(kind, ...a) { process.stdout.write('@' + kind + ' ' + a.join(' ').replace(/\r?\n/g, ' | ') + '\n'); }

async function main() {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
  const SRC = opt('--src'), REL = opt('--rel'), OUTDIR = opt('--out'), ZIP = opt('--zip'), ICON = opt('--icon');
  if (!SRC || !REL || (!args.includes('--check') && !OUTDIR === !ZIP)) {
    say('error', 'usage: node nxpack.mjs --src <KI Ultimate folder> --rel <release folder> (--out <folder> | --zip <file>) [--icon <jpeg>] [--no-packs] [--serial] [--check]');
    process.exitCode = 1; return;
  }
  // exit codes are set, not exited with: output to a pipe must drain first
  process.on('unhandledRejection', (e) => { say('error', (e && e.message) || String(e)); process.exitCode = 1; });
  try {
    await deflateRawPolyfill();
    const fileUrl = (...p) => pathToFileURL(path.join(...p)).href;
    await import(fileUrl(REL, 'arcgen.js')); await import(fileUrl(REL, 'arcmod.js'));
    const { check, build } = await import('./build.js');
    const manifest = JSON.parse(fs.readFileSync(path.join(REL, 'manifest.json'), 'utf8'));
    const rel = { manifest, bytes: async (p) => new Uint8Array(fs.readFileSync(path.join(REL, ...p.split('/')))) };
    const src = dirSource(SRC);

    const c = await check(src, rel);
    if (!c.ok) { for (const p of c.problems) say('problem', p); process.exitCode = 2; return; }
    if (args.includes('--check')) { say('log', 'KI Ultimate ' + c.version + ' at ' + SRC + ': ready'); process.exitCode = 0; return; }

    const serial = args.includes('--serial') || os.totalmem() < 12 * 2 ** 30;
    const makeArc = arcMaker(REL, manifest, serial);
    const icon = ICON ? new Uint8Array(fs.readFileSync(ICON)) : null;
    let writer = null, sink = null, zipFd = null;
    if (OUTDIR) writer = new FolderWriter(OUTDIR);
    else {
      fs.mkdirSync(path.dirname(path.resolve(ZIP)), { recursive: true });
      zipFd = fs.openSync(ZIP + '.part', 'w');
      sink = { write: async (b) => writeFully(zipFd, b), close: async () => { fs.closeSync(zipFd); zipFd = null; } };
    }
    let last = 0;
    const r = await build(src, rel, sink, {
      makeArc, makeIcon: icon ? async () => icon : null, customPacks: !args.includes('--no-packs'), writer,
      readme: OUTDIR ? 'switch/ki-ultimate/README.txt' : undefined, log: (t) => say('log', t),
      progress: (d, t, w) => { const now = Date.now(); if (now - last > 400) { last = now; say('progress', Math.round(d), Math.round(t), w); } },
    });
    if (ZIP) fs.renameSync(ZIP + '.part', ZIP);
    say('done', r.files, r.bytes, r.written ?? r.bytes);
    process.exitCode = 0;
  } catch (e) {
    say('error', (e && e.message) || String(e));
    process.exitCode = 1;
  }
}

// the event loop gets a turn now and then: the file reads here are synchronous and build.js awaits only finished promises,
// so without it the compiler's start (WebAssembly.compile) and the workers' messages would wait until every file is written
const breathe = () => new Promise((r) => setImmediate(r));

// the player's KI Ultimate folder, as build.js reads it (paths with /)
function dirSource(root) {
  const real = (p) => path.join(root, ...p.split('/').filter(Boolean));
  const st = (p) => { try { return fs.statSync(real(p)); } catch { return null; } };
  let calls = 0; const often = async () => { if (++calls % 500 === 0) await breathe(); };
  return {
    list: async (p) => { await often(); return fs.readdirSync(real(p), { withFileTypes: true }).map((e) => ({ name: e.name, dir: e.isDirectory() || (e.isSymbolicLink() && !!st(p + '/' + e.name)?.isDirectory()) })); },
    isFile: async (p) => { await often(); return !!st(p)?.isFile(); }, isDir: async (p) => { await often(); return !!st(p)?.isDirectory(); },
    size: async (p) => { await often(); return st(p).size; },
    bytes: async (p) => { await often(); return new Uint8Array(fs.readFileSync(real(p))); },
    stream: async function* (p) {
      const fd = fs.openSync(real(p), 'r');
      try { for (;;) { await breathe(); const b = Buffer.allocUnsafe(4 << 20), n = fs.readSync(fd, b, 0, b.length, null); if (!n) break; yield new Uint8Array(b.buffer, b.byteOffset, n); } }
      finally { fs.closeSync(fd); }
    },
  };
}

// the arcade modules: Clang (release/llvm.wasm) compiled once, each module made in its own worker thread
function arcMaker(REL, manifest, serial) {
  let clang = null, chain = Promise.resolve();
  const arcH = fs.readFileSync(path.join(REL, 'arc.h'), 'utf8'), arcmod = pathToFileURL(path.join(REL, 'arcmod.js')).href;
  const run = async (game, c) => {
    clang ||= WebAssembly.compile(fs.readFileSync(path.join(REL, manifest.clang)));
    const mod = await clang;
    return new Promise((ok, no) => {
      let settled = false;
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { game, c, arcH, clang: mod, arcmod } });
      w.on('message', (d) => {
        if (d.log) say('log', d.log);
        else if (d.done) { settled = true; ok(d.done); w.terminate(); }
        else if (d.error) { settled = true; no(new Error(d.error)); w.terminate(); }
      });
      w.on('error', (e) => { if (!settled) { settled = true; no(e); } });
      w.on('exit', (code) => { if (!settled) { settled = true; no(new Error('the compiler for KI' + game + ' stopped (exit code ' + code + '; out of memory?)')); } });
    });
  };
  return (game, c) => { if (!serial) return run(game, c); const p = chain.then(() => run(game, c)); chain = p.catch(() => {}); return p; };
}

function writeFully(fd, b) { let o = 0; while (o < b.length) o += fs.writeSync(fd, b, o, b.length - o); }
function readAt(fd, buf, n, pos) { let o = 0; while (o < n) { const k = fs.readSync(fd, buf, o, n - o, pos + o); if (!k) break; o += k; } return o; }

// the package into a folder: build.js's names (switch/ki-ultimate/...) under the folder; unchanged files left as they are
class FolderWriter {
  constructor(root) {
    this.root = path.resolve(root); this.files = 0; this.bytes = 0; this.written = 0; this.names = new Set();
    this.inside = this.root.endsWith(path.sep) ? this.root : this.root + path.sep;   // a drive's root (E:\) already ends in one
  }
  target(name) {
    if (this.names.has(name)) throw new Error('package: ' + name + ' twice');
    this.names.add(name);
    const p = path.resolve(this.root, ...name.split('/'));
    if (!p.startsWith(this.inside)) throw new Error('package: ' + name + ' is outside the folder');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    return p;
  }
  async addBytes(name, bytes) { return this.addStream(name, [bytes]); }
  // the old file, if any, is compared as the new bytes come; at the first difference its matching start is copied into
  // <name>.part and the rest written after it
  async addStream(name, chunks) {
    const p = this.target(name), part = p + '.part';
    let old = null, fd = null, at = 0, cmp = Buffer.alloc(0);
    try { old = fs.openSync(p, 'r'); } catch { old = null; }
    const startWriting = () => {
      fd = fs.openSync(part, 'w');
      if (old !== null) {
        const b = Buffer.allocUnsafe(4 << 20);
        for (let o = 0; o < at;) { const n = readAt(old, b, Math.min(b.length, at - o), o); if (!n) throw new Error(name + ': the old file could not be read'); writeFully(fd, b.subarray(0, n)); o += n; }
        this.written += at; fs.closeSync(old); old = null;
      }
    };
    try {
      if (old === null) startWriting();
      for await (const c0 of chunks) {
        const c = c0 instanceof Uint8Array ? c0 : new Uint8Array(c0);
        if (old !== null) {
          if (cmp.length < c.length) cmp = Buffer.allocUnsafe(Math.max(c.length, 4 << 20));
          const n = readAt(old, cmp, c.length, at);
          if (n === c.length && Buffer.compare(cmp.subarray(0, n), c) === 0) { at += n; continue; }
          startWriting();
        }
        writeFully(fd, c); at += c.length; this.written += c.length;
      }
      if (old !== null) {
        if (fs.fstatSync(old).size === at) { fs.closeSync(old); old = null; }   // the same file: left as it is
        else startWriting();                                                      // the old one was longer
      }
      if (fd !== null) { fs.closeSync(fd); fd = null; fs.renameSync(part, p); }
    } catch (e) {
      if (fd !== null) { try { fs.closeSync(fd); } catch {} try { fs.unlinkSync(part); } catch {} fd = null; }
      throw e;
    } finally { if (old !== null) { try { fs.closeSync(old); } catch {} } }
    this.files++; this.bytes += at;
    return at;
  }
  async close() { return { files: this.files, bytes: this.bytes, written: this.written }; }
}

// zip.js deflates small files with CompressionStream('deflate-raw'), which Node has from 21.2 (and 20.12): before that, zlib
async function deflateRawPolyfill() {
  try { new CompressionStream('deflate-raw'); return; } catch {}
  const zlib = await import('node:zlib');
  globalThis.CompressionStream = class {
    constructor() {
      const parts = []; let ctl;
      this.readable = new ReadableStream({ start(c) { ctl = c; } });
      this.writable = new WritableStream({
        write(b) { parts.push(Buffer.from(b)); },
        close() { ctl.enqueue(new Uint8Array(zlib.deflateRawSync(Buffer.concat(parts)))); ctl.close(); },
      });
    }
  };
}

// last, so that the classes above exist when it runs
if (!isMainThread) await arcWorker(); else await main();
