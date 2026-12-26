// sky.js: the KI2 stages' sky files (ki-arcade/out/art/kinst2/stages/<stage>/sky*.json.gz, JSON of up to 94 MB) as the
// binary files the port reads (native/sky/<stage>.bin, js/sky.js): sky.py, the same layout. "KISB", header length, header
// (JSON), then the parts, each at a multiple of 8. A part is [type, offset, bytes stored, bytes unpacked]; stored <
// unpacked means deflated. Pictures of single cameras are parts of their own, unpacked when shown.
'use strict';

async function through(bytes, stream) {
  const w = stream.writable.getWriter(); w.write(bytes); w.close();
  const parts = []; let n = 0; const r = stream.readable.getReader();
  for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
const B64 = new Uint8Array(256).fill(255); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => { B64[c.charCodeAt(0)] = i; });
function b64(s) {
  let n = s.length; while (n && s.charCodeAt(n - 1) === 61) n--;
  const out = new Uint8Array((n * 3) >> 2); let o = 0, acc = 0, bits = 0;
  for (let i = 0; i < n; i++) { const v = B64[s.charCodeAt(i)]; if (v === 255) continue; acc = (acc << 6) | v; bits += 6; if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; } }
  return o === out.length ? out : out.subarray(0, o);
}
const i32 = (l) => new Uint8Array(Int32Array.from(l).buffer);

export async function skyBin(gz) {
  const d = JSON.parse(new TextDecoder().decode(await through(gz, new DecompressionStream('gzip'))));
  const body = []; let len = 0;
  const part = async (t, raw, small = false) => {
    let z = small ? raw : await through(raw, new CompressionStream('deflate-raw'));
    if (z.length > raw.length * 0.75) z = raw;
    const pad = (8 - len % 8) % 8; if (pad) { body.push(new Uint8Array(pad)); len += pad; }
    const at = len; body.push(z); len += z.length; return [t, at, z.length, raw.length];
  };
  const h = {}; for (const [k, v] of Object.entries(d)) if (typeof v !== 'string' && !Array.isArray(v)) h[k] = v;
  for (const [k, t] of [['sky', 'H'], ['tiles', 'H'], ['animated', 'H'], ['literals', 'H'], ['blocks', 'B'], ['blockOffsets', 'i'], ['commands', 'i']])
    if (typeof d[k] === 'string') h[k] = await part(t, b64(d[k]));
  if ('nodes' in d) h.nodes = await part('i', i32(d.nodes));
  const fr = d.frames, frames = [];
  if ('base' in fr[0]) for (const f of fr) frames.push({ index: f.index, base: await part('H', b64(f.base)), spans: await part('i', i32(f.spans)) });
  else if ('map' in fr[0]) for (const f of fr) frames.push({ index: f.index, map: await part('I', b64(f.map)) });
  else for (const f of fr) frames.push({ index: f.index, plan: await part('B', b64(f.plan), true) });
  h.frames = frames;
  let j = JSON.stringify(h); j += ' '.repeat((8 - (8 + j.length) % 8) % 8);
  const jb = new TextEncoder().encode(j); if (jb.length !== j.length) throw new Error('sky: header not ASCII');
  const out = new Uint8Array(8 + jb.length + len), v = new DataView(out.buffer);
  out.set([0x4B, 0x49, 0x53, 0x42]); v.setUint32(4, jb.length, true); out.set(jb, 8);
  let o = 8 + jb.length; for (const p of body) { out.set(p, o); o += p.length; }
  return { bytes: out, version: d.version };
}

// which file of a stage folder: stages 4 and 11 show the symbolic sky
export async function skyStages(src, dir) {
  const out = [];
  for (const e of (await src.list(dir)).filter((x) => x.dir).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    for (const f of ['sky-symbolic.json.gz', 'sky.json.gz']) if (await src.isFile(dir + '/' + e.name + '/' + f)) { out.push({ stage: e.name, file: dir + '/' + e.name + '/' + f }); break; }
  }
  return out;
}
