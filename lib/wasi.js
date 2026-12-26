// wasi.js: just enough WASI (preview 1) to run Clang and LLD built for WebAssembly, in a browser worker or in Node: an
// in-memory file system under "/", arguments, a clock, random bytes, stdout / stderr to callbacks. Anything else answers
// "not supported".
'use strict';

const E = { OK: 0, BADF: 8, EXIST: 20, INVAL: 28, ISDIR: 31, NOENT: 44, NOSYS: 52, NOTDIR: 54, NOTEMPTY: 55, SPIPE: 70 };
class Exit extends Error { constructor(code) { super('exit ' + code); this.code = code; } }
const enc = new TextEncoder(), dec = new TextDecoder();

class File { constructor(data) { this.data = data || new Uint8Array(0); this.size = this.data.length; this.ino = File.n++; }
  grow(n) { if (n <= this.data.length) return; const d = new Uint8Array(Math.max(n, this.data.length * 2, 4096)); d.set(this.data.subarray(0, this.size)); this.data = d; }
  bytes() { return this.data.subarray(0, this.size); } }
File.n = 1;
class Dir { constructor() { this.kids = new Map(); this.ino = File.n++; } }

export class MemFS {
  constructor() { this.root = new Dir(); }
  walk(path, make) {   // -> [parent Dir, name] for a path from the root
    const parts = path.split('/').filter((p) => p && p !== '.'); let d = this.root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (parts[i] === '..') { continue; }
      let k = d.kids.get(parts[i]); if (!k && make) { k = new Dir(); d.kids.set(parts[i], k); }
      if (!(k instanceof Dir)) return [null, null]; d = k; }
    return [d, parts[parts.length - 1] ?? ''];
  }
  write(path, bytes) { const [d, n] = this.walk(path, true); d.kids.set(n, new File(bytes instanceof Uint8Array ? bytes : enc.encode(bytes))); }
  read(path) { const [d, n] = this.walk(path); const f = d?.kids.get(n); return f instanceof File ? f.bytes() : null; }
  node(path) { const [d, n] = this.walk(path); return n === '' ? d : d?.kids.get(n); }
}

export async function runWasi(module, { args, fs, env = {}, stdout = () => {}, stderr = () => {}, trace = null, stats = null }) {
  let mem = null; const V = () => new DataView(mem.buffer), U = () => new Uint8Array(mem.buffer);
  const fds = [{ std: 0 }, { std: 1 }, { std: 2 }, { node: fs.root, path: '/', pre: '/', pos: 0 }];
  const str = (p, n) => dec.decode(U().subarray(p, p + n));
  const lookup = (dirfd, path) => { const b = fds[dirfd]; if (!b || !(b.node instanceof Dir)) return null; const full = (b.path === '/' ? '' : b.path) + '/' + path;
    const parts = []; for (const p of full.split('/')) { if (!p || p === '.') continue; if (p === '..') parts.pop(); else parts.push(p); } return '/' + parts.join('/'); };
  const newFd = (o) => { let i = 4; while (fds[i]) i++; fds[i] = o; return i; };
  const stat = (p, node) => { const v = V(); for (let i = 0; i < 64; i += 8) v.setBigUint64(p + i, 0n, true);
    v.setBigUint64(p + 8, BigInt(node.ino), true); v.setUint8(p + 16, node instanceof Dir ? 3 : 4); v.setBigUint64(p + 24, 1n, true);
    v.setBigUint64(p + 32, BigInt(node instanceof File ? node.size : 4096), true); };
  const argv = args.map((a) => enc.encode(a + '\0')), envv = Object.entries(env).map(([k, x]) => enc.encode(k + '=' + x + '\0'));
  const strings = (list, ptrs, buf) => { const v = V(), u = U(); let o = buf; list.forEach((b, i) => { v.setUint32(ptrs + i * 4, o, true); u.set(b, o); o += b.length; }); return E.OK; };
  const iov = (p, n) => { const v = V(), out = []; for (let i = 0; i < n; i++) out.push([v.getUint32(p + i * 8, true), v.getUint32(p + i * 8 + 4, true)]); return out; };
  const W = {
    args_sizes_get: (c, s) => { V().setUint32(c, argv.length, true); V().setUint32(s, argv.reduce((a, b) => a + b.length, 0), true); return E.OK; },
    args_get: (p, b) => strings(argv, p, b),
    environ_sizes_get: (c, s) => { V().setUint32(c, envv.length, true); V().setUint32(s, envv.reduce((a, b) => a + b.length, 0), true); return E.OK; },
    environ_get: (p, b) => strings(envv, p, b),
    clock_res_get: (id, p) => { V().setBigUint64(p, 1000n, true); return E.OK; },
    clock_time_get: (id, prec, p) => { V().setBigUint64(p, BigInt(Math.round((id === 0 ? Date.now() : performance.now()) * 1e6)), true); return E.OK; },
    random_get: (p, n) => { const u = U(); for (let o = 0; o < n; o += 65536) crypto.getRandomValues(u.subarray(p + o, p + Math.min(n, o + 65536))); return E.OK; },
    proc_exit: (code) => { throw new Exit(code); },
    sched_yield: () => E.OK,
    poll_oneoff: () => E.NOSYS,
    fd_prestat_get: (fd, p) => { const f = fds[fd]; if (!f || !f.pre) return E.BADF; V().setUint8(p, 0); V().setUint32(p + 4, enc.encode(f.pre).length, true); return E.OK; },
    fd_prestat_dir_name: (fd, p, n) => { const f = fds[fd]; if (!f || !f.pre) return E.BADF; U().set(enc.encode(f.pre).subarray(0, n), p); return E.OK; },
    fd_fdstat_get: (fd, p) => { const f = fds[fd]; if (!f) return E.BADF; const v = V();
      v.setUint8(p, f.std !== undefined ? 2 : f.node instanceof Dir ? 3 : 4); v.setUint16(p + 2, f.append ? 1 : 0, true); v.setBigUint64(p + 8, 0xFFFFFFFFFFFFFFFFn, true); v.setBigUint64(p + 16, 0xFFFFFFFFFFFFFFFFn, true); return E.OK; },
    fd_fdstat_set_flags: () => E.OK, fd_advise: () => E.OK, fd_allocate: () => E.OK, fd_sync: () => E.OK, fd_datasync: () => E.OK,
    fd_filestat_get: (fd, p) => { const f = fds[fd]; if (!f) return E.BADF; if (f.std !== undefined) { const v = V(); for (let i = 0; i < 64; i += 8) v.setBigUint64(p + i, 0n, true); v.setUint8(p + 16, 2); return E.OK; } stat(p, f.node); return E.OK; },
    fd_filestat_set_size: (fd, size) => { const f = fds[fd]; if (!f || !(f.node instanceof File)) return E.BADF; const n = Number(size); f.node.grow(n); if (n > f.node.size) f.node.data.fill(0, f.node.size, n); f.node.size = n; return E.OK; },
    fd_filestat_set_times: () => E.OK, path_filestat_set_times: () => E.OK,
    fd_close: (fd) => { if (!fds[fd]) return E.BADF; if (fd > 3) delete fds[fd]; return E.OK; },
    fd_read: (fd, p, n, out) => { const f = fds[fd]; if (!f) return E.BADF; if (f.std !== undefined) { V().setUint32(out, 0, true); return E.OK; }
      if (!(f.node instanceof File)) return E.ISDIR; const u = U(); let got = 0;
      for (const [b, l] of iov(p, n)) { const k = Math.max(0, Math.min(l, f.node.size - f.pos)); u.set(f.node.data.subarray(f.pos, f.pos + k), b); f.pos += k; got += k; if (k < l) break; }
      V().setUint32(out, got, true); return E.OK; },
    fd_pread: (fd, p, n, off, out) => { const f = fds[fd]; if (!f || !(f.node instanceof File)) return E.BADF; const u = U(); let got = 0, pos = Number(off);
      for (const [b, l] of iov(p, n)) { const k = Math.max(0, Math.min(l, f.node.size - pos)); u.set(f.node.data.subarray(pos, pos + k), b); pos += k; got += k; if (k < l) break; }
      V().setUint32(out, got, true); return E.OK; },
    fd_write: (fd, p, n, out) => { const f = fds[fd]; if (!f) return E.BADF; const u = U(); let put = 0;
      for (const [b, l] of iov(p, n)) { const s = u.subarray(b, b + l);
        if (f.std === 1) stdout(s.slice()); else if (f.std === 2) stderr(s.slice()); else if (f.node instanceof File) { if (f.append) f.pos = f.node.size; f.node.grow(f.pos + l); f.node.data.set(s, f.pos); f.pos += l; if (f.pos > f.node.size) f.node.size = f.pos; } else return E.BADF;
        put += l; }
      V().setUint32(out, put, true); return E.OK; },
    fd_pwrite: (fd, p, n, off, out) => { const f = fds[fd]; if (!f || !(f.node instanceof File)) return E.BADF; const u = U(); let put = 0, pos = Number(off);
      for (const [b, l] of iov(p, n)) { f.node.grow(pos + l); f.node.data.set(u.subarray(b, b + l), pos); pos += l; if (pos > f.node.size) f.node.size = pos; put += l; }
      V().setUint32(out, put, true); return E.OK; },
    fd_seek: (fd, off, whence, out) => { const f = fds[fd]; if (!f) return E.BADF; if (f.std !== undefined) return E.SPIPE; if (!(f.node instanceof File)) return E.ISDIR;
      const base = whence === 0 ? 0 : whence === 1 ? f.pos : f.node.size, n = base + Number(off); if (n < 0) return E.INVAL; f.pos = n; V().setBigUint64(out, BigInt(n), true); return E.OK; },
    fd_tell: (fd, out) => { const f = fds[fd]; if (!f || !(f.node instanceof File)) return E.BADF; V().setBigUint64(out, BigInt(f.pos), true); return E.OK; },
    fd_readdir: (fd, buf, len, cookie, out) => { const f = fds[fd]; if (!f || !(f.node instanceof Dir)) return E.BADF; const v = V(), u = U();
      const ents = [['.', f.node], ['..', f.node], ...f.node.kids]; let o = 0;
      for (let i = Number(cookie); i < ents.length; i++) { const [name, node] = ents[i], nb = enc.encode(name), rec = new Uint8Array(24 + nb.length), rv = new DataView(rec.buffer);
        rv.setBigUint64(0, BigInt(i + 1), true); rv.setBigUint64(8, BigInt(node.ino), true); rv.setUint32(16, nb.length, true); rv.setUint8(20, node instanceof Dir ? 3 : 4); rec.set(nb, 24);
        const k = Math.min(rec.length, len - o); u.set(rec.subarray(0, k), buf + o); o += k; if (o >= len) break; }
      v.setUint32(out, o, true); return E.OK; },
    path_open: (dirfd, dirflags, p, n, oflags, rb, ri, fdflags, out) => {
      const path = lookup(dirfd, str(p, n)); if (!path) return E.BADF; const [d, name] = fs.walk(path); if (!d) return E.NOENT;
      let node = name === '' ? d : d.kids.get(name);
      if (!node) { if (!(oflags & 1)) return E.NOENT; node = new File(); d.kids.set(name, node); }
      else if (oflags & 4) return E.EXIST;
      if ((oflags & 2) && !(node instanceof Dir)) return E.NOTDIR;
      if (node instanceof File && (oflags & 8)) node.size = 0;
      V().setUint32(out, newFd({ node, path, pos: 0, append: !!(fdflags & 1) }), true); return E.OK; },
    path_filestat_get: (dirfd, flags, p, n, out) => { const path = lookup(dirfd, str(p, n)); if (!path) return E.BADF; const node = fs.node(path); if (!node) return E.NOENT; stat(out, node); return E.OK; },
    path_create_directory: (dirfd, p, n) => { const path = lookup(dirfd, str(p, n)); const [d, name] = fs.walk(path, true); if (!d) return E.NOENT; if (d.kids.has(name)) return E.EXIST; d.kids.set(name, new Dir()); return E.OK; },
    path_unlink_file: (dirfd, p, n) => { const path = lookup(dirfd, str(p, n)); const [d, name] = fs.walk(path); const k = d?.kids.get(name); if (!k) return E.NOENT; if (k instanceof Dir) return E.ISDIR; d.kids.delete(name); return E.OK; },
    path_remove_directory: (dirfd, p, n) => { const path = lookup(dirfd, str(p, n)); const [d, name] = fs.walk(path); const k = d?.kids.get(name); if (!k) return E.NOENT; if (!(k instanceof Dir)) return E.NOTDIR; if (k.kids.size) return E.NOTEMPTY; d.kids.delete(name); return E.OK; },
    path_rename: (fd1, p1, n1, fd2, p2, n2) => { const a = lookup(fd1, str(p1, n1)), b = lookup(fd2, str(p2, n2)); const [d1, x1] = fs.walk(a), [d2, x2] = fs.walk(b, true); const k = d1?.kids.get(x1); if (!k || !d2) return E.NOENT; d1.kids.delete(x1); d2.kids.set(x2, k); return E.OK; },
    path_readlink: () => E.INVAL, path_symlink: () => E.NOSYS, path_link: () => E.NOSYS,
  };
  // WebAssembly hands an i32 to JavaScript signed: a pointer past 2 GB of memory arrives negative. Every i32 of WASI
  // preview 1 is unsigned (pointers, sizes, descriptors, flags), so all are made unsigned on the way in.
  const imports = {};
  for (const imp of WebAssembly.Module.imports(module)) {
    if (imp.kind !== 'function') continue;
    const f = W[imp.name] && imp.module.startsWith('wasi') ? W[imp.name] : null, name = imp.name;
    (imports[imp.module] ||= {})[name] = !f ? () => E.NOSYS : (...a) => {
      for (let i = 0; i < a.length; i++) if (typeof a[i] === 'number') a[i] >>>= 0;
      const r = f(...a); if (trace) trace(name, r, a, mem); return r; };
  }
  const inst = await WebAssembly.instantiate(module, imports); mem = inst.exports.memory;
  try { inst.exports._start(); } catch (e) { if (e instanceof Exit) return e.code; throw e; }
  finally { if (stats) stats.memory = mem.buffer.byteLength; }
  return 0;
}
