// arcmod.js: an arcade module (native/arc_kiN.bin, which arc.c loads on the Switch) from the AArch64 shared object that
// clang and ld.lld make of out/arc_kiN.c (built with -DARC_MODULE; build.sh for a personal build, the installer page in
// the browser). The module is the object's memory image as linked at address 0, the places that hold an address (moved by
// the loader to where the image is), and the places of its imports (the NRO's arc_cb and arc_fail, a few C library calls).
//   "KIAM", version, ARC_ABI, game, image size, bytes stored, moves, imports, then where arc_kiN_blocks / _count / _ai /
//   _ai_count are (64-byte header); the image; a u32 offset for each move; a {u32 offset, u32 import} for each import.
// The result is made from the player's own ROM data, like out/arc_kiN.c: it belongs in their own package, never a release.
// Node: node arcmod.js <in.so> ki1|ki2 <out.bin>. Browser: arcModule(bytes, game) (globalThis.arcModule).
'use strict';
(function (root) {
  const IMPORTS = ['arc_cb', 'arc_fail', 'memcpy', 'memset', 'memmove', 'fmod'];   // arc.c's table, in this order
  function arcModule(so, game) {
    const u8 = so instanceof Uint8Array ? so : new Uint8Array(so), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const u16 = (o) => dv.getUint16(o, true), u32 = (o) => dv.getUint32(o, true), u64 = (o) => Number(dv.getBigUint64(o, true));
    if (u32(0) !== 0x464C457F || u8[4] !== 2 || u8[5] !== 1 || u16(18) !== 183 || u16(16) !== 3) throw new Error('arcmod: not an AArch64 shared object');
    const phoff = u64(32), phnum = u16(56), shoff = u64(40), shnum = u16(60);
    const loads = []; let dyn = null;
    for (let i = 0; i < phnum; i++) { const o = phoff + i * 56, type = u32(o);
      const ph = { off: u64(o + 8), va: u64(o + 16), fs: u64(o + 32), ms: u64(o + 40) };
      if (type === 1) loads.push(ph); else if (type === 2) dyn = ph; }
    if (!loads.length || !dyn) throw new Error('arcmod: no segments');
    const end = Math.max(...loads.map((p) => p.va + p.ms)), size = (end + 0xFFF) & ~0xFFF;
    const stored = Math.max(...loads.map((p) => p.va + p.fs));
    const img = new Uint8Array(stored), iv = new DataView(img.buffer);
    for (const p of loads) img.set(u8.subarray(p.off, p.off + p.fs), p.va);
    // the ELF header's section table fields (where the linker put the section headers, which hold the source file's name)
    // are cleared, so a module comes out the same whatever its file was called; nothing reads them
    if (loads[0].va === 0 && loads[0].off === 0 && stored >= 64) { iv.setBigUint64(40, 0n, true); iv.setUint16(60, 0, true); iv.setUint16(62, 0, true); }
    // the dynamic section: the relocation tables, the symbols
    const D = {}; for (let o = dyn.off; o < dyn.off + dyn.fs; o += 16) { const tag = u64(o); if (!tag) break; D[tag] = u64(o + 8); }
    const va2off = (va) => { for (const p of loads) if (va >= p.va && va < p.va + p.fs) return p.off + (va - p.va); throw new Error('arcmod: address ' + va); };
    const symtab = va2off(D[6]), strtab = va2off(D[5]), syment = D[11] || 24;
    const cstr = (o) => { let e = o; while (u8[e]) e++; return new TextDecoder().decode(u8.subarray(o, e)); };
    // the number of dynamic symbols: from the section headers (lld keeps them), else from the hash table
    let nsym = 0; for (let i = 0; i < shnum; i++) { const o = shoff + i * 64; if (u32(o + 4) === 11) nsym = u64(o + 32) / u64(o + 56); }
    if (!nsym && D[4]) nsym = u32(va2off(D[4]) + 4);
    const sym = (i) => { const o = symtab + i * syment; return { name: cstr(strtab + u32(o)), value: u64(o + 8), shndx: u16(o + 6) }; };
    const exp = {}; for (let i = 1; i < nsym; i++) { const s = sym(i); if (s.shndx) exp[s.name] = s.value; }
    const moves = [], imports = [];
    const rela = (va, sz) => { if (!va || !sz) return; const base = va2off(va);
      for (let o = base; o < base + sz; o += 24) { const at = u64(o), info = u64(o + 8), type = info % 4294967296, si = Math.floor(info / 4294967296), add = Number(dv.getBigInt64(o + 16, true));
        if (at + 8 > stored) throw new Error('arcmod: relocation outside the image');
        if (type === 1027) { iv.setBigUint64(at, BigInt(add), true); moves.push(at); }   // R_AARCH64_RELATIVE: base + addend
        else if (type === 1026 || type === 1025 || type === 257) {   // JUMP_SLOT, GLOB_DAT, ABS64 of a symbol
          const s = sym(si); if (s.shndx) { iv.setBigUint64(at, BigInt(s.value + add), true); moves.push(at); continue; }
          const id = IMPORTS.indexOf(s.name); if (id < 0 || add) throw new Error('arcmod: the module needs ' + s.name + ', which the NRO does not give it');
          iv.setBigUint64(at, 0n, true); imports.push(at, id); }
        else throw new Error('arcmod: relocation type ' + type); } };
    rela(D[7], D[8]); rela(D[23], D[2]);
    const G = 'arc_ki' + game; for (const k of ['_blocks', '_count', '_ai', '_ai_count', '_abi']) if (exp[G + k] === undefined) throw new Error('arcmod: no ' + G + k);
    const abi = iv.getInt32(exp[G + '_abi'], true);
    const out = new Uint8Array(64 + stored + moves.length * 4 + imports.length * 4), ov = new DataView(out.buffer);
    out.set([0x4B, 0x49, 0x41, 0x4D]);
    [1, abi, game, size, stored, moves.length, imports.length / 2, exp[G + '_blocks'], exp[G + '_count'], exp[G + '_ai'], exp[G + '_ai_count']].forEach((v, i) => ov.setUint32(4 + i * 4, v, true));
    out.set(img, 64); let o = 64 + stored;
    for (const m of moves) { ov.setUint32(o, m, true); o += 4; }
    for (const v of imports) { ov.setUint32(o, v, true); o += 4; }
    return out;
  }
  root.arcModule = arcModule;
  if (typeof module === 'object' && module.exports) module.exports = { arcModule, IMPORTS };
  if (typeof require === 'function' && typeof module === 'object' && require.main === module) {
    const fs = require('fs'), [IN, G, OUT] = process.argv.slice(2), game = G === 'ki1' ? 1 : G === 'ki2' ? 2 : 0;
    if (!IN || !game || !OUT) { console.error('node arcmod.js <in.so> ki1|ki2 <out.bin>'); process.exit(1); }
    const m = arcModule(fs.readFileSync(IN), game); fs.writeFileSync(OUT, m);
    console.log(G, 'module', OUT, m.length, 'bytes');
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
