// ?shakegen (PC): every edited finisher reaction's source shake for every pairing (animation-edits.js warmShakes), written
// to native/shakes.json for the port to come with (boot.js nxShakes_), so that no fight's load has to find them
(async () => {
  const defs = [];
  for (const g of [1, 2]) { const b = new Uint8Array(await (await fetch('arcade/' + (g === 1 ? 'kinst_l15d.bin' : 'kinst2_l14.bin'))).arrayBuffer()); const img = new KINative.Image(g, g === 1 ? KIEyedolFinishers.build(b) : KIGargosFinishers.build(b)); for (let t = 1; t <= 11; t++) defs.push(img.fighter(t)); }
  localStorage.removeItem('nx.shakes'); const m = globalThis.nxShakeMap_, t0 = nx.now(), before = m.size; m.save_ = null;
  for (const a of defs) for (const v of defs) KIAnimationEdits.warmShakes(a, v);
  const kinds = Object.fromEntries([...m].sort()); nx.write('native/shakes.json', JSON.stringify({ build: m.build_, kinds }));
  nx.print(`shakegen: ${m.size} source reactions (${before} known before) in ${((nx.now() - t0) / 1000).toFixed(1)} s, ${Object.values(kinds).filter(Boolean).length} shake; build ${m.build_}`); nx.quit();
})().catch(e => { nx.print('shakegen: ' + e + ' ' + e.stack); nx.quit(); });
