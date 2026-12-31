// overrides.js: after the game's scripts, before main.js. The loops below visit all 76800 arcade pixels in script; the host
// does the same in C (host.c). Everything else in these functions is the game's.
(() => {
'use strict';
// the same pitch shift, done in C on a worker (audio.c); kept per sound as the game does
// a fighter's move list for a stance (KINativeInputs.list: built from the program image, every entry frozen) is asked for on
// most frames a button goes down, ~4 ms each time on the Switch: kept per KINativeInputs and stance while inputList gives the
// same address in the same image (a private copy nothing writes). The motions in it were already kept (this.cache). ?nolistcache
if (!/nolistcache/.test(nx.query)) { const list = KINativeInputs.prototype.list; KINativeInputs.prototype.list = function (stance) { const d = this.definition, p = d.inputList(stance), m = this.lists_ ||= new Map(), h = m.get(stance);
  if (h && h[0] === p && h[1] === d.image) return h[2]; const r = list.call(this, stance); m.set(stance, [p, d.image, r]); return r; }; }
// three.js stage scenes (a .three.json or .glb model: the Rift Sanctuary, in the Ultimate ladder's rotation) load three.js as an ES
// module and draw with WebGL2, neither of which the port has: the fight failed to load. Such a stage is drawn as the image stage
// its own layers make (the Rift Sanctuary's still, which the game shows while the scene loads), as a stage without a model is;
// its floor is the scene's (in scene terms), so the fighters stand at an image stage's usual floor line in the picture.
// With WebGL (webgl.js) the Stage Editor's preview (a stage made without the game's textures) draws the scene itself; a
// fight's stage stays the still (its scene read back and uploaded every frame would not keep 60 fps), and a fight's mesh
// stage (the Training Dojo) its own picture without the mesh (nxFight_: webgl.js). ?stage3d: the scenes in fights too
if (globalThis.KIModelStageClass && globalThis.KIVideoStage) { const pick = KIModelStageClass; class Still extends KIVideoStage { constructor(tex, d) { super(tex, { ...d, floor: undefined }); } }
  const s3d = /[?&]stage3d/.test(nx.query);
  globalThis.KIModelStageClass = (file) => { const C = pick(file);
    if (C === globalThis.KIMeshStage) return class extends C { constructor(t, d) { super(t, d); this.nxFight_ = !!t && !s3d; } };
    return function (t, d) { return (t && !s3d) || !globalThis.nxWebGL_ ? new Still(t, d) : new C(t, d); }; }; }
// (Switch port) The texture cache frees GPU textures (trim) and decoded pictures (trimRam) by walking its whole map, least recently
// used first, after every decode and upload. The map keeps every texture the session has used, and during a fight's preload every
// new picture is pinned: a walk that frees nothing passes 10-17 thousand entries some 3000 times, and a fight's load grew from
// 3 s to 50 s over a ladder. Each cache now keeps, least recently used first, just the entries a walk could free: texSet_ those
// holding a texture, ramSet_ those holding an unpinned picture. entry() moves an entry to the end of those (the map's own order is
// no longer used: relax() and dropMatching() go through all of it). An entry left with neither texture nor picture is let go when
// its texture is freed (relax() did it only on the main menu): get() makes it again when it is next drawn. entry() is the game's
// (js/render/textures.js) but for the order; tex stays a plain field (upload(), trim() and dropMatching() are where it is set and
// cleared), picture and pins go through EP's accessors. ?oldtrim: as the game.
if (globalThis.KITextures && !/oldtrim/.test(nx.query)) { const P = KITextures.prototype, upload = P.upload, drop = P.dropMatching;
  const EP = { get bitmap() { return this.b_; }, set bitmap(v) { this.b_ = v; if (v && !this.p_) this.c_.ramSet_.add(this); else this.c_.ramSet_.delete(this); },
    get pins() { return this.p_; }, set pins(v) { this.p_ = v; if (this.b_ && !v) this.c_.ramSet_.add(this); else this.c_.ramSet_.delete(this); } };
  P.entry = function (url, fallback) { let e = this.map.get(url);
    if (!e) { if (!this.texSet_) { this.texSet_ = new Set(); this.ramSet_ = new Set(); }
      e = Object.create(EP); e.c_ = this; e.url = url; e.fallback = fallback; e.tex = null; e.b_ = null; e.size = 0; e.p_ = 0; e.dead = false; e.queued = false; e.wanted = false; e.promise = null; e.failed = false;
      this.map.set(url, e); return e; }
    if (fallback) e.fallback = fallback; if (e.tex) { this.texSet_.delete(e); this.texSet_.add(e); } if (e.b_ && !e.p_) { this.ramSet_.delete(e); this.ramSet_.add(e); } return e; };
  P.upload = function (e) { const t = upload.call(this, e); if (e.tex && e.c_ === this) this.texSet_.add(e); return t; };
  P.dropMatching = function (re) { const r = drop.call(this, re); if (this.texSet_) for (const e of this.texSet_) if (!e.tex) this.texSet_.delete(e); return r; };
  P.trim = function (protect) { if (protect?.tex && protect.c_ === this) this.texSet_.add(protect);   // upload() trims as it makes protect's texture
    if (this.bytes <= this.budget || !this.texSet_) return; this.gl.flush();
    for (const e of this.texSet_) { if (this.bytes <= this.budget) break; if (e === protect) continue; this.gl.free(e.tex); this.bytes -= e.size; e.tex = null; this.texSet_.delete(e);
      if (!e.bitmap && !e.promise && !e.pins && !e.queued) { e.dead = true; this.map.delete(e.url); } } };
  P.trimRam = function (protect) { if (this.ramBytes <= this.ramBudget || !this.ramSet_) return;
    for (const e of this.ramSet_) { if (this.ramBytes <= this.ramBudget) break; if (e === protect || e.queued) continue;
      e.bitmap.close(); this.ramBytes -= e.size; e.bitmap = null; if (!e.tex && !e.promise) { e.dead = true; this.map.delete(e.url); } } }; }
const shifted = new WeakMap(); KIDCS.pitched = (ctx, buf, ratio) => { let m = shifted.get(buf); if (!m) shifted.set(buf, m = new Map()); let b = m.get(ratio); if (!b) m.set(ratio, b = pitched_(buf, ratio)); return b; };
const M = KINativeStageMotion, STRIDE = 153840;
function frames(buffer) {
  const bytes = new Uint8Array(buffer), count = new DataView(buffer).getUint32(4, true), out = [];
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'KIMC') throw Error('Invalid stage camera pack'); if (bytes.length !== 8 + count * STRIDE) throw Error('Truncated stage camera pack');
  for (let i = 0; i < count; i++) { const at = 8 + i * STRIDE, p = new Uint16Array(buffer, at + 240, 76800); if (i) nx.motion(p, out[i - 1], new Int8Array(buffer, at, 240)); out.push(p); } return out;
}
// the KI2 skies: up to 94 MB of gzipped JSON each, repacked by sky.py into native/sky/<stage>.bin
const VIEW = { H: Uint16Array, i: Int32Array, I: Uint32Array, B: Uint8Array };
// the .bin is read on a worker thread (?syncsky: in place, in one frame)
globalThis.skyFile_ = async (url) => { const m = /kinst2\/stages\/(\d+)\/sky(?:-symbolic)?\.json\.gz$/.exec(url), b = m && (/syncsky/.test(nx.query) ? nx.read(`native/sky/${m[1]}.bin`) : await readAsync_(`native/sky/${m[1]}.bin`)); if (!b) return null; const n = new DataView(b).getUint32(4, true), h = JSON.parse(nx.text(new Uint8Array(b, 8, n))), top = 8 + n;
  const part = ([t, at, z, u]) => { const T = VIEW[t]; return z === u ? new T(b, top + at, u / T.BYTES_PER_ELEMENT | 0) : new T(nx.inflate(b, top + at, z, u), 0, u / T.BYTES_PER_ELEMENT | 0); };
  // the parts needed at once are inflated on the decode workers, all together (the Ship's: 104 MB from 6 parts, 0.4 s of one
  // frame on the PC and 0.6 s on the Switch in place, the VS clip standing still); the cameras' parts later in place as before.
  // ?skyinflatenow: all in place
  const jobs = [], now = /skyinflatenow/.test(nx.query), later = (q, put) => { const [t, at, z, u] = q, T = VIEW[t]; if (now || z === u) { put(part(q)); return; } jobs.push(inflateAsync_(b, top + at, z, u).then((d) => put(new T(d, 0, u / T.BYTES_PER_ELEMENT | 0)))); };
  for (const k in h) if (k !== 'frames' && Array.isArray(h[k])) later(h[k], (v) => { h[k] = v; });
  const near = [], open = (f) => { if (near.includes(f)) return f.open_; if (near.length > 7) near.shift().open_ = null; near.push(f); return f.open_ = { base: part(f.b), spans: part(f.s) }; };   // the cameras last shown stay unpacked
  h.frames = h.frames.map((f) => { if (f.base) return { index: f.index, part_: true, b: f.base, s: f.spans, open_: null, get base() { return open(this).base; }, get spans() { return open(this).spans; } };
    const o = f.map ? { index: f.index, part_: true, map: null } : { index: f.index, plan: null }; later(f.map || f.plan, (v) => { o[f.map ? 'map' : 'plan'] = v; }); return o; });
  await Promise.all(jobs); return h; };
globalThis.skyFileCheck_ = async (s, url, old) => { const o = await old(url), same = (a, b) => a.length === b.length && nx.differ(a, b) === -1; let bad = 0, n = 0; for (const k of ['sky', 'nodes', 'tiles', 'animated', 'literals', 'blocks', 'blockOffsets', 'commands']) if (o[k]?.length) { n++; if (!same(o[k], s[k])) bad++; } for (const [i, f] of o.frames) { const g = s.frames.get(i); for (const [p, q] of f.base ? [[f.base, g.base], [f.spans, g.spans]] : [[f, g]]) { n++; if (!same(p, q)) bad++; } } nx.print(`sky file ${url}: ${n} parts compared, ${bad} different; period ${o.period} ${s.period}, step ${o.cameraStep} ${s.cameraStep}, ${o.frames.size} ${s.frames.size} cameras`); };
const load = async (url) => {
  const r = await fetch(url); if (!r.ok) throw Error('Cannot preload camera views ' + url); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), m = Object.create(M.Motion.prototype);
  m.frames = frames(b); m.max = m.frames.length - 1; m.image = new ImageData(320, 240); m.index = -1; m.masks = new Map(); return m;
};
globalThis.KINativeStageMotion = Object.freeze({ decode: frames, Motion: M.Motion, load });
// straight into a match: the title screen is never shown, so its lettering (pixel by pixel, seconds) is not made
if (/match=/.test(nx.query) && globalThis.KITitleFX) KITitleFX.prototype.layout = function () { this.font = null; };
M.Motion.prototype.draw = function (gl, camera, viewport) {
  const index = Math.max(0, Math.min(this.max, Math.trunc(camera))), mask = this.skyMask || null, key = this.maskId(mask);
  if (this.index !== index || this.maskKey !== key) {
    const rgba = this.image.data; nx.rgb555(this.frames[index], rgba);
    if (mask) { const runs = this.maskPixels(index, mask); for (let n = 0; n < runs.length; n += 2) rgba.fill(0, runs[n], runs[n + 1]); }
    if (this.texture) gl.updateTexture(this.texture, this.image); else { this.texture = gl.texture(this.image); this.gl = gl; } this.index = index; this.masked = mask; this.maskKey = key;
  }
  gl.draw(this.texture, ...viewport, { filter: true });
};
const A = KINativeAnnouncer.prototype, SCORE_SHOWN = 51, GREY = 0x2108, DIM = 0x0421;
A.step = function (fighters,ultra){
  const m=this.m;
  this.active=this.timer(0)>0||this.timer(1)>0;
  if(!this.active){if(this.dirty){this.mul.fill(255);this.col.fill(0);this.dirty=false;this.upload();}return;}
  if(this.breakerPlayback&&!ultra&&!this.timer(this.breakerPlayback.side^1)){
   const playback=this.breakerPlayback,frame=this.breakerFrames[playback.side][playback.frame++];
   if(frame){this.playBreakerFrame(frame);return;}
  }
  this.breakerPlayback=null;this.bounds=null;
  this.cfg.fighters(m,fighters);m.wr16(this.cfg.ultra,ultra?1:0);
  const saved=this.scratchSaved;for(const [a,bytes] of saved)bytes.set(m.ram2.subarray(a-0x88000000,a-0x88000000+bytes.length));
  const restore=()=>{for(const [a,bytes] of saved)m.ram2.set(bytes,a-0x88000000);};
  const grey=this.render(GREY);restore();const dim=this.render(DIM);restore();
  const black=this.render(0),mul=this.mul,col=this.col;let [x0,y0,x1,y1]=nx.shares(black,grey,dim,mul,col);
  // KI1: from timer 51 the arcade draws only the score (rows 52-63) on that side; native redraws it in the damage %
  // lettering (draw), so the arcade digits are removed here
  // Each arcade digit's own rows are measured first: with the attacker's +FF bit 7 (0xF0, set by HitDetect once a combo
  // passes 3 hits with a release hit) DrawComboCounter stretches every digit up from the baseline and back, staggered per
  // digit (rows 40-67; the hit count below starts at row 66 until timer 49); otherwise the digits sit still on rows 53-62. The lettering follows those rows column by column.
  if(this.game===1&&this.scoreLettering)for(let s=0;s<2;s++){const timer=this.timer(s);if(this.points[s]==null||!timer||timer>SCORE_SHOWN){this.scoreRows[s]=null;continue;}
   const lo=s?160:0,hi=s?320:160,last=timer>48?65:68,top=new Int16Array(160).fill(-1),bot=new Int16Array(160).fill(-1);let x0=-1,x1=-1;
   // the column scan in C (host.c scoreRows); ?scorejs: here
   const r_=/scorejs/.test(nx.query)?-2:nx.scoreRows(mul,col,lo,hi,last,top,bot);if(r_>=0){x0=r_&0xFFFF;x1=r_>>>16;}else if(r_===-2)
   for(let y=36;y<=last;y++)for(let i=lo;i<hi;i++){const p=(y*320+i)*4;if(col[p]|col[p+1]|col[p+2]||mul[p]!==255||mul[p+1]!==255||mul[p+2]!==255){const c=i-lo;if(top[c]<0)top[c]=y;bot[c]=y;if(x0<0||c<x0)x0=c;if(c>x1)x1=c;}
    mul[p]=mul[p+1]=mul[p+2]=255;col[p]=col[p+1]=col[p+2]=0;}
   this.scoreRows[s]=x0<0?null:{x0,x1,top,bot};}
  this.bounds=[x0,y0,Math.max(0,x1-x0+1),Math.max(0,y1-y0+1)];
  this.dirty=true;this.upload();
 };
// The combo titles run the arcade's own drawing code three times a frame: in C (mips.c), the same instructions as the game's
// JavaScript machine, which takes over for any it lacks. ?announcercheck compares the two, picture and memory.
const RET = 0x8FFFFFF0 | 0, regs = new Int32Array(4);
function nativeCall(m, entry, skip) {
  m.rl[31] = RET; m.rh[31] = RET >> 31; let pc = entry | 0; regs[0] = m.hiL; regs[1] = m.hiH; regs[2] = m.loL; regs[3] = m.loH;
  for (let k = 0; k < 20000; k++) { pc = nx.mips(m.ram, m.ram2, m.rl, m.rh, regs, pc, RET, skip, 20000000); m.hiL = regs[0]; m.hiH = regs[1]; m.loL = regs[2]; m.loH = regs[3]; if (pc === RET) return k; pc = m.interp(pc); regs[0] = m.hiL; regs[1] = m.hiH; regs[2] = m.loL; regs[3] = m.loH; } throw Error('routine did not return'); }
const compare = /announcercheck/.test(nx.query); let checked = 0, wrong = 0, spent = 0;
A.render = function (bg) {
  const m = this.m, FB = 0x30000 >> 1, set = () => { m.r_16.fill(bg, FB, FB + 76800); m.rl.fill(0); m.rh.fill(0); m.rl[29] = 0x887F4000 | 0; m.rh[29] = -1; }; this.skip_ ||= Int32Array.from(this.cfg.stubs, (x) => x | 0); let theirs;
  if (compare) { const a = m.ram.slice(), b = m.ram2.slice(); set(); m.call(this.cfg.entry, 2000000); theirs = [m.ram.slice(), m.ram2.slice()]; m.ram.set(a); m.ram2.set(b); }
  set(); const t = nx.now(), steps = m.arc_ && !/mipsann/.test(nx.query) ? (m.call(this.cfg.entry, 2000000), 0) : nativeCall(m, this.cfg.entry, this.skip_); spent += nx.now() - t; checked++;
  if (compare) { const bad = [m.ram, m.ram2].map((x, i) => nx.differ(x, theirs[i])); if (bad[0] >= 0 || bad[1] >= 0) { if (wrong++ < 5) nx.print('ANNOUNCER differs ' + bad.map((x) => x.toString(16))); } if (checked % 300 === 0) nx.print(`announcer: ${checked} pictures, ${wrong} differ, ${(spent / checked).toFixed(3)} ms each, ${steps} steps in script`); }
  const pixels = this.backgrounds.get(bg); pixels.set(this.framebuffer); return pixels;
};
// The slow-frame guard (perf-guard.js) asks RUNNING SLOW / graphics card questions with a menu that takes every pad (main.js).
// On the Switch what it counts are the hitches of a fight loading, not a slow machine; and it asked in a fight's VS / loading
// screen, which the port draws itself instead of the page, so the question went unseen and the fight never started until a
// button happened to answer it; its toasts speak of browser and Windows settings. Here it does nothing: no question, no
// toast, no effect turned off.
{ const PG = globalThis.KIPerfGuard; if (PG) { PG.act = function () {}; PG.ask = function () { this.pending = false; this.declined = true; }; PG.askCard = function () { this.cardShown = true; }; } }
// (Switch port) A WebGL canvas copied whole onto a 2D canvas of its size (the Training Dojo's 3D stage: drawImage, then
// updateTexture of that canvas, each frame) makes that canvas an alias of the WebGL picture (env.js drawImage), and the
// game's texture of it is filled from the WebGL picture at the size it was drawn (960 x 720 there): one read and one upload a
// frame instead of a read, a scale to 1440 x 1080, a 2D copy and an upload of that. ?noalias: as before
// The same for a WebGL canvas made a texture itself (Santa Jago's 3D sweets, 960 x 540 each frame they fly): its read picture
// (premultiplied, as the game's textures are) goes up as it is, not made straight for the canvas and premultiplied again
// (Switch: ~11 ms a frame with sweets out). ?webgltexold: as before
// Most frames only a few sweets fly, so only the part of their picture they cover is read and sent up, together with the part
// the last upload had them in (outside both, the picture is clear both times): their boxes (three.js, from the models), seen
// through the effect's screen camera, 3 pixels around. A first upload, or a part over half the picture, goes whole. Switch:
// 2.75 ms a frame with sweets out for the read and upload. ?sweetsfull: the whole picture each frame; ?sweetscheck: each part
// checked against a whole read (a copy of the texture kept here), mismatched pixels printed
if (globalThis.KIGL && !/noalias/.test(nx.query)) { const P = KIGL.prototype, texture = P.texture, update = P.updateTexture, direct = !/webgltexold/.test(nx.query);
  const parts = direct && !/sweetsfull/.test(nx.query) && globalThis.KISweetsEffect, check = parts && /sweetscheck/.test(nx.query), ck = { part: 0, whole: 0, bad: 0, badF: 0, area: 0 };
  if (parts) { const SP = KISweetsEffect.prototype, d0 = SP.draw; SP.draw = function (...a) { if (this.canvas) this.canvas.sweets_ = this; return d0.apply(this, a); }; }
  const boxOf = (e, x) => { const T = e.THREE; if (!T || !e.items) return null; const b = e.box3_ ||= new T.Box3(), kx = x.fw_ / 1920, ky = x.fh_ / 1080; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const it of e.items) { b.setFromObject(it.mesh); if (b.isEmpty()) continue; if (b.min.x < x0) x0 = b.min.x; if (b.max.x > x1) x1 = b.max.x; if (-b.max.y < y0) y0 = -b.max.y; if (-b.min.y > y1) y1 = -b.min.y; }
    if (x0 > x1) return [0, 0, 0, 0];
    const l = Math.max(0, Math.floor(x0 * kx) - 3), t = Math.max(0, Math.floor(y0 * ky) - 3), r = Math.min(x.fw_, Math.ceil(x1 * kx) + 3), bt = Math.min(x.fh_, Math.ceil(y1 * ky) + 3);
    return r > l && bt > t ? [l, t, r - l, bt - t] : [0, 0, 0, 0]; };
  const union = (a, b) => { if (!a[2]) return b; if (!b[2]) return a; const l = Math.min(a[0], b[0]), t = Math.min(a[1], b[1]); return [l, t, Math.max(a[0] + a[2], b[0] + b[2]) - l, Math.max(a[1] + a[3], b[1] + b[3]) - t]; };
  const mirror = (t, x, u, px) => { const m = t.mirror_ ||= new Uint8Array(x.fw_ * x.fh_ * 4); if (!u) { m.set(x.buf_); return; } for (let r = 0; r < u[3]; r++) m.set(px.subarray(r * u[2] * 4, (r + 1) * u[2] * 4), ((u[1] + r) * x.fw_ + u[0]) * 4);
    const all = x.all_ ||= new Uint8Array(x.fw_ * x.fh_ * 4); x.readRect_(0, 0, x.fw_, x.fh_, all); const a32 = new Uint32Array(all.buffer), m32 = new Uint32Array(m.buffer); let bad = 0; for (let i = 0; i < a32.length; i++) if (a32[i] !== m32[i]) bad++;
    ck.bad += bad; if (bad) ck.badF++; if (ck.part % 60 === 0) nx.print(`SWEETCHECK parts ${ck.part}, whole ${ck.whole}, mismatched pixels ${ck.bad} (in ${ck.badF} uploads), mean part ${(100 * ck.area / Math.max(1, ck.part)).toFixed(1)}% of the picture`); };
  const partFill = (g, t, x, e) => {   // false: to be filled whole
    if (t.aw_ !== x.fw_ || t.ah_ !== x.fh_ || !t.box_) return false; const cur = boxOf(e, x); if (!cur) return false; const u = union(cur, t.box_);
    if (u[2] * u[3] * 2 > x.fw_ * x.fh_) return false;
    t.box_ = cur; ck.part++; ck.area += u[2] * u[3] / (x.fw_ * x.fh_); if (!u[2]) return true;
    const n = u[2] * u[3] * 4; if (!x.rbuf_ || x.rbuf_.length < n) x.rbuf_ = new Uint8Array(Math.max(n, 1 << 16));
    x.readRect_(u[0], u[1], u[2], u[3], x.rbuf_); g.bindTexture(g.TEXTURE_2D, t.t); g.texSubRect_(u[0], u[1], u[2], u[3], x.rbuf_);
    if (check) mirror(t, x, u, x.rbuf_); return true; };
  const wholeBox = (t, x, src) => { const e = parts && src.sweets_; if (!e) return; t.box_ = boxOf(e, x); ck.whole++; if (check) mirror(t, x, null); };
  const src_ = (src) => src?.alias_ || (direct && src?.webgl_) || null;
  const fill = (g, t, x) => { x.grab_(true); g.bindTexture(g.TEXTURE_2D, t.t);
    if (t.aw_ !== x.fw_ || t.ah_ !== x.fh_) { g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, x.fw_, x.fh_, 0, g.RGBA, g.UNSIGNED_BYTE, null); t.aw_ = x.fw_; t.ah_ = x.fh_; }
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, x.fw_, x.fh_, g.RGBA, g.UNSIGNED_BYTE, x.buf_); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); };
  P.texture = function (src, o) { const x = src_(src); if (!x || x.lost_) return texture.call(this, src, o); const g = this.gl, t = { t: g.createTexture(), w: src.width, h: src.height };
    fill(g, t, x); wholeBox(t, x, src); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; };
  // a texture last filled from an alias and now from a plain canvas is made again at the canvas's size
  P.updateTexture = function (t, src, o = {}) { const x = src_(src); if (x && !x.lost_) { this.flush(); if (parts && src.sweets_ && partFill(this.gl, t, x, src.sweets_)) return; fill(this.gl, t, x); wholeBox(t, x, src); return; }
    if (!t?.aw_) return update.call(this, t, src, o); this.flush(); const g = this.gl; t.aw_ = t.ah_ = 0; g.bindTexture(g.TEXTURE_2D, t.t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !o.premultiplied);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); }; }
})();
