// arcgen.js ki1|ki2 <ki-ultimate folder> <out.c>: the arcade program translated to C, block for block the same as the game's
// own translation to JavaScript (js/engine/gen/kiN.js, made by its tools/recomp.js at install time from the player's ROMs).
// The block starts are read from that file, so both have the same blocks; each block adds the same count to the cycle
// counter and has the same instructions, with 64-bit registers in place of the script's two 32-bit halves. arc.c runs them.
// The result is made from the player's own ROM data, like the game's file: it belongs in a personal build, never a release.
// Node: node arcgen.js ki1|ki2 <ki-ultimate folder> <out.c>. Browser (the installer page): arcgen(game, rom, js, aiJs) -> C text.
'use strict';
(function (root) {
const CFGS = { ki1: { bin: 'kinst_l15d.bin', codeEnd: 0x33880 }, ki2: { bin: 'kinst2_l14.bin', codeEnd: 0x2FC00 } };
// G: ki1 | ki2; img: the program (ki-arcade/out/<bin>); js, aiJs: js/engine/gen/<G>.js and ai-<G>.js (null if absent)
function arcgen(G, img, js, aiJs, log = (...a) => console.log(...a)) {
const CFG = CFGS[G];
const BASE = 0x88000000 | 0;
const imgv = new DataView(img.buffer, img.byteOffset, img.byteLength);
const W = (a) => imgv.getInt32(((a | 0) - BASE) >>> 0, true);
const inCode = (a) => ((a - BASE) >>> 0) < CFG.codeEnd;
const hex = (a) => '0x' + (a >>> 0).toString(16) + 'u';
const S16 = (w) => (w << 16) >> 16;
const isBranch = (w) => {
  const op = w >>> 26;
  if (op === 0) { const f = w & 63; return f === 8 || f === 9; }
  if (op === 1) { const rt = (w >>> 16) & 31; return [0, 1, 2, 3, 16, 17].includes(rt); }
  if (op === 2 || op === 3) return true;
  if (op >= 4 && op <= 7) return true;
  if (op >= 20 && op <= 23) return true;
  if (op === 17 && ((w >>> 21) & 31) === 8) return true;
  if (op === 16 && ((w >>> 21) & 31) === 16 && (w & 63) === 24) return true;
  return false;
};
// block starts and cycle counts as the game's file has them
const want = new Map();
for (const m of js.matchAll(/^T\[(\d+)\] = function \(\) \{ X\.cyc \+= (\d+);/gm)) want.set(BASE + 4 * +m[1] | 0, +m[2]);
const head = /const T = new Array\((\d+)\);/.exec(js), tail = /codeEnd: (\d+) \}/.exec(js);
if (!head || +head[1] !== CFG.codeEnd >> 2 || +tail[1] !== CFG.codeEnd) throw Error('unexpected ' + G + '.js layout');
const isLead = new Set(want.keys());

const R = (i) => `X->r[${i}]`;
const W32 = (e) => `(int64_t)(int32_t)(${e})`;
const set = (rd, e) => rd ? `${R(rd)} = ${e};` : '';
const ea = (rs, w) => `((uint32_t)${R(rs)} + ${S16(w) >>> 0}u)`;
function stmt(w, pc, adj) {
  const op = w >>> 26, rs = (w >>> 21) & 31, rt = (w >>> 16) & 31, rd = (w >>> 11) & 31, sa = (w >>> 6) & 31, imm = w & 0xFFFF, s = S16(w);
  const L = (i) => `(uint32_t)${R(i)}`;
  switch (op) {
    case 0:
      switch (w & 63) {
        case 0: return w === 0 ? '' : set(rd, W32(`${L(rt)} << ${sa}`));
        case 2: return set(rd, W32(`${L(rt)} >> ${sa}`));
        case 3: return set(rd, W32(`(int32_t)${R(rt)} >> ${sa}`));
        case 4: return set(rd, W32(`${L(rt)} << (${R(rs)} & 31)`));
        case 6: return set(rd, W32(`${L(rt)} >> (${R(rs)} & 31)`));
        case 7: return set(rd, W32(`(int32_t)${R(rt)} >> (${R(rs)} & 31)`));
        case 10: return rd ? `if (!${R(rt)}) ${R(rd)} = ${R(rs)};` : '';
        case 11: return rd ? `if (${R(rt)}) ${R(rd)} = ${R(rs)};` : '';
        case 12: case 13: return `return arc_fail(X, ${(w & 63) === 12 ? 1 : 2}, ${hex(pc)});`;
        case 15: return '';
        case 16: return set(rd, 'X->hi');
        case 17: return `X->hi = ${R(rs)};`;
        case 18: return set(rd, 'X->lo');
        case 19: return `X->lo = ${R(rs)};`;
        case 20: return set(rd, `(int64_t)((uint64_t)${R(rt)} << (${R(rs)} & 63))`);
        case 22: return set(rd, `(int64_t)((uint64_t)${R(rt)} >> (${R(rs)} & 63))`);
        case 23: return set(rd, `${R(rt)} >> (${R(rs)} & 63)`);
        case 24: return `arc_mult(X, ${R(rs)}, ${R(rt)});`;
        case 25: return `arc_multu(X, ${R(rs)}, ${R(rt)});`;
        case 26: return `arc_div(X, ${R(rs)}, ${R(rt)});`;
        case 27: return `arc_divu(X, ${R(rs)}, ${R(rt)});`;
        case 28: case 29: case 30: case 31: return `arc_dmd(X, ${w & 63}, ${R(rs)}, ${R(rt)});`;
        case 32: case 33: return set(rd, W32(`${L(rs)} + ${L(rt)}`));
        case 34: case 35: return set(rd, W32(`${L(rs)} - ${L(rt)}`));
        case 36: return set(rd, `${R(rs)} & ${R(rt)}`);
        case 37: return set(rd, `${R(rs)} | ${R(rt)}`);
        case 38: return set(rd, `${R(rs)} ^ ${R(rt)}`);
        case 39: return set(rd, `~(${R(rs)} | ${R(rt)})`);
        case 42: return set(rd, `(${R(rs)} < ${R(rt)})`);
        case 43: return set(rd, `((uint64_t)${R(rs)} < (uint64_t)${R(rt)})`);
        case 44: case 45: return set(rd, `(int64_t)((uint64_t)${R(rs)} + (uint64_t)${R(rt)})`);
        case 46: case 47: return set(rd, `(int64_t)((uint64_t)${R(rs)} - (uint64_t)${R(rt)})`);
        case 48: case 49: case 50: case 51: case 52: case 54: return '';
        case 56: return set(rd, `(int64_t)((uint64_t)${R(rt)} << ${sa})`);
        case 58: return set(rd, `(int64_t)((uint64_t)${R(rt)} >> ${sa})`);
        case 59: return set(rd, `${R(rt)} >> ${sa}`);
        case 60: return set(rd, `(int64_t)((uint64_t)${R(rt)} << ${sa + 32})`);
        case 62: return set(rd, `(int64_t)((uint64_t)${R(rt)} >> ${sa + 32})`);
        case 63: return set(rd, `${R(rt)} >> ${sa + 32}`);
      }
      return `return arc_fail(X, 3, ${hex(pc)});`;
    case 8: case 9: return set(rt, W32(`${L(rs)} + ${s >>> 0}u`));
    case 10: return set(rt, `(${R(rs)} < ${s}LL)`);
    case 11: return set(rt, `((uint64_t)${R(rs)} < (uint64_t)${s}LL)`);
    case 12: return set(rt, `(${R(rs)} & ${imm})`);
    case 13: return set(rt, `(${R(rs)} | ${imm})`);
    case 14: return set(rt, `(${R(rs)} ^ ${imm})`);
    case 15: return set(rt, `${(imm << 16) | 0}LL`);
    case 16:
      if (rs === 0 || rs === 1) return rt ? `${R(rt)} = arc_cp0r(X, ${rd}, ${adj}, ${hex(pc)});` : '';
      if (rs === 4 || rs === 5) return `X->cp0[${rd}] = (int32_t)${R(rt)};`;
      return '';
    case 17: return `arc_cop1(X, ${hex(w)}, ${hex(pc)});`;
    case 24: case 25: return set(rt, `(int64_t)((uint64_t)${R(rs)} + (uint64_t)${s}LL)`);
    case 26: return `arc_ldl(X, ${rt}, ${ea(rs, w)});`;
    case 27: return `arc_ldr(X, ${rt}, ${ea(rs, w)});`;
    case 32: return rt ? `${R(rt)} = (int8_t)arc_rd8(X, ${ea(rs, w)});` : `arc_rd8(X, ${ea(rs, w)});`;
    case 33: return rt ? `${R(rt)} = (int16_t)arc_rd16(X, ${ea(rs, w)});` : `arc_rd16(X, ${ea(rs, w)});`;
    case 35: return rt ? `${R(rt)} = (int32_t)arc_rd32(X, ${ea(rs, w)});` : `arc_rd32(X, ${ea(rs, w)});`;
    case 36: return rt ? `${R(rt)} = (uint8_t)arc_rd8(X, ${ea(rs, w)});` : `arc_rd8(X, ${ea(rs, w)});`;
    case 37: return rt ? `${R(rt)} = (uint16_t)arc_rd16(X, ${ea(rs, w)});` : `arc_rd16(X, ${ea(rs, w)});`;
    case 39: return rt ? `${R(rt)} = (uint32_t)arc_rd32(X, ${ea(rs, w)});` : `arc_rd32(X, ${ea(rs, w)});`;
    case 34: case 38: return `arc_lwlr(X, ${op}, ${rt}, ${ea(rs, w)});`;
    case 40: return `arc_wr8(X, ${ea(rs, w)}, (uint8_t)${R(rt)});`;
    case 41: return `arc_wr16(X, ${ea(rs, w)}, (uint16_t)${R(rt)});`;
    case 43: return `arc_wr32(X, ${ea(rs, w)}, (uint32_t)${R(rt)});`;
    case 42: case 46: return `arc_swlr(X, ${op}, ${rt}, ${ea(rs, w)});`;
    case 44: case 45: return `arc_sdlr(X, ${op}, ${rt}, ${ea(rs, w)});`;
    case 47: return '';
    case 49: return `X->fi[${rt * 2}] = arc_rd32(X, ${ea(rs, w)});`;
    case 53: return `{ uint32_t a_ = ${ea(rs, w)}; X->fi[${rt * 2}] = arc_rd32(X, a_); X->fi[${rt * 2 + 1}] = arc_rd32(X, a_ + 4); }`;
    case 55: return `{ uint32_t a_ = ${ea(rs, w)}; uint32_t l_ = arc_rd32(X, a_), h_ = arc_rd32(X, a_ + 4); ` + (rt ? `${R(rt)} = (int64_t)((uint64_t)h_ << 32 | l_); }` : '(void)l_; (void)h_; }');
    case 57: return `arc_wr32(X, ${ea(rs, w)}, X->fi[${rt * 2}]);`;
    case 61: return `{ uint32_t a_ = ${ea(rs, w)}; arc_wr32(X, a_, X->fi[${rt * 2}]); arc_wr32(X, a_ + 4, X->fi[${rt * 2 + 1}]); }`;
    case 63: return `{ uint32_t a_ = ${ea(rs, w)}; arc_wr32(X, a_, (uint32_t)${R(rt)}); arc_wr32(X, a_ + 4, (uint32_t)(${R(rt)} >> 32)); }`;
  }
  return `return arc_fail(X, 3, ${hex(pc)});`;
}
function ending(w, pc) {
  if (isBranch(W(pc + 4))) return `X->cyc -= 2; X->exit = 2; X->check = 1; return ${hex(pc)};`;
  const op = w >>> 26, rs = (w >>> 21) & 31, rt = (w >>> 16) & 31, ds = stmt(W(pc + 4), pc + 4, 0);
  const nt = (pc + 8) | 0, br = (pc + 4 + (S16(w) << 2)) | 0;
  const cond = (c, likely) => likely ? `if (${c}) { ${ds} return ${hex(br)}; } X->cyc--; return ${hex(nt)};` : `c = ${c}; ${ds} return c ? ${hex(br)} : ${hex(nt)};`;
  const link = (r) => `${R(r)} = ${nt}LL;`;
  switch (op) {
    case 0:
      if ((w & 63) === 8) return `{ uint32_t t_ = (uint32_t)${R(rs)}; ${ds} return t_; }`;
      { const rd = (w >>> 11) & 31; return `{ uint32_t t_ = (uint32_t)${R(rs)}; ${rd ? link(rd) : ''} ${ds} return t_; }`; }
    case 1:
      switch (rt) {
        case 0: return cond(`${R(rs)} < 0`, false); case 1: return cond(`${R(rs)} >= 0`, false);
        case 2: return cond(`${R(rs)} < 0`, true); case 3: return cond(`${R(rs)} >= 0`, true);
        case 16: return `${link(31)} ` + cond(`${R(rs)} < 0`, false);
        case 17: return `${link(31)} ` + cond(`${R(rs)} >= 0`, false);
      }
      break;
    case 2: case 3: { const t = ((pc + 4) & 0xF0000000) | ((w & 0x3FFFFFF) << 2); return (op === 3 ? link(31) + ' ' : '') + `${ds} return ${hex(t)};`; }
    case 4: return cond(`${R(rs)} == ${R(rt)}`, false); case 5: return cond(`${R(rs)} != ${R(rt)}`, false);
    case 6: return cond(`${R(rs)} <= 0`, false); case 7: return cond(`${R(rs)} > 0`, false);
    case 20: return cond(`${R(rs)} == ${R(rt)}`, true); case 21: return cond(`${R(rs)} != ${R(rt)}`, true);
    case 22: return cond(`${R(rs)} <= 0`, true); case 23: return cond(`${R(rs)} > 0`, true);
    case 17: return cond(`((X->fcsr >> 23) & 1) == ${rt & 1}`, !!(rt & 2));
    case 16: return `return (uint32_t)X->cp0[14];`;
  }
  return `arc_fail(X, 3, ${hex(pc)}); return ${hex(nt)};`;
}
const leaders = [...isLead].sort((a, b) => (a >>> 0) - (b >>> 0));
const out = [`// GENERATED by arcgen.js from ${CFG.bin} and js/engine/gen/${G}.js (${leaders.length} blocks): personal builds only.`, '#include "arc.h"'];
let bad = 0;
for (const a0 of leaders) {
  let a = a0, body = [], n = 0, end = null;
  for (;;) {
    const w = W(a);
    if (isBranch(w)) { end = ending(w, a); n += 2; a = (a + 8) | 0; break; }
    const w2 = W((a + 4) | 0), op1 = w >>> 26, op2 = w2 >>> 26;
    if (!isLead.has((a + 4) | 0) && inCode((a + 4) | 0) && ((w ^ w2) & 0x03FF0000) === 0 && (((op1 === 26 && op2 === 27) || (op1 === 27 && op2 === 26)) || ((op1 === 44 && op2 === 45) || (op1 === 45 && op2 === 44)))) {
      const rs = (w >>> 21) & 31, rt = (w >>> 16) & 31, i1 = S16(w), i2 = S16(w2), lo = (op1 === 26 || op1 === 44) ? w2 : w;
      if ((op1 === 26 || op1 === 44 ? i1 - i2 : i2 - i1) === 7 && (rs !== rt || op1 >= 44)) {
        body.push(op1 < 44 ? `arc_uld(X, ${rt}, ${ea(rs, lo)});` : `arc_usd(X, ${rt}, ${ea(rs, lo)});`); n += 2; a = (a + 8) | 0;
        if (isLead.has(a) || !inCode(a) || n > 400) { end = `return ${hex(a)};`; break; }
        continue;
      }
    }
    body.push([w, a, n]); n++; a = (a + 4) | 0;
    if (isLead.has(a) || !inCode(a) || n > 400) { end = `return ${hex(a)};`; break; }
  }
  if (want.get(a0) !== n) bad++;
  body = body.map((x) => typeof x === 'string' ? x : stmt(x[0], x[1], n - (x[2] + 1)));
  out.push(`static uint32_t b${(a0 >>> 0).toString(16)}(Arc *X) { int c; (void)c; X->cyc += ${n}; ${body.filter(Boolean).join(' ')} ${end} }`);
}
if (bad) throw Error(bad + ' blocks have another length than in ' + G + '.js');
out.push(`const ArcBlock arc_${G}_blocks[] = {` + leaders.map((a) => `{${((a - BASE) >>> 2)}, b${(a >>> 0).toString(16)}}`).join(',') + '};');
out.push(`const int arc_${G}_count = ${leaders.length};`);
out.push(`const int arc_${G}_abi = ARC_ABI;`);
// The CPU opponent's AI (js/engine/gen/ai-kiN.js, the game's tools/build-native-arcade-ai.js): blocks copied line for line from
// kiN.js, plus a few stubs of its own. A block whose line is the same as kiN.js's is the same as the C block here: 1, C runs it.
// Its own stubs: 2, the script runs them. 0: not in the AI (reaching it stops the AI, as the script does).
{ const lines = new Map([...js.matchAll(/^T\[(\d+)\] = .*$/gm)].map((m) => [+m[1], m[0]]));
  const ai = aiJs ? [...aiJs.matchAll(/^T\[(\d+)\] = .*$/gm)].map((m) => [+m[1], lines.get(+m[1]) === m[0] ? 1 : 2]) : [];
  out.push(`const int arc_${G}_ai[] = {0` + ai.map(([i, k]) => `,${i * 4 + k}`).join('') + `};`, `const int arc_${G}_ai_count = ${ai.length};`);
  log(G, 'AI:', ai.filter((x) => x[1] === 1).length, 'blocks in C,', ai.filter((x) => x[1] === 2).length, 'its own (script)'); }
return { c: out.join('\n') + '\n', blocks: leaders.length };
}
arcgen.CFG = CFGS;
root.arcgen = arcgen;
if (typeof module === 'object' && module.exports) module.exports = { arcgen, CFG: CFGS };
if (typeof require === 'function' && typeof module === 'object' && require.main === module) {
  const fs = require('fs'), path = require('path'), [G, KU, OUT] = process.argv.slice(2);
  if (!CFGS[G] || !KU || !OUT) { console.error('node arcgen.js ki1|ki2 <ki-ultimate folder> <out.c>'); process.exit(1); }
  const gen = (f) => path.join(KU, 'js', 'engine', 'gen', f), ai = gen('ai-' + G + '.js');
  const r = arcgen(G, fs.readFileSync(path.join(KU, '..', 'ki-arcade', 'out', CFGS[G].bin)), fs.readFileSync(gen(G + '.js'), 'utf8'), fs.existsSync(ai) ? fs.readFileSync(ai, 'utf8') : null);
  fs.writeFileSync(OUT, r.c); console.log(G, r.blocks, 'blocks ->', OUT, r.c.length, 'bytes');
}
})(typeof globalThis !== 'undefined' ? globalThis : this);
