// stages.js: before the game's scripts. The stages the game draws in software (3D stages, bridges) with their loops in C
// (stage.h). boot.js lets each script hand its inner functions over; the ones returned here take their place, and the
// cameras, animations and sprite lists stay the game's own. ?stagecheck compares the pictures with the scripts' own.
(() => {
'use strict';
const F = Math.fround, i32 = (a) => Int32Array.from(a), NONE = new Uint8Array(0);
// a sprite's rows in one block: see stage.h
const pack = (rows) => { let n = rows.length * 4; for (const r of rows) { n += 2; for (const q of r) n += 4 + q.colours.length; } const b = new ArrayBuffer(n + 3 & ~3), u = new Uint8Array(b), at = new Uint32Array(b, 0, rows.length); let p = rows.length * 4;
  rows.forEach((r, i) => { at[i] = p; u[p++] = r.length; u[p++] = r.length >> 8; for (const q of r) { const k = q.colours.length; u[p++] = q.skip; u[p++] = q.flags | 0; u[p++] = k; u[p++] = k >> 8; u.set(q.colours, p); p += k; } }); return u; };
const opaque = (f) => f.pack_ ||= pack(f.segments), glow = (f) => f.glow_ ||= pack(f.additiveSegments);
const join = (lists, T = Uint16Array) => { const at = []; let n = 0; for (const l of lists) { at.push(n); n += l.length; } const out = new T(n); lists.forEach((l, i) => out.set(l, at[i])); return [out, at]; };

const sprite2 = (frame, palette, cx, cy, scale, flip, pixels, additive, view) => { if (!frame || scale <= 0) return; const W = view?.width || 320; nx.sprite(additive ? 1 : 0, frame.x, frame.y, frame.width, frame.height, additive ? frame.values : opaque(frame), additive ? frame.coverage : NONE, palette, cx * 4096, cy * 4096, scale >> 4, flip, pixels, W, 0, W); };
globalThis.stagesC_ = {
  // KI2's 3D stages
  ki2({ camera, drawObjectGroup, animationContext, advanceObject, memory }) {
    const made = (s) => { if (s.c_) return s.c_; const faces = new Int32Array(s.faces.length * 32), planes = new BigInt64Array(s.faces.length * 4), list = new Map(), levels = [], table = [], groups = new Set(s.groups.map((g) => g.attachment));
      const texture = (t) => { if (!t) return -1; if (!list.has(t)) { list.set(t, table.length); const l = t.levels.map((q) => { levels.push(q.pixels); return [levels.length - 1, q.width]; }); table.push(l); } return list.get(t); };
      s.faces.forEach((f, i) => { faces.set([f.kind === 1 ? 1 : f.kind === 2 ? 2 : 0, f.colour, f.flags, f.scale, f.offsetU, f.offsetV, f.edges.length, ...f.edges], i * 32); faces.set(f.directions, i * 32 + 17); faces.set([texture(f.texture), f.material, groups.has(i + 1) ? 1 : 0], i * 32 + 27); planes.set(f.plane, i * 4); });
      const [texels, at] = join(levels), tex = new Int32Array(Math.max(1, table.length) * 24); table.forEach((l, i) => { tex[i * 24] = l.length; l.forEach(([k, w], j) => { tex[i * 24 + 2 + j * 2] = at[k]; tex[i * 24 + 3 + j * 2] = w; }); });
      const bsp = new Int32Array(s.bsp.length * 4).fill(-1); s.bsp.forEach((n, i) => { if (n) bsp.set([n.face, ...n.children], i * 4); });
      return s.c_ = { verts: i32(s.vertices.flatMap((v) => [v.x, v.y, v.z])), edges: i32(s.edges.flatMap((e) => e.vertices)), faces, planes, texels, tex, bsp }; };
    const drawSky = (scene, c, input, pixels, view, previous) => { const r = memory(input), s = scene.sky, fast = r.u8(0x887f56f8) ? 2 : 1, W = view?.width || 320;
      if (s.mode >= 4) { const frame = ((previous?.frame ?? s.frame) + fast) % 80; nx.skyTiles(pixels, s.pixels, frame * 9600, W); return { frame }; }
      let offset = 0, height = s.height; const scroll = s.mode === 1 ? (previous?.scroll ?? r.i32(0x887feb1c)) - fast : 0, trunc = Math.trunc;
      if (s.mode === 0) offset = trunc(((-c.turn) & 4095) * 65536 / 0x44444); else if (s.mode === 1) offset = scroll >> 4;
      else { offset = trunc((-c.turn * 65536 + (s.mode === 3 ? c.centerX * 256 : 0)) / 0x33333); if (s.mode === 3) offset = Math.max(-160, Math.min(160, offset % 640)); offset += 160; height = s.mode === 3 ? (r.i32(0x887f568c) >= 0x1a5e0 ? 240 : 200) : 180; }
      offset = ((offset % s.width) + s.width) % s.width; nx.skyRows(pixels, s.pixels, s.mode, s.width, height, offset, scroll, W); return { scroll }; };
    // width: 320, or 428 in widescreen (the game's options.width); the wall columns then start at 0, as the script has them
    const renderScene = (scene, input, options = {}) => { const W = options.width ?? 320, view = { width: W, height: 240 }, C = made(scene), c = camera(scene, input, options.previousCamera), pixels = new Uint16Array(W * 240 + W), r = memory(input);
      if ((options.height ?? 240) !== 240 || W < 320 || W > 1024 || (W & 1)) throw new RangeError('stages.js: ' + W + ' x ' + options.height);
      if (options.previousSurface) pixels.set(options.previousSurface); const skyState = drawSky(scene, c, input, pixels, view, options.previousSky);
      let columns; if (options.previousColumns) columns = options.previousColumns.slice(); else { columns = new Int32Array((W + 2) * 3); if (W === 320) for (let i = 0; i < 322 * 3; i++) columns[i] = r.i32(0x887d5800 + i * 4); }
      const base = r.u32(0x887feb94), old = options.previousObjects && new Map(options.previousObjects.map((o) => [o.id, o]));
      const objects = new Map(scene.objects.map((o) => { const was = old?.get(o.id); if (was) return [o.id, { ...was, record: [...was.record], position: [...was.position] }]; const at = base + o.id * 36; return [o.id, { id: o.id, position: [0, 4, 8].map((k) => r.i32(at + k)), record: Array.from({ length: 36 }, (_, i) => r.u8(at + i)), counter: r.u8(at + 32), behaviour: r.i8(at + 28) }]; }));
      const context = animationContext(input, options.previousAnimation); context.sequences = scene.behaviourFrames; let met = false;
      if (r.u8(0x887f56f8)) for (const g of scene.groups) for (const id of g.objects) advanceObject(objects.get(id), context);
      const groups = (k) => { for (const g of scene.groups) if (g.attachment === k) drawObjectGroup(scene, g, c, input, pixels, objects, context, view); }; groups(-1);
      nx.stage2(C.verts, C.edges, C.faces, C.planes, C.bsp, C.tex, C.texels, columns, pixels, ...c.position, c.sin, c.cos, W);
      for (let k; (k = nx.stage2Run()) !== -1;) if (k === -2) { met = true; groups(-2); groups(-3); } else groups(k + 1);
      if (!met) { groups(-2); groups(-3); }
      return { pixels: pixels.subarray(0, W * 240), surface: pixels, skyState, wallColumns: columns, width: W, height: 240, camera: c, objects: [...objects.values()], animation: { seed: context.seed, switches: context.switches } }; };
    return { drawSprite: sprite2, drawSky, renderScene };
  },
  // KI1's 3D stages
  // width(): the KI1 module's output width W (320, or 428 in widescreen: the arcade's 320 centred EX = (W - 320) / 2 in)
  ki1({ camera, project: projectJS, drawBackgrounds, drawStageParticles, updateLayers: layersJS, width = () => 320 }) {
    const made = (s) => { if (s.c_) return s.c_; const faces = new Int32Array(s.faces.length * 24), nodes = [], np = [], kids = [], groups = [], gp = [], gfaces = [], kept = [];
      s.faces.forEach((f, i) => faces.set([f.kind === 0 ? 0 : f.kind === 1 ? 1 : 2, f.kind === 0 ? f.material & 65535 : f.material, f.skip ? 1 : 0, ...f.vertices, ...f.edges.map((e) => e ?? -1), ...(f.kind === 1 ? [...f.uv.flat(), f.light] : f.shades || [])], i * 24));
      const visit = (n) => { if (kept[n.id]) return n.id; kept[n.id] = n; let q; np[n.id] = [0, 0, 0];
        if (n.kind === 0) { np[n.id] = n.plane; q = [0, visit(n.children[0]), visit(n.children[1]), -1]; } else if (n.kind === 2) { const k = n.children.map(visit); q = [2, kids.length, k.length, -1]; kids.push(...k); }
        else if (n.leafKind === 0) { q = [10, groups.length, n.groups.length, n.depthVertex]; for (const id of n.groups) { const g = s.groups[id]; groups.push([gfaces.length, g.faces.length, g.twoSided ? 1 : 0]); gp.push(g.plane); gfaces.push(...g.faces); } } else q = [n.leafKind === 2 ? 12 : 11, 0, 0, n.depthVertex];
        nodes[n.id] = q; return n.id; };
      const roots = s.roots.map(visit); for (let i = 0; i < nodes.length; i++) { nodes[i] ||= [11, 0, 0, -1]; np[i] ||= [0, 0, 0]; }
      const [texels, at] = join(s.textures.flat()), texat = new Int32Array(32).fill(-1); let k = 0; s.textures.forEach((t, i) => t.forEach((_, j) => texat[i * 4 + j] = at[k++]));
      const ramps = new Uint16Array(s.ramps.length * 4160); s.ramps.forEach((r, i) => { for (let j = -2048; j < 2112; j++) ramps[i * 4160 + j + 2048] = r[j]; });
      const order = []; nodes.forEach((q) => { if (q[0] === 2) for (let i = 0; i < q[2]; i++) order[q[1] + i] = i; });
      return s.c_ = { kept, points: Float32Array.from(s.vertices.flat()), faces, nodes: i32(nodes.flat()), np: Float32Array.from(np.flat()), kids: i32(kids), groups: i32(groups.flat()), gp: Float32Array.from(gp.flat()), gfaces: i32(gfaces), roots: i32(roots), bounds: Float32Array.from(s.bounds), refs: i32(s.edges.map((e) => e.references)), texels, texat, ramps, order: i32(order) }; };
    const cam = (c, s) => Float32Array.of(...c.position, c.yawCos, c.yawSin, c.pitchCos, c.pitchSin, c.focal, c.zoom, c.centerX, c.centerY, s.projection.near, s.projection.limit);
    // the stage's own points as x, y, raw depth in one array; the few others (fighters, birds) as the game has them
    const project = (scene, c, points, previous) => { if (points !== scene.vertices || !scene.faces) return projectJS(scene, c, points, previous); const out = previous instanceof Int32Array ? previous.slice() : i32(previous.flatMap((p) => [p.x, p.y, p.rawDepth])); nx.project1(cam(c, scene), made(scene).points, out); return out; };
    const drawSky = (scene, pixels, { yaw, pitch, tangent = 0, shake = 0 }, atlas, skyFrame = scene.initialSkyFrame) => { const W = width(), EX = (W - 320) >> 1;
      if (scene.skyFrames) { const f = scene.skyFrames[skyFrame]; if (W === 320) { pixels.set(f, 38400); for (let y = 0; y < 120; y++) pixels.set(f.subarray((119 - y) * 320, (120 - y) * 320), y * 320); return; }
        for (let y = 0; y < 240; y++) { const src = y < 120 ? (119 - y) * 320 : (y - 120) * 320, row = y * W; pixels.set(f.subarray(src, src + 320), row + EX); pixels.fill(f[src], row, row + EX); pixels.fill(f[src + 319], row + EX + 320, row + W); } return; }   // a sky video keeps its centre, each row's edge colour out to the sides
      const offset = (shake >> 1) - Math.trunc(pitch / 286); let first = true;
      for (const l of scene.sky) { const y = offset + l.y; if (l.kind) { pixels.fill(l.colour, Math.max(0, y) * W); continue; } if (first) { first = false; if (y > 0) pixels.fill(0, 0, Math.min(y, 239) * W); }
        let x = Math.trunc((yaw + (l.divisor <= 400 ? tangent : 0)) / l.divisor); x = ((x % l.width) + l.width) % l.width; nx.skyLayer(pixels, atlas || l.pixels, atlas ? l.offset : 0, y, l.height, l.width, x, W); } };
    const updateLayers = (scene, pixels, atlas, previous = scene.layers) => previous.some((b) => b[0] === 0 || b[0] === 1) ? previous.map((old, i) => { const b = [...old], start = b[2] * 964 + b[1];
      if (b[0] === 0) nx.skyPatch(atlas, start, pixels, width()); else if (b[0] === 1) { b[7]++; if (b[7] >= b[6]) { b[7] = 0; b[8]++; if (b[8] >= b[5]) b[8] = 0; } if (b[7] === 0) { const im = scene.layers[i].frames[b[8]]; for (let y = 0; y < b[4]; y++) atlas.set(im.subarray(y * b[3], (y + 1) * b[3]), start + y * 964); } } return b; }) : layersJS(scene, pixels, atlas, previous);
    const own = new WeakSet();   // sky atlases that belong to a running stage: changed in place instead of copied each time
    const renderScene = (scene, rig, vertices, options = {}) => { const W = width(), EX = (W - 320) >> 1, view = { width: W, height: 240 };
      if (EX) { const k = EX * 65536, shift = (p) => p && { ...p, x: (p.x + k) | 0 }; vertices = vertices.slice(); for (let i = 0; i < vertices.length; i += 3) vertices[i] = (vertices[i] + k) | 0; if (options.particleProjection) options = { ...options, particleProjection: options.particleProjection.map(shift) }; }   // as the script: the arcade's view EX in
      const C = made(scene), c = camera(scene, rig), pixels = new Uint16Array(W * 240); if (EX) c.centerX = F(c.centerX + EX * 65536); if (options.previousPixels) pixels.set(options.previousPixels);
      let atlas = options.skyAtlas; if (!atlas || !own.has(atlas)) { atlas = new Uint16Array(atlas || scene.skyAtlas); own.add(atlas); }
      const skyFrame = scene.skyFrames ? ((options.skyFrame ?? scene.initialSkyFrame) + 1) % 50 : 0, sky = options.sky || { yaw: rig[4], pitch: rig[5], tangent: 0, shake: 0 }; drawSky(scene, pixels, sky, atlas, skyFrame);
      const back = drawBackgrounds(scene, pixels, sky, options.backgrounds, options.lightningLatch); let flash = options.flash ?? scene.effects.flash; if (back.trigger) flash = 10;
      if (flash === 10 && !scene.effects.inhibit) { pixels.fill(65535); return { pixels, skyFrame, backgrounds: back.records, lightningLatch: back.latch, skyAtlas: atlas, layers: options.layers || scene.layers, flash: 9, width: W, height: 240, camera: c, vertices }; }
      const order = options.nodeOrder || C.order.slice(); let birds = false; nx.stage1(C, c.position[0], c.position[1], c.position[2], vertices, order, pixels, options.actorDepth ?? 0, (options.phase ?? scene.effects.phase) >> 1, W);
      for (let k; (k = nx.stage1Run()) !== -1;) { const n = C.kept[k], v = n.depthVertex * 3; if (!scene.sprites.onStage) continue;
        if (n.leafKind === 1) { const rec = n.record, raw = vertices[v + 2]; if (raw) sprite2(scene.sprites.chunks.get(rec[2])?.[rec[5]], scene.sprites.palettes.get(rec[4]), (vertices[v] >> 8) / 256, (vertices[v + 1] >> 8) / 256, Number((BigInt(rec[3]) * BigInt(raw)) >> 25n) * 16, false, pixels, false, view); }
        else if (n.leafKind === 2 && !birds) { drawStageParticles(scene, pixels, options.particles || [], options.particleProjection || []); birds = true; } }
      const layers = updateLayers(scene, pixels, atlas, options.layers); if (flash && !scene.effects.inhibit) { nx.tint(pixels, scene.effects.colours[flash]); flash--; }
      return { pixels, skyFrame, backgrounds: back.records, lightningLatch: back.latch, skyAtlas: atlas, layers, flash, width: W, height: 240, camera: c, vertices, nodeOrder: order }; };
    const drawAdditiveBackground = (f, palette, cx, cy, pixels, scale = 65536) => { const W = width(); if (f && scale > 0) nx.sprite(2, f.x, f.y, f.width, f.height, glow(f), NONE, palette, cx * 4096, cy * 4096, scale >> 4, false, pixels, W, 0, W); };
    const drawParticleShadow = (f, cx, cy, scale, pixels) => { const W = width(); if (f && scale > 0) nx.sprite(3, f.x, f.y, f.width, f.height, opaque(f), NONE, NONE, cx * 4096, cy * 4096, scale >> 4, false, pixels, W, f.shadowHeight, W); };
    return { project, drawSky, updateLayers, renderScene, drawAdditiveBackground, drawParticleShadow };
  },
  // the ropes' nodes as rows of one block, moved on in place
  springs(nodes, passes, dt, damping, flat) { let m = nodes.block_; if (!m) { m = Float32Array.from(nodes.flat()); nodes = nodes.map((_, i) => m.subarray(i * 12, i * 12 + 12)); nodes.block_ = m; } nx.springs(m, passes, dt, damping, flat); return nodes; },
  bridge2: () => ({
    blit: (f, palette, x, y, scale, pixels, ramp) => { if (f && scale > 0) nx.sprite(ramp ? 1 : 0, f.x, f.y, f.width, f.height, ramp ? f.values : opaque(f), ramp ? f.coverage : NONE, palette, x * 16, y * 16, scale, false, pixels, 312, 0); },
    panorama: (scene, k, counter) => { const out = new Uint16Array(76800); nx.panorama(scene.bg, scene.segments_ ||= Uint8Array.from(scene.segments), k, counter, out); return out; },
    overlayParts: (a, b) => { const colour = new Uint16Array(76800), alpha = new Uint8Array(76800); nx.overlay(a, b, colour, alpha); return { colour, alpha }; } }),
};
})();
