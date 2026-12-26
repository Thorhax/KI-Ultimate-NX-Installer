// app.js: the installer page. The player's KI Ultimate folder through the File System Access API (read only), the
// package written to a file they choose as it is made. Nothing leaves this computer: the page's own files and the
// release files come from this site, and the player's files are only read here.
import { check, build } from './lib/build.js';
import { makeIcon } from './lib/icon.js';
import { arcPool, fetchBytes } from './lib/arcpool.js';

const $ = (id) => document.getElementById(id);
const logBox = $('log'), say = (t, cls) => { const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls; logBox.appendChild(d); logBox.scrollTop = logBox.scrollHeight; };
const REL = new URL('release/', location.href);
let rel = null, src = null, folderName = '';

// the player's folder: handles kept as they are found (a deep folder is reached once)
function dirSource(root) {
  const dirs = new Map([['', root]]), fileHandles = new Map(), files = new Map();
  const split = (p) => { const i = p.lastIndexOf('/'); return [i < 0 ? '' : p.slice(0, i), p.slice(i + 1)]; };
  async function dir(p) {
    if (dirs.has(p)) return dirs.get(p); const [up, name] = split(p), parent = await dir(up); let h = null;
    if (parent) try { h = await parent.getDirectoryHandle(name); } catch { h = null; }
    dirs.set(p, h); return h;
  }
  async function file(p) {
    if (files.has(p)) return files.get(p); let fh = fileHandles.get(p);
    if (!fh) { const [up, name] = split(p), d = await dir(up); if (!d) return null; try { fh = await d.getFileHandle(name); } catch { return null; } }
    const f = await fh.getFile(); files.set(p, f); return f;
  }
  return {
    list: async (p) => { const d = await dir(p); if (!d) return []; const out = [];
      for await (const [name, h] of d.entries()) { const q = p ? p + '/' + name : name; if (h.kind === 'directory') { dirs.set(q, h); out.push({ name, dir: true }); } else { fileHandles.set(q, h); out.push({ name, dir: false }); } }
      return out; },
    isFile: async (p) => !!(await file(p)), isDir: async (p) => !!(await dir(p)),
    size: async (p) => (await file(p)).size,
    bytes: async (p) => { const f = await file(p); const b = new Uint8Array(await f.arrayBuffer()); files.delete(p); return b; },
    stream: async function* (p) { const f = await file(p); files.delete(p);
      if (f.size < (8 << 20)) { yield new Uint8Array(await f.arrayBuffer()); return; }
      const r = f.stream().getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; yield value; } },
  };
}

// the zip: written in pieces of 16 MB (each write to the file is a round trip)
function fileSink(w) {
  const buf = new Uint8Array(16 << 20); let n = 0;
  return {
    write: async (b) => {
      if (n + b.length > buf.length) { if (n) { await w.write(buf.slice(0, n)); n = 0; } }
      if (b.length >= buf.length) { await w.write(b); return; }
      buf.set(b, n); n += b.length;
    },
    close: async () => { if (n) await w.write(buf.slice(0, n)); await w.close(); },
    abort: async () => { try { await w.abort(); } catch {} },
  };
}

let makeArc = null;

function setStatus(t) { $('status').textContent = t; }
function setStep(n) { document.querySelectorAll('.step').forEach((s) => s.classList.toggle('active', +s.dataset.step === n)); }

async function init() {
  const missing = [];
  if (!window.showDirectoryPicker || !window.showSaveFilePicker) missing.push('choosing folders and saving big files (Chrome or Edge on a computer)');
  if (typeof CompressionStream === 'undefined' || typeof OffscreenCanvas === 'undefined') missing.push('compression and drawing in workers');
  if (location.protocol === 'file:') missing.push('a web address: this page cannot run opened as a file (see "Offline" below)');
  if (missing.length) { $('nosupport').hidden = false; $('nosupport').textContent = 'This browser cannot run the installer: it needs ' + missing.join('; ') + '.'; $('pick').disabled = true; return; }
  try {
    rel = { manifest: await (await fetch(new URL('manifest.json', REL))).json(), bytes: async (p) => fetchBytes(new URL(p, REL)) };
    await import(new URL('arcgen.js', REL).href); await import(new URL('arcmod.js', REL).href);
    makeArc = arcPool({ rel, base: REL, workerUrl: new URL('lib/arc-worker.js', location.href), say, status: setStatus });
    $('ver').textContent = rel.manifest.game_version;
    document.querySelectorAll('.gamever').forEach((e) => { e.textContent = rel.manifest.game_version; });
  } catch (e) { say('The installer\'s own files could not be loaded: ' + e.message, 'bad'); $('pick').disabled = true; }
}

$('pick').onclick = async () => {
  let h; try { h = await window.showDirectoryPicker({ id: 'kiultimate', mode: 'read' }); } catch { return; }
  src = dirSource(h); folderName = h.name; $('folder').textContent = h.name; logBox.textContent = '';
  say('Checking "' + h.name + '"...');
  const r = await check(src, rel);
  if (!r.ok) { for (const p of r.problems) say(p, 'bad'); $('go').disabled = true; setStep(1); return; }
  say('KI Ultimate ' + r.version + ' found, built from your ROMs: ready.', 'good');
  $('packs').disabled = !(await src.isDir('ki-ultimate/Custom Characters and Stages'));
  $('go').disabled = false; setStep(2);
};

$('go').onclick = async () => {
  let fh; try { fh = await window.showSaveFilePicker({ id: 'kiultimate-zip', suggestedName: 'KI Ultimate NX ' + rel.manifest.game_version + '.zip', types: [{ description: 'Zip', accept: { 'application/zip': ['.zip'] } }] }); } catch { return; }
  $('go').disabled = $('pick').disabled = true; setStep(3);
  const t0 = Date.now(); let lastPct = -1, sink = null;
  try {
    sink = fileSink(await fh.createWritable());
    await build(src, rel, sink, {
      makeArc, makeIcon, customPacks: $('packs').checked && !$('packs').disabled, log: (t) => say(t),
      progress: (d, t, what) => { const pct = Math.min(99, Math.floor(100 * d / t)); $('bar').value = pct; if (pct !== lastPct) { lastPct = pct; setStatus(pct + '% (' + what + ')'); } },
    });
    $('bar').value = 100; setStatus('Done in ' + Math.round((Date.now() - t0) / 60000) + ' min: ' + fh.name);
    say('Your package is ready: ' + fh.name + '. Unzip it to the root of your SD card (see step 4).', 'good'); setStep(4);
  } catch (e) {
    await sink?.abort(); say('Stopped: ' + e.message, 'bad'); console.error(e); setStatus('Stopped (see above); nothing was saved.');
    $('pick').disabled = false; $('go').disabled = false;
  }
};

init();
