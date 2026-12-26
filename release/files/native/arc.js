// arc.js: the arcade boards (KI1 / KI2 Classic, the arcade ladders, movies, records) run their program in C (arc.c, blocks from
// arcgen.js) in place of the game's translated JavaScript, which QuickJS runs some 500 times slower than a browser.
// Every block the game's scripts replace (KIMachine.T[i] = ...) is noted and still run here, as are the places the
// script's own interpreter handles. Without the C blocks for this program (another version of the files), nothing changes.
// ?noarc: the game's own way.
(() => {
  if (!nx.arc || /noarc/.test(nx.query)) return;
  const RET = KIMachine.RET, MP = KIMachine.prototype, BP = KIBoard.prototype, same = {};
  const matches = (game, T) => { if (same[game] !== undefined) return same[game]; const ok = nx.arcBlocks(game, false, T) !== null;   // compared in C
    if (!ok) nx.print('WARN arc: the C blocks are not for this ki' + game + '.js; the script runs it'); return same[game] = ok; };
  // called by KIMachine's constructor (patched in boot.js) with its fresh blocks
  // the CPU opponent's AI (js/engine/native-arcade-ai.js: its own machine, js/engine/gen/ai-kiN.js) is blocks of the same program:
  // those the same as the program's run in C, its own stubs (and the random number block it puts in) in the script, and a block it
  // does not have stops in the script's interp() as before ("escaped extracted kernel"). ?noaiarc: all in the script
  const aiSame = {}, aiMap = (game, T) => { if (aiSame[game] !== undefined) return aiSame[game]; const b = new Uint8Array(nx.arcBlocks(game, true)); let ok = b.length === T.length;
    for (let i = 0; ok && i < T.length; i++) if (!!T[i] !== !!b[i]) ok = false; if (!ok) nx.print('WARN arc: the C blocks are not for this ai-ki' + game + '.js; the script runs the AI'); return aiSame[game] = ok ? b : null; };
  globalThis.arcWrap_ = (m, gen) => {
    const ai = gen === globalThis.KIArcadeAI1 ? 1 : gen === globalThis.KIArcadeAI2 ? 2 : 0, game = ai || (gen === globalThis.KIGen_ki1 ? 1 : gen === globalThis.KIGen_ki2 ? 2 : 0), T = m.T;
    if (!game || (ai ? /noaiarc/.test(nx.query) || !aiMap(game, T) : !matches(game, T))) return T;
    // first: a block's own function, kept when something first replaces it (T.slice() of all of them: ~10 ms a machine on the Switch)
    const first = new Map(), hooks = new Uint8Array(T.length), base = new Uint8Array(T.length);
    if (ai) { const b = aiMap(game, T); for (let i = 0; i < b.length; i++) base[i] = hooks[i] = b[i] === 1 ? 0 : 1; m.arcAi_ = ai; }
    m.arcGame_ = game; m.arc_ = [m.ram, m.ram2, m.rl, m.rh, new Uint8Array(m.fi.buffer), m.cp0, hooks, new Float64Array(12), null, null];
    return new Proxy(T, { set(t, k, v) { const i = +k; if (i >= 0 && i < hooks.length) { if (!first.has(i)) first.set(i, t[k]); hooks[i] = v === first.get(i) ? base[i] : 1; } t[k] = v; return true; } });
  };
  const load = (m, s) => { m.cyc = s[0]; m.hiL = s[1]; m.hiH = s[2]; m.loL = s[3]; m.loH = s[4]; m.fcsr = s[5]; };
  const keep = (m, s) => { s[0] = m.cyc; s[1] = m.hiL; s[2] = m.hiH; s[3] = m.loL; s[4] = m.loH; s[5] = m.fcsr; };
  // the C blocks call back for what the script does: cp0 reads, I/O, rare FPU instructions
  MP.arcCb_ = function (kind, a, b, c) {
    const s = this.arc_[7]; load(this, s); let r = 0;
    try { r = kind === 0 ? this.cp0r(a, b, c | 0) : kind === 1 ? this.io(a) : kind === 2 ? this.io(a, b) : (this.cop1(a | 0, b | 0), 0); }
    catch (e) { this.arcErr_ = e; keep(this, s); throw e; }
    keep(this, s); return r;
  };
  // a board's own cp0 / I/O handlers can be done in C (Count, and the drive's data within a sector): its drive's position
  // lives in arrays C reads
  const bind = (b) => {
    if (b.arcBound_) return; b.arcBound_ = true; const m = b.m, ide = b.ide, S = new Int32Array(4), B = new Uint8Array(512);
    m.arcBoard_ = b; b.arcCp0_ = m.cp0r; b.arcIo_ = m.io;
    for (const [k, i] of [['bp', 0], ['mode', 1], ['pending', 2]]) { const v = ide[k]; Object.defineProperty(ide, k, { get: () => S[i], set: (x) => { S[i] = x; }, configurable: true }); ide[k] = v; }
    B.set(ide.buf); Object.defineProperty(ide, 'buf', { get: () => B, set: (x) => { B.set(x); }, configurable: true });
    m.arc_[8] = S; m.arc_[9] = B;
  };
  const go = (m, board, pc, stop, n, ms) => {
    const s = m.arc_[7], b = m.arcBoard_; keep(m, s); s[6] = n; s[10] = ms;
    s[8] = b && m.cp0r === b.arcCp0_ ? 1 : m.cp0r === MP.cp0r && !m.countHook ? 2 : 0; s[9] = b && m.io === b.arcIo_ ? 1 : 0;
    pc = nx.arc(m, board, m.arcGame_, m.arc_, pc, stop); load(m, s); return pc;
  };
  const step = (m, pc) => { const i = (pc - m.base) >>> 0, f = i < m.codeEnd ? m.T[i >>> 2] : undefined; return f ? f() : m.interp(pc); };
  const fail = (m, why, pc, limit) => { if (why === 5) throw m.arcErr_; if (why === 7) m.syscall(pc); if (why === 8) m.brk(pc); if (why === 9) m.bad(pc); if (why !== 3 && why !== 4) throw new Error('arc: unknown stop ' + why + ' at ' + (pc >>> 0).toString(16)); limit(why); };
  const hex = (x) => (x >>> 0).toString(16);

  const runFrame0 = BP.runFrame;
  BP.runFrame = function (maxBlocks) {
    const m = this.m; if (!m.arc_) return runFrame0.call(this, maxBlocks);
    bind(this); this.frameDone = false; m.stop = false; this.sound.length = 0;
    const lim = maxBlocks || this.maxBlocks || 20000000, maxMs = this.maxMs || 5000;
    let pc = this.pc | 0, n = lim; const t0 = Date.now();
    if (this.npc !== undefined) { if ((this.npc | 0) !== ((pc + 4) | 0)) pc = m.interp(pc, this.npc); this.npc = undefined; }
    const limit = (why) => { throw new Error(why === 3 ? 'frame did not finish (at ' + hex(pc) + ')' : 'frame took over ' + maxMs / 1000 + ' s (at ' + hex(pc) + ', blocks ' + (lim - n) + ')'); };
    while (!this.frameDone && !m.stop) {
      pc = go(m, this, pc, null, n, Math.max(1, maxMs - (Date.now() - t0))); const s = m.arc_[7], why = s[7]; n = s[6];
      if (why === 0) continue;
      if (why === 1) { pc = step(m, pc); if (--n === 0) limit(3); continue; }
      if (why === 2) { pc = m.interp(pc, s[11]); continue; }
      fail(m, why, pc, limit);
    }
    this.pc = pc;
    return m.stop && this.waiting >= 0 ? 'disk' : 'frame';
  };
  const call0 = MP.call;
  MP.call = function (entry, maxBlocks) {
    if (!this.arc_) return call0.call(this, entry, maxBlocks);
    this.rl[31] = RET; this.rh[31] = RET >> 31;
    let pc = entry | 0, n = maxBlocks || 5000000;
    const limit = () => { throw new Error('routine ' + hex(entry) + ' did not return (at ' + hex(pc) + ')'); };
    while (pc !== RET) {
      pc = go(this, null, pc, RET, n, 0); const s = this.arc_[7], why = s[7]; n = s[6];
      if (why === 0) break;
      if (why === 1) { pc = step(this, pc); if (--n === 0) limit(); continue; }
      if (why === 2) { pc = this.interp(pc, s[11]); continue; }
      fail(this, why, pc, limit);
    }
  };
  const until0 = MP.runUntil;
  MP.runUntil = function (pc, stop, maxBlocks) {
    if (!this.arc_) return until0.call(this, pc, stop, maxBlocks);
    const lim = maxBlocks || 5000000; let n = lim; pc |= 0; stop |= 0;
    const limit = () => { throw new Error('no stop at ' + hex(stop) + ' (at ' + hex(pc) + ')'); };
    while (pc !== stop) {
      pc = go(this, null, pc, stop, n, 0); const s = this.arc_[7], why = s[7]; n = s[6];
      if (why === 0) break;
      if (why === 1) { pc = step(this, pc); if (--n === 0) limit(); continue; }
      if (why === 2) { pc = this.interp(pc, s[11]); continue; }
      fail(this, why, pc, limit);
    }
    return lim - n;
  };
})();
