// zip.js: a zip written front to back into a sink (sink.write(Uint8Array) -> Promise, sink.close()), so a package of
// several GB never has to fit in memory. Big entries are stored, with their CRC and sizes in a data descriptor after the
// bytes; small ones are deflated when that saves room. ZIP64 records where sizes or offsets pass 4 GB.
'use strict';

const CRC = (() => {   // slicing by 8
  const t = new Uint32Array(8 * 256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  for (let n = 0; n < 256; n++) for (let s = 1; s < 8; s++) t[s * 256 + n] = (t[(s - 1) * 256 + n] >>> 8) ^ t[t[(s - 1) * 256 + n] & 255];
  return t;
})();
export function crc32(buf, crc = 0) {
  let c = ~crc >>> 0, i = 0; const n = buf.length, t = CRC;
  for (; i + 8 <= n; i += 8) {
    const a = (buf[i] | buf[i + 1] << 8 | buf[i + 2] << 16 | buf[i + 3] << 24) ^ c;
    c = t[1792 + (a & 255)] ^ t[1536 + (a >>> 8 & 255)] ^ t[1280 + (a >>> 16 & 255)] ^ t[1024 + (a >>> 24)] ^
        t[768 + buf[i + 4]] ^ t[512 + buf[i + 5]] ^ t[256 + buf[i + 6]] ^ t[buf[i + 7]];
  }
  for (; i < n; i++) c = t[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

async function deflateRaw(bytes) {
  const cs = new CompressionStream('deflate-raw'), w = cs.writable.getWriter(); w.write(bytes); w.close();
  const parts = []; let n = 0; const r = cs.readable.getReader();
  for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

const enc = new TextEncoder();
const dosTime = (d) => ({ time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() });

export class ZipWriter {
  constructor(sink) { this.sink = sink; this.at = 0; this.entries = []; this.when = dosTime(new Date()); this.names = new Set(); }
  async put(b) { this.at += b.length; await this.sink.write(b); }
  head(name, method, flags, crc, csize, usize, zip64) {
    const nm = enc.encode(name), ex = zip64 ? 20 : 0, h = new Uint8Array(30 + nm.length + ex), v = new DataView(h.buffer);
    v.setUint32(0, 0x04034B50, true); v.setUint16(4, zip64 ? 45 : 20, true); v.setUint16(6, flags | 0x800, true); v.setUint16(8, method, true);
    v.setUint16(10, this.when.time, true); v.setUint16(12, this.when.date, true); v.setUint32(14, crc, true);
    v.setUint32(18, zip64 ? 0xFFFFFFFF : csize, true); v.setUint32(22, zip64 ? 0xFFFFFFFF : usize, true); v.setUint16(26, nm.length, true); v.setUint16(28, ex, true);
    h.set(nm, 30); if (zip64) { v.setUint16(30 + nm.length, 1, true); v.setUint16(32 + nm.length, 16, true); v.setBigUint64(34 + nm.length, BigInt(usize), true); v.setBigUint64(42 + nm.length, BigInt(csize), true); }
    return h;
  }
  check(name) { if (this.names.has(name)) throw new Error('zip: ' + name + ' twice'); this.names.add(name); }
  // a whole file in memory: deflated if that is smaller (and it is not big)
  async addBytes(name, bytes, { deflate = true } = {}) {
    this.check(name); const crc = crc32(bytes); let data = bytes, method = 0;
    if (deflate && bytes.length > 64 && bytes.length < (32 << 20)) { const z = await deflateRaw(bytes); if (z.length < bytes.length * 0.95) { data = z; method = 8; } }
    const off = this.at, zip64 = bytes.length >= 0xFFFFFFFF;
    await this.put(this.head(name, method, 0, crc, data.length, bytes.length, zip64)); await this.put(data);
    this.entries.push({ name, method, flags: 0, crc, csize: data.length, usize: bytes.length, off });
  }
  // a file as a stream of chunks (size known or not): stored, CRC and sizes after it
  async addStream(name, chunks) {
    this.check(name); const off = this.at;
    await this.put(this.head(name, 0, 8, 0, 0, 0, true)); let crc = 0, n = 0;
    for await (const c of chunks) { const b = c instanceof Uint8Array ? c : new Uint8Array(c); crc = crc32(b, crc); n += b.length; await this.put(b); }
    const d = new Uint8Array(24), v = new DataView(d.buffer); v.setUint32(0, 0x08074B50, true); v.setUint32(4, crc, true); v.setBigUint64(8, BigInt(n), true); v.setBigUint64(16, BigInt(n), true);
    await this.put(d); this.entries.push({ name, method: 0, flags: 8, crc, csize: n, usize: n, off, zip64: true }); return n;
  }
  async close() {
    const cdStart = this.at; let count = 0;
    for (const e of this.entries) {
      const nm = enc.encode(e.name), big = e.zip64 || e.usize >= 0xFFFFFFFF || e.csize >= 0xFFFFFFFF || e.off >= 0xFFFFFFFF;
      const ex = big ? 28 : 0, h = new Uint8Array(46 + nm.length + ex), v = new DataView(h.buffer);
      v.setUint32(0, 0x02014B50, true); v.setUint16(4, 0x031E, true); v.setUint16(6, big ? 45 : 20, true); v.setUint16(8, e.flags | 0x800, true); v.setUint16(10, e.method, true);
      v.setUint16(12, this.when.time, true); v.setUint16(14, this.when.date, true); v.setUint32(16, e.crc, true);
      v.setUint32(20, big ? 0xFFFFFFFF : e.csize, true); v.setUint32(24, big ? 0xFFFFFFFF : e.usize, true); v.setUint16(28, nm.length, true); v.setUint16(30, ex, true);
      v.setUint32(38, (0o100644 << 16) >>> 0, true); v.setUint32(42, big ? 0xFFFFFFFF : e.off, true); h.set(nm, 46);
      if (big) { const o = 46 + nm.length; v.setUint16(o, 1, true); v.setUint16(o + 2, 24, true); v.setBigUint64(o + 4, BigInt(e.usize), true); v.setBigUint64(o + 12, BigInt(e.csize), true); v.setBigUint64(o + 20, BigInt(e.off), true); }
      await this.put(h); count++;
    }
    const cdSize = this.at - cdStart, z64 = this.at;
    const r = new Uint8Array(56 + 20 + 22), v = new DataView(r.buffer);
    v.setUint32(0, 0x06064B50, true); v.setBigUint64(4, 44n, true); v.setUint16(12, 45, true); v.setUint16(14, 45, true);
    v.setBigUint64(24, BigInt(count), true); v.setBigUint64(32, BigInt(count), true); v.setBigUint64(40, BigInt(cdSize), true); v.setBigUint64(48, BigInt(cdStart), true);
    v.setUint32(56, 0x07064B50, true); v.setBigUint64(64, BigInt(z64), true); v.setUint32(72, 1, true);
    v.setUint32(76, 0x06054B50, true); v.setUint16(84, Math.min(count, 0xFFFF), true); v.setUint16(86, Math.min(count, 0xFFFF), true);
    v.setUint32(88, Math.min(cdSize, 0xFFFFFFFF), true); v.setUint32(92, cdStart >= 0xFFFFFFFF ? 0xFFFFFFFF : cdStart, true);
    await this.put(r); await this.sink.close();
    return { files: count, bytes: this.at };
  }
}
