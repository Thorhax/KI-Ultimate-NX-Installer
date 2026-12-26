// ?dscheck: Direct Stream decoders, C (host.c artFrame) against the script ones, over every fighter and costume of
// both games and the streamed banks of a few fighters; prints the differences and the time each way
(async () => {
  const DS = globalThis.KIDirectStream, G = DS.GAME, out = (s) => nx.print('dscheck: ' + s);
  const get = async (u, lba, n) => { const r = await fetch(u, lba === undefined ? {} : { headers: { Range: 'bytes=' + lba * 512 + '-' + ((lba + n) * 512 - 1) } }); return new Uint8Array(await r.arrayBuffer()); };
  let diff = 0, frames = 0, tc = 0, tj = 0;
  const same = (a, b, what) => { if (a.frames.size !== b.frames.size) { diff++; out(what + ': ' + a.frames.size + ' frames against ' + b.frames.size); return; }
    for (const [k, f] of a.frames) { const g = b.frames.get(k); frames++; if (!g || f.x !== g.x || f.y !== g.y || f.w !== g.w || f.h !== g.h || f.blend !== g.blend || f.rgba.length !== g.rgba.length || f.rgba.some((v, i) => v !== g.rgba[i])) { if (diff++ < 20) out(what + ' ' + k + ' differs'); } } };
  const both = (what, fn) => { globalThis.dsJs_ = false; let t = nx.now(); const a = fn(); tc += nx.now() - t; globalThis.dsJs_ = true; t = nx.now(); const b = fn(); tj += nx.now() - t; globalThis.dsJs_ = false; same(a, b, what); };
  for (const game of [1, 2]) {
    const prog = new Uint8Array(await (await fetch(G[game].program)).arrayBuffer()), bank = await get(G[game].disk, ...G[game].palettes), R = DS.ramps(game, prog);
    for (let type = 1; type <= 11; type++) { const b = DS.fighterBlock(game, prog, type), blk = await get(G[game].disk, b.lba, b.sectors);
      for (let costume = 0; costume < 6; costume++) both('ki' + game + ' fighter ' + type + ' c' + costume, () => DS.decodeFighter(game, prog, bank, blk, type, costume, R)); }
    for (const pal of game === 1 ? [68, 69, 71, 72] : [7, 67, 68, 69, 72, 76]) both('ki' + game + ' effects ' + pal, () => DS.decodeEffects(game, prog, bank, pal, R));
    for (const type of [1, 5, 11]) for (const effect of [...Array(G[game].streams).keys(), ...(game === 1 ? ['19g'] : [])]) { const s = DS.streamBank(game, prog, effect, type); if (!s.sectors) continue; const data = await get(G[game].disk, s.lba, s.sectors);
      both('ki' + game + ' stream ' + type + '/' + effect, () => DS.decodeStream(game, prog, bank, data, type, effect, 0, R)); }
    out('ki' + game + ' done, ' + frames + ' frames so far, ' + diff + ' differences');
  }
  out(`done, ${frames} frames, ${diff} differences, C ${tc.toFixed(0)} ms, script ${tj.toFixed(0)} ms`); nx.quit();
})().catch(e => { nx.print('dscheck: ' + e + ' ' + e.stack); nx.quit(); });
