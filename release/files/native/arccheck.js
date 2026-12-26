// arccheck.js (?arccheck=1|2[&frames=N]): the arcade board from its attract snapshot, coins, Start and a pick, run twice
// side by side: by the C blocks (arc.js) and by the game's own JavaScript. Compares memory, registers and the cycle count
// after every frame, and times both.
(async () => {
  const q = new URLSearchParams(nx.query), game = +q.get('arccheck'), N = +(q.get('frames') || 1500);
  await new Promise((ok) => setTimeout(ok, 500));
  const L = await KIBoot.prepare(game), mk = () => { const b = new KIBoard(game, L.gen, L.image), raw = L.snap, dv = new DataView(raw.buffer, raw.byteOffset), n = dv.getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n)));
    b.m.ram.set(raw.subarray(4 + n, 4 + n + 0x80000)); b.m.ram2.set(raw.subarray(4 + n + 0x80000, 4 + n + 0x80000 + 0x800000));
    b.pc = meta.pc; b.npc = meta.npc; b.m.rl.set(meta.rl); b.m.rh.set(meta.rh); [b.m.hiL, b.m.hiH, b.m.loL, b.m.loH] = meta.hi;
    b.m.cp0.set(meta.cp0); b.m.fi.set(meta.fi); b.m.fcsr = meta.fcsr; b.m.cyc = meta.cycles; b.frame = Math.floor(meta.cycles / KIBoard.FRAME); b.ctrl.set(meta.ctrl);
    const i = meta.ide, ide = b.ide; ide.r.set(i.r); ide.status = i.status; ide.irq = i.irq; ide.bp = i.bp; ide.left = i.left; ide.mode = i.mode; ide.lba = i.lba; ide.H = i.H; ide.S = i.S; ide.buf = Uint8Array.from(i.buf);
    b.provider = L.disk; b.maxBlocks = 2e9; b.maxMs = 300000; if (!q.has('attract')) b.m.wr32(game === 2 ? 0x887FF124 : 0x8808F3E8, 4); return b; };
  const C = mk(), J = mk(); if (!C.m.arc_) { nx.print('arccheck: no C blocks'); return; } delete J.m.arc_;
  const inp = game === 2 ? (f) => (f >= 20 && f < 26) || (f >= 60 && f < 66) ? 0xFFFF & ~0x800 : (f >= 150 && f < 156) ? 0xFFFF & ~0x400 : (f >= 400 && f % 90 < 4) ? 0xFFFF & ~1 : 0xFFFF
    : (f) => (f >= 10 && f < 16) ? 0xFFFF & ~0x400 : (f >= 400 && f % 40 < 4) ? 0xFFFF & ~1 : 0xFFFF;
  const sel = game === 2 ? [0x887FF438, 0x887FF43C] : [0x8808F5F0, 0x8808F5F4]; let tc = 0, tj = 0, bad = 0; const conly = q.get('only') === 'c', attract = q.has('attract');
  const run = async (b) => { const t = nx.now(); let r; while ((r = b.runFrame()) === 'disk') { await b.provider.load(b.waiting); b.resume(); } return nx.now() - t; };
  const same = (a, b) => { const x = a.m, y = b.m; if (x.cyc !== y.cyc || a.pc !== b.pc) return 'cycles/pc ' + x.cyc + ' ' + y.cyc + ' ' + (a.pc >>> 0).toString(16) + ' ' + (b.pc >>> 0).toString(16);
    for (let i = 0; i < 32; i++) if (x.rl[i] !== y.rl[i] || x.rh[i] !== y.rh[i]) return 'r' + i; if (x.hiL !== y.hiL || x.hiH !== y.hiH || x.loL !== y.loL || x.loH !== y.loH || x.fcsr !== y.fcsr) return 'hi/lo/fcsr';
    for (let i = 0; i < 64; i++) if (x.fi[i] !== y.fi[i]) return 'f' + i; if (a.sound.join() !== b.sound.join()) return 'sound';
    const p = nx.differ(x.ram2, y.ram2); if (p >= 0) return 'ram2 at ' + (0x88000000 + p).toString(16); const q2 = nx.differ(x.ram, y.ram); if (q2 >= 0) return 'ram at ' + q2.toString(16); return null; };
  for (let f = 0; f < N; f++) {
    for (const b of [C, J]) { b.m.in[0] = attract ? 0xFFFF : inp(f); if (f >= 420 && !attract) { b.m.wr8(sel[0], 0); b.m.wr8(sel[1], 6); } }
    tc += await run(C); if (!conly) tj += await run(J);
    const d = conly ? null : same(C, J); if (d) { nx.print(`arccheck ki${game}: frame ${f} differs: ${d}`); if (++bad > 3) break; }
    if (f % 100 === 99) nx.print(`arccheck ki${game}: ${f + 1} frames, C ${(tc / (f + 1)).toFixed(2)} ms, script ${(tj / (f + 1)).toFixed(2)} ms a frame, differences ${bad}`);
  }
  nx.print(`arccheck ki${game}: done, ${bad} differences`); nx.quit();
})().catch((e) => { nx.print('arccheck ERROR ' + e + ' ' + e.stack); nx.quit(); });
