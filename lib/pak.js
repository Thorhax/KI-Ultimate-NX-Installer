// pak.js: game.pak and arcade.pak as the port reads them (pack.py, the same layout), written straight into the zip:
// "KIPK", count, 0 (u64), then count x {hash u64, offset u64, size u32, 0 u32} sorted by hash, then the files in path order,
// each at a multiple of 16. hash = FNV-1a 64 of the path as the game asks for it. game.pak also has each path in lower case
// (the game was written on Windows), so room for twice the index is kept before the first file.
'use strict';

const enc = new TextEncoder();
export function fnv64(s) {   // two 32-bit halves: hi:lo = 0xcbf29ce484222325; prime 0x100000001b3
  let lo = 0x84222325, hi = 0xcbf29ce4;
  for (const b of enc.encode(s)) {
    lo ^= b;
    // (hi:lo) * 0x1b3 + ((hi:lo) << 40)
    const l0 = lo & 0xFFFF, l1 = lo >>> 16;
    const a0 = l0 * 0x1b3, a1 = l1 * 0x1b3 + (a0 >>> 16);
    const nlo = ((a1 & 0xFFFF) << 16 | (a0 & 0xFFFF)) >>> 0;
    const nhi = (Math.imul(hi, 0x1b3) + (a1 >>> 16) + (lo << 8)) >>> 0;
    lo = nlo; hi = nhi;
  }
  return (BigInt(hi) << 32n) | BigInt(lo);
}

// the files under each of tops ({path: as in the pak, real: where it is in src}, a file or a folder), as pack.py's os.walk:
// a folder's files sorted, then its folders sorted -> [{path, real, size}]
export async function pakList(src, tops) {
  const out = [];
  async function walk(rel, real) {
    const ents = await src.list(real);
    const files = ents.filter((e) => !e.dir).map((e) => e.name).sort(), dirs = ents.filter((e) => e.dir).map((e) => e.name).sort();
    for (const f of files) out.push({ path: rel + '/' + f, real: real + '/' + f });
    for (const d of dirs) await walk(rel + '/' + d, real + '/' + d);
  }
  for (const t of tops) { if (await src.isFile(t.real)) out.push({ path: t.path, real: t.real }); else if (await src.isDir(t.real)) await walk(t.path, t.real); }
  for (const f of out) f.size = await src.size(f.real);
  return out;
}

// the pak's bytes, front to back (chunks), from the list made by pakList
export function pakLayout(list, lowerToo) {
  let at = 16 + 24 * list.length * (lowerToo ? 2 : 1); at = (at + 4095) & ~4095;
  const idx = [], have = new Set();
  for (const f of list) { const h = fnv64(f.path); idx.push({ h, at, size: f.size, path: f.path }); have.add(h); f.at = at; at += f.size; at += (16 - at % 16) % 16; }
  if (lowerToo) for (const e of [...idx]) { const lp = e.path.toLowerCase(); if (lp === e.path) continue; const h = fnv64(lp); if (have.has(h)) continue; have.add(h); idx.push({ h, at: e.at, size: e.size }); }
  idx.sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0));
  for (let i = 1; i < idx.length; i++) if (idx[i].h === idx[i - 1].h) throw new Error('pak: two paths with one hash');
  if (at >= 0xFFFFFFFF) throw new Error('pak: over 4 GB');
  const first = (16 + 24 * list.length * (lowerToo ? 2 : 1) + 4095) & ~4095;
  const head = new Uint8Array(first), v = new DataView(head.buffer);
  head.set([0x4B, 0x49, 0x50, 0x4B]); v.setUint32(4, idx.length, true);
  idx.forEach((e, i) => { const o = 16 + i * 24; v.setBigUint64(o, e.h, true); v.setBigUint64(o + 8, BigInt(e.at), true); v.setUint32(o + 16, e.size, true); });
  return { head, size: at, count: list.length };
}

export async function* pakStream(src, list, layout, progress) {
  yield layout.head; let at = layout.head.length;
  // small files are asked for a few ahead (each read is a round trip to the browser's file system), at most 32 MB waiting
  const SMALL = 1 << 20, AHEAD = 32, pending = new Map();
  for (let i = 0; i < list.length; i++) {
    for (let k = i; k < Math.min(i + AHEAD, list.length); k++) if (list[k].size < SMALL && !pending.has(k)) { const p = src.bytes(list[k].real); p.catch(() => {}); pending.set(k, p); }
    const f = list[i];
    if (f.at !== at) throw new Error('pak: layout');
    let n = 0;
    if (pending.has(i)) { const b = await pending.get(i); pending.delete(i); n = b.length; yield b; }
    else for await (const c of src.stream(f.real)) { n += c.length; yield c; }
    if (n !== f.size) throw new Error('pak: ' + f.path + ' changed while it was read');
    at += n; const pad = (16 - at % 16) % 16; if (pad) { yield new Uint8Array(pad); at += pad; }
    progress?.(n);
  }
}
