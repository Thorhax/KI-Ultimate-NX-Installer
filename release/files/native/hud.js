// hud.js: the fight's HUD. The game keeps it as page elements (native-test.js updateHUD), which nothing lays out here; this
// draws the same values with the game's renderer, at the places style.css gives them in the 1920x1080 view.
(() => {
'use strict';
const P = KINativeTest.prototype, K = nx.height / 1080, texts = new Map(), pics = new Map(), canvases = new WeakMap();
let gl, clock = 0;
// the pips as the game built their HTML (boot.js hands over {count, max, spinal, skullURL}): <b class="on skull"><img src></b>
const pipsOf = (o) => { const img = o.skullURL ? { src: o.skullURL, getAttribute: () => o.skullURL } : null; return Array.from({ length: o.max }, (_, n) => ({ className: (n < o.count ? 'on' : '') + (o.spinal ? ' skull' : ''), querySelector: () => img })); };
const num = (s, d = 0) => { const n = parseFloat(s); return Number.isFinite(n) ? n : d; };
const seen = new Map(); const rgb = (s) => { let c = seen.get(s); if (!c) { if (seen.size > 500) seen.clear(); seen.set(s, c = parse(s)); } return c; };
const parse = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (m) { const a = m[1].split(',').map(Number); return [a[0] / 255, a[1] / 255, a[2] / 255, a[3] ?? 1]; } if (s && s[0] === '#') { const h = s.length < 6 ? [...s.slice(1)].map((x) => x + x).join('') : s.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).concat(1); } return [1, 1, 1, 1]; };
// solid parts and gradients come from one small texture, so a bar's frame, fill and gradient stay one batch (a texture
// change ends a batch). Its samples are filtered, so each part is surrounded by copies of its own texels and reads as the
// old 64 x 1 / 1 x 64 ramps and 1 x 1 white did: the ramp across in rows 0-2 (x 0-63, x 64 = x 63), the ramp down in columns
// 66-68 (y 0-63, y 64 = y 63), white at 70-72 x 0-2 (its middle texel drawn)
const RW = 80, RH = 66; let sheet = null; const sheetTex = () => { if (!sheet) { const c = new ImageData(RW, RH), d = c.data, at = (x, y, a) => { const i = (y * RW + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a; }, ramp = (i) => Math.round((Math.min(i, 63) + .5) / 64 * 255);
  for (let i = 0; i <= 64; i++) for (let k = 0; k < 3; k++) { at(i, k, ramp(i)); at(66 + k, i, ramp(i)); } for (let x = 70; x < 73; x++) for (let y = 0; y < 3; y++) at(x, y, 255); sheet = gl.texture(c); } return sheet; };
const WU0 = 71 / RW, WU1 = 72 / RW, WV0 = 1 / RH, WV1 = 2 / RH;
const solid = (x, y, w, h, t, st, sb) => gl.quad_(sheetTex(), x, y, w, h, WU0, WV0, WU1, WV1, t, st, sb);
const rect = (x, y, w, h, c, a = 1) => { if (w > 0 && h > 0 && a > 0) solid(x, y, w, h, [c[0] * a, c[1] * a, c[2] * a, (c[3] ?? 1) * a]); };   // the renderer wants colours times alpha
// gradients: the first colour, then a texture whose alpha runs 0..1 tinted with the second (two quads)
let ramps = null; const ramp = (vertical) => { if (!ramps) ramps = [0, 1].map((v) => { const c = new ImageData(v ? 1 : 64, v ? 64 : 1); for (let i = 0; i < 64; i++) c.data.fill(255, i * 4, i * 4 + 3), c.data[i * 4 + 3] = Math.round((i + .5) / 64 * 255); return gl.texture(c); }); return ramps[vertical ? 1 : 0]; };
const blend = (x, y, w, h, A, B, vertical, o, al = 1) => { if (w <= 0 || h <= 0) return; const st = o?.shearTop || 0, sb = o?.shearBottom || 0; solid(x, y, w, h, [A[0] * al, A[1] * al, A[2] * al, al], st, sb); const T = sheetTex(), t = [B[0] * al, B[1] * al, B[2] * al, al]; if (vertical) gl.quad_(T, x, y, w, h, 67 / RW, 0, 68 / RW, 64 / RH, t, st, sb); else gl.quad_(T, x, y, w, h, 0, 1 / RH, 64 / RW, 2 / RH, t, st, sb); };
const across = (x, y, w, h, A, B) => blend(x, y, w, h, A, B, false);
const down = (x, y, w, h, stops, skew) => { for (let k = 1; k < stops.length; k++) { const [a, A] = stops[k - 1], [b, B] = stops[k]; blend(x, y + h * a, w, h * (b - a), A, B, true, skew ? { shearTop: skew * (.5 - a), shearBottom: skew * (.5 - b) } : undefined); } };
const pic = (url) => { let p = pics.get(url); if (!p) { pics.set(url, p = { t: null }); const i = new Image(); i.onload = () => { p.t = gl.texture(i); p.w = i.naturalWidth; p.h = i.naturalHeight; }; i.src = url; } return p.t ? p : null; };
const canvasTex = (c) => { let t = canvases.get(c); if (!t) canvases.set(c, t = gl.texture(c)); return t; };
function text(s, x, y, px, o = {}) {   // y = the middle of the line
  if (!s) return 0; const t = textTex(s, px, o), { align = 'left', alpha = 1 } = o;
  t.used = clock; const X = align === 'center' ? x - t.adv / 2 : align === 'right' ? x - t.adv : x; gl.draw(t.tex, Math.round((X - t.pad) * K) / K, Math.round((y - t.h / 2) * K) / K, t.w, t.h, { tint: [alpha, alpha, alpha, alpha] }); return t.adv; }
// the picture of a text, kept (its adv: the width it takes, to place it before drawing)
function textTex(s, px, { color = '#fff', shadow = '#000', dx = 2, dy = 2, font = '"Segoe UI"' } = {}) {
  const key = [s, px, color, shadow, dx, dy, font].join('|'); let t = texts.get(key);
  if (!t) { if (texts.size > 80) { for (const [k, o] of texts) if (o.used < clock - 120) { gl.free(o.tex); texts.delete(k); } }
    const c = document.createElement('canvas'), g = c.getContext('2d'), f = Math.round(px * K) + 'px ' + font; g.font = f; const m = g.measureText(s), pad = 4; c.width = Math.ceil(m.width + Math.abs(dx) * K) + pad * 2; c.height = Math.ceil(px * K * 1.5) + pad; g.font = f; const base = Math.round(c.height / 2 + px * K * .36);
    if (shadow) { g.fillStyle = shadow; g.fillText(s, pad + dx * K, base + dy * K); } g.fillStyle = color; g.fillText(s, pad, base); t = { tex: gl.texture(c), w: c.width / K, h: c.height / K, adv: m.width / K, pad: pad / K }; texts.set(key, t); }
  t.used = clock; return t; }
// a line of the arcade's own letters: <img> glyphs and <span class="sp"> spaces, <br> between lines
// a text's line breaks (the Dad announcer's callout: its name, then the hits, in a white-space: pre-line box) start lines
function letters(el, x, y, h, right, em) {
  const lines = [[]]; const walk = (n) => { for (const c of n.childNodes) { const tag = c.localName; if (tag === 'br') lines.push([]); else if (tag === 'img') lines[lines.length - 1].push(pic(c.getAttribute('src') || c.src)); else if (c.className === 'sp') lines[lines.length - 1].push(em / 2); else if (c.className === 'nt-localized-glyphs' || c.nodeType === 3) { const parts = c.textContent.split('\n'); for (let i = 0; i < parts.length; i++) { if (i) lines.push([]); if (parts[i].trim()) lines[lines.length - 1].push(parts[i]); } } else if (c.childNodes) walk(c); } }; walk(el);
  for (const l of lines) { const width = (g) => typeof g === 'number' ? g : typeof g === 'string' ? textTex(g, em, { color: '#ffe4a3' }).adv : g ? g.w * h / g.h : 0; let w = 0; for (const g of l) w += width(g); let X = right ? x - w : x;
    for (const g of l) { if (typeof g === 'string') text(g, X, y + h / 2, em, { color: '#ffe4a3' }); else if (g?.t) gl.draw(g.t, X, y, g.w * h / g.h, h, { add: true }); X += width(g); } y += em * 1.05; } gl.mode(false); return lines.length; }

const BORDER = rgb('#e0bf87'), OFF = [[0, rgb('#1c1030')], [1, rgb('#0b0616')]], ON = [[0, rgb('#f2d8ff')], [.4, rgb('#b56cff')], [1, rgb('#6a1fc0')]];
function side(t, i) {
  const p = t.panels[i], a = t.actors[i], x = i ? 1050 : 300, W = 570, right = i === 1, edge = i ? x + W : x, game = a.definition.game, at = (u, w) => i ? x + 2 + u : x + W - 2 - u - w;   // u from the clock end... the first bar is mirrored
  text(p.title_ ||= [...t.root.querySelectorAll('.nt-side h2')[i].childNodes].filter(c => c.localName !== 'svg' && !String(c.className || '').includes('nt-artsrc')).map(c => c.textContent).join('').trim(), edge, 42, 26, { align: right ? 'right' : 'left', dx: 2, dy: 2 });
  // life bar: frame, dark inside, fill, recoverable white, end marker
  const y = 66, inner = W - 4, len = Math.max(0, Math.min(120, (p.lag || 0) / 256)) / 120 * inner, shade = t.pick[i]?.rival;
  if (t.app.healthbarFrame !== false) { rect(x, y, W, 2, BORDER); rect(x, y + 24, W, 2, BORDER); rect(x, y + 2, 2, 22, BORDER); rect(x + W - 2, y + 2, 2, 22, BORDER); }
  rect(x + 2, y + 2, inner, 22, [0, 0, 0, .88], .88);
  if (len > 0) { const c = shade ? [rgb('#e0b0ff'), rgb('#7a2cd0')] : (p.fill.style.background.match(/rgb\([^)]+\)/g) || ['#84e048', '#2f9a25']).map(rgb); if (shade) down(at(0, len), y + 2, len, 22, [[0, c[0]], [1, c[1]]]); else if (i) across(at(0, len), y + 2, len, 22, c[0], c[1]); else across(at(0, len), y + 2, len, 22, c[1], c[0]); }
  const white = t.whiteHealth?.[i] ? Math.min(120 - len / inner * 120, t.whiteHealth[i].white / 256) / 120 * inner : 0; if (white > 0) rect(at(len, white), y + 2, white, 22, rgb('#f4f4f4'), .85);
  if (!p.tip.hidden) rect(at(len - 3, 3), y + 2, 3, 22, rgb(p.tip.style.background));
  // meter row
  let m = right ? x + W : x; const step = (w, gap) => { const X = right ? m - w : m; m += right ? -w - gap : w + gap; return X; };
  if (game === 2) { const X = step(270.8, 10), v = Math.max(0, Math.min(192, p.meterShown | 0)), second = v >= 96, flash = !t.app.reduceFlashing && !!(t.t & 4), base = pic('native/art/meter_' + (second ? (flash ? 'flash' : 'dark') : 'dark') + '.png'), fill = pic('native/art/meter_' + (second ? 'gold' : 'red') + '.png'), amount = second ? (v === 192 && flash ? 0 : v - 96) : v;
    const from = second ? 0 : 6 - Math.ceil(v / 16), cell = (n, f, t2) => { const sx = (n * 9 + f) * 6, sw = (t2 - f) * 6, kx = 270.8 / 342, ky = 52.2 / 66; return [X + (right ? 342 - sx - sw : sx) * kx, 97, sw * kx, 52.2, { sx, sy: 0, sw, sh: 66, flip: right, filter: true }]; };   // cells light from the last one back
    for (let n = from; n < 6; n++) { if (base) gl.draw(base.t, ...cell(n, 0, 9 + (n === 5 ? 3 : 0))); const f = Math.max(0, Math.min(16, amount - (5 - n) * 16)) / 16; if (f && fill) gl.draw(fill.t, ...cell(n, f < 1 ? 11 * (1 - f) * 9 / 11 : 0, 9 + (n === 5 ? 3 : 0))); } }
  const pips = /:\d+\/\d+:/.test(p.meterKey) ? p.meterKey === p.pipKey_ ? p.pips_ : (p.pipKey_ = p.meterKey, p.pips_ = p.pipsNx_ ? pipsOf(p.pipsNx_) : p.meter.querySelectorAll('.nt-pips b')) : []; if (pips.length) { const skull = pips[0].className.includes('skull'), w = skull ? 26 : game === 1 ? 34 : 20, h = skull ? 26 : game === 1 ? 12 : 20; let X = right ? m : m + 4;
    pips.forEach((b, n) => { const on = /\bon\b/.test(b.className), px = right ? X - w : X, py = 109 - h / 2, img = skull && b.querySelector('img'); X += (right ? -1 : 1) * (w + 3);
      if (img) { const g = pic(img.getAttribute('src') || img.src); if (g) gl.draw(g.t, px, py, w, h, { tint: on ? [1, 1, 1, 1] : [.2, .2, .2, .2] }); return; }
      const s = game === 1 ? h * .53 : 0, sh = { shearTop: s / 2, shearBottom: -s / 2 }, slab = (x0, y0, w0, h0, c, top, bot) => solid(x0, y0, w0, h0, c, top, bot);
      slab(px, py, w, h, on ? rgb('#f6e8ff') : rgb('#6b4fa0'), s / 2, -s / 2); down(px + 1, py + 1, w - 2, h - 2, on ? ON : OFF, s * (h - 2) / h); });
    const o = p.pipsNx_, n = o ? o.spinal ? { textContent: o.count + ' / ' + o.max } : null : p.meter.querySelector('.nt-pips strong'); if (n) text(n.textContent, X + (right ? -6 : 6), 109, 20, { color: '#efe7d2', align: right ? 'right' : 'left' }); }
  // KI2 fighters: parry and throw icons at the clock end, struck out against a KI1 fighter
  if (p.rules && !p.rules.hidden) { const off = p.rules.className.includes('off'); ['parry', 'throw'].forEach((n, k) => { const g = pic('img/hud/' + n + '.png'), X = i ? 1050 + (1 - k) * 40 : 300 + 570 - 74 + k * 40; if (g) gl.draw(g.t, X, 24, 34, 34, { tint: off ? [.545, .545, .545, 1] : rgb('#3ddc5a'), filter: true }); if (off) gl.draw(gl.white, X, 39, 34, 4, { tint: rgb('#e0201c'), rotation: -Math.PI / 4 }); }); }
  let y2 = game === 2 ? 149 : 121; if (!p.lockout.hidden) { text(p.lockout.querySelector('strong')?.textContent, edge, y2 + 16, 26, { color: '#ff8a7a', align: right ? 'right' : 'left' }); text(p.lockout.querySelector('small')?.textContent, edge, y2 + 44, 20, { align: right ? 'right' : 'left' }); y2 += 62; }
  if (p.combo.childNodes.length) y2 += 46 * letters(p.combo, edge, y2 + 4, game === 2 ? 34 : 36, right, 38); else y2 += 46;
  if (!p.liveCombo.hidden) { const h = game === 2 ? 30 : 34, c = p.liveCombo.className; letters(p.liveCombo.firstChild, edge + (right ? -10 : 10), y2 + 3, h, right, 24); const by = y2 + h + 12, bx = right ? edge - 200 : edge, w = 196 * num(p.liveCombo.lastChild.firstChild.style.width) / 100;
    rect(bx, by, 200, 9, rgb(c.includes('capped') ? '#ff5a4a' : game === 1 ? '#b99ae6' : '#d8c487')); rect(bx + 2, by + 2, 196, 5, rgb('#140c04')); if (w > 0) { const near = c.includes('near'), A = rgb(near ? '#f2d14a' : '#5fd36a'), B = rgb(near ? '#ff4a2a' : '#ff7a2a'); if (right) across(bx + 198 - w, by + 2, w, 5, B, A); else across(bx + 2, by + 2, w, 5, A, B); } }
}
// the metal titles: one canvas per letter, posed by the game through style
const pose = (s) => { const t = s.transform || ''; return { y: num(/translateY\(([^p]+)px/.exec(t)?.[1]), k: num(/scale\(([^)]+)\)/.exec(t)?.[1], 1), a: s.opacity === '' || s.opacity === undefined ? 1 : num(s.opacity, 1) }; };
function metal(word, spans, top, flash, centre) {
  const list = []; let w = 0; for (const s of spans) { const c = s.querySelector('canvas'); if (!c) return; const cw = num(c.style.width, c.width), ch = num(c.style.height, c.height), gap = num(s.style.marginRight); list.push({ s, c, x: w, w: cw, h: ch }); w += cw + gap; }
  const W = pose(word.style), x0 = 960 - w / 2; for (const l of list) { const q = pose(l.s.style), a = q.a * W.a; if (a <= 0) continue; const tex = canvasTex(l.c), y0 = centre ? top - l.h / 2 : top; let cx = x0 + l.x + l.w / 2, cy = y0 + l.h / 2 + q.y, k = q.k * W.k; cx = 960 + (cx - 960) * W.k; cy = top + 143 + (cy - top - 143) * W.k; const x = cx - l.w * k / 2, y = cy - l.h * k / 2;
    gl.draw(tex, x, y, l.w * k, l.h * k, { tint: [a, a, a, a], filter: true }); if (flash > 0) gl.draw(tex, x, y, l.w * k, l.h * k, { tint: [flash * .8, flash * .8, flash * .85, 0], add: true });
    const g = num(l.s.style.getPropertyValue('--g'), -1); if (g > -.2 && g < 1.2) for (let n = -6; n < 6; n++) { const u0 = Math.max(0, g + n * .025), u1 = Math.min(1, g + (n + 1) * .025); if (u1 <= u0) continue; const v = .75 * (1 - Math.abs(n + .5) / 6) ** 2 * a; gl.draw(tex, x + l.w * k * u0, y, l.w * k * (u1 - u0), l.h * k, { sx: tex.w * u0, sy: 0, sw: tex.w * (u1 - u0), sh: tex.h, tint: [v, v, v, 0], add: true }); } }
  gl.mode(false); }
// The VS screen while the fight loads (native-test.js startVersusLoading, style.css .vsload): the page is not drawn then, so
// its parts are drawn here at style.css's places: the flame backdrop canvas (vs-backdrop.js), each fighter's VS clip
// (object-fit: cover in 540 x 740, edges feathered by the mask: 13% left / right, 10% top, 12% bottom), the names, VS, the
// logo turning about its upright axis, the status line and bar.
const clipTex = new Map(); let backdrop = null;
// the backdrop (vs-backdrop.js) drawn here rather than on its 2D canvas, which costs ~450 ms a frame on the Switch's CPU: KI2's
// flame wall (50 frames, 20 a second) in grey times violet, soft grey smoke puffs rising off it in 60 Hz steps
const FLAMES = 'arcade/art/kinst2/assets/boot/00_anim_', BW = 720, BH = 540; let fx = null;
function flames(X) {
  if (!fx) { const d = new ImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const r = Math.hypot(x + .5 - 32, y + .5 - 32) / 32, i = (y * 64 + x) * 4, [c, a] = r < .5 ? [140 + (120 - 140) * r * 2, 1 + (.45 - 1) * r * 2] : r < 1 ? [120 + (110 - 120) * (r - .5) * 2, .45 * (1 - (r - .5) * 2)] : [110, 0]; d.data[i] = c; d.data[i + 1] = c - 6; d.data[i + 2] = c - 10; d.data[i + 3] = a * 255; }
    fx = { t0: performance.now(), last: performance.now(), smoke: [], spawn: 0, puff: gl.texture(d), shown: null }; }
  const now = performance.now(); rect(X, 0, 1440, 1080, [6 / 255, 3 / 255, 10 / 255, 1]);
  for (let k = 0; k < 50; k++) pic(FLAMES + String(k).padStart(3, '0') + '_160x120.png');   // all asked for at once (kept for the next fight)
  const f = pic(FLAMES + String(Math.floor((now - fx.t0) / 50) % 50).padStart(3, '0') + '_160x120.png') || fx.shown; if (f) { fx.shown = f; gl.draw(f.t, X, 0, 1440, 1080, { gray: true, tint: [199 / 255, 107 / 255, 1, 1], filter: true }); }
  let steps = Math.min(30, Math.floor((now - fx.last) / (1000 / 60))); fx.last += steps * 1000 / 60; const R = Math.random;
  for (let s = 0; s < steps; s++) { fx.spawn += .35; while (fx.spawn >= 1) { fx.spawn--; fx.smoke.push({ x: R() * BW, y: BH * .76 + R() * BH * .2, vx: (R() - .5) * .3, vy: -(.6 + R() * .8), size: 45 + R() * 45, grow: .25 + R() * .4, life: 0, max: 200 + R() * 160, peak: .22 + R() * .12, phase: R() * 6.28 }); }
    for (const p of fx.smoke) { p.life++; p.x += p.vx + Math.sin(p.phase + p.life * .03) * .25; p.y += p.vy; p.vy *= .995; p.size += p.grow; }
    fx.smoke = fx.smoke.filter((p) => p.life < p.max); if (fx.smoke.length > 160) fx.smoke.splice(0, fx.smoke.length - 160); }
  const k = 1440 / BW; for (const p of fx.smoke) { const u = p.life / p.max, a = p.peak * Math.min(1, u * 5) * Math.max(0, 1 - u); if (a > .003) gl.draw(fx.puff, X + (p.x - p.size / 2) * k, (p.y - p.size / 2) * k, p.size * k, p.size * k, { tint: [a, a, a, a], filter: true }); } }
// a clip frame as a texture with the mask's feathered edges in its alpha (object-fit: cover into W x H, the middle kept):
// one quad a clip, the fade worked out once per frame picture at its own size
const ramp01 = (u, a, b) => Math.max(0, Math.min(1, u < a ? u / a : u > 1 - b ? (1 - u) / b : 1));
function clipPic(im, W, H) {
  const u = im?.getAttribute('src'); if (!u || !im.bitmap_ || im.src !== u) return null; let c = clipTex.get(u); if (c) return c;
  const px = pixelsOf_(im); if (!px) return null; const w = im.naturalWidth, h = im.naturalHeight, k = Math.max(W / w, H / h), ox = (w * k - W) / 2, oy = (h * k - H) / 2, d = new ImageData(w, h);
  const fx = new Float32Array(w), fy = new Float32Array(h); for (let x = 0; x < w; x++) fx[x] = ramp01(((x + .5) * k - ox) / W, .13, .13); for (let y = 0; y < h; y++) fy[y] = ramp01(((y + .5) * k - oy) / H, .10, .12);
  d.data.set(px.length === d.data.length ? px : px.subarray(0, d.data.length)); nx.feather(d.data, w, h, fx, fy);   // the alpha in C: a JS loop over the pixels cost ~10 ms a frame
  clipTex.set(u, c = { t: gl.texture(d), w, h, k, ox, oy }); if (clipTex.size > 400) { const [key, o] = clipTex.entries().next().value; gl.free(o.t); clipTex.delete(key); } return c; }
function feathered(p, X, Y, W, H) { gl.draw(p.t, X, Y, W, H, { sx: p.ox / p.k, sy: p.oy / p.k, sw: W / p.k, sh: H / p.k, filter: true }); }
// the Blitz code entry (js/ui/blitz.js Entry: Local Versus with Blitz Codes on, Survival) as its page panels show it, from
// the entry's own state: per human side BLITZ CODE, three portrait slots (Light / Medium / Heavy), the code they make and its
// banner; ENTER CODES and the seconds left under the clips. The page's panels sit in the VS screen, which this card replaces.
const GOLD = '#ffcf5a', MINT = '#7dffb0', CREAM = '#f3e6c8';
function frame(x, y, w, h, b, c) { rect(x, y, w, b, c); rect(x, y + h - b, w, b, c); rect(x, y + b, b, h - 2 * b, c); rect(x + w - b, y + b, b, h - 2 * b, c); }
function blitzCard(t, X) {
  const e = t.blitzEntry; if (!e?.panels || !globalThis.KIBlitz) return; const open = e.open;
  for (let i = 0; i < 2; i++) { if (!e.players[i] || !e.panels[i]) continue; const cx = X + (i ? 1080 : 360), code = KIBlitz.match(e.picks[i]), S = 118, G = 18, x0 = cx - (3 * S + 2 * G) / 2, y0 = 1080 * .91 - 236 - 40;   // 40 up from the page's place: the code's line clears the loading line under it
    text('BLITZ CODE', cx, y0 + 18, 30, { align: 'center', color: GOLD, shadow: '#000', dx: 0, dy: 3 });
    const border = !open ? rgb('#7a6a40') : code ? rgb(MINT) : rgb(GOLD), sy = y0 + 46;
    for (let j = 0; j < 3; j++) { const x = x0 + j * (S + G), c = e.list[e.picks[i][j]], p = c && pic(c.portraitUrl); rect(x, sy, S, S, [0, 0, 0, 1]);
      if (p) { const inner = S - 8, k = inner * 1.25 / p.w, H = p.h * k, ox = (inner * 1.25 - inner) / 2, oy = Math.max(0, (H - inner) * .3); gl.draw(p.t, x + 4, sy + 4 + Math.max(0, (inner - H) * .3), inner, Math.min(inner, H), { sx: ox / k, sy: oy / k, sw: inner / k, sh: Math.min(inner, H) / k, filter: true }); }
      frame(x, sy, S, S, 4, border); text(['Light', 'Medium', 'Heavy'][j], x + S / 2, sy + S + 16, 17, { align: 'center', color: CREAM, dx: 0, dy: 2 }); }
    if (code) { text(code.name.toUpperCase(), cx, sy + S + 50, 32, { align: 'center', color: MINT, shadow: '#000', dx: 0, dy: 3 }); text(String(code.info || '').slice(0, 70), cx, sy + S + 76, 18, { align: 'center', color: CREAM, dx: 0, dy: 2 });
      const nm = code.name.toUpperCase(), w = Math.max(textTex(nm, 30).adv, textTex('CODE ENTERED', 16).adv) + 44, by = y0 - 8 - 64; rect(cx - w / 2, by, w, 64, rgb('#04140b'), .87); frame(cx - w / 2, by, w, 64, 3, rgb(MINT));
      text('CODE ENTERED', cx, by + 16, 16, { align: 'center', color: MINT, dx: 0, dy: 0 }); text(nm, cx, by + 42, 30, { align: 'center', color: '#eafff2', shadow: '#000', dx: 0, dy: 3 }); } }
  if (open) text('ENTER CODES · ' + Math.max(0, Math.ceil((e.ends - performance.now()) / 1000)), 960, 1050, 26, { align: 'center', color: CREAM, dx: 0, dy: 3 }); }
// the codes in effect over the fight's opening (blitz.js toast: 3.2 s, in at 10%, out over the last 25%)
const toasts = new WeakMap();
// blitz.js appends it to the fight's root: only the root's own children are looked at (querySelector searched the whole fight
// page every frame for a toast that is nearly never there: 3.5 ms a frame on the Switch)
function blitzToast(t) { let el = null; for (const c of t.root.childNodes) if (c.className === 'blitz-toast') { el = c; break; } if (!el) return; let t0 = toasts.get(el); if (t0 === undefined) toasts.set(el, t0 = performance.now()); const u = (performance.now() - t0) / 3200; if (u >= 1) return;
  const a = u < .1 ? u / .1 : u > .75 ? (1 - u) / .25 : 1, lines = el.innerHTML.split(/<br\s*\/?>/i).map((l) => l.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
  lines.forEach((l, i) => text(l, 960, 1080 * .21 + 30 + i * 50, 40, { align: 'center', color: MINT, shadow: '#000', dx: 0, dy: 3, alpha: a })); }
function vsCard(t) {
  const v = t.vsLoading, n = (i) => t.pick[i].char, X = 240;
  rect(240, 0, 1440, 1080, [.02, .012, .03, 1]);
  flames(X);
  const imgs = v ? [...v.querySelectorAll('.vs-clip img')] : [];
  for (let i = 0; i < 2; i++) { const x = X + (i ? 1440 - 50 - 540 : 50), p = clipPic(imgs[i], 540, 740); if (p) feathered(p, x, 28 + 120, 540, 740);
    const glow = i ? '#2fa8ff' : '#b34dff'; text(n(i).name.toUpperCase(), x + 270, 28 + 50, 64, { align: 'center', color: '#fff', shadow: glow, dx: 0, dy: 3, font: 'KIArcade' });
    text('Killer Instinct' + (n(i).game === 2 ? ' 2' : ''), x + 270, 28 + 100, 22, { align: 'center', color: '#c9a24a', dx: 0, dy: 0 }); }
  text('VS', 960, 506, 160, { align: 'center', color: '#f4c54a', shadow: '#000', dx: 0, dy: 6, font: 'KIArcade' });
  const logo = pic('img/ultimate.png'); if (logo) { const w = 170, h = w * logo.h / logo.w, c = Math.cos(clock / 60 / 3.2 * Math.PI * 2), x = 1680 - 24 - w, y = 1080 - 30 - h; if (Math.abs(c) > .02) gl.draw(logo.t, x + w / 2 - w * Math.abs(c) / 2, y, w * Math.abs(c), h, { flip: c < 0, filter: true }); }
  blitzCard(t, X);
  const s = v?.querySelector('.texture-load-status')?.textContent || t.loadBar?.textContent || 'Loading…', m = /(\d+)\s*\/\s*(\d+)/.exec(s), bar = v?.querySelector('.lb i'), wp = bar ? num(bar.style.width, -1) : -1;
  text(s.replace(/\s*·?\s*\d+\s*\/\s*\d+/, ''), 960, 1080 - 80 - 18, 28, { align: 'center', color: '#cfe0f0' }); rect(640, 1080 - 56 - 8, 640, 8, rgb('#1b2740'));
  const f = wp >= 0 ? wp / 100 : m ? m[1] / Math.max(1, m[2]) : 0; if (f > 0) rect(640, 1080 - 56 - 8, 640 * Math.min(1, f), 8, rgb('#7ad0ff')); }
function hud(t) {
  gl = t.app.gl; clock++; gl.mode(false); gl.clip(null);
  if (!t.loadingComplete) { vsCard(t); gl.flush(); return; }
  if (clipTex.size) { for (const c of clipTex.values()) gl.free(c.t); clipTex.clear(); } if (fx) { gl.free(fx.puff); fx = null; }
  if (!t.world || !t.panels?.[0]?.tip) return; const m = t.world.match;
  side(t, 0); side(t, 1); text(t.world.training ? 'Training' : String(m.seconds), 960, 79, t.world.training ? 30 : 52, { align: 'center', dx: 2, dy: 2 });
  if (t.readyEl && !t.readyEl.hidden) { metal(t.readyWord, t.readyLetters, 170, num(t.readyEl.style.getPropertyValue('--flash')), false); }
  if (t.titleEl && !t.titleEl.hidden && t.titleSpan) metal(t.titleWord, [t.titleSpan], 320, num(t.titleEl.style.getPropertyValue('--flash')), true);
  blitzToast(t);   // over READY, as the page has it (z-index 30 over 20)
  const b = t.root.querySelector('.nt-banner'); if (b && !b.hidden) { const c = b.querySelector('canvas'), low = b.className.includes('nt-banner-low'); if (c) { const w = num(c.style.width, c.width), h = num(c.style.height, c.height); gl.draw(canvasTex(c), 960 - w / 2, low ? 842 - h : 367, w, h, { filter: true }); } else text(b.textContent, 960, low ? 800 : 410, 72, { align: 'center', color: '#fff0bf', font: 'KIArcade', dx: 4, dy: 4, shadow: '#631d22' }); }
  if (m.paused && !t.menu) { rect(240, 0, 1440, 1080, [0, 0, 0, 1], .5); text('PAUSED', 960, 520, 84, { align: 'center', font: 'KIArcade', color: '#fff0bf', dx: 4, dy: 4 }); }
  const al = t.root.querySelector('.nt-alert'); if (al && !al.hidden) text(al.textContent.slice(0, 90), 960, 1000, 26, { align: 'center', color: '#ff9a8a' });
  // an online room (js/netplay/versus.js): its status line here (as the page's panel it would lay out the page every frame)
  const np = t.netplay; if (np?.panel && !np.panel.hidden) { const sc = np.scoreLine && !np.scoreLine.hidden ? np.scoreLine.textContent : '', s = (np.status?.textContent || '').slice(0, 90) + (sc ? '   ·   ' + sc : '') + '     Hold − to leave', tt = textTex(s, 22, { dx: 1, dy: 1 });
    rect(960 - tt.adv / 2 - 16, 1032, tt.adv + 32, 38, [.067, .09, .133, 1], .93); text(s, 960, 1051, 22, { align: 'center', dx: 1, dy: 1 }); }
  gl.flush();
}
const draw = P.drawFight; let failed = 0; P.drawFight = function () { draw.call(this); if (failed > 3) return; try { hud(this); } catch (e) { failed++; nx.print('ERROR in hud: ' + e + '\n' + e.stack); } };
})();
