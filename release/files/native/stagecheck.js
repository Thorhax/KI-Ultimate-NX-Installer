// stagecheck.js (?stagecheck[=ki2:5,...][&frames=N][&only=ours|game]): every stage the game draws in software, played by two
// made-up fighters through the game's own KINativeStage3D, once with its scripts as released and once as patched here:
// times both and compares the pictures and the camera.
(async () => {
  const q = new URLSearchParams(nx.query), want = (q.get('stagecheck') || '').split(',').filter(Boolean), N = +(q.get('frames') || 240), only = q.get('only'), orig = globalThis.orig_ = {};
  const files = ['native-stage3d-port', 'native-stage3d-port-ki1', 'native-stage3d-port-ki1-bridge', 'native-stage3d-port-ki2-bridge', 'native-stage3d'];
  orig.KINativeStage = globalThis.KINativeStage;   // widescreen() and the rest: the game's copies see the same settings
  for (const f of files) nx.run(`js/render/${f}.js`, nx.text(nx.read(`js/render/${f}.js`)).split('globalThis.KI').join('globalThis.orig_.KI'));
  const actor = (f) => ({ read: (o) => f[o] | 0 });
  for (const d of KINativeStageCatalog.filter((d) => d.stage3d && (!want.length || want.includes(d.id)))) {
    const stages = { game: orig.KINativeStage3D, ours: KINativeStage3D }, out = {}; let bad = 0, first = -1;
    for (const k in stages) { if (only && only !== k) continue; const s = new stages[k](null, d), t = nx.now(); await s.load(); out[k] = { s, load: nx.now() - t, ms: 0, max: 0 }; }
    let seed = 7; const rnd = () => (seed = Math.imul(seed, 1103515245) + 12345 >>> 1) / 2147483648;
    const p = [{ x: -60, z: 0, y: 0, vx: 1 }, { x: 60, z: 0, y: 0, vx: -1 }];
    for (let n = 0; n < N; n++) {
      const turn = Math.sin(n / 90) * 1.2, mid = Math.sin(n / 70) * 220, gap = 60 + 90 * (1 + Math.sin(n / 37));
      const a = p.map((f, i) => { const side = i ? 1 : -1, air = Math.max(0, Math.sin(n / 19 + i * 2)) * 90; return actor({ 4: (mid + side * gap * Math.cos(turn)) * 256, 8: side * gap * Math.sin(turn) * (d.port ? 0 : 256), 0xc: air * 256, 0x98: air * 256, 0x10: Math.cos(n / 19 + i * 2) * 1000, 0x70: 0x1000 }); });
      const opt = { yawOffset: 0 }; if (n > N * .8) opt.ringOut = { faller: 0 };
      for (const k in out) { const o = out[k], t = nx.now(); if (n) o.s.advance(a, n, opt); else o.s.reset(a, 0); const ms = nx.now() - t; if (n) { o.ms += ms; if (ms > o.max) o.max = ms; } }
      if (out.game && out.ours) { const g = out.game.s, u = out.ours.s; if (nx.differ(g.image.data, u.image.data) >= 0 || (g.front && nx.differ(g.front.data, u.front.data) >= 0) || JSON.stringify([g.fighters, g.fit, g.turnDirection]) !== JSON.stringify([u.fighters, u.fit, u.turnDirection])) { bad++; if (first < 0) { first = n; const D = g.image.data, E = u.image.data; let c = 0, at = -1; for (let i = 0; i < D.length; i += 4) if (D[i] !== E[i] || D[i + 1] !== E[i + 1] || D[i + 2] !== E[i + 2]) { c++; if (at < 0) at = i / 4; } const Wd = g.image.width || 320; nx.print(`  first difference: picture ${n}, ${c} pixels, at ${at % Wd},${at / Wd | 0} (${Wd} wide)`); if (q.has('dump')) { nx.write(`native/bake/${d.id.replace(':', '_')}_game.rgba`, D); nx.write(`native/bake/${d.id.replace(':', '_')}_ours.rgba`, E); } } } }
      if (q.has('save') && n % 60 === 30) nx.write(`native/bake/${d.id.replace(':', '_')}_${n}.rgba`, (out.ours || out.game).s.image.data);
      if (n % 30 === 29) await new Promise((r) => setTimeout(r, 0));
    }
    nx.print(`STAGE ${d.id} ${d.name}: ` + Object.keys(out).map((k) => `${k} load ${out[k].load.toFixed(0)} ms, picture ${(out[k].ms / (N - 1)).toFixed(2)} ms (max ${out[k].max.toFixed(1)})`).join('; ') + (out.game && out.ours ? `; ${bad} of ${N} pictures differ` : '')); globalThis.stageParts_?.();
  }
  nx.quit();
})().catch((e) => { nx.print('STAGECHECK ' + e + '\n' + e.stack); nx.quit(); });
