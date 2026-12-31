// boot.js: what index.html does, then (with ?fight=) straight into a match on a stage.
{ let was = nx.now(); globalThis.stT_ = (k) => { if (/startlog/.test(nx.query)) { const n = nx.now(); nx.print(`start: ${k} ${(n - was).toFixed(0)} ms`); was = n; } }; }
(() => {
  const html = nx.text(nx.read('index.html')), body = /<body[^>]*>([\s\S]*?)<script/.exec(html);
  document.body.innerHTML = body ? body[1].replace(/<svg[\s\S]*?<\/svg>/g, '') : '<div id="frame"><div id="stage"><canvas id="gl"></canvas><div id="ui"></div></div></div><div id="err" hidden></div>';
  stT_('page from index.html'); const gl = document.getElementById('gl'); Object.defineProperty(gl, 'width', { get: () => nx.width, set() {} }); Object.defineProperty(gl, 'height', { get: () => nx.height, set() {} });
  const q = new URLSearchParams(nx.query), defaults = { 'kiu.renderFPS': '0', 'kiu.cache.gpu': '256', 'kiu.cache.ram': '256', 'kiu.msaa': 'off', 'kiu.buttonStyle': '"nsp"' };
  // GPU texture cache: 64 MB came from the browser build (one allocation a texture ran the kernel out of records); natively a
  // fight wants ~200 MB of textures and at 64 MB re-uploads 35-60 a second all fight. Older ports saved the 64: moved up once.
  if (localStorage.getItem('nx.gpuCache256') === null) { if (localStorage.getItem('kiu.cache.gpu') === '64') localStorage.setItem('kiu.cache.gpu', '256'); localStorage.setItem('nx.gpuCache256', '1'); }
  for (const k in defaults) if (localStorage.getItem(k) === null) localStorage.setItem(k, defaults[k]);
  globalThis.seed_ = +(q.get('seed') || 0);
  // Edited finisher reactions: whether a source reaction shakes the screen (animation-edits.js sourceShake) is found by
  // playing it in a scratch fight of up to 480 frames, ~4 s of a fight's load on the Switch. The answers follow from the
  // game's data alone: those in native/shakes.json (made on the PC with ?shakegen) come with the port, others found
  // here are kept in localStorage; both only for the game build they were found with.
  // Personal options (native/personal.js: the personal zip only, never in this repository) may give nxProfile_(profile),
  // run as the profile is made, and set nxPersonal_ (no scores posted to the public leaderboards, env.js crypto.subtle); ?nopersonal leaves it out (tests)
  if (!/nopersonal/.test(nx.query) && nx.size('native/personal.js') >= 0) try { nx.run('native/personal.js'); } catch (e) { nx.print('personal.js: ' + e.message); }
 try { shakeBuild = JSON.parse(nx.text(nx.read('version.json'))).build || ''; } catch (e) {}
  globalThis.nxShakes_ = () => { const m = new Map(), add = (o) => { if (o && o.build === shakeBuild) for (const [k, v] of Object.entries(o.kinds || {})) m.set(k, v); };
    try { const f = nx.read('native/shakes.json'); if (f) add(JSON.parse(nx.text(f))); } catch (e) {} const shipped = m.size; try { add(JSON.parse(localStorage.getItem('nx.shakes') || 'null')); } catch (e) {}
    m.save_ = (k, v) => { let o = null; try { o = JSON.parse(localStorage.getItem('nx.shakes') || 'null'); } catch (e) {} if (!o || o.build !== shakeBuild) o = { build: shakeBuild, kinds: {} }; o.kinds[k] = v; try { localStorage.setItem('nx.shakes', JSON.stringify(o)); } catch (e) {} };
    m.build_ = shakeBuild; m.shipped_ = shipped; globalThis.nxShakeMap_ = m; return m; };
  // Changes to the game's scripts, made as they load; the files stay as released. The metal titles (READY, K.O., ...) are
  // hundreds of stacked layers each: made once with &bake on the PC (bake.py), then native/art/metal/*.png.
  const PATCH = { 'js/ui/input.js': [   // Nintendo prompts by letter, as host.c maps the Switch buttons (A confirms; a prompt's letter is the button to press)
      // a keyboard set read with no key down is 0 whatever has focus (each read looked for a focused text field up the page, then
      // tried every key of the set: ~3% of a fight's frame for the two sets, on the Switch where no key is ever down)
      ["    keyWord(p,assist=false) {", "    keyWord(p,assist=false) {if(!this.down.size)return 0;"],
      ["nsp: { a:'B', b:'A', x:'Y', y:'X',", "nsp: { a:'A', b:'B', x:'X', y:'Y',"],
      // the fight buttons' default on the Switch (the user's choice, 2026-12-26), the "Switch Style" preset in place of SNES Style (by letter
      // SNES Style put the light attacks on L / R): Y light punch, X heavy punch, L and ZR medium punch; B light kick, A heavy kick,
      // R and ZL medium kick. Menus keep DEFAULT_PAD (A confirms). Once (nx.padLayout) a saved layout is moved to it as well; finisher
      // shortcuts and assists on buttons it now uses are cleared (ZL / ZR held Ultra / Ultimate)
      ["const DEFAULT_STICKS = { left: 'move', right: 'finishers' };", "const DEFAULT_STICKS = { left: 'move', right: 'finishers' };const NX_PAD_ = { R: [3], L: [1], Y: [4, 7], B: [5, 6], X: [2], A: [0] };"],
      ["this.pad = load('kiu.pad', DEFAULT_PAD);", "this.pad = load('kiu.pad', Object.assign(JSON.parse(JSON.stringify(DEFAULT_PAD)), NX_PAD_));"],
      ["(localStorage.getItem('kiu.controlPreset')||'SNES')", "(localStorage.getItem('kiu.controlPreset')||'Switch')"],
      ["this.fillFinishers();Input.current = this;", "if(localStorage.getItem('nx.padLayout')!=='1'){Object.assign(this.pad,JSON.parse(JSON.stringify(NX_PAD_)));const used=new Set(Object.values(NX_PAD_).flat());for(const k of FINISHERS.concat(ASSISTS))if(Array.isArray(this.pad[k]))this.pad[k]=this.pad[k].filter(b=>!used.has(b));save('kiu.pad',this.pad);this.presetName='Switch';save('kiu.controlPreset',this.presetName);try{localStorage.setItem('nx.padLayout','1');}catch{}}this.fillFinishers();Input.current = this;"],
      ["this.pad=Object.assign(JSON.parse(JSON.stringify(DEFAULT_PAD)),assists);if(name==='Modern')Object.assign(this.pad,{R:[2],Y:[3],X:[5],L:[0],B:[1],A:[7]});this.presetName=name==='Modern'?'Modern':'SNES';", "this.pad=Object.assign(JSON.parse(JSON.stringify(DEFAULT_PAD)),assists);Object.assign(this.pad,name==='Modern'?{R:[2],Y:[3],X:[5],L:[0],B:[1],A:[7]}:JSON.parse(JSON.stringify(NX_PAD_)));this.presetName=name==='Modern'?'Modern':'Switch';"]],
    // Options > Sound > Ultimate Announcer: Original unless Dad Fighter is picked (the user's choice, 2026-12-26). The game kept only "off"
    // (no flag meant Dad Fighter once unlocked); here the flag is false for Dad Fighter, true or missing for Original
    'js/audio/dad-announcer.js': [["profile.state?.unlocks?.dadAnnouncerOff !== true", "profile.state?.unlocks?.dadAnnouncerOff === false"]],
    'js/engine/native-weather-ki2.js': [   // the rain / snow flakes in C (host.c weather2): up to 200 flakes, 16 pixels each, a frame. ?nowx: in JS
      ["for(let i=0;i<n;i++){", "const c_=/nowx/.test(nx.query)?undefined:nx.weather2(s.pool,s.mask,n,snow?1:0,base,bias,spread,shift,s.seed,count|0);if(c_!==undefined)s.seed=c_;else for(let i=0;i<n;i++){"]],
    'js/render/native-sky.js': [   // decoding and colouring in C (host.c); ?skycheck does both ways and compares
      ['const words=text=>{', 'const words=text=>{if(typeof text!=="string")return text;if(text.length){const b=nx.base64(text);return new Uint16Array(b,0,b.byteLength>>>1);}'],
      ['const ints=text=>{', 'const ints=text=>{if(typeof text!=="string")return text;'], ['const byteWords=text=>', 'const byteWords=text=>typeof text!=="string"?text:'],
      ['{base:words(f.base),spans:Int32Array.from(f.spans)}', 'f.part_?f:{base:words(f.base),spans:Int32Array.from(f.spans)}'], ['{const w=words(f.map),map=', '{if(f.part_)return[f.index,f.map];const w=words(f.map),map='],
      ['async function load(url){', 'async function load(url){const d=await skyFile_(url);if(d){const s=d.version===6?new PlanSky(d):d.version===4?new AnimatedSky(d):new Sky(d);if(globalThis.skyCheck_&&/skyfile/.test(nx.query))await skyFileCheck_(s,url,load0);return s;}return load0(url);}\nasync function load0(url){'],
      ['function expressionRender(', 'function expressionRender(base,sky,nodes,spans,time,out=new Uint16Array(base.length),values=new Uint16Array(nodes.length/3),animated=null,period=1,context={marks:new Uint32Array(nodes.length/3),epoch:0}){nx.sky(base,sky,nodes,spans,time,out,values,animated,period,context.marks,++context.epoch);if(globalThis.skyCheck_)skyCheck_(out,expressionRender0(base,sky,nodes,spans,time,undefined,undefined,animated,period));return out;}\nfunction expressionRender0('],
      ['function planRender(', 'function planRender(commands,literals,sky,animated,plan,count,time,out=new Uint16Array(PLAN_PIXELS)){nx.skyPlan(commands,literals,sky,animated,plan,count,time,out);if(globalThis.skyCheck_)skyCheck_(out,planRender0(commands,literals,sky,animated,plan,count,time));return out;}\nfunction planRender0('],
      ['function decodePlan(', 'function decodePlan(bytes,out,blocks=null,offsets=null){const n=nx.planDecode(bytes,out,blocks,offsets);if(globalThis.skyCheck_){const b=new Int32Array(out.length),m=decodePlan0(bytes,b,blocks,offsets);skyCheck_([n,...out.subarray(0,n)],[m,...b.subarray(0,m)]);}return n;}\nfunction decodePlan0('],
      ['for(let i=0;i<this.pixels.length;i++){const value=this.pixels[i],p=i*4;', 'nx.rgb555(this.pixels,rgba);for(let i=0;i<0;i++){const value=this.pixels[i],p=i*4;'],
      ...['this.period,this.pixels);', 'this.planCount,time,this.pixels);'].map((k) => [k + 'const rgba=this.image.data;for(let i=0;i<76800;i++){', k + 'const rgba=this.image.data;nx.rgb555(this.pixels.subarray(0,76800),rgba);for(let i=0;i<0;i++){'])],
    // the stages drawn in software: their loops in C (stages.js, stage.h)
    'js/render/native-stage3d-port.js': [['const api={', '({drawSprite,drawSky,renderScene}=stagesC_.ki2({camera,drawObjectGroup,animationContext,advanceObject,memory}));const api={']],
    'js/render/native-stage3d-port-ki1.js': [['const api={', '({project,drawSky,updateLayers,renderScene,drawAdditiveBackground,drawParticleShadow}=stagesC_.ki1({camera,project,drawBackgrounds,drawStageParticles,updateLayers,width:()=>W}));const api={'],
      ['for(let sy=Math.max(0,-y);sy<b[13];sy++)for(let sx=Math.max(0,-aligned);sx<Math.min(b[12],W-aligned);sx+=4){addBlock(pixels,(y+sy)*W+aligned+sx,cloud,sy*b[12]+sx);}', 'nx.cloud(pixels,cloud,Math.max(0,-y),Math.max(0,-aligned),Math.min(b[12],W-aligned),b[13],b[12],y*W+aligned,0,W);']],
    'js/render/native-stage3d-port-ki1-bridge.js': [['const nodes=state.springs.map(p=>[...p]),', 'const nodes=stagesC_.springs(state.springs,scene.fall?1:3,scene.dt,scene.damping,!!scene.fall),'], ['pass<(scene.fall?1:3);pass++', 'pass<0;pass++'],['for(let sy=skip;sy<height;sy++)for(let sx=start;sx+4<=start+available;sx+=4)packedAdd(pixels,(origin+y+sy)*W+aligned+sx-(sy-skip)*remainder,source,sy*width+sx-(sy-skip)*remainder);', 'nx.cloud(pixels,source,skip,start,start+(available&~3),height,width,(origin+y)*W+aligned,remainder,W);'],
      [' if(d[17])for(let group=0;', ' nx.canyon(pixels,scene.image,Int32Array.from(d),stride,pan);return;if(d[17])for(let group=0;']],
    'js/render/native-stage3d-port-ki2-bridge.js': [['const api={', 'const C_=stagesC_.bridge2();blit=C_.blit;panorama=C_.panorama;const api={'], ['next=nodes.map(n=>[...n]),passes=c.light?1:3;', 'passes=0,next=stagesC_.springs(nodes,c.light?1:3,c.dt,c.damping,!!c.light);'], [' for(let i=0;i<W*H;i++){if(a[i]===0x8000)continue;', ' return stagesC_.bridge2().overlayParts(a,b);for(let i=0;i<W*H;i++){if(a[i]===0x8000)continue;']],
    'js/render/native-stage3d.js': [['for(let i=0;i<76800;i++){const v=result.front.colour[i],', 'nx.alpha555(result.front.colour,result.front.alpha,d);for(let i=0;i<0;i++){const v=result.front.colour[i],'], ['for(let i=0,n=this.width*240;i<n;i++){const v=px[i],', 'nx.rgb555(px.subarray(0,this.width*240),rgba);for(let i=0,n=0;i<n;i++){const v=px[i],']],
    'js/engine/native-lamp-beam-ki2.js': [['function row(', 'function row(fb,y,left,right,colours){const c=colours.words_||=Uint16Array.from(colours),was=globalThis.skyCheck_&&fb.slice();nx.beamRow(fb,y,left,right,c);if(was){row0(was,y,left,right,colours);skyCheck_(fb,was);}}\nfunction row0(']],
    // 200 particles and 40 actors are looked through many times a frame
    'js/engine/native-stage-draw-order-ki2.js': [['function update(queue,requests){', 'function update(queue,requests){const r=update1(queue,requests);if(globalThis.skyCheck_)skyCheck_(r,update0(queue,requests));return r;}\nfunction update1(queue,requests){const next=queue.slice();let checked=false;for(const r of requests){if(!checked){validate(queue);checked=true;}const slot=r.slot,position=r.position;if(!Number.isInteger(slot)||slot<0||slot>=next.length||!Number.isInteger(position)||position<1||position>next.length)throw RangeError("Invalid actor insertion");next.splice(next.indexOf(slot),1);next.splice(position-1,0,slot);}return next;}\nfunction update0(queue,requests){']],
    // the arcade program in C (arc.js, arc.c)
    'js/engine/cpu.js': [['this.T = gen.make(this);', 'this.T = gen.make(this); if (globalThis.arcWrap_) this.T = arcWrap_(this, gen);']],
    // an actor's fields (read by the engine and the CPU players hundreds of times a frame): whole in-range fields through a
    // byte view kept on the DataView (not enumerable: copies and key lists never see it), little-endian as the DataView
    // calls; anything else the game's way
    'js/engine/native.js': [['if (!Number.isInteger(f) || f < -0x200 || f + size > 0x100 || ![1,2,4].includes(size))', 'if (!(f >= -0x200 && f + size <= 0x100) || (size !== 1 && size !== 2 && size !== 4))'],
      ['    read(f, size = 1) {', '    read(f, size = 1) { if ((f | 0) === f && f >= -0x200 && f + size <= 0x100) { const d = this.fields, b = d.u8_ || nxU8_(d), p = f + 0x200; if (size === 1) return b[p]; if (size === 2) return b[p] | b[p + 1] << 8; if (size === 4) return (b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24) >>> 0; }'],
      ['    write(f, size, n) {', '    write(f, size, n) { if ((f | 0) === f && f >= -0x200 && f + size <= 0x100 && typeof n === "number") { const d = this.fields, b = d.u8_ || nxU8_(d), p = f + 0x200; if (size === 1) { b[p] = n; return; } if (size === 2) { b[p] = n; b[p + 1] = n >> 8; return; } if (size === 4) { b[p] = n; b[p + 1] = n >> 8; b[p + 2] = n >> 16; b[p + 3] = n >> 24; return; } }']],
    'js/engine/native-stage-particles-ki2.js': [['return s.particles.filter(p=>(read(p,0)&127)===7||((read(p,0)&127)>=10&&(read(p,0)&127)<=16)).map(p=>{', 'return nx.used(s.pool).map(i=>s.particles[i]).map(p=>{'], ['for(const p of s.particles){const t=read(p,0);', 'for(const p of s.particles){const t=p.fields[0];'], ['s.particles.find(p=>!read(p,0))', 's.particles.find(p=>!p.fields[0])'], ['for(const p of s.particles)if((read(p,0)&127)===16)', 'for(const p of s.particles)if((p.fields[0]&127)===16)'],
      ['const read=(p,o,n=1)=>{', 'const read=(p,o,n=1)=>{const f=p.fields;if(n===1)return f[o]|0;if(n===2)return f[o]|f[o+1]<<8;if(n===4)return f[o]|f[o+1]<<8|f[o+2]<<16|f[o+3]<<24;'], ['const write=(p,o,n,v)=>{', 'const write=(p,o,n,v)=>{const f=p.fields;if(n===1){f[o]=v>>>0;return;}if(n===2){f[o]=v>>>0;f[o+1]=v>>>8;return;}if(n===4){f[o]=v>>>0;f[o+1]=v>>>8;f[o+2]=v>>>16;f[o+3]=v>>>24;return;}']],
    'js/engine/native-stage-actors-ki2.js': [['const read=(a,f,n=1)=>{', 'const read=(a,f,n=1)=>{const d=a.fields;if(n===1)return d[f]|0;if(n===2)return d[f]|d[f+1]<<8;if(n===4)return (d[f]|d[f+1]<<8|d[f+2]<<16|d[f+3]<<24)>>>0;'],
      // the writes too (the KI2 smoke props alone wrote ~12 fields a step each): the same bytes as the loop, v>>>(8*i) in turn
      ['const write=(a,f,n,v)=>{', 'const write=(a,f,n,v)=>{const d=a.fields;if(n===1){d[f]=v>>>0;return;}if(n===2){d[f]=v>>>0;d[f+1]=v>>>8;return;}if(n===4){d[f]=v>>>0;d[f+1]=v>>>8;d[f+2]=v>>>16;d[f+3]=v>>>24;return;}']],
    'js/render/native-stage-props.js': [
      // one projection and its two reference points serve every prop and particle of a camera position
      [' screen(view,x,z,y){', ` screen(view,x,z,y){const c=this.constants,X=Math.round(view.center*256)+KINativeCamera.origin(this.definition.camera);let m=this.seen_;if(!m||m.X!==X||m.c!==c||m.n!==this.n){globalThis.nxProjP_=null;const F=Math.fround,p=(x,z,y)=>[F(F(x)*c.scale),F(F(F(y)*c.scale)+3),F(F(z)*c.scale)],project=KINativeStage3DPortKI2Bridge.projector({constants:c},[X,this.game===1||this.n===15?0x35400:0x36000,LANE,0xE400,0,0xE400>>4,0,1966080,524288,524288,0,0,0]),ref=project(p(X,LANE,0)),side=project(p(X+0x6400,LANE,0));m=this.seen_={X,c,n:this.n,F,p,project,ref,k:(side.x-ref.x)/65536/100,P:globalThis.nxKiProjOn_?globalThis.nxProjP_:null};}
  const at=m.P?nxKiProj_(m.P,c.scale,x,z,y):m.project(m.p(x,z,y)),r={sx:at.x/65536,sy:at.y/65536-(view.sway||0),dx:(at.x-m.ref.x)/65536/m.k,dy:(at.y-m.ref.y)/65536/m.k,raw:at.depth,k:m.k};if(globalThis.skyCheck_){const o=this.screen0(view,x,z,y);skyCheck_(Float64Array.from(Object.values(r)),Float64Array.from(Object.values(o)));}return r;}
 screen0(view,x,z,y){`],
      ["flush=z=>{if(merge)this.drawParticles(gl,view,shake,e=>!drawn.has(e.slot)&&(water(e)||(e.z>LANE&&e.z>z)),drawn);};", "flush=z=>{if(!merge)return;if(!pool){pool=KINativeStageParticlesKI2.drawList(this.particlePresentation||this.particles);rest(pool);}if(!wet&&!(hi>z))return;const due=e=>!drawn.has(e.slot)&&(water(e)||(e.z>LANE&&e.z>z));due.pool_=pool;if(pool.some(due)){this.drawParticles(gl,view,shake,due,drawn);rest(pool);}};let pool=null,wet=false,hi=-Infinity;const rest=l=>{wet=false;hi=-Infinity;for(const e of l)if(!drawn.has(e.slot)){if(water(e))wet=true;else if(e.z>LANE&&e.z>hi)hi=e.z;}};"],
      // (flush: a particle is due when undrawn and water or deeper than both the lane and the prop: none is due while
      // no undrawn water is left and the deepest undrawn one is not deeper than z; the pool was walked once a prop)
      ["for(const e of this.queue?this.list.slice().sort((a,b)=>(this.paintOrder.get(a.slot)??99)-(this.paintOrder.get(b.slot)??99)):this.list){", "for(const e of this.queue?(this.sortList_===this.list&&this.sortOrder_===this.paintOrder?this.sorted_:(this.sortList_=this.list,this.sortOrder_=this.paintOrder,this.sorted_=this.list.slice().sort((a,b)=>(this.paintOrder.get(a.slot)??99)-(this.paintOrder.get(b.slot)??99)))):this.list){"],
      // (the props in paint order: sorted once a step, not once per layer; the step's list is new each step, never changed)
      ["entries=P.drawList(state).filter(include);", "entries=(include.pool_||P.drawList(state)).filter(include);"], ['let x0=320,x1=-1,y0=240,y1=-1;for(let y=0;y<240;y++)', 'let [x0,y0,x1,y1]=nx.box(fb);for(let y=0;y<0;y++)'], ['for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=fb[', 'nx.boxPixels(fb,bx,by,w,h,d);for(let y=0;y<0;y++)for(let x=0;x<w;x++){const v=fb['], ['for(let i=0;i<76800;i++){const v=this.weather.mask[i],', 'nx.rgb555(this.weather.mask,d);for(let i=0;i<0;i++){const v=this.weather.mask[i],']],
    // a quad's corners in C; plain rectangles one after another (rain: a thousand a frame) go straight there
    'js/render/gl.js': [['const d = this.data; let i = this.n * 6 * FLOATS;', 'if (!o.rotation) { nx.quadVerts(this.data, this.n++, x, y, w, h, u0, v0, u1, v1, o.shearTop || 0, o.shearBottom || 0, t === WHITE_TINT ? null : t, f === NO_FLASH ? null : f); return; } const d = this.data; let i = this.n * 6 * FLOATS;'],
      ['rect(x, y, w, h, rgba) {', 'rect(x, y, w, h, rgba) { if (this.tex === this.white && this.n && this.n < MAXQ && !this.art && !this.forceTone && !this.fl && !this.palette && !this.finish && !this.skin && !this.recolor && this.indexDiv === 8 && !this.indexAlpha && !this.sampleBounds && !this.artMode) { nx.quadVerts(this.data, this.n++, x, y, w, h, 0, 0, 1, 1, 0, 0, rgba, null); return; }'],
       // quad_: a tinted part (u, v 0..1) of a texture the same way (hud.js: its white and ramps share one texture, so they batch)
       ['    rect(x, y, w, h, rgba) {', '    quad_(tex, x, y, w, h, u0, v0, u1, v1, t, st = 0, sb = 0) { if (this.tex === tex && this.n && this.n < MAXQ && !this.art && !this.forceTone && !this.fl && !this.palette && !this.finish && !this.skin && !this.recolor && this.indexDiv === 8 && !this.indexAlpha && !this.sampleBounds && !this.artMode) { nx.quadVerts(this.data, this.n++, x, y, w, h, u0, v0, u1, v1, st, sb, t, null); return; } this.draw(tex, x, y, w, h, { sx: u0 * tex.w, sy: v0 * tex.h, sw: (u1 - u0) * tex.w, sh: (v1 - v0) * tex.h, tint: t, shearTop: st, shearBottom: sb }); }\n    rect(x, y, w, h, rgba) {'],
       // quadMix_: smoke's puffs, laid over, and its embers' glow and core, added, one after another (drawWeather): drawn as gl.js
       // draws them, in one batch where gl.js began one at each change (268 a frame in heavy smoke, 1/3 of its cost). The batch
       // is laid over (ONE, ONE_MINUS_SRC_ALPHA); an added quad gives alpha 0, so that it adds all the same (premultiplied: its
       // colour + what is there), and a second texture is read from unit 1 (flash.b -1 added, -2 the second texture, -3 both:
       // shaders/sprite.frag, gfx_null.c). Quads already there in an added batch are marked added when a laid-over one comes, unless
       // one has a flash; anything else it cannot batch goes to draw()
       ['    quad_(tex, x, y, w, h, u0, v0, u1, v1, t, st = 0, sb = 0) {', '    quadMix_(tex, x, y, w, h, t, add) { if (!this.n || this.n >= MAXQ || this.art || this.forceTone || this.fl || this.palette || this.finish || this.skin || this.recolor || this.indexDiv !== 8 || this.indexAlpha || this.sampleBounds || this.artMode || (tex !== this.tex && this.tex1_ && this.tex1_ !== tex)) { this.draw(tex, x, y, w, h, { tint: t, add }); return; } let k = tex === this.tex ? 0 : 2; if (add && !this.add) k |= 1; else if (!add && this.add) { const d = this.data, e = this.n * 6 * FLOATS; for (let i = 8; i < e; i += FLOATS) if (d[i] || d[i + 1] || d[i + 3] || (d[i + 2] && d[i + 2] !== -2)) { this.draw(tex, x, y, w, h, { tint: t, add }); return; } for (let i = 10; i < e; i += FLOATS) d[i] = d[i] === -2 ? -3 : -1; this.add = false; this.mixBlend_ = true; } if (k & 2) this.tex1_ = tex; nx.quadVerts(this.data, this.n++, x, y, w, h, 0, 0, 1, 1, 0, 0, t, k ? MIXF_[k] : null); }\n    quad_(tex, x, y, w, h, u0, v0, u1, v1, t, st = 0, sb = 0) {'],
       ['const WHITE_TINT=[1,1,1,1],NO_FLASH=[0,0,0,0],GRAY_FLASH=[-1,0,0,0];', 'const WHITE_TINT=[1,1,1,1],NO_FLASH=[0,0,0,0],GRAY_FLASH=[-1,0,0,0],MIXF_=[null,[0,0,-1,0],[0,0,-2,0],[0,0,-3,0]];'],
       ['gl.bindTexture(gl.TEXTURE_2D,(this.palette||this.white).t)', 'gl.bindTexture(gl.TEXTURE_2D,(this.tex1_&&!this.palette?this.tex1_:this.palette||this.white).t);if(this.mixBlend_)gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)'],
       ['gl.drawArrays(gl.TRIANGLES, 0, this.n * 6);', 'gl.drawArrays(gl.TRIANGLES, 0, this.n * 6); this.tex1_ = null; this.mixBlend_ = false;'], ['this.n = 0; this.tex = null; this.art=art;', 'this.n = 0; this.tex = null; this.tex1_ = null; this.mixBlend_ = false; this.art=art;']],
    'js/ui/splash.js': [],
    'js/main.js': [['app.metaProfile=new KIMetaProfile.Profile(arcadeStorage);', 'app.metaProfile=new KIMetaProfile.Profile(arcadeStorage);globalThis.nxProfile_?.(app.metaProfile);']],
    'js/engine/animation-edits.js': [['const sourceShakeCache=new Map();', 'const sourceShakeCache=globalThis.nxShakes_?.()||new Map();'], ['sourceShakeCache.set(key,kind);return kind;', 'sourceShakeCache.set(key,kind);sourceShakeCache.save_?.(key,kind);return kind;']],
    // Direct Stream (fighter art read from the arcade disk images): the frame decoders in C (host.c artFrame), with the
    // same checks; a whole fighter took ~4 s in script on the Switch, every time the select cursor met a new one
    'js/render/direct-stream.js': [
      ['function decodeFrame(blk,off,pal){', "function decodeFrame(blk,off,pal){if(!globalThis.dsJs_){const r_=nx.artFrame(blk,off,pal.flat_||=Uint8Array.from(pal.flat()),0);if(!r_)throw Error('not a frame');return {x:r_[0],y:r_[1],w:r_[2],h:r_[3],rgba:new Uint8ClampedArray(r_[4])};}"],
      ['function decodeAdditive(blk,off,ramp){', "function decodeAdditive(blk,off,ramp){if(!globalThis.dsJs_){const r_=nx.artFrame(blk,off,ramp.flat_||=Uint8Array.from(ramp.flat()),1);if(!r_)throw Error('not a frame');return {x:r_[0],y:r_[1],w:r_[2],h:r_[3],blend:'add',rgba:new Uint8ClampedArray(r_[4])};}"]],
    // Slowdown Guard: here a frame of half a second or more is a load (files read from the SD card, a texture pack
    // unpacked), not a game that keeps running slowly, so it starts the guard's 2 s window over, a little later
    'js/ui/perf-guard.js': [['if(gap>=500&&document.hasFocus?.()===false){this.reset(now);return;}', 'if(gap>=500){this.reset(now+1000);return;}']],
    // the title's logo: its finished layers are pictures made on the PC (&bake), the shapes are still the font's
    'js/ui/title-fx.js': [
      // the colour sweep: the metal, solid left of the soft edge and fading across it (32 strips), drawn straight on rather than
      // copied into a 1440 x 1080 canvas, cut by a gradient and sent again each frame (~18 ms a frame on the Switch)
      ["cg.globalCompositeOperation = 'source-over'; cg.clearRect(0, 0, W, H); cg.drawImage(this.metal, 0, 0);\n          const m = cg.createLinearGradient(ex - soft, 0, ex, 0); m.addColorStop(0, '#000'); m.addColorStop(1, '#0000');\n          cg.globalCompositeOperation = 'destination-in'; cg.fillStyle = m; cg.fillRect(0, 0, W, H); c.drawImage(this.colorCv, 0, 0);", "{ const s0 = ex - soft, ga = c.globalAlpha, n = 32; if (s0 > 0) c.drawImage(this.metal, 0, 0, Math.min(W, s0), H, 0, 0, Math.min(W, s0), H); for (let i = 0; i < n; i++) { const l = Math.max(0, s0 + soft * i / n), r = Math.min(W, s0 + soft * (i + 1) / n); if (r <= l) continue; c.globalAlpha = ga * (1 - (i + .5) / n); c.drawImage(this.metal, l, 0, r - l, H, l, 0, r - l, H); } c.globalAlpha = ga; }"],['const f = this.fire, cool = .36 / (heat * heat);', 'const f = this.fire, cool = .36 / (heat * heat); nx.fire(f, FW, FH, cool, this.pal_ ||= Uint8Array.from(PAL.flatMap((q) => [...q])), this.fireImg.data); this.fireCtx.putImageData(this.fireImg, 0, 0); return;'], ['loadFont().then((f) => {', 'loadFont().then(async (f) => { await globalThis.titleReady_;'], ['this.font = f; this.layout(); })', 'this.font = f; const l = globalThis.titleArt_?.(); if (l && this.cv.width === 1440) quick = true; this.layout(); if (quick) { for (const k of ["metal", "chrome", "word", "black"]) this[k] = l[k]; this.letters.forEach((L, i) => { L.cv = l["letter" + i]; }); quick = false; } globalThis.titleMade_?.(this); })'],
      ['  function makeClouds(W, H, seed) {', '  let quick = false;\n  function makeClouds(W, H, seed) { if (quick) return document.createElement("canvas");'], ['  function texture(cv, clip, clouds, alpha) {', '  function texture(cv, clip, clouds, alpha) { if (quick) return;'], ['  function block(cv, shape, o) {', '  function block(cv, shape, o) { if (quick) return;'],
      ['  function rim(layer, mask, dx, dy, blur, color) {', '  function rim(layer, mask, dx, dy, blur, color) { if (quick) return document.createElement("canvas");'], ['{ scale = 14, bands = true, contrast = 2.4 } = {}) {', '{ scale = 14, bands = true, contrast = 2.4 } = {}) { if (quick) return document.createElement("canvas");'],
      ["const layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };", "const layer = () => { const c = document.createElement('canvas'); if (quick && !(c.width = 4, c.height = 4, 0)) return c; c.width = W; c.height = H; return c; };"], ["this.glintCv = layer(); this.colorCv = layer();", "this.glintCv = layer(); quick && (this.colorCv = document.createElement('canvas'), this.colorCv.width = W, this.colorCv.height = H); if (!quick) this.colorCv = layer();"]],
    'js/game/native-test.js': [
      // &seed=N (tests): every match starts from that seed, so two runs of a CPU fight play the same fight
      ['matchSeed(){const FIXED=0x12345678;', 'matchSeed(){const FIXED=0x12345678;if(globalThis.seed_)return globalThis.seed_>>>0;'],
      // cloudWind's measure of an animated sky's drift: ~900k pixel reads, a half-second hitch as the fight starts; in C
      ['let total=0,pairs=0;\n   for(let f=0;f+1<frames&&f<8;f++){let best=0,bd=Infinity;for(let dx=-12;dx<=12;dx++){let d=0;for(let y=0;y<H;y+=4)for(let x=20;x<W-20;x+=2){const a=lum(A[f*W*H+y*W+x]),b=lum(A[(f+1)*W*H+y*W+x+dx]);d+=(a-b)*(a-b);}if(d<bd){bd=d;best=dx;}}total+=best;pairs++;}', 'let total=0,pairs=0;const cs_=A.BYTES_PER_ELEMENT===2?nx.cloudShift(A,W,H,frames):undefined;if(cs_){total=cs_[0];pairs=cs_[1];}else\n   for(let f=0;f+1<frames&&f<8;f++){let best=0,bd=Infinity;for(let dx=-12;dx<=12;dx++){let d=0;for(let y=0;y<H;y+=4)for(let x=20;x<W-20;x+=2){const a=lum(A[f*W*H+y*W+x]),b=lum(A[(f+1)*W*H+y*W+x+dx]);d+=(a-b)*(a-b);}if(d<bd){bd=d;best=dx;}}total+=best;pairs++;}'], ['function metalTitle(img,', "function metalTitle(img,o={}){return globalThis.metal_(globalThis.metalKey_(img.src),()=>metalMade(img,o));}\nfunction metalMade(img,"],
    ['function bannerTitle(text){', "globalThis.bake_={metalTitle,bannerTitle,READY:{cuts:READY_CUTS,height:READY_ART_H},TITLE_ART};\nfunction bannerTitle(text){return globalThis.metal_('banner-'+text.replace(/ /g,'-'),()=>{const c=bannerMade(text);return c&&[c];})?.[0]??null;}\nfunction bannerMade(text){"]] };
  // 555 pictures to RGBA a frame at a time: in C (the arcade boards' screen, 2D stage frames, ring-outs)
  const rgb_ = (src, dst, head) => [head, `if(${src} instanceof Uint16Array)nx.rgb555(${src}.subarray(${src === 'src' ? 'base,base+76800' : '0,76800'}),${dst});else ` + head];
  (PATCH['js/game/arcade.js'] ||= []).push(rgb_('src', 'this.fb', 'for(let i=0;i<76800;i++){const v=src[base+i],p=i*4;this.fb[p]='));
  (PATCH['js/render/native-stage-motion.js'] ||= []).push(rgb_('pixels', 'rgba', 'for(let i=0;i<76800;i++){const v=pixels[i],p=i*4;rgba[p]='));
  // a fight's texture set: the steps that each took a long frame (up to 1.2 s on the Switch) a frame apart, so the VS screen keeps
  // moving; and no custom-art lookups (two regexps per texture) while no custom art folder is chosen
  // The Ultimate ladder's portal art (ultimate-ladder.js portalArt: a spiral of 2100 glows, four 1920 x 1080 tears) took 1.6 s of canvas painting
  // on the Switch at every visit of the ladder, after every fight. It is painted once and kept (one game's at a time, 40 MB), and its pixels
  // are saved gzipped to native/portal<game>.gz on a worker; a later session reads and unpacks that on a worker and leaves the portal out
  // for the few frames that takes. The file is keyed by the hash of ultimate-ladder.js. ?noportal: painted at every visit, as the game does;
  // ?portalcheck: also paints it and compares with the file.
  if (!/noportal/.test(nx.query)) {
    let kept = null, fileKey = null;
    const MAGIC = 0x3150494b, name = (game) => `native/portal${game}.gz`;
    const keyOf = () => fileKey ??= parseInt(nx.hash(nx.read('js/ui/ultimate-ladder.js') || new ArrayBuffer(0)).slice(-8), 16) >>> 0;   // in C: the script's own hash loop took 76 ms of the ladder's opening on the Switch
    const drop = () => { if (kept?.art) { const a = kept.art; for (const t of [a.spiral, a.glow, a.shade, ...a.cracks]) kept.gl.free(t); } kept = null; };
    // the file: magic, key, piece count, then width and height of each piece (u32), then the pieces' RGBA in order
    const pack = (pieces) => { let n = 12 + pieces.length * 8; for (const p of pieces) n += p.px.length; const b = new Uint8Array(n), u = new DataView(b.buffer); u.setUint32(0, MAGIC, true); u.setUint32(4, keyOf(), true); u.setUint32(8, pieces.length, true);
      let at = 12 + pieces.length * 8; pieces.forEach((p, i) => { u.setUint32(12 + i * 8, p.w, true); u.setUint32(16 + i * 8, p.h, true); b.set(p.px, at); at += p.px.length; }); return b; };
    const unpack = (buf) => { if (!buf || buf.byteLength < 12) return null; const u = new DataView(buf), n = u.getUint32(8, true); if (u.getUint32(0, true) !== MAGIC || u.getUint32(4, true) !== keyOf() || n !== 7) return null;
      const out = []; let at = 12 + n * 8; for (let i = 0; i < n; i++) { const w = u.getUint32(12 + i * 8, true), h = u.getUint32(16 + i * 8, true); if (at + w * h * 4 > buf.byteLength) return null; out.push({ w, h, px: new Uint8Array(buf, at, w * h * 4) }); at += w * h * 4; } return out; };
    const paint = (gl, game, portalArt, pieces) => portalArt({ texture: (c) => { pieces?.push({ w: c.width, h: c.height, px: new Uint8Array(c.pixels.buffer, c.pixels.byteOffset, c.pixels.byteLength).slice() }); return gl.texture(c); } }, game);
    // the canvas gets a view of the file's bytes (env.js Canvas px_): a Uint8Array set into its Uint8ClampedArray went one value
    // at a time in QuickJS (40 MB: 1.8 s on the Switch as the ladder came up)
    // One piece a frame (the seven together, 40 MB, were 51 ms of uploads in one frame on the Switch); the ladder shows none until
    // the last is up, as while the file is read. Given up (and what is up freed) when another game's portal is asked for meanwhile
    const fromPieces = async (gl, game, p, k) => { const tex = []; for (const { w, h, px } of p) { if (tex.length) await new Promise((ok) => requestAnimationFrame(ok)); if (kept !== k) { for (const t of tex) gl.free(t); return null; }
        const c = document.createElement('canvas'); c.width = w; c.height = h; c.px_ = new Uint8ClampedArray(px.buffer, px.byteOffset, px.byteLength); tex.push(gl.texture(c)); }
      return { spiral: tex[0], glow: tex[1], shade: tex[2], cracks: tex.slice(3), base: { 1: '#07010a', 2: '#090100' }[game], kept_: true }; };
    globalThis.portalArt_ = (gl, game, portalArt) => {
      if (kept && kept.gl === gl && kept.game === game) return kept.art;
      if (kept && kept.gl === gl) drop(); else kept = null;
      const k = kept = { gl, game, art: null };
      (async () => {
        const raw = await readAsync_(name(game)); let p = null;
        if (raw) { try { p = unpack(await gunzipAsync_(raw)); } catch { p = null; } }
        if (kept !== k) return;
        if (p) { const art = await fromPieces(gl, game, p, k); if (!art) return; k.art = art; if (/portalcheck/.test(nx.query)) { const q = []; const a = paint({ texture: () => null, free: () => {} }, game, portalArt, q); nx.print('PORTALCHECK game ' + game + ': ' + q.map((x, i) => x.w + 'x' + x.h + ' ' + (x.w === p[i].w && x.h === p[i].h && nx.differ(x.px, p[i].px) === -1 ? 'same' : 'DIFFERENT')).join(', ')); } return; }
        const pieces = []; const a = paint(gl, game, portalArt, pieces); a.kept_ = true; k.art = a;
        nx.print('portal art ' + game + (await saveGz_(name(game), pack(pieces).buffer) ? ' saved' : ' not saved'));
      })();
      return null;
    };
    (PATCH['js/ui/ultimate-ladder.js'] ||= []).push(["function freeArt(gl, art) { if (!art) return;", "function freeArt(gl, art) { if (!art || art.kept_) return;"]);
    (PATCH['js/ui/ultimate-ladder.js'] ||= []).push(["drawPortal(gl, this.art ||= portalArt(gl, me.game), level,", "if (this.art ||= portalArt_(gl, me.game, portalArt)) drawPortal(gl, this.art, level,"]);
  }
  // KI1 3D stages: decode() read its tables 16 bits a call (sky atlas, layer frames, textures, ramps): 670 ms on the Switch while
  // a fight starts. Whole runs are copied at once (u16s_, which falls back to the game's reads when out of range); the Sky Stage's 50
  // run-length sky frames are unpacked in C (nx.rle3, as the bridges). ?ki1slow: as before
  if (!/ki1slow/.test(nx.query)) {
  // KI1 sprite frames (the 3D stages' chunks and the bridges' planks, ropes, torches): each row's runs parsed from the bytes directly
  // instead of a DataView call and a closure a byte; the same objects in the same order. null when a read would leave the buffer (or,
  // strict, a row is empty, which the 3D port throws on): the game's own loop then runs, errors included.
  globalThis.ki1Rows_ = (b, p, h, lim, strict) => { const L = b.length, seg = [], add = []; let row = p, sh = 0;
    for (let y = 0; y < h; y++) { if (row < 0 || row >= L) return null; if (row + 1 < lim) sh = y + 1; const end = row + b[row], runs = []; if (end <= row && strict) return null;
      for (let q = row + 1; q < end;) { if (q + 2 >= L) return null; const flags = b[q], skip = b[q + 1], n = b[q + 2]; q += 3; if (q + n > L) return null; const colours = []; for (let i = 0; i < n; i++) colours.push(b[q + i] >> 1); runs.push({ flags, skip, colours }); q += n; }
      seg.push(runs); row = end; }
    row = p; for (let y = 0; y < h; y++) { if (row >= L) return null; const end = row + b[row], runs = []; if (end > L) return null; let q = row + 1;
      while (q < end) { const skip = b[q++], colours = []; while (q < end) { const code = b[q++]; if (!code) break; for (let k = 0; k < (code & 7) + 1; k++) colours.push(code >> 3); } runs.push({ skip, colours }); }
      add.push(runs); row = end; }
    return { seg, add, sh }; };
  if (!/ki1js/.test(nx.query)) { const js = ki1Rows_; globalThis.ki1Rows_ = (b, p, h, lim, strict) => { const r = nx.ki1Rows(b, p, h, lim, strict); return r ? { seg: r[0], add: r[1], sh: r[2] } : js(b, p, h, lim, strict); }; }   // the same in C (host.c js_ki1_rows); ?ki1js: the script above
  (PATCH['js/render/native-stage3d-port-ki1-bridge.js'] ||= []).push(['function frame(a){const width=r.u16(a+4),height=r.u16(a+6),segments=[];', 'function frame(a){{const F_=ki1Rows_(bytes,o(a+8),r.u16(a+6),Infinity,false);if(F_)return{additiveSegments:F_.add,sourceOffset:a-0x88000000,x:r.i16(a),y:r.i16(a+2),width:r.u16(a+4),height:r.u16(a+6),segments:F_.seg};}const width=r.u16(a+4),height=r.u16(a+6),segments=[];']);
  }
  if (!/ki1slow/.test(nx.query)) for (const r of [["function decode(input){const r=memory(input),", "function decode(input){const B_=input.ram2||input,o_=a=>(a>>>0)-0x88000000,r=memory(input),"], ["Uint16Array.from({length:(fields[3]+4)*fields[2]},(_,k)=>r.u16(skyBase+fields[5]+8+k*2))", "u16s_(B_,o_(skyBase+fields[5]+8),(fields[3]+4)*fields[2],()=>Uint16Array.from({length:(fields[3]+4)*fields[2]},(_,k)=>r.u16(skyBase+fields[5]+8+k*2)))"], ["Uint16Array.from({length:atlasLength},(_,i)=>r.u16(skyBase+i*2))", "u16s_(B_,o_(skyBase),atlasLength,()=>Uint16Array.from({length:atlasLength},(_,i)=>r.u16(skyBase+i*2)))"], ["Uint16Array.from({length:record[3]*record[4]},(_,k)=>r.u16(ptr+8+k*2))", "u16s_(B_,o_(ptr+8),record[3]*record[4],()=>Uint16Array.from({length:record[3]*record[4]},(_,k)=>r.u16(ptr+8+k*2)))"], ["Uint16Array.from({length:4096},(_,i)=>r.u16(a+8+i*2))", "u16s_(B_,o_(a+8),4096,()=>Uint16Array.from({length:4096},(_,i)=>r.u16(a+8+i*2)))"], ["for(let i=-2048;i<2112;i++)ramp[i]=r.u16(a+i*2);", "{const v_=u16s_(B_,o_(a-4096),4160,()=>null);if(v_)for(let i=-2048;i<2112;i++)ramp[i]=v_[i+2048];else for(let i=-2048;i<2112;i++)ramp[i]=r.u16(a+i*2);}"], ["const pixels=new Uint16Array(38400);while(i<pixels.length){", "const pixels=new Uint16Array(38400);if(nx.rle3(B_,o_(a),pixels))return pixels;while(i<pixels.length){"], ["function memory(input){const b=input.ram2||input,d=new DataView(b.buffer,b.byteOffset,b.byteLength),o=a=>(a>>>0)-0x88000000;return {i32:", "function memory(input){const b=input.ram2||input,d=new DataView(b.buffer,b.byteOffset,b.byteLength),o=a=>(a>>>0)-0x88000000;return {b_:b,i32:"], ["return Uint16Array.from({length:320*51},(_,j)=>r.u16(a+8+j*2));", "return u16s_(r.b_,(a+8>>>0)-0x88000000,320*51,()=>Uint16Array.from({length:320*51},(_,j)=>r.u16(a+8+j*2)));"], ["if(w>1024||h>1024)throw new Error('Invalid KI1 sprite size');let row=a+8;", "if(w>1024||h>1024)throw new Error('Invalid KI1 sprite size');{const F_=ki1Rows_(r.b_,(a+8>>>0)-0x88000000,h,shadowLimit-0x88000000,true);if(F_){frames.push({x:r.i16(a),y:r.i16(a+2),width:w,height:h,segments:F_.seg,additiveSegments:F_.add,shadowHeight:F_.sh});continue;}}let row=a+8;"]]) (PATCH['js/render/native-stage3d-port-ki1.js'] ||= []).push(r);
  // the title's sparks after Start (hundreds of 2.4 px squares a frame, one quad and one draw each): one batch (env.js rects_). ?nosparkbatch: one by one
  if (!/nosparkbatch/.test(nx.query)) (PATCH['js/ui/title-fx.js'] ||= []).push(["this.sparks = this.sparks.filter((s) => { s.life += dt; if (s.life > .7) return false; s.vy += 600 * dt; s.x += s.vx * dt; s.y += s.vy * dt; c.globalAlpha = 1 - s.life / .7; c.fillRect(s.x, s.y, 2.4, 2.4); return true; });", "const R_ = c.rects_ ? [] : null; this.sparks = this.sparks.filter((s) => { s.life += dt; if (s.life > .7) return false; s.vy += 600 * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (R_) R_.push(s.x, s.y, 2.4, 2.4, 1 - s.life / .7); else { c.globalAlpha = 1 - s.life / .7; c.fillRect(s.x, s.y, 2.4, 2.4); } return true; }); if (R_) c.rects_(R_);"]);
  // Rain over a fight (native-test.js drawWeather: ~530 streaks a frame on ki2:1, each a gl.rect with its own options and tint):
  // the streaks are gathered and drawn by gl.rects_, which writes the same vertices draw() would (first one and full batches
  // through draw itself). ?norainbatch: one by one
  if (!/norainbatch/.test(nx.query)) { for (const r of [["subtractRect(x,y,w,h,rgba) {", "rects_(r, rgba) { const o = { tint: rgba }, f = Float64Array.from(r), n = f.length >> 2; for (let k = 0; k < n;) { if (!k || this.n >= MAXQ || this.tex !== this.white) { this.draw(this.white, f[k * 4], f[k * 4 + 1], f[k * 4 + 2], f[k * 4 + 3], o); k++; continue; } const m = nx.quadRun(this.data, this.n, f, k, rgba[0], rgba[1], rgba[2], rgba[3]); if (!m) { this.draw(this.white, f[k * 4], f[k * 4 + 1], f[k * 4 + 2], f[k * 4 + 3], o); k++; continue; } this.n += m; k += m; } }\n    subtractRect(x,y,w,h,rgba) {"]]) (PATCH['js/render/gl.js'] ||= []).push(r); for (const r of [["for(let j=0;j<steps;j++)gl.rect(x-lean*(1-j/steps),y-len+j*len/steps,w2,len/steps+1,[0.75,0.82,0.95,layer?0.55:0.35]);continue;}", "for(let j=0;j<steps;j++)if(R_)R_.push(x-lean*(1-j/steps),y-len+j*len/steps,w2,len/steps+1);else gl.rect(x-lean*(1-j/steps),y-len+j*len/steps,w2,len/steps+1,[0.75,0.82,0.95,layer?0.55:0.35]);continue;}"], ["gl.draw(gl.roundParticle(),x-f.r/2,y-f.r/2,f.r,f.r,{tint:[1,1,1,f.a]});}", "gl.draw(gl.roundParticle(),x-f.r/2,y-f.r/2,f.r,f.r,{tint:[1,1,1,f.a]});}if(R_?.length)gl.rects_(R_,[0.75,0.82,0.95,layer?0.55:0.35]);"], ["const flakes=state.layers[layer],n=Math.round(", "const R_=globalThis.rainOne_?null:[],flakes=state.layers[layer],n=Math.round("]]) (PATCH['js/game/native-test.js'] ||= []).push(r); }
  // KI2 stage particles' draw list (an object of up to 19 fields per live particle, every frame: ~13% of a ki2:1 frame on the Switch)
  // made in C (host.c js_ki2_draw), the same objects; globalThis.ki2DrawJs_ (or ?ki2drawjs) runs the script
  if (/ki2drawjs/.test(nx.query)) globalThis.ki2DrawJs_ = true; (PATCH['js/engine/native-stage-particles-ki2.js'] ||= []).push(["function drawList(s,context={}){", "function drawList(s,context={}){if(!globalThis.ki2DrawJs_)return nx.ki2Draw(s.pool,context.rawDepth,context.specialChunk||200,context.characterChunk||166,context.order||0);"]);
  globalThis.nextFrame_ = () => new Promise((ok) => requestAnimationFrame(() => ok()));
  (PATCH['js/render/texture-source.js'] ||= []).push(["function blob(url){return sources[mode(url)]", "function blob(url){if(!sources.original.size&&!sources.upscale.size)return null;return sources[mode(url)]"]);
  (PATCH['js/render/textures.js'] ||= []).push(["if(DS?.enabled)await DS.load(entries.map(e=>e.url));", "await nextFrame_();if(DS?.enabled)await DS.load(entries.map(e=>e.url));await nextFrame_();"]);
  // Options > Display > Overlays (scanlines / CRT, videoFx_ below): off unless chosen on the Switch, whose LCD and HD screens want the clear
  // picture. The game writes its default (scanlines) back at every start, so a saved value can't tell a choice from that default: the
  // port keeps its own, kiu.videoEffect.nx
  (PATCH['js/main.js'] ||= []).push(["try{localStorage.setItem('kiu.videoEffect',value);}catch{}", "try{localStorage.setItem('kiu.videoEffect.nx',value);}catch{}"],
    ["let videoEffect='scanlines';try{videoEffect=localStorage.getItem('kiu.videoEffect')||'scanlines';}catch{}", "let videoEffect='off';try{videoEffect=localStorage.getItem('kiu.videoEffect.nx')||'off';}catch{}"]);
  // the HUD's pips and skulls (hud.js draws them): the game rebuilds the meter row's HTML whenever its key changes - every 4 frames
  // for Spinal (the skulls' animation frame is in the key, and for KI2 the row holds the vector super meter too) - and hud.js read
  // the pips back with querySelectorAll, which parses that HTML: 4 ms a frame on the Switch in a Spinal fight (44 -> 54 fps).
  // The game hands hud.js what it built them from instead; the HTML is still set, and never parsed in a fight. ?pipsdom: as before
  if (!/pipsdom/.test(nx.query)) (PATCH['js/game/native-test.js'] ||= []).push(["const key=game+':'+(pips?pips.count+'/'+pips.max:'')+':'", "p.pipsNx_=pips?{count:pips.count,max:pips.max,spinal,skullURL}:null;const key=game+':'+(pips?pips.count+'/'+pips.max:'')+':'"]);
  // world.context(i): a fresh 57-field object for every fighter, projectile and effect, ~13 a world step (17 us each on the PC).
  // The same object, made cheaper: its six callbacks are made once per world and side (kept in a WeakMap, not on the world,
  // so a copy of a world never shares them); movementLocked / roundTransition loop over the two fighters instead of
  // slice().some(); no throwaway {} for the spreads. ?ctxold: as the game does it
  if (!/ctxold/.test(nx.query)) {
    const fns_ = new WeakMap(); globalThis.__nxE0 = Object.freeze({});
    globalThis.__nxCtxFns = (w, side) => { let m = fns_.get(w); if (!m) fns_.set(w, m = new Map()); let f = m.get(side); if (!f) m.set(side, f = {
      random: () => w.random(), randomState: () => w.seed,
      spawn: (a) => { globalThis.KINativeProjectileRules?.tag(a, w.actors[side]); if (w.options.onFighterCue) a.cueMove = w.actors[side]?.cueMove; const slot = w.projectiles.add(a); globalThis.KINativeSantaOrchid?.projectile(w, a); return slot; },
      checkKO: (index) => w.checkKO(index), onProjectileError: (index, error) => { w.errors[side] = 'Actor ' + index + ': ' + String(error.message || error); }, onEvents: (events) => w.emit(events) }); return f; };
    (PATCH['js/engine/native-world.js'] ||= []).push(
      ["movementLocked(){return !this.training&&(this.match.phase==='intro'||this.actors.slice(0,2).some((a,i)=>a.read(0x8F)&&!a.read(0x54,2)&&(a.defeatedDown||this.match.knockedOut[i])));}",
       "movementLocked(){if(this.training)return false;if(this.match.phase==='intro')return true;const L=this.actors,n=L.length<2?L.length:2;for(let i=0;i<n;i++){const a=L[i];if(a.read(0x8F)&&!a.read(0x54,2)&&(a.defeatedDown||this.match.knockedOut[i]))return true;}return false;}"],
      ["roundTransition(){return !this.training&&(this.match.phase==='bar-break'||this.actors.slice(0,2).some(a=>!a.read(0x8F)&&!a.read(0x54,2)));}",
       "roundTransition(){if(this.training)return false;if(this.match.phase==='bar-break')return true;const L=this.actors,n=L.length<2?L.length:2;for(let i=0;i<n;i++){const a=L[i];if(!a.read(0x8F)&&!a.read(0x54,2))return true;}return false;}"],
      ["threat=this.actors[actor.read(0x5E)-1];", "threat=this.actors[actor.read(0x5E)-1],F_=__nxCtxFns(this,side);"],
      [":{}),hitstop:", ":__nxE0),hitstop:"], ["edge||0)*256}:{}),", "edge||0)*256}:__nxE0),"],
      ["roundEnded:!this.training&&['finish','over'].includes(this.match.phase)", "roundEnded:!this.training&&(this.match.phase==='finish'||this.match.phase==='over')"],
      ["random:()=>this.random(),randomState:()=>this.seed,spawn:a=>{globalThis.KINativeProjectileRules?.tag(a,this.actors[side]);if(this.options.onFighterCue)a.cueMove=this.actors[side]?.cueMove;const slot=this.projectiles.add(a);globalThis.KINativeSantaOrchid?.projectile(this,a);return slot;},checkKO:index=>this.checkKO(index),",
       "random:F_.random,randomState:F_.randomState,spawn:F_.spawn,checkKO:F_.checkKO,"],
      ["onProjectileError:(index,error)=>{this.errors[side]='Actor '+index+': '+String(error.message||error);},onArtStream:this.options.onArtStream,onEvents:events=>this.emit(events)};",
       "onProjectileError:F_.onProjectileError,onArtStream:this.options.onArtStream,onEvents:F_.onEvents};"]); }
  // KI2 stage actors (native-stage-actors-ki2.js step): each step looked up slots 2-39 one by one with state.actors.find, and the
  // draw list made an array per actor to test its type. A slot index instead (kept per actor list in a WeakMap, rebuilt when the
  // list grows: actors are only ever pushed; a stale hit falls back to find) and plain comparisons. ?propsold: as the game does it
  globalThis.nxKi2C_ = !!nx.ki2Move && !/ki2js/.test(nx.query);
  if (!/propsold/.test(nx.query)) (PATCH['js/engine/native-stage-actors-ki2.js'] ||= []).push(
    ["  function step(state,context={}){", "  const slotMaps_=new WeakMap(),notCtl_=t=>t!==0x24&&t!==0x34&&t!==0x37,bySlot_=(state,slot)=>{const L=state.actors;let m=slotMaps_.get(L);if(!m||m.n!==L.length){m={n:L.length,a:[]};for(let i=0;i<L.length;i++){const x=L[i];if(m.a[x.slot]===undefined)m.a[x.slot]=i;}slotMaps_.set(L,m);}const i=m.a[slot];if(i===undefined)return undefined;const x=L[i];if(x&&x.slot===slot)return x;slotMaps_.delete(L);return L.find(a=>a.slot===slot);};  function step(state,context={}){"],
    ["const a=state.actors.find(a=>a.slot===slot);", "const a=bySlot_(state,slot);"],
    ["      a=state.actors.find(a=>a.slot===slot);", "      a=bySlot_(state,slot);"],
    ["const next=state.actors.find(b=>b.slot===a.slot+1);", "const next=bySlot_(state,a.slot+1);"],
    ["![0x24,0x34,0x37].includes(read(a,0))", "notCtl_(read(a,0))"],
    // move(), vertical() and the end of smoke() (the KI2 smoke props: Glacius has dozens) in C on the actor's bytes, host.c ki2Move /
    // ki2Vertical / ki2SmokeTail: the same integer steps, so the same bytes. ?ki2js: in script
    ["function vertical(a){", "function vertical(a){if(nxKi2C_&&nx.ki2Vertical(a.fields))return;"], ["function move(a){", "function move(a){if(nxKi2C_&&nx.ki2Move(a.fields))return;"],
    ["write(a,0x5a,2,read(a,0x5a,2)+128);", "if(nxKi2C_&&nx.ki2SmokeTail(a.fields,state.clock))return;write(a,0x5a,2,read(a,0x5a,2)+128);"],
    // the draw list's fields read straight from the actor's bytes (the same values read() gives: fields is a 256-byte array)
    ["slot:a.slot,type:read(a,0),projectionMode:read(a,1),bank:read(a,0x55),fade:read(a,0x97),chunk:read(a,0x34,2),frame:read(a,0x14),palette:read(a,0x8c),x:read(a,4,4)|0,z:read(a,8,4)|0,y:read(a,12,4)|0,flip:s8(read(a,0x24))<0,order:read(a,0x54),priority:read(a,0xac),scaleX:read(a,0x58,2),scaleY:read(a,0x5a,2),mode:read(a,0x94),ramp:read(a,0x8e),angle:read(a,0xda,2)", "slot:a.slot,type:a.fields[0],projectionMode:a.fields[1],bank:a.fields[0x55],fade:a.fields[0x97],chunk:a.fields[0x34]|a.fields[0x35]<<8,frame:a.fields[0x14],palette:a.fields[0x8c],x:a.fields[4]|a.fields[5]<<8|a.fields[6]<<16|a.fields[7]<<24,z:a.fields[8]|a.fields[9]<<8|a.fields[10]<<16|a.fields[11]<<24,y:a.fields[12]|a.fields[13]<<8|a.fields[14]<<16|a.fields[15]<<24,flip:s8(a.fields[0x24])<0,order:a.fields[0x54],priority:a.fields[0xac],scaleX:a.fields[0x58]|a.fields[0x59]<<8,scaleY:a.fields[0x5a]|a.fields[0x5b]<<8,mode:a.fields[0x94],ramp:a.fields[0x8e],angle:a.fields[0xda]|a.fields[0xdb]<<8"]);
  // Fulgore's eye laser (js/render/native-beams.js): its 320 x 240 picture goes to RGBA natively instead of 76,800 pixels in script each
  // frame it shows (20 ms on a PC, about 55 on the Switch: the Museum's 90 ms frames were his beam). Same values; empty pixels stay
  // clear. ?beamjs: as the game does it
  if (!/beamjs/.test(nx.query)) (PATCH['js/render/native-beams.js'] ||= []).push(['const rgba=this.image.data;for(let i=0;i<this.pixels.length;i++){const c=this.pixels[i],p=i*4;rgba[p]=(c&31)*255/31;rgba[p+1]=((c>>>5)&31)*255/31;rgba[p+2]=((c>>>10)&31)*255/31;rgba[p+3]=c?255:0;}', 'nx.rgb555(this.pixels,this.image.data,1);']);
  // a fight's sounds (js/engine/native-audio.js preload): 24 loads at a time, not 6. Each one waits at least a frame (finished decodes
  // come back once a frame), so 280 sounds took at least 47 frames of the loading bar; now the decode workers set the pace (on the
  // Switch 38 frames, 0.63 s, with host.c's sound lane). ?snd6: as the game has it
  if (!/snd6/.test(nx.query)) (PATCH['js/engine/native-audio.js'] ||= []).push(['let cursor=0;await Promise.all(Array.from({length:Math.min(6,jobs.length)}', 'let cursor=0;await Promise.all(Array.from({length:Math.min(24,jobs.length)}']);
  // Options > Display > 4:3 Sides (the port's own; kiu.sidefill.nx, Blurred unless set to Black): sideFill_ below draws it
  globalThis.nxSideFill_ = () => { try { return localStorage.getItem('kiu.sidefill.nx') !== '0'; } catch { return true; } };
  globalThis.nxSideFillToggle_ = () => { try { localStorage.setItem('kiu.sidefill.nx', nxSideFill_() ? '0' : '1'); } catch {} };
  // Options > Display > Stage Sky, Tiger Shrine (ki1:10): the sunset and the live bird flock drawn as two textures on the GPU,
  // clipped to the sky's area, in place of compositing both into a 2D canvas at 4x the arcade's size (up to 1712 x 960) and
  // sending that up every frame: in software here, that made the stage the slowest of all (4 fps at stock clocks).
  // ?skyboxcanvas: the game's way
  // the flock's picture (1280 x 960) sent up in part: only the boxes its three birds are in this frame and were in the last (outside
  // both it is clear both times), read from the WebGL picture and put into the texture (overrides.js does the same for Santa
  // Jago's sweets). A bird's box: its point on the arcade screen (route()) with its apparent wingspan around it, 1.25x, and 3
  // pixels more. The first picture, a part over half of it, or a canvas not read this way: whole. ?birdsfull: whole each frame;
  // ?birdcheck: each frame also read whole, and any drawn pixel outside the boxes counted
  globalThis.nxBirdPart_ = (gl, sky, canvas) => { const x = canvas.webgl_, t = sky.birdTex_, f = sky.birdFlock; if (!x || x.lost_ || !t || t.aw_ !== x.fw_ || t.ah_ !== x.fh_ || !gl.gl.texSubRect_ || /birdsfull/.test(nx.query)) { sky.birdBox_ = null; return false; }
    const kx = x.fw_ / 320, ky = x.fh_ / 240; let l = 1e9, tp = 1e9, r = -1e9, b = -1e9;
    for (const s of f.state || []) { if (!s.visible) continue; const R = s.apparentSpan * 1.25 + 1; l = Math.min(l, (s.x - R) * kx); r = Math.max(r, (s.x + R) * kx); tp = Math.min(tp, (s.y - R) * ky); b = Math.max(b, (s.y + R) * ky); }
    const cur = r > l ? [Math.max(0, Math.floor(l) - 3), Math.max(0, Math.floor(tp) - 3), 0, 0] : [0, 0, 0, 0]; if (r > l) { cur[2] = Math.min(x.fw_, Math.ceil(r) + 3) - cur[0]; cur[3] = Math.min(x.fh_, Math.ceil(b) + 3) - cur[1]; if (cur[2] <= 0 || cur[3] <= 0) cur[2] = cur[3] = 0; }
    const was = sky.birdBox_; sky.birdBox_ = cur; if (!was) return false;
    const u = !was[2] ? cur : !cur[2] ? was : (() => { const L = Math.min(was[0], cur[0]), T = Math.min(was[1], cur[1]); return [L, T, Math.max(was[0] + was[2], cur[0] + cur[2]) - L, Math.max(was[1] + was[3], cur[1] + cur[3]) - T]; })();
    if (u[2] * u[3] * 2 > x.fw_ * x.fh_) { sky.birdBox_ = null; return false; }
    if (u[2] && u[3]) { const n = u[2] * u[3] * 4; if (!x.rbuf_ || x.rbuf_.length < n) x.rbuf_ = new Uint8Array(Math.max(n, 1 << 16)); gl.flush(); x.readRect_(u[0], u[1], u[2], u[3], x.rbuf_); const g = gl.gl; g.bindTexture(g.TEXTURE_2D, t.t); g.texSubRect_(u[0], u[1], u[2], u[3], x.rbuf_); }
    if (/birdcheck/.test(nx.query)) { const all = x.chk_ ||= new Uint8Array(x.fw_ * x.fh_ * 4); x.readRect_(0, 0, x.fw_, x.fh_, all); let out = 0; for (let yy = 0; yy < x.fh_; yy++) for (let xx = 0; xx < x.fw_; xx++) { if (!all[(yy * x.fw_ + xx) * 4 + 3]) continue; if (xx < cur[0] || yy < cur[1] || xx >= cur[0] + cur[2] || yy >= cur[1] + cur[3]) out++; }
      const c = globalThis.nxBirdCheck_ ||= { n: 0, out: 0, bad: 0 }; c.n++; c.out += out; if (out) c.bad++; if (c.n % 300 === 0) nx.print(`BIRDCHECK ${c.n} frames, ${c.bad} with drawn pixels outside the boxes (${c.out} pixels)`); }
    return true; };
  PATCH['js/render/native-skybox.js'] = [[" draw(gl,camera,max,clock,viewport){", " draw(gl,camera,max,clock,viewport){if(globalThis.nx&&!/skyboxcanvas/.test(nx.query))return this.drawGpu_(gl,camera,max,clock,viewport);"],
    [" release(){if(this.texture)this.gl.free(this.texture);", " drawGpu_(gl,camera,max,clock,viewport){const p=this.p,S=p.scale,w=p.band[0]*S,h=w*this.sky.height/this.sky.width,top=p.horizon-h,E=this.E,scroll=E+(max?Math.round(camera/max*Math.max(0,w-313-2*E)):0);\n  this.gl=gl;if(!this.skyTex_)this.skyTex_=gl.texture(this.sky);const birds=this.birdFlock.render(clock);if(this.birdClock_!==clock||!this.birdTex_){if(!this.birdTex_){this.birdTex_=gl.texture(birds);this.birdBox_=null;}else if(!nxBirdPart_(gl,this,birds))gl.updateTexture(this.birdTex_,birds);this.birdClock_=clock;}\n  const [x,y,vw,vh]=viewport,ax=vw/320,ay=vh/240;\n  const put=(t,sx,sy,sw,sh,dx,dy,dw,dh)=>{const l=Math.max(dx,-E),r=Math.min(dx+dw,320+E),tp=Math.max(dy,0),b=Math.min(dy+dh,240);if(r<=l||b<=tp)return;const kx=sw/dw,ky=sh/dh;\n   gl.draw(t,x+l*ax,y+tp*ay,(r-l)*ax,(b-tp)*ay,{filter:true,sx:sx+(l-dx)*kx,sy:sy+(tp-dy)*ky,sw:(r-l)*kx,sh:(b-tp)*ky});};\n  if(top>0)put(this.skyTex_,0,0,this.sky.width,1,-scroll,0,w,top+1);\n  put(this.skyTex_,0,0,this.sky.width,this.sky.height,-scroll,top,w,h);\n  put(this.birdTex_,0,0,birds.width,birds.height,-scroll,0,320,240);\n }\n release(){if(this.skyTex_)this.gl.free(this.skyTex_);if(this.birdTex_)this.gl.free(this.birdTex_);this.skyTex_=this.birdTex_=null;if(this.texture)this.gl.free(this.texture);"]];
  // the Tiger Shrine birds' materials (transparent and double sided: three.js draws them in two passes) marked, so that
  // three.js's renderObject (patched below) draws the two passes through two fixed copies of each
  (PATCH['js/render/shrine-birds.js'] ||= []).push(["const copy=m=>{const c=m.clone();c.transparent=true;materials.push(c);this.materials.add(c);return c;};", "const copy=m=>{const c=m.clone();c.transparent=true;c.nxTwin_=true;materials.push(c);this.materials.add(c);return c;};"]);
  { const T_ = 'js/vendor/three/three.module.js'; (PATCH[T_] ||= []).push(["\t\t\t\tmaterial.side = BackSide;\r\n\t\t\t\tmaterial.needsUpdate = true;\r\n\t\t\t\t_this.renderBufferDirect( camera, scene, geometry, material, object, group );\r\n\r\n\t\t\t\tmaterial.side = FrontSide;\r\n\t\t\t\tmaterial.needsUpdate = true;\r\n\t\t\t\t_this.renderBufferDirect( camera, scene, geometry, material, object, group );\r\n\r\n\t\t\t\tmaterial.side = DoubleSide;\r\n", "\t\t\t\tif ( material.nxTwin_ && nxTwinsOn_ ) { const tw = nxTwins_( material ); _this.renderBufferDirect( camera, scene, geometry, tw[ 0 ], object, group ); _this.renderBufferDirect( camera, scene, geometry, tw[ 1 ], object, group ); } else {\n\t\t\t\tmaterial.side = BackSide;\n\t\t\t\tmaterial.needsUpdate = true;\n\t\t\t\t_this.renderBufferDirect( camera, scene, geometry, material, object, group );\n\n\t\t\t\tmaterial.side = FrontSide;\n\t\t\t\tmaterial.needsUpdate = true;\n\t\t\t\t_this.renderBufferDirect( camera, scene, geometry, material, object, group );\n\n\t\t\t\tmaterial.side = DoubleSide;\n\t\t\t\t}\n"], ["\t\tfunction renderObject( object, scene, camera, geometry, material, group ) {\r\n", "\t\t// (Switch port) a material marked nxTwin_ (the Tiger Shrine birds) drawn in its two passes through two copies made once, back and\n\t\t// front sided, its opacity and visibility copied to them each time: the same programs and uniforms, without the version bump\n\t\t// that made three.js choose the program again twice a frame per material. ?notwins: as three.js\n\t\tconst nxTwinsOn_ = ! /[?&]notwins/.test( globalThis.nx?.query || '' ), nxTwins_ = ( m ) => { let t = m.nxTw_; if ( ! t ) { const b = m.clone(), f = m.clone(); b.side = BackSide; f.side = FrontSide; t = m.nxTw_ = [ b, f ]; m.addEventListener( 'dispose', () => { b.dispose(); f.dispose(); } ); } t[ 0 ].opacity = t[ 1 ].opacity = m.opacity; t[ 0 ].visible = t[ 1 ].visible = m.visible; return t; };\n\t\tfunction renderObject( object, scene, camera, geometry, material, group ) {\n"]); }
  // the stage sky's mask of each camera view (Tiger Shrine) made in C (host.c skyMask); ?skymaskjs: here
  (PATCH['js/render/native-stage-motion.js'] ||= []).push(["function skyMask(px,rgba,W,LIM,horizon){", "function skyMask(px,rgba,W,LIM,horizon){if(globalThis.nx?.skyMask&&!/skymaskjs/.test(nx.query)&&nx.skyMask(px,rgba,W,LIM,horizon))return;"]);
  // a stage's camera view: the frame nearest the camera's background position, looked up once per position (the game scans all
  // its frames, several times a frame: 2.5% of a KI2 fight's script); the first nearest wins, as in the scan
  (PATCH['js/render/native-stage.js'] ||= []).push(["this.frame=frames.reduce((best,f)=>Math.abs(f.index-target)<Math.abs(best.index-target)?f:best,frames[0]);", "this.frame=nxNearest_(frames,target);"], ["class Stage {", "const nxNearest_=(frames,target)=>{const m=frames.nm_||(frames.nm_=new Map());let r=m.get(target);if(r===undefined){r=frames.reduce((best,f)=>Math.abs(f.index-target)<Math.abs(best.index-target)?f:best,frames[0]);m.set(target,r);}return r;};class Stage {"]);
  // a KI2 stage prop's own point through screen()'s projector (native-stage-props.js above: one per camera position) in C, host.c
  // kiProj: the same single-precision steps, so the same points; the projector's values are taken as it makes them. ?kiprojjs:
  // in script
  globalThis.nxKiProjOn_ = !!nx.kiProj && !/kiprojjs/.test(nx.query); { const out = new Int32Array(3); globalThis.nxKiProj_ = (P, s, x, z, y) => { nx.kiProj(P, s, x, z, y, out); return { x: out[0], y: out[1], depth: out[2] }; }; }
  (PATCH['js/render/native-stage3d-port-ki2-bridge.js'] ||= []).push(["const focal=F(F(rig[7])*u),zoom=F(F(rig[8])*u),cx=F(F(rig[10])+c.centre[0]),cy=F(F(rig[11])+c.centre[1]);", "const focal=F(F(rig[7])*u),zoom=F(F(rig[8])*u),cx=F(F(rig[10])+c.centre[0]),cy=F(F(rig[11])+c.centre[1]);globalThis.nxProjP_=new Float64Array([pos[0],pos[1],pos[2],si,co,cp,sp,focal,zoom,cx,cy,c.near,c.limit]);"]);
  (PATCH['js/ui/options.js'] ||= []).push(["profile.setUnlock('dadAnnouncerOff',KIDadAnnouncer.enabled(profile)?true:null)", "profile.setUnlock('dadAnnouncerOff',KIDadAnnouncer.enabled(profile))"],   // dad-announcer.js above
    ["{label:'SNES Style',act:()=>{this.app.input.setPreset('SNES');this.controls();}}", "{label:'Switch Style',act:()=>{this.app.input.setPreset('SNES');this.controls();}}"],   // input.js above: SNES Style is the Switch layout here
    ["back to the SNES Style defaults.'}", "back to the Switch Style defaults.'}"], ["goes back to the SNES Style defaults.'", "goes back to the Switch Style defaults.'"],
    ["'Modern: X = light punch", "'Switch Style: Y = light punch · LB / RT = medium punch · X = heavy punch · B = light kick · RB / LT = medium kick · A = heavy kick. Modern: X = light punch"]);
  // Options > Controls Mapping: the pad drawn with Switch buttons whatever the preset (the game drew a SNES pad for SNES Style and an
  // Xbox one otherwise, by their own letters): the same picture (a Pro Controller's layout but for the face letters) with A right,
  // B bottom, X top, Y left, L / R, ZL / ZR and − / +, each at its place on a Switch; cards and leader lines as the Xbox ones
  PATCH['js/ui/menu-controller.js'] = [["const ROLES={", "PADS.switch={img:'img/ui/controller-xbox.png',aspect:.6732,names:{0:'A',1:'B',2:'X',3:'Y',4:'L',5:'R',6:'ZL',7:'ZR',8:'\u2212',9:'+',10:'LS',11:'RS'},pts:{ZL:[.2344,.0283],ZR:[.7714,.0283],L:[.194,.1244],R:[.8118,.1244],X:[.7483,.2576],Y:[.6813,.3477],A:[.8141,.3477],B:[.7483,.4377],'\u2212':[.4273,.3429],'+':[.5716,.3429],LS:[.2344,.3345],RS:[.6155,.5506],DPad:[.3557,.5866]},slots:{ZL:[180,95],L:[140,215],'\u2212':[255,180],'+':[360,180],X:[440,95],ZR:[545,95],R:[625,185],LS:[150,600],DPad:[250,650],RS:[380,690],Y:[450,600],B:[530,695],A:[620,620]}};const ROLES={"],
    ["const kind=which(input.presetName),pad=PADS[kind]", "const kind='switch',pad=PADS[kind]"], ["(kind==='snes'?'SNES controller':'Xbox controller')", "'Switch controller'"],
    ["held.add(kind==='xbox'?'LS':'DPad');if(kind==='xbox'&&", "held.add(kind!=='snes'?'LS':'DPad');if(kind!=='snes'&&"]];
  (PATCH['js/ui/options.js'] ||= []).push(["Display only: the fight plays exactly the same.'}", "Display only: the fight plays exactly the same.'},{label:()=> '4:3 Sides · '+arrows(nxSideFill_()?'Blurred':'Black'),adjust:()=>{nxSideFillToggle_();paint();},act:()=>{nxSideFillToggle_();paint();},desc:'Switch: in a 4:3 fight, fill the bars either side with a soft, dimmed copy of the picture. Black leaves them empty.'}"]);
  // a widescreen fight (Options > Display > Widescreen): the desert's heat (the haze, its warm veil and the rising bands) covered only
  // the 4:3 middle of the 16:9 stage, leaving a seam at each 4:3 edge. Here it spans the whole stage, as the stage picture does. ?heat43: as the game draws it
  if (!/heat43/.test(nx.query)) (PATCH['js/game/native-test.js'] ||= []).push(["if(type==='heat'){", "if(type==='heat'){if(this.stage?.hasSides?.()&&v[2]<1920)v=[0,v[1],1920,v[3]];"]);
  // its rising shimmer bands are hard-edged strips (4 to 13 px at 2.5%): on the clear picture of an LCD or HD screen (no scanlines,
  // Options > Display > Overlays off) they read as lines drifting up the desert. Each is drawn as 4 strips of a quarter, each 3 px
  // taller at both ends than the one before: as bright in the middle, fading out over 9 px. Only with ?heatbands now (below)
  // smoke (drawWeather) through quadMix_ (gl.js above): the same quads in the same order, in one batch; ?smokeold: one draw() each
  if (!/[?&]smokeold/.test(nx.query)) (PATCH['js/game/native-test.js'] ||= []).push(
    ['gl.draw(this.smokeTexture,x-r*3,y-r*3,r*6,r*6,{tint:shadowBlue?[.12,.4,1,.5*life]:[1,.24,.025,.5*life],add:true});gl.draw(gl.roundParticle(),x,y,r,r*1.5,{tint:shadowBlue?[.3,.68,1,.9*life]:[1,.48,.08,.9*life],add:true});', 'gl.quadMix_(this.smokeTexture,x-r*3,y-r*3,r*6,r*6,shadowBlue?[.12,.4,1,.5*life]:[1,.24,.025,.5*life],true);gl.quadMix_(gl.roundParticle(),x,y,r,r*1.5,shadowBlue?[.3,.68,1,.9*life]:[1,.48,.08,.9*life],true);'],
    ['gl.draw(this.smokeTexture,x-r/2,y-r/2,r,r,{tint:shadowBlue?[.12,.23,.42,.28*life]:[.32,.34,.38,.28*life],add:false});', 'gl.quadMix_(this.smokeTexture,x-r/2,y-r/2,r,r,shadowBlue?[.12,.23,.42,.28*life]:[.32,.34,.38,.28*life],false);']);
  if (/[?&]heatbands/.test(nx.query)) (PATCH['js/game/native-test.js'] ||= []).push(["gl.rect(x,y,v[2]+80,h,[1,.9,.7,.025*k]);}", "for(let j=0;j<4;j++)gl.rect(x,y-3*j,v[2]+80,h+6*j,[1,.9,.7,.025*k/4]);}"]);
  // no rising bands at all by default (the haze and the warm veil stay): compared side by side on a TV (the game's hard bands, the
  // feathered ones, none), none was the choice. Cinder's desert always has this heat, ki1:5 in half its fights, custom weather when
  // chosen. ?heatbands: the feathered bands; ?hardbands: the game's own
  if (!/[?&](heat|hard)bands/.test(nx.query)) (PATCH['js/game/native-test.js'] ||= []).push(['for(let i=0;i<Math.round(14*k);i++){const y=v[1]+v[3]-((t*.6*(1+i%3)+i*97)%v[3])', 'for(let i=0;i<0;i++){const y=v[1]+v[3]-((t*.6*(1+i%3)+i*97)%v[3])']);
  (PATCH['js/game/native-test.js'] ||= []).push(["this.textureLease=await this.app.tex.preload(", "await nextFrame_();globalThis.dsNewRound_?.();this.textureLease=await this.app.tex.preload("]);
  (PATCH['js/render/native-ringout.js'] ||= []).push(rgb_('this.pixels', 'd', 'for(let i=0;i<76800;i++){const v=this.pixels[i],p=i*4;d[p]='), rgb_('this.pixels', 'd', 'for(let i=0;i<76800;i++){const c=this.pixels[i],p=i*4;d[p]='));
  // widescreen (Options, 1.0.4): the 3D stages draw 428 wide; the C loops (stages.js, stage.h) take the width (the KI2 bridge
  // stays 320 in the game too; the KI1 bridges' wide wall picture, backgroundWide, is the game's own)
  // 3D stage objects (both widths): the record's words read straight from its byte list rather than through a copied
  // DataView, three times per object per frame (records only hold bytes 0..255 at those places)
  (PATCH['js/render/native-stage3d-port.js'] ||= []).push(
    ['word=new DataView(Uint8Array.from(b).buffer),', 'word={getInt32:(o)=>b[o]|b[o+1]<<8|b[o+2]<<16|b[o+3]<<24},'],
    ['const view=new DataView(new ArrayBuffer(12));p.forEach((v,i)=>view.setInt32(i*4,v,true));for(let i=0;i<12;i++)b[i]=view.getUint8(i);', 'for(let i=0;i<3;i++){const v=p[i]|0;b[i*4]=v&255;b[i*4+1]=v>>8&255;b[i*4+2]=v>>16&255;b[i*4+3]=v>>>24;}'],
    ['record=new DataView(Uint8Array.from(bytes).buffer),worldScale=record.getInt32(24,true);', 'worldScale=bytes[24]|bytes[25]<<8|bytes[26]<<16|bytes[27]<<24;']);
  // the stage decode's RAM reader: the bytes indexed directly (little-endian as the DataView read them, the same range
  // error), and copy16 for a texture level at once
  (PATCH['js/render/native-stage3d-port.js'] ||= []).push(['return {u8:a=>d.getUint8(offset(a,1)),i8:a=>d.getInt8(offset(a,1)),u16:a=>d.getUint16(offset(a,2),true),i16:a=>d.getInt16(offset(a,2),true),u32:a=>d.getUint32(offset(a,4),true),i32:a=>d.getInt32(offset(a,4),true),',
    'const B_=bytes;return {u8:a=>B_[offset(a,1)],i8:a=>B_[offset(a,1)]<<24>>24,u16:a=>{const o=offset(a,2);return B_[o]|B_[o+1]<<8;},i16:a=>{const o=offset(a,2);return (B_[o]|B_[o+1]<<8)<<16>>16;},u32:a=>{const o=offset(a,4);return (B_[o]|B_[o+1]<<8|B_[o+2]<<16|B_[o+3]<<24)>>>0;},i32:a=>{const o=offset(a,4);return B_[o]|B_[o+1]<<8|B_[o+2]<<16|B_[o+3]<<24;},copy16:(a,out)=>{if(!out.length)return;const o=offset(a,out.length*2);for(let i=0;i<out.length;i++)out[i]=B_[o+2*i]|B_[o+2*i+1]<<8;},'],
    ['for(let i=0;i<pixels.length;i++)pixels[i]=r.u16(start+i*2);', 'if(r.copy16)r.copy16(start,pixels);else for(let i=0;i<pixels.length;i++)pixels[i]=r.u16(start+i*2);']);
  globalThis.texSlice_ = +(/[?&]texslice=(\d+)/.exec(nx.query)?.[1] || 8);
  // the texture preload's six loaders: createImageBitmap resolves at once here, so without a pause they ran through every
  // frame of both fighters in one go (a second on the Switch); &texslice=N: the slice (ms)
  (PATCH['js/render/textures.js'] ||= []).push(['for(;;){const n=index++;if(n>=entries.length)break;', 'for(;;){if(nx.now()>(globalThis.tdl_||0)){globalThis.tdl_=await nxSlice_(texSlice_);}const n=index++;if(n>=entries.length)break;']);
  // the 3D stages' sky (up to 768,000 values) copied at once from RAM rather than one bounds-checked read each (both widths)
  (PATCH['js/render/native-stage3d-port.js'] ||= []).push([' for(let i=0;i<sky.length;i++)sky[i]=r.u16(skyAddress+i*2);', ' {const B_=input.ram2||input,o_=(skyAddress>>>0)-0x88000000;if(!input.readers&&B_ instanceof Uint8Array&&o_>=0&&o_+sky.length*2<=B_.length&&!((B_.byteOffset+o_)&1))sky.set(new Uint16Array(B_.buffer,B_.byteOffset+o_,sky.length));else for(let i=0;i<sky.length;i++)sky[i]=r.u16(skyAddress+i*2);}']);
  // KI1's bridges in widescreen: their wide wall picture in C (stage.h canyon_wide)
  // the bridge's sky frames, run-length decoded in C (host.c rle3): ~0.7 s of one frame on the PC in JS, ~3 s on the Switch. ?norle: the JS loop
// ... and its clouds and stage picture copied as blocks, not one value (and one address lookup) at a time
  globalThis.u16s_ = (b, off, n, slow) => (n = Math.max(0, Math.floor(n) || 0), off >= 0 && off + n * 2 <= b.length ? new Uint16Array(b.slice(off, off + n * 2).buffer) : slow());
  (PATCH['js/render/native-stage3d-port-ki1-bridge.js'] ||= []).push(["Uint16Array.from({length:320*51},(_,j)=>r.u16(r.u32(0x88600030+i*4)+8+j*2))", "u16s_(bytes,o(r.u32(0x88600030+i*4)+8),320*51,()=>Uint16Array.from({length:320*51},(_,j)=>r.u16(r.u32(0x88600030+i*4)+8+j*2)))"], ["image:Uint16Array.from({length:descriptor[2]/2*Math.max(180,descriptor[3]+descriptor[5],descriptor[6]+1,descriptor[6]+(Math.abs(descriptor[8])-1)*Math.sign(descriptor[8])+1)},(_,i)=>r.u16(r.u32(0x88600004)+i*2))", "image:u16s_(bytes,o(r.u32(0x88600004)),descriptor[2]/2*Math.max(180,descriptor[3]+descriptor[5],descriptor[6]+1,descriptor[6]+(Math.abs(descriptor[8])-1)*Math.sign(descriptor[8])+1),()=>Uint16Array.from({length:descriptor[2]/2*Math.max(180,descriptor[3]+descriptor[5],descriptor[6]+1,descriptor[6]+(Math.abs(descriptor[8])-1)*Math.sign(descriptor[8])+1)},(_,i)=>r.u16(r.u32(0x88600004)+i*2)))"]);
  (PATCH['js/render/native-stage3d-port-ki1-bridge.js'] ||= []).push(["while(k<out.length){const n=r.u8(at)+1,c=r.u8(at+1)*256+r.u8(at+2);out.fill(c,k,Math.min(k+n,out.length));k+=n;at+=3;}return out;", "if(!/norle/.test(nx.query)&&nx.rle3(bytes,o(at),out))return out;while(k<out.length){const n=r.u8(at)+1,c=r.u8(at+1)*256+r.u8(at+2);out.fill(c,k,Math.min(k+n,out.length));k+=n;at+=3;}return out;"]);
  (PATCH['js/render/native-stage3d-port-ki1-bridge.js'] ||= []).push(['function backgroundWide(scene,pixels,state,projected,W,EX){', 'function backgroundWide(scene,pixels,state,projected,W,EX){if(!globalThis.bgwJs_){const d=Int32Array.from(scene.descriptor);for(const i of [4,7,9])d[i]+=state.shake>>1;nx.canyonWide(pixels,scene.image,scene.skies[state.frame],d,((d[2]/2)>>1)-(projected[0].x>>16),d[16]?state.tick*2:0,W,EX);return;}']);
  // ---- online play: env.js WebSocket and fetch (host.c / net.c), the game's own rooms on its relays ----
  // Online Matches: all of it but Arcade Netplay (UltraCombo, a separate PC program, and its credit line); the menu's own
  // returns name their places in the full list, two further down
  globalThis.nxOnline_ = (items) => globalThis.nx ? items.slice(2) : items;
  globalThis.nxSettings_ = (items) => globalThis.nx ? items.filter(i => !/Direct Connection/.test(String(i.label))) : items;   // WebRTC: none here, the relay carries every match
  // text entry (online name, an invite): the system's keyboard
  globalThis.nxEdit_ = (om, label, value, done, valid) => { const v = nx.keyboard(label, value || '', +(/up to (\d+)/.exec(label)?.[1] || 300)); if (v == null) { om.closeEdit(); return; } const t = v.trim(); if (valid(t)) { om.closeEdit(); done(t); return; } om.mm.menu?.paint?.(); KIMenu.onBuzz?.(); nxEdit_(om, label + ' (not accepted, try again)', t, done, valid); };
  // Join Private Room: the whole invite, or only its room code (on the relay this console would pick for a room of its own)
  globalThis.nxJoin_ = async (v, inviteURL) => { const code = /^\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*$/i.exec(v); location.assign(code ? '/?netplay&' + new URLSearchParams({ room: code[1].toLowerCase(), relay: await KINetplayVersus.selectRelay() }) : inviteURL(v)); };
  (PATCH['js/ui/online-matches.js'] ||= []).push(["mm.menu=new KIMenu(mm.root,'ONLINE MATCHES',[", "mm.menu=new KIMenu(mm.root,'ONLINE MATCHES',nxOnline_(["], ["{label:'Back',act:()=>mm.play(2)}],", "{label:'Back',act:()=>mm.play(2)}]),"],
    ['mm.menu.i=selection;mm.menu.paint();}', 'mm.menu.i=globalThis.nx?Math.max(0,selection-2):selection;mm.menu.paint();}'],
    ["mm.menu=new KIMenu(mm.root,'ONLINE SETTINGS',[", "mm.menu=new KIMenu(mm.root,'ONLINE SETTINGS',nxSettings_(["], ["{label:'Back to Online Matches',act:back}],", "{label:'Back to Online Matches',act:back}]),"],
    ['edit(label,value,done,valid=()=>true){this.closeEdit();', 'edit(label,value,done,valid=()=>true){this.closeEdit();if(globalThis.nx){nxEdit_(this,label,value,done,valid);return;}'],
    ["this.edit('Paste the invite link your friend sent','',v=>location.assign(inviteURL(v)),v=>!!inviteURL(v))", "this.edit(globalThis.nx?'The invite link or room code your friend sent':'Paste the invite link your friend sent','',v=>globalThis.nx?nxJoin_(v,inviteURL):location.assign(inviteURL(v)),v=>!!inviteURL(v)||!!globalThis.nx&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))"]);
  // Leaderboards: no web browser to open kiultimate.com in
  (PATCH['js/ui/leaderboards.js'] ||= []).push(["{id:'local',label:'This PC'}];", "{id:'local',label:globalThis.nx?'This Console':'This PC'}];"],
    ["{key:'a',label:'Open on kiultimate.com',act:()=>this.website()},", "...(globalThis.nx?[]:[{key:'a',label:'Open on kiultimate.com',act:()=>this.website()}]),"], ['if(nw&PICK)this.website();', 'if(nw&PICK&&!globalThis.nx)this.website();']);
  // the CPU opponent's AI tick (its decision itself runs in C, arc.js): the 20 fighter fields it is given and reads back
  // (effects) and the empty object slots it clears go straight to its RAM arrays, the addresses worked out once (the same
  // element rdN / wrN reach through phys()); ?oldai: the game's way
  if (!/oldai/.test(nx.query)) {
    globalThis.nxArcFx_ = (ai) => { const m = ai.machine, s = ai.s, E = ai.effects; let f = ai.fx_; if (f && f.E === E && f.p1 === s.p1) return f.ok ? f : null;
      const n = E.length * 2, idx = new Int32Array(n), size = new Uint8Array(n); let ok = true;
      for (let i = 0; i < 2; i++) for (let k = 0; k < E.length; k++) { const [o, z] = E[k], p = m.phys(s.p1 + i * 256 + o), j = i * E.length + k; if (!(p >= 0x08000000 && p < 0x08A00000) || ![1, 2, 4].includes(z)) ok = false; size[j] = z; idx[j] = (p - 0x08000000) >> (z === 1 ? 0 : z === 2 ? 1 : 2); }
      const c = m.phys(s.p1); if (!(c >= 0x08000000 && c + (s.objects + 2) * 256 <= 0x08A00000)) ok = false;
      ai.fx_ = f = { E, p1: s.p1, ok, n, idx, size, slots: c - 0x08000000 }; return ok ? f : null; };
    (PATCH['js/engine/native-arcade-ai.js'] ||= []).push(
      ['  for(let j=0;j<s.objects;j++){const other=context.actors?.[j+2];', '  const fx_=nxArcFx_(this);if(fx_){const A=context.actors,R=m.ram2,b=fx_.slots;for(let j=0;j<s.objects;j++){const other=A?.[j+2];if(other?.read(0))this.copy(other,j+2,other.definition.game!==actor.definition.game);else R[b+(j+2)*256]=0;}}else for(let j=0;j<s.objects;j++){const other=context.actors?.[j+2];'],
      ['  for(let i=0;i<2;i++)for(let k=0;k<this.effects.length;k++){const [offset,size]=this.effects[k];this.before', '  if(fx_){const B=this.before,X=fx_.idx,Z=fx_.size,r8=m.ram2,r16=m.r2_16,r32=m.r2_32;for(let j=0;j<fx_.n;j++){const z=Z[j],x=X[j];B[j]=z===1?r8[x]:z===2?r16[x]:r32[x];}}else for(let i=0;i<2;i++)for(let k=0;k<this.effects.length;k++){const [offset,size]=this.effects[k];this.before'],
      ['  for(let i=0;i<2;i++)for(let k=0;k<this.effects.length;k++){const [offset,size]=this.effects[k],value=', '  if(fx_){const B=this.before,X=fx_.idx,Z=fx_.size,E=this.effects,r8=m.ram2,r16=m.r2_16,r32=m.r2_32;for(let j=0;j<fx_.n;j++){const z=Z[j],x=X[j],value=(z===1?r8[x]:z===2?r16[x]:r32[x])>>>0;if(value!==B[j]){const i=j<E.length?0:1,[offset,size]=E[j-i*E.length];if(offset>=0||context.actors[i].definition.game===2)context.actors[i].write(offset,size,value);}}}else for(let i=0;i<2;i++)for(let k=0;k<this.effects.length;k++){const [offset,size]=this.effects[k],value='],
      ['  const m=this.machine,s=this.s,p=s.p1+index*256,bytes=new Uint8Array(actor.fields.buffer);', '  const m=this.machine,s=this.s,p=s.p1+index*256,bytes=actor.fields.u8b_||(actor.fields.byteOffset===0&&actor.fields.byteLength===actor.fields.buffer.byteLength?nxU8b_(actor.fields):new Uint8Array(actor.fields.buffer));']);
    globalThis.nxU8b_ = (d) => { const b = new Uint8Array(d.buffer); Object.defineProperty(d, 'u8b_', { value: b }); return b; };
  }
  // downloads (an exported replay, palette, stage or texture pack: community.js download() clicks a blob link) are written to
  // switch/ki-ultimate/downloads on the SD card, where Replays > Import looks (env.js nxPickFile_)
  globalThis.nxDownload_ = (name, blob) => { const safe = String(name).replace(/[\\/:*?"<>|]+/g, '-'), ok = nx.write('downloads/' + safe, new Uint8Array(blob.sync())); nx.print((ok ? 'saved ' : 'could not save ') + 'switch/ki-ultimate/downloads/' + safe); };
  (PATCH['js/ui/community.js'] ||= []).push([' function download(filename, blob) {', ' function download(filename, blob) { if (globalThis.nxDownload_) return nxDownload_(filename, blob);']);
  // the main menu's "Join the community." web link: a mouse-only link to a site the Switch cannot open
  (PATCH['js/ui/mainmenu.js'] ||= []).push(["community.hidden=!this.root.querySelector(", "community.hidden=!!globalThis.nx||!this.root.querySelector("]);
  // the animation catalog (animation-catalog.js: every frame of a fighter's art as an object, ~7000 a fighter) kept every fighter
  // a session met: the collector's walk at each VS screen grew ~5 ms a new opponent on the Switch (105 -> 156 ms in 8 fights).
  // The last 4 kept (both fighters and the next opponent's warm-up); one asked for again is made again. ?catalogall: all kept
  if (!/[?&]catalogall/.test(nx.query)) (PATCH['js/ui/animation-catalog.js'] ||= []).push(
    ["const id=ch.game+':'+ch.type+':'+color;if(cache.has(id))return cache.get(id);", "const id=ch.game+':'+ch.type+':'+color;if(cache.has(id)){const t=cache.get(id);cache.delete(id);cache.set(id,t);return t;}"],
    ['})();cache.set(id,task);', '})();cache.set(id,task);while(cache.size>4)cache.delete(cache.keys().next().value);']);
  // the same for each fighter's streamed art (native-test.js streamedArt: the finisher, Ultra and pose frames' records)
  if (!/[?&]catalogall/.test(nx.query)) (PATCH['js/game/native-test.js'] ||= []).push(["function streamedArt(game,type,original){const key=game+':'+type+':'+(original?1:0);if(!streamedCache.has(key))streamedCache.set(key,loadStreamedArt(game,type,original).catch(e=>{streamedCache.delete(key);throw e;}));return streamedCache.get(key);}",
    "function streamedArt(game,type,original){const key=game+':'+type+':'+(original?1:0);let p=streamedCache.get(key);if(p){streamedCache.delete(key);streamedCache.set(key,p);return p;}p=loadStreamedArt(game,type,original).catch(e=>{if(streamedCache.get(key)===p)streamedCache.delete(key);throw e;});streamedCache.set(key,p);while(streamedCache.size>4)streamedCache.delete(streamedCache.keys().next().value);return p;}"]);
  // the main menu's KICabinetScene.preload 1.2 s in (three.js and the two cabinet models for the Arcade Ladders closet): 100 ms in
  // one frame on the Switch for three.js's module and a 51 ms frame for the models; the closet's own opening loads them (it takes
  // ~2 s for its shaders anyway). ?cabpreload: as the game
  if (!/[?&]cabpreload/.test(nx.query)) (PATCH['js/ui/mainmenu.js'] ||= []).push(['setTimeout(()=>globalThis.KICabinetScene?.preload(),1200);', '']);
  globalThis.nxU8_ = (d) => { const b = new Uint8Array(d.buffer, d.byteOffset, d.byteLength); Object.defineProperty(d, 'u8_', { value: b }); return b; };
  // the rollback's world hash (twice a match frame: the confirmed world and the predicted one): its byte loops in C
  (PATCH['js/netplay/rollback.js'] ||= []).push(['    function add(text) {', '    function add(text) { if (globalThis.nx) { hash = nx.fnv16(text, hash); return; }'],
    ['    function bytes(view) {', '    function bytes(view) { if (globalThis.nx) { hash = nx.fnvBytes(new Uint8Array(view.buffer, view.byteOffset, view.byteLength), hash); return; }']);
  // the room's panel: no mouse for its Leave button (hold − instead, boot.js eachFrame_), no clipboard for Copy invite: the
  // invite is shown whole; the per-frame diagnostics line is left out (it would repaint the page every frame of a fight)
  (PATCH['js/netplay/versus.js'] ||= []).push(["leave.textContent = 'Leave';", "leave.textContent = globalThis.nx ? 'Hold − to leave' : 'Leave'; if (globalThis.nx) this.diagnostics.hidden = true;"],
    ['this.invite.href = link.href;', "this.invite.href = link.href; if (globalThis.nx) this.invite.textContent = 'Room code ' + room + (this.remoteRelay ? ' · invite: ' + location.origin + '/?netplay&room=' + room + '&relay=' + this.remoteRelay : '');"],
    ["this.invite.hidden = this.copy.hidden = this.publicRoom;", "this.invite.hidden = this.copy.hidden = this.publicRoom; if (globalThis.nx) this.copy.hidden = true;"],
    // the diagnostics line (hidden here) is written every match frame: kept as text, not in the page, so the page is not laid out anew each frame
    ["this.diagnostics.textContent = 'Frame ' + confirmed.t", "(globalThis.nx ? (this.diagBox_ ||= {}) : this.diagnostics).textContent = 'Frame ' + confirmed.t"],
    ['for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);', 'if (globalThis.nx) hash = nx.fnv16(text, hash); else for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);'],
    ["get() { try { return localStorage.getItem('kiu.netplayDirect') !== 'off'; } catch { return true; } },", "get() { if (globalThis.nx) return false; try { return localStorage.getItem('kiu.netplayDirect') !== 'off'; } catch { return true; } },"]);
  // going to /?netplay… (the online menus open their rooms so: a new page in a browser) is done in place, as main.js does at
  // the start of a page with that address; any other address of the game: the main menu
  globalThis.nxNavigate_ = (to) => { const app = globalThis.__app; if (!app) return; if (to.searchParams.has('netplay') && typeof KINetplayVersus !== 'undefined') { app.netplay?.dispose?.(); app.screen?.online?.closeEdit?.(); app.sfxStop?.(); app.menuMusic = 0; KINetplayVersus.open(app); } else app.toMainMenu(); };
  (PATCH['js/ui/i18n.js'] ||= []).push(['function dict(){return', 'function dict(){globalThis.nxStrings_?.();return'], ['function patterns(){return', 'function patterns(){globalThis.nxStrings_?.();return']);
  (PATCH['js/ui/narration-phrases.js'] ||= []).push(['async function all(){const set=new Map(),', 'async function all(){globalThis.nxStrings_?.();const set=new Map(),']);
  // Direct Stream: the art sets a fight loads decode in slices (async copies of decodeFighter / decodeEffects / decodeStream)
  (PATCH['js/render/direct-stream.js'] ||= []).push(['const ready=new Map();', "// (Switch port) the same decoders, pausing every 8 ms so that a fight's art does not freeze the screen for seconds (env.js nxSlice_: on menus, 8 ms of a frame for all of them)\r\nconst yield_=()=>new Promise(r=>setTimeout(r,0));let dl_=0;\r\nasync function decodeFighterA_(game,prog,paletteBank,block,type,costume,rampSet=null){\r\n const {extra}=fighterBlock(game,prog,type),pal=palette(paletteBank,costumePalette(game,prog,type,costume)),ramp=costume?null:(rampSet||ramps(game,prog))[GAME[game].previewRamp[type]],frames=new Map(),done=new Set();let additive=0,bad=0;\r\n for(const c of chunks(block,extra)){\r\n  const sect=extra&&c.co>=extra?'x':'';\r\n  for(let fi=0;fi<c.offs.length;fi++){const fo=c.offs[fi];if(nx.now()>dl_){dl_=await nxSlice_(8);}\r\n   const off=c.co+fo,name=sect+'a'+String(c.aid).padStart(3,'0')+'_f'+String(fi).padStart(3,'0')+'.png';\r\n   if(fo>=c.size-16||off>=block.length-64||done.has(off))continue;\r\n   try{const f=decodeAny(block,off,pal,ramp);frames.set(name,f);if(f.blend)additive++;done.add(off);}catch(e){bad++;}\r\n  }\r\n }\r\n return {frames,additive,bad};\r\n}\r\nasync function decodeEffectsA_(game,prog,bank,pal,rampSet=null){\r\n const R=rampSet||ramps(game,prog),colours=palette(bank,pal),frames=new Map(),seen=new Map();let o=GAME[game].chain;\r\n while(o<bank.length-8){\r\n  const aid=u16(bank,o),cnt=u16(bank,o+2),size=u32(bank,o+4);if(!(cnt>0&&cnt<200&&size>16&&size<0x40000))break;\r\n  const section=seen.get(aid)||0;seen.set(aid,section+1);\r\n  const ramp=R[game===1?(aid===200?12:0):(pal===7?7:0)];\r\n  for(let n=0;n<cnt;n++){if(nx.now()>dl_){dl_=await nxSlice_(8);}const rel=u32(bank,o+8+4*n);if(rel>=size-16)continue;frames.set('p'+pal+'-a'+aid+'-s'+section+'-f'+n+'.png',decodeAny(bank,o+rel,colours,ramp));}\r\n  o+=size;\r\n }\r\n return {frames};\r\n}\r\nasync function decodeStreamA_(game,prog,bank,data,type,effect,costume,rampSet=null){\r\n const pal=effect==='19g'?greenPalette(bank):effect===19&&game===1?palette(bank,37):palette(bank,costumePalette(game,prog,type,costume)),ramp=(rampSet||ramps(game,prog))[GAME[game].previewRamp[type]],frames=new Map();\r\n const cs_=chunks(data);for(let ci=0;ci<cs_.length;ci++){const c=cs_[ci];for(let index=0;index<c.offs.length;index++){const rel=c.offs[index];if(nx.now()>dl_){dl_=await nxSlice_(8);}const off=c.co+rel;if(rel>=c.size-16||off>=data.length-64)continue;\r\n  frames.set(effect+'-c'+costume+'-s'+ci+'-a'+c.aid+'-f'+index+'.png',decodeAny(data,off,pal,ramp));}}\r\n return {frames};\r\n}\r\n" + 'const ready=new Map();'],
    ['return decodeFighter(p.game,prog,bank,await read(', 'return decodeFighterA_(p.game,prog,bank,await read('], ['if(p.kind===\'effect\')return decodeEffects(p.game,', 'if(p.kind===\'effect\')return decodeEffectsA_(p.game,'], ['return decodeStream(p.game,prog,bank,await read(', 'return decodeStreamA_(p.game,prog,bank,await read(']);
  // (Switch port) parse(url) (which art set a texture URL belongs to) remembered per URL: up to three regular expressions each, and
  // a fight's preload, the ladder's warm-up of the next opponent and every picture lookup ask it for the same thousands of URLs
  // (a KI2 fighter: ~2200 URLs took 13 ms of one frame on the PC, ~40 ms on the Switch). ?dsparse0: parsed every time.
  if (!/dsparse0/.test(nx.query)) (PATCH['js/render/direct-stream.js'] ||= []).push(['function parse(url){', "const parsed_=new Map();function parse(url){let p=parsed_.get(url);if(p===undefined){p=typeof url==='string'&&url.indexOf('arcade/art/')<0?null:parse0_(url);if(parsed_.size>=60000)parsed_.clear();parsed_.set(url,p);}return p;}\nfunction parse0_(url){"]);
  // (Switch port) fighter-warm.js (the character select's and the ladder's warm-up of a fighter's art, decode only) hands its whole
  // list to one preload: a KI2 fighter's ~2000-3000 pictures, entries made and art sets looked up in one frame. Now in parts of 500,
  // a frame apart (as warmFx below), one lease for them all. ?warmparts0: one preload.
  globalThis.nxPreloadParts_ = async (tex, list, opt, dead) => { const parts = []; for (let i = 0; i < list.length; i += 500) { if (i) await new Promise((r) => requestAnimationFrame(r)); if (dead()) break; parts.push(tex.preload(list.slice(i, i + 500), opt)); }
    const got = await Promise.allSettled(parts), ok = got.filter((g) => g.status === 'fulfilled').map((g) => g.value), bad = got.find((g) => g.status === 'rejected');
    const lease = { urls: new Set(ok.flatMap((l) => [...(l.urls || [])])), bytes: ok.reduce((n, l) => n + (l.bytes || 0), 0), release: () => { for (const l of ok.splice(0)) l.release(); } }; if (bad) { lease.release(); throw bad.reason; } return lease; };
  if (!/warmparts0/.test(nx.query)) (PATCH['js/game/fighter-warm.js'] ||= []).push(['const lease=await app.tex.preload(list,{concurrency:2,upload:false});', 'const lease=await nxPreloadParts_(app.tex,list,{concurrency:2,upload:false},()=>slot.dead);']);
  // (Switch port) Direct Stream kept every art set it decoded (ready / sets) and every disk read (reads) for the whole session: some
  // 50 MB more with each new fight. Now kept while they fit 128 MB of pixels; past that the least recently used go, never one the
  // current fight has used (a round starts as a fight starts its texture preload: dsNewRound_, native-test.js below; the
  // character select's warm-ups before it count for the fight before). A set let go is decoded again if it is asked for.
  // ?dskeep: all kept, as the game does.
  (PATCH['js/render/direct-stream.js'] ||= []).push(
    ['if(!enabled)return;const wanted=new Map();for(const u of urls){const p=parse(u);if(p&&!ready.has(p.key)&&!wanted.has(p.key))wanted.set(p.key,p);}', 'if(!enabled)return;const wanted=new Map();let t0_=nx.now(),n_=0;for(const u of urls){const p=parse(u);if(p)dsUse_.set(p.key,dsRound_);if(p&&!ready.has(p.key)&&!wanted.has(p.key))wanted.set(p.key,p);if(!(++n_&63)&&nx.now()-t0_>6){await yield_();t0_=nx.now();}}'],
    ['try{ready.set(p.key,await sets.get(p.key));stats.sets++;}catch(e){ready.set(p.key,null);console.warn(e.message);}}));', 'try{ready.set(p.key,await sets.get(p.key));stats.sets++;}catch(e){ready.set(p.key,null);console.warn(e.message);}}));dsTrim_();'],
    ['if(!enabled)return null;const p=parse(url);if(!p)return null;const f=ready.get(p.key)?.frames.get(p.file);', 'if(!enabled)return null;const p=parse(url);if(!p)return null;if(ready.has(p.key))dsUse_.set(p.key,dsRound_);const f=ready.get(p.key)?.frames.get(p.file);'],
    ['const api={', "const dsUse_=new Map();let dsRound_=0;const DS_BUDGET_=128*1048576;globalThis.dsNewRound_=()=>dsRound_++;\nconst dsBytes_=s=>{if(!s?.frames)return 0;if(s.bytes_===undefined){let n=0;for(const f of s.frames.values())n+=f?.rgba?.byteLength||0;s.bytes_=n;}return s.bytes_;};\nfunction dsTrim_(){if(/dskeep/.test(nx.query))return;let total=0;for(const s of ready.values())total+=dsBytes_(s);if(total<=DS_BUDGET_)return;\n const old=[...ready.keys()].filter(k=>(dsUse_.get(k)??-1)<dsRound_).sort((a,b)=>(dsUse_.get(a)??-1)-(dsUse_.get(b)??-1));let gone=0;\n for(const k of old){if(total<=DS_BUDGET_)break;total-=dsBytes_(ready.get(k));ready.delete(k);sets.delete(k);dsUse_.delete(k);gone++;}\n if(gone)reads.clear();}\nconst api={"]);
  // (Switch port) the narrator keeps the last menu it read (lastMenu, menuState, pending): after a fight, its victory menu and so
  // the whole fight. narratorForget_ lets go of menus no longer on the page; it only ever reads menus that are.
  (PATCH['js/ui/narrator.js'] ||= []).push([' function restart(){suspended=false;owner=null;screen=null;watch=null;', " globalThis.narratorForget_=()=>{const gone=m=>m&&!m.el?.isConnected;if(gone(lastMenu))lastMenu=null;if(gone(pending))pending=null;if(gone(menuState.menu))menuState={...menuState,menu:null};};\n function restart(){suspended=false;owner=null;screen=null;watch=null;"]);
  // a fight loads while its VS screen is up (the clips, and the Blitz code entry's 10 s), rather than after: the game waits
  // for the screen so that a browser's main thread plays the clips smoothly; here the screen is light and the loading is
  // long. The VS screen still stays until its clips and code entry are over (the wait before the fight starts). ?vswait: as released
  // (Switch port) a full collection costs ~110 ms here (it walks every live object, 150-200 thousand by a ladder's middle). The port
  // ran one at every screen change, and the one as loading completed landed in the round's opening frames. It now runs once the VS
  // screen is over and still, before the fight replaces it (gcNow_), and the next change (loading complete) skips it, as does the
  // change to a fight's screen (its VS screen collects a few seconds later). Fights with no VS screen collect as loading completes.
  // The ladder screen does not collect either (~90 ms in its first frame, as it opened or a fight ended): what it would free (25-40 MB)
  // waits for the next fight's VS screen, or for whatever screen the ladder is left for.
  // (Switch port) KI2's combo announcer plays the arcade's BREAKER animation 160 frames a side as each KI2 fight loads (~1.1 s
  // here). Its machine starts from the same snapshot every time and so makes the same frames: they are kept per game, keyed on
  // a hash of the machine's whole memory as it starts (another start state makes them again). The routine's own finally still
  // runs. ?nobreakcache: made every fight.
  (PATCH['js/render/native-announcer-ki1.js'] ||= []).push(['  try{for(let side=0;side<2;side++){', "  try{const bk_=/nobreakcache/.test(nx.query)?null:this.game+':'+nx.hash(this.m.ram,this.m.ram2),bc_=globalThis.breakerCache_||=new Map();if(bk_&&bc_.has(bk_))this.breakerFrames=bc_.get(bk_);else{for(let side=0;side<2;side++){"],
    ['  }this.breakerFrames=frames;', '  }this.breakerFrames=frames;if(bk_)bc_.set(bk_,frames);}']);
  // The pause menu's first opening in a session took ~100 ms on the Switch (its styles and pictures made from cold). Now, as
  // a match starts (playMatch, after loading, the VS screen's last picture still showing), it is built once, laid out and its pictures
  // made with nothing drawn (paint.js pageDry_), then closed: the match, its music and the menu's page stay as they were.
  // The camera-stick icon the fight's first frame adds comes first: the page's style cache keys count a box's siblings.
  // ?nopausewarm: as the game.
  if (!/nopausewarm/.test(nx.query)) {
    let warmed_ = false; globalThis.warmPause_ = (s) => { if (!s.world || s.netplay || s.replay || s.menu || !s.pauseMenu || (warmed_ && !/pausewarmall/.test(nx.query))) return; warmed_ = true; const t = nx.now(), keep = [s.pausePage, s.lastPausePage, s.recordChoice];
      try { s.stepCameraStick?.(); s.pauseMenu(); const el = s.menu?.el; if (el) { globalThis.pageDry_ = true; try { pagePaint_([el]); } finally { globalThis.pageDry_ = false; } } } catch (e) { nx.print('pause warm-up: ' + e.message); }
      finally { s.menu?.close(); s.menu = null; [s.pausePage, s.lastPausePage, s.recordChoice] = keep; }
      if (/loadlog/.test(nx.query)) nx.print('pause menu warmed in ' + (nx.now() - t).toFixed(0) + ' ms'); };
    (PATCH['js/game/native-test.js'] ||= []).push(['this.panels.forEach(p=>{p.input.parentElement.hidden=true;p.run.hidden=true;p.reset.hidden=true;});\n  this.syncPause();this.updateHUD();', 'this.panels.forEach(p=>{p.input.parentElement.hidden=true;p.run.hidden=true;p.reset.hidden=true;});\n  this.syncPause();this.updateHUD();globalThis.warmPause_?.(this);']);
  }
  // the VS logo's model (img/kilogo.obj, 64 KB of text) was parsed again for each VS screen: 15.6 ms on the PC, ~45 on the
  // Switch, among the VS screen's first frames. Parsed once and kept (three.js-free: the array is only uploaded). ?logoparse: each time
  if (!/logoparse/.test(nx.query)) (PATCH['js/ui/logo3d.js'] ||= []).push(['const d = parse(t); this.n = d.length / 6;', 'const d = globalThis.nxLogoObj_ ||= parse(t); this.n = d.length / 6;']);
  // the collection a fight's start would set off, done while the VS screen still shows; in a frame of its own before the screen
  // changes (the logo still turning), as the match's start (playMatch, warmPause_, the fight page's first build) takes the next one
  if (!/gcold/.test(nx.query)) (PATCH['js/game/native-test.js'] ||= []).push(/loadsplit0/.test(nx.query) ? ['this.vsLogo?.stop();this.applyBlitz();this.vsLoading.remove();', 'this.vsLogo?.stop();this.applyBlitz();globalThis.gcNow_?.();this.vsLoading.remove();']
    : ['await this.vsDone;if(this.disposed)return;this.vsLogo?.stop();this.applyBlitz();this.vsLoading.remove();', 'await this.vsDone;if(this.disposed)return;globalThis.gcNow_?.();await nextFrame_();if(this.disposed)return;this.vsLogo?.stop();this.applyBlitz();this.vsLoading.remove();']);
  // (Switch port) the match CPUs' arcade AI (a Machine each, ~30 ms on the PC, three times that on the Switch) was made by playMatch's
  // resetMatch, in the frame the VS screen gives way to the fight. Now made in a loading frame of its own and kept aside; resetMatch's
  // CPU.prepare (its CPUs reset, so it makes new ones) takes them: the same fighter's AI at the same level, made from nothing but those
  // two, and not run before. Not for Training, which plays on its training CPUs. ?aiearly0: as the game.
  // A screen closed before its match started lets them go.
  const aiKept_ = []; globalThis.nxDropAI_ = () => { aiKept_.length = 0; }; globalThis.nxTakeAI_ = (d, level) => { const k = aiKept_.findIndex((x) => x.d === d && x.level === level); return k < 0 ? null : aiKept_.splice(k, 1)[0].ai; };
  globalThis.nxPrepareCPUs_ = (s) => { aiKept_.length = 0; const w = s.world; if (/aiearly0/.test(nx.query) || !w?.cpus || /training/.test(s.app?.mode || '') || typeof KINativeArcadeAI !== 'function') return false;
    for (let i = 0; i < 2; i++) { const c = w.cpus[i], d = w.actors[i]?.definition; if (c && d) aiKept_.push({ d, level: c.level, ai: new KINativeArcadeAI(d, c.level) }); } return aiKept_.length > 0; };
  (PATCH['js/engine/native-ai.js'] ||= []).push(['else this.arcade=new KINativeArcadeAI(definition,this.level);', 'else this.arcade=globalThis.nxTakeAI_?.(definition,this.level)||new KINativeArcadeAI(definition,this.level);']);
  (PATCH['js/game/native-test.js'] ||= []).push(['this.smokeTexture=null;this.disposed=true;', 'this.smokeTexture=null;this.disposed=true;globalThis.nxDropAI_?.();']);
  // (Switch port) the end of a fight's load ran in one frame: the World (CPU machine + AI, 31 ms on the PC), the training tools
  // (10 ms), a layout, then setStage's stage props (9 ms): ~90 ms on the PC, ~200 ms on the Switch, the VS clip (15 fps) standing
  // still. Each now starts a frame of its own, at points where the screen is as it already is at the load's other awaits. ?loadsplit0: one frame
  if (!/loadsplit0/.test(nx.query)) { globalThis.nextFrame_ = () => new Promise((r) => requestAnimationFrame(r));
    (PATCH['js/game/native-test.js'] ||= []).push(
      ['if(this.disposed){this.particleColours.release();return;}\n  this.particleBudgetBefore=', 'if(this.disposed){this.particleColours.release();return;}\n  await nextFrame_();if(this.disposed){this.particleColours.release();return;}\n  this.particleBudgetBefore='],
      ['  this.tools=new KITrainingTools(this);\n  this.setLoading(\'Loading stage pack, props and music…\');\n  await this.setStage(', '  await nextFrame_();if(this.disposed)return;\n  if(globalThis.nxPrepareCPUs_?.(this)){await nextFrame_();if(this.disposed)return;}\n  this.tools=new KITrainingTools(this);\n  this.setLoading(\'Loading stage pack, props and music…\');\n  await nextFrame_();if(this.disposed)return;\n  await this.setStage(']); }
  if (!/vswait/.test(nx.query)) (PATCH['js/game/native-test.js'] ||= []).push(['   await this.vsDone;if(this.disposed)return;', '   if(this.disposed)return;'], ['  if(this.vsDone)await this.vsDone;', '']);
  // (Switch port) decoded sound is kept by two caches that never let go: the menu music (main.js custom, ~20 MB a track as
  // 48 kHz stereo) and the arcade's DCS tracks (dcs.js, every fighter's and stage's: ~150 MB a game). Over a ladder they
  // grew some 20 MB a fight. Music beyond 40 MB and DCS tracks beyond 48 MB a game go, least recently asked for first (never
  // the music playing; a fight's own tracks, ~10-15 MB a game, are asked for as it loads, so they are the newest; music let go
  // is decoded again when it next plays). ?nosndcap: all kept
  if (!/nosndcap/.test(nx.query)) {
    (PATCH['js/main.js'] ||= []).push(['const loadCustom = (name) => custom[name] ||= {', `const customOrder_ = [], customBytes_ = (e) => e?.buffer ? e.buffer.length * (e.buffer.numberOfChannels || 1) * 2 : 0, loadCustom = (name) => { const i = customOrder_.indexOf(name); if (i >= 0) customOrder_.splice(i, 1); customOrder_.push(name);
    let held = 0; for (const n of customOrder_) if (customBytes_(custom[n]) > 4194304) held += customBytes_(custom[n]);
    for (let j = 0; held > 41943040 && j < customOrder_.length - 1; j++) { const n = customOrder_[j], e = custom[n], b = customBytes_(e); if (b > 4194304 && customNow?.entry !== e) { held -= b; delete custom[n]; customOrder_.splice(j--, 1); } }
    return loadCustom0_(name); }, loadCustom0_ = (name) => custom[name] ||= {`]);
    (PATCH['js/audio/dcs.js'] ||= []).push(['    load(key) {', `    cap_(key, b) { if (!b) return; const sz = this.sz_ ||= new Map(); sz.set(key, b.length * (b.numberOfChannels || 1) * 2); let tot = 0; for (const v of sz.values()) tot += v;
      for (const k of this.buf.keys()) { if (tot <= 50331648) break; if (k === key || !sz.has(k)) continue; tot -= sz.get(k); sz.delete(k); this.buf.delete(k); } }
    load(key) {`], ['      let p = this.buf.get(key);', '      let p = this.buf.get(key); if (p) { this.buf.delete(key); this.buf.set(key, p); }'],
      ['              return await this.ctx.decodeAudioData(await r.arrayBuffer());', '              { const b_ = await this.ctx.decodeAudioData(await r.arrayBuffer()); this.cap_(key, b_); return b_; }']);
  }
  // the main menu's three VHS noise textures, made in C (~0.3 s of script in its first frames on the Switch; ?jsnoise: as the game)
  if (!/jsnoise/.test(nx.query)) (PATCH['js/ui/mainmenu.js'] ||= []).push(['const noise=()=>{const d=new ImageData(320,240);for(let i=0;i<d.data.length;i+=4){const v=Math.random()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255;}return gl.texture(d);};', 'const noise=()=>{const d=new ImageData(320,240);nx.noise(d.data);return gl.texture(d);};']);
  stT_('boot.js set-up'); nx.run('native/stages.js');
  let patchMs_ = 0, patchN_ = 0, runMs_ = 0; globalThis.startLog_ = () => nx.print(`start: ${patchN_} patched scripts read and patched, all patched ones ${patchMs_.toFixed(0)} ms; game scripts run in ${runMs_.toFixed(0)} ms`);
  const run = (name) => { const t0 = nx.now(); try { return run0(name); } finally { runMs_ += nx.now() - t0; } };
  // a patched script is kept compiled by its file and patches (all fitting), so later starts neither read nor patch it
  // the ES modules the 3D scenes import (three.js): their text with the patches for them (host.c mod_load asks)
  globalThis.nxPatch_ = (name, from, to) => (PATCH[name] ||= []).push([from, to]);   // for the port's other files (webgl.js: three.js)
  globalThis.nxModuleSource_ = (name) => { const b = nx.read(name); if (!b) return null; let src = nx.text(b);
    for (const [x, y] of PATCH[name] || []) { if (src.split(x).length !== 2) nx.print('ERROR patch does not fit ' + name + ': ' + x); src = src.replace(x, () => y); } return src; };
  const noPatch_ = new URLSearchParams(nx.query).get('nopatch');   // ?nopatch=<part of a file name>: that file as the game ships it (checks)
  if (noPatch_) for (const k of Object.keys(PATCH)) if (k.includes(noPatch_)) { nx.print('nopatch: ' + k); delete PATCH[k]; }
  const run0 = (name) => { const list = PATCH[name]; if (!list) return nx.run(name); const t0 = nx.now(), key = list.map(([a, b]) => a.length + ':' + b.length + ':' + a + b).join('\n');
    if (nx.run(name, null, key)) { patchMs_ += nx.now() - t0; return true; } let src = nx.text(nx.read(name)), fit = true;
    for (const [a, b] of list) { if (src.split(a).length !== 2) { fit = false; nx.print('ERROR patch does not fit ' + name + ' (' + (src.split(a).length - 1) + ' times): ' + a); } src = src.replace(a, () => b); }
    patchMs_ += nx.now() - t0; patchN_++; return fit ? nx.run(name, src, key) : nx.run(name, src); };
  // the metal and title pictures are read (24 files: ~130 ms of openings on the Switch) and decoded on the decode workers
  // while page.js starts; the title waits for titleReady_, a fight's metal_ makes any still missing
  const metals = {}, index = nx.read('native/art/metal.json'); if (index && !/&bake/.test(nx.query)) { const all = JSON.parse(nx.text(index)); for (const key in all) all[key].forEach((m, i) => readAsync_('native/art/' + m.file).then(decodeImage_).then((b) => { (metals[key] ||= [])[i] = { ...m, b }; if (metals[key].filter(Boolean).length === all[key].length) metals[key].ok = true; })); }
  const art = {}, ti = nx.read('native/art/title.json'); if (ti && !/&bake/.test(nx.query)) { const all = JSON.parse(nx.text(ti)); let left = all.length; globalThis.titleReady_ = Promise.all(all.map((k) => readAsync_(`native/art/title/${k}.png`).then(decodeImage_).then((b) => { art[k] = { bitmap_: b, width: b.width, height: b.height, naturalWidth: b.width, naturalHeight: b.height }; left--; }))); globalThis.titleArt_ = () => left ? null : art; }
  if (/&skycheck/.test(nx.query)) { let n = 0, bad = 0; globalThis.skyCheck_ = (a, b) => { n++; for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) { bad++; break; } if (n % 60 === 0) nx.print(`skies compared: ${n}, different: ${bad}`); }; }
  globalThis.metalKey_ = (src) => /title_(\w+)\.png/.exec(src || '')?.[1]; globalThis.metal_ = (key, make) => { const l = metals[key]; if (!l?.ok) { if (key && index) nx.print('making ' + key); return make(); } return l.map((m) => { const c = document.createElement('canvas'); c.width = m.w; c.height = m.h; c.pixels.set(pixelsOf_(m.b)); c.style.width = m.sw; c.style.height = m.sh; c.dataset.overlap = m.overlap; if (m.cls) c.className = m.cls; return c; }); };
  stT_('stages.js, metal and title art'); nx.run('native/page.js'); stT_('page.js'); nx.run('native/paint.js'); stT_('paint.js'); nx.run('native/touch.js'); nx.run('native/webgl.js');
  const t = nx.now(); let n = 0;
  // the translation tables (js/data/strings-*.js) wait while the language is English: i18n.js dict() / patterns() and the
  // narrator's phrase export run them, in their order, the first time they are needed (?nolazystrings: at start as before)
  const later = [], lazyStrings = !/nolazystrings/.test(nx.query) && (localStorage.getItem('kiu.lang') || 'en') === 'en';
  globalThis.nxStrings_ = () => { if (!later.length) return; const t0 = nx.now(), l = later.splice(0); for (const f of l) run(f); nx.print(`translation tables: ${l.length} scripts in ${(nx.now() - t0).toFixed(0)} ms`); };
  // document.scripts: versus.js fingerprint() hashes the game's scripts by it (both players need the same build; a room opened
  // from the start, ?netplay, asks while main.js runs); one that is not there is left out, as a browser does (index.html removes it on its error)
  const noScript = new Set(), scripts_ = [...html.matchAll(/<script\b[^>]*>/g)].map(m => /\ssrc="([^"]*)"/.exec(m[0])?.[1] || '');
  Object.defineProperty(document, 'scripts', { configurable: true, get: () => scripts_.filter(src => !noScript.has(src.split('?')[0])).map(src => ({ src: src ? new URL(src, 'http://switch/').href : '' })) });
  for (const m of html.matchAll(/<script[^>]*?src="([^"?]+)[^>]*>/g)) { if (/type="module"/.test(m[0])) continue; if (lazyStrings && /^js\/data\/strings-[\w.-]+\.js$/.test(m[1])) { later.push(m[1]); continue; } if (m[1] === 'js/main.js') { nx.run('native/overrides.js'); nx.run('native/hud.js'); nx.run('native/arc.js'); } if (!run(m[1])) { nx.print('no script ' + m[1]); noScript.add(m[1]); } n++; }

  nx.print(`${n} scripts in ${(nx.now() - t).toFixed(0)} ms`);
  if (/startlog/.test(nx.query)) { stT_('the game\'s scripts'); startLog_(); }
  const err = document.getElementById('err'); let shown = '', was = '';
  // a fight draws its own HUD (hud.js); of the page only the menus and the result screen over it are painted
  const overlays = (t) => { if (!t.loadingComplete) return null; const m = t.menu, o = []; if (t.postFight && !t.postFight.hidden) o.push(t.postFight); if (m) { for (const k of m.menus || [m]) if (k?.el) o.push(k.el); for (const l of m.lanes || []) if (l?.entry?.el) o.push(l.entry.el); } return o.length ? o : null; };
  globalThis.pageOverlays_ = () => { const sc = globalThis.__app?.screen; return typeof KINativeTest !== 'undefined' && sc instanceof KINativeTest && sc.loadingComplete ? overlays(sc) || [] : null; };   // for paint.js layoutFor
  // the menus' shared DCS boards keep on each channel the panning of the last clip it played (a fighter's place: the fight it came
  // from, until another clip plays there), and the narrator the last menu it read: at each change to a screen that is not a
  // fight, the boards' panning is let go (a clip still sounding keeps where it is) and so are menus no longer shown. ?keepold
  let gcSkip_ = null; globalThis.gcNow_ = () => { const ms = nx.gc(); gcSkip_ = 'NativeTesttrue'; if (ms > 30) nx.print(`collected in ${ms.toFixed(0)} ms as the VS screen ended`); };
  const forgetOld_ = () => { if (/keepold/.test(nx.query)) return; for (const p of globalThis.KIDCS?.players || []) for (const c of p.ch || []) c.panAt = null; globalThis.narratorForget_?.(); };
  let holdLeave_ = 0;   // an online room: − held a second leaves it (the browser game's Leave button is mouse-only)
  // Options > Display > Video Effect: the game's .video-effect overlay (css/style.css: scanlines, or CRT = vignette + scanlines + colour
  // stripes) over everything, as the browser shows it (z-index 10000, over the HUD and menus). Drawn here and not by page.js, which
  // doesn't paint the page in a fight. Each layer is a small texture made when the setting changes (the share of line in each of the
  // 720 rows; the stripes' colour in each column; the vignette at 1/8 size), drawn as one quad stretched over the overlay's box
  // (the 4:3 picture, or all 16:9 in a widescreen fight: body.wide-view). ?novfx: none
  const vfx_ = { key: '', q: [], t: [0, 0, 0] }, VM_ = Float32Array.of(1, 0, 0, 1, 0, 0), novfx_ = /novfx/.test(nx.query);
  const vfxBuild_ = (mode, sl, wide) => { const H = nx.height, k = 1080 / H, P = sl.thick + sl.gap, X = wide ? 0 : 240, W = wide ? 1920 : 1440, q = [];
    const tex = (i, w, h, px) => (vfx_.t[i] = nx.texture(vfx_.t[i], w, h, px));
    if (mode === 'crt') { const n = Math.round(W / k), d = new Uint8Array(n * 4), A = 0x10 / 255;   // repeating-linear-gradient(90deg, #f00 0 1px, #0f0 1px 2px, #00f 2px 3px), all at alpha 0x10
      for (let c = 0; c < n; c++) { const s = [0, 0, 0]; for (let j = 0; j < 8; j++) s[Math.floor(((c + (j + .5) / 8) * k) % 3)] += 1 / 8; for (let i = 0; i < 3; i++) d[c * 4 + i] = Math.round(255 * A * s[i]); d[c * 4 + 3] = Math.round(255 * A); }
      q.push({ t: tex(0, n, 1, d), x: X, w: W }); }
    { const d = new Uint8Array(H * 4), dark = sl.dark * (mode === 'crt' ? .8 : 1), F = (y) => Math.floor(y / P) * sl.thick + Math.min(y % P, sl.thick);   // 0deg: lines from the bottom, thick in every thick + gap
      for (let r = 0; r < H; r++) { const b = 1080 - r * k, a = b - k; d[r * 4 + 3] = Math.round(255 * dark * (F(b) - F(a)) / k); }
      q.push({ t: tex(1, 1, H, d), x: X, w: W }); }
    if (mode === 'crt') { const w = W / 8 | 0, h = 1080 / 8 | 0, d = new Uint8Array(w * h * 4), rx = W / 2 * Math.SQRT2, ry = 540 * Math.SQRT2;   // radial-gradient(ellipse at center, transparent 50%, #0009 100%)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = Math.hypot(((x + .5) * 8 - W / 2) / rx, ((y + .5) * 8 - 540) / ry); d[(y * w + x) * 4 + 3] = Math.round(0x99 * Math.max(0, Math.min(1, (t - .5) / .5))); }
      q.push({ t: tex(2, w, h, d), x: X, w: W }); }
    vfx_.q = q; };
  const videoFx_ = () => { const a = globalThis.__app; if (!a || novfx_) return; if (a.videoOverlay && a.videoOverlay.style.display !== 'none') { a.videoOverlay.style.display = 'none'; pageRev_.v++; }
    const mode = a.videoEffect; if (mode !== 'scanlines' && mode !== 'crt') return; const sl = a.scanline || { thick: 2, gap: 3, dark: .33 }, wide = !!a.wideView, key = mode + ',' + sl.thick + ',' + sl.gap + ',' + sl.dark + ',' + wide;
    if (vfx_.key !== key) { vfx_.key = key; vfxBuild_(mode, sl, wide); } for (const q of vfx_.q) nx.quad(q.t, VM_, q.x, 0, q.w, 1080, 0, 0, 1, 1, 1, 0, null); };
  // 4:3 Sides: in a fight drawn 4:3 (no widescreen stage picture; the arcade frame is a 14 px border the port doesn't draw in fights) the bars either side show the middle 16:9
  // of the picture, blurred on the GPU (nx.backdrop: halving blits into a 240 x 136 texture) and stretched over the whole screen, of
  // which the two bars are drawn at half brightness. Before the page (menus) and Overlays. ?nofill: none
  const fill_ = { t: 0 }, nofill_ = /nofill/.test(nx.query);
  const sideFill_ = (sc) => { if (nofill_ || !sc.loadingComplete || sc.disposed || !sc.world) return; const a = globalThis.__app; if (!a || a.wideView || !nxSideFill_()) return;
    // the picture's own edges: the game blacks out the columns past the stage's visible width (312 of 320 on most KI2 stages) and 8 at
    // the left on the Ship, so the sides start where the picture does and the blur is taken from the picture alone
    const def = sc.stage?.definition, right = def && !sc.wide && globalThis.KINativeStage?.visibleWidth ? KINativeStage.visibleWidth(def) : 320, x0 = 240 + (def?.id === 'ki2:12' ? 36 : 0), x1 = 240 + right * 4.5, ch = (x1 - x0) * 9 / 16;
    const k = nx.height / 1080; if (!fill_.t) fill_.t = nx.texture(0, 240, 136, new Uint8Array(240 * 136 * 4));
    nx.backdrop(fill_.t, Math.round(x0 * k), Math.round((540 - ch / 2) * k), Math.round((x1 - x0) * k), Math.round(ch * k));
    nx.quad(fill_.t, VM_, 0, 0, x0, 1080, 0, 0, x0 / 1920, 1, 0.5, 0, null); nx.quad(fill_.t, VM_, x1, 0, 1920 - x1, 1080, x1 / 1920, 0, 1, 1, 0.5, 0, null); };
  globalThis.eachFrame_ = (f) => { const np_ = globalThis.__app?.netplay; holdLeave_ = np_ && nx.pad()[0] & 256 ? holdLeave_ + 1 : 0; if (holdLeave_ === 60) { nx.print('online: room left (− held)'); try { np_.leave(); } catch (e) { nx.print('online: leave ' + e.message); } } if (!err.hidden && err.textContent !== shown) { shown = err.textContent; nx.print('GAME ERROR ' + shown); } const sc = globalThis.__app?.screen, fight = typeof KINativeTest !== 'undefined' && sc instanceof KINativeTest; const over = fight && overlays(sc); globalThis.pageShown_ = !fight || !!over; const place = sc?.constructor?.name + (fight ? !!sc.loadingComplete : ''); if (sc?.loadingComplete && sc.world && !sc.disposed) { const t = sc.world.t; if (t !== sc.stallT_) { if (sc.stallN_ > 90) nx.print('STALL over after ' + sc.stallN_ + ' frames'); sc.stallT_ = t; sc.stallN_ = 0; } else if (++sc.stallN_ === 90) { const m = sc.world.match; nx.print('STALL world.t ' + t + ' phase ' + m.phase + ' wait ' + m.wait + ' paused ' + m.paused + ' freeze ' + m.freeze + ' menu ' + !!sc.menu + ' ' + (sc.menu?.el?.className || '') + ' stageLoading ' + sc.stageLoading + ' vsLoading ' + !!sc.vsLoading + ' skull ' + !!sc.skullTaken + ' netplay ' + !!sc.netplay + ' replay ' + !!sc.replay + ' error ' + sc.loadError + ' disposed ' + sc.disposed + ' app.screen ' + (globalThis.__app?.screen === sc) + ' perfGuardMenu ' + (globalThis.KIPerfGuard?.menu ? KIPerfGuard.menu.el?.textContent?.slice(0, 80) : 'none')); } } if (sc?.loadError && sc.loadError !== sc.loggedError_) { sc.loggedError_ = sc.loadError; nx.print('LOAD ERROR ' + sc.loadError); } if (place !== was) { was = place; if (!fight) { forgetOld_(); gcSkip_ = null; } if (place === gcSkip_ || (fight && !sc.loadingComplete && !/gcold/.test(nx.query)) || (place === 'LadderScreen' && !/gcold/.test(nx.query))) gcSkip_ = null; else { const ms = nx.gc(); if (ms > 30) nx.print(`collected in ${ms.toFixed(0)} ms at ${place}`); } } if (fight) sideFill_(sc); if (!fight || over) try { pagePaint_(over || undefined); } catch (e) { nx.print('PAGE ' + e.message + '\n' + e.stack); if (++pageErrors > 5) nx.quit(); } videoFx_(); if (f % 300 === 0) { globalThis.nativeTimes_?.(); if (!fight) nx.print(pageStats_()); } }; let pageErrors = 0;
})();
// ?debug / ?loadlog: each step of a fight's loading, with the time since it began and the longest frame in it
if (/debug|loadlog/.test(nx.query)) { let t0 = 0, last = '', lt = 0, worst = 0, prev = 0; const tick = () => { const n = nx.now(); if (prev) worst = Math.max(worst, n - prev); prev = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const hook = () => { const P = globalThis.KINativeTest?.prototype; if (!P) return setTimeout(hook, 100); const set = P.setLoading, start = P.start;
    const F = KIFight.prototype, vs = F.playVs; F.playVs = function (pick) { const t = nx.now(); t0 = t; lt = t; worst = 0; nx.print('LOAD 0 ms VS screen'); const r = vs.call(this, pick); this.vsFramesReady?.then(() => nx.print(`LOAD ${(nx.now() - t0).toFixed(0)} ms VS clip frames decoded (${pick.map((p) => p.char.vs?.frames || 0).join(' + ')} frames)`)); r.then(() => nx.print(`LOAD ${(nx.now() - t0).toFixed(0)} ms VS clip over`)); return r; };
    P.setLoading = function (text, ...r) { const k = String(text).replace(/[\d\s\/·]+$/, ''), n = nx.now(); if (k !== last) { if (!t0) t0 = lt = n; nx.print(`LOAD ${(n - t0).toFixed(0)} ms (+${(n - lt).toFixed(0)}, worst frame ${worst.toFixed(0)}) ${k}`); last = k; lt = n; worst = 0; } return set.call(this, text, ...r); };
    const draw = P.drawFight; P.drawFight = function () { if (t0 && this.loadingComplete) { const n = nx.now(); nx.print(`LOAD ${(n - t0).toFixed(0)} ms (+${(n - lt).toFixed(0)}, worst frame ${worst.toFixed(0)}) done`); t0 = 0; last = ''; } return draw.call(this); }; };
  hook(); }
// ?fight=ki1_jago,ki2_jago&cpu1&on=<stage id>: that match, played as Ultimate Versus does
(() => {
  const q = new URLSearchParams(nx.query), fight = q.get('match'); if (!fight) return; const app = globalThis.__app, find = (id) => KIRoster.cast.find(c => c.id === id), [a, b] = fight.split(',');
  nx.print('stages: ' + KINativeStageCatalog.map(d => d.id + (d.stage3d ? '(3d)' : d.video ? '(video)' : d.motion ? '(motion)' : d.sky ? '(sky)' : '')).join(' '));
  app.sfxStop(); app.mode = 'versus'; app.versusEngine = 'ultimate'; app.nativeTesting = true;
  const pick = [{ char: find(a), cpu: q.has('cpu1') }, { char: find(b), cpu: !q.has('p2') }]; if (a === b) pick[1].color = 1; pick.nativeStage = q.get('on') || 'ki1:0'; app.onPicked(pick);
})();
// Warm-ups for a session's first fight (decoded only, as the character select's fighter-warm.js does; the fight's own
// preload then pins and uploads them):
// - the hit sparks, blood, hit effects and KI2 particles every native fight preloads for both games (~2000 pictures, a
//   third of a first fight's), once, 1.5 s into the first main menu, character select or ladder (?nofxwarm). The list
//   follows native-test.js's own effect section, without the palettes only some fighters use (those load with the fight);
// - the Ultimate ladder's next opponent while the ladder shows it (?nooppwarm); the character select warms the player;
// - after the effects, both games' combo announcers made once and dropped: their snapshots stay with KIBoot and KI2's
//   BREAKER frames in the breaker cache above, so a session's first fight with a KI2 fighter no longer makes them
//   (~1.8 s on the Switch; ?noannwarm);
// - the props of the ladder's next stage (KI2's jungle, ship, ...), decoded with the opponent until that fight has loaded
//   (~1.5 s of the Jungle's load on the Switch; ?nostagewarm).
// A session's first ladder fight on the Switch (vs Cinder): 5.1-5.6 s -> 3.6-3.7 s, about the 3.4 s of the VS clips.
(() => {
  const q = nx.query, fx = !/nofxwarm/.test(q), opp = !/nooppwarm/.test(q), ann = !/noannwarm/.test(q), stw = !/nostagewarm/.test(q); if (!fx && !opp) return;
  let fxStarted = false, fxLease = null, fightSeen = false, menuAt = 0, oppKey = null, stageLease = null, stageKey = null;
  const warmAnn = async (app) => { for (const g of [1, 2]) { if (fightSeen || !globalThis.KINativeAnnouncer || !globalThis.KIBoot) return; const t = nx.now();
      try { (await KINativeAnnouncer.create(app.gl, g)).release?.(); nx.print('warm-up: KI' + g + ' announcer in ' + ((nx.now() - t) / 1000).toFixed(1) + ' s'); } catch (e) { nx.print('warm-up: KI' + g + ' announcer: ' + e.message); } } };
  const warmStage = async (app, id) => { const d = globalThis.KINativeStageCatalog?.find((x) => x.id === id); if (!d || !globalThis.KINativeStageProps?.has(d)) return; const t = nx.now();
    try { const dir = 'arcade/art/' + (d.game === 1 ? 'kinst' : 'kinst2') + '/stage_actors/' + String(d.n).padStart(2, '0'), r = await fetch(dir + '/meta.json'); if (!r.ok) return;
      const list = (await r.json()).frames.filter((f) => !f.empty).flatMap((f) => [f.file, f.blend === 'add' ? f.indexFile : null]).filter(Boolean).map((f) => dir + '/' + f);   // as native-stage-props.js load
      const lease = await app.tex.preload(list, { concurrency: +(/[?&]stagec=(\d+)/.exec(q)?.[1] || 4), upload: false }); if (stageKey !== id) { lease.release(); return; } stageLease?.release(); stageLease = lease;
      nx.print('warm-up: ' + d.name + ' props (' + list.length + ') in ' + ((nx.now() - t) / 1000).toFixed(1) + ' s'); } catch (e) { nx.print('warm-up: stage props: ' + e.message); } };
  async function fxAssets() { const list = [], json = async (u) => { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); return r.json(); };
    for (const game of [1, 2]) { const dir = game === 1 ? 'kinst' : 'kinst2', records = game === 1 ? 0x8803422A : 0x880308CA, children = game === 1 ? 0x8805E310 : 0x8805E410;
      const im = await KINativeFighterData.program(game), meta = await json('arcade/art/' + dir + '/effects/meta.json'), anims = new Set();
      for (let id = 1; id < 40; id++) { const child = im.u8(records + id * 10 + 4); anims.add(im.u8(children + child * 8 + 4)); }
      if (game === 1) { anims.add(200); anims.add(62); anims.add(1); } else { anims.add(12); anims.add(31); }
      for (const pal of game === 1 ? [68, 69, 71, 72] : [7, 67, 68, 69, 72, 76]) for (const a of anims) for (const g of meta[pal]?.[a] || []) if (g.asset) list.push(g.asset);
      for (const frames of Object.values(await json('assets/native-hit-effects/ki' + game + '/meta.json'))) for (const g of frames) if (g.asset) list.push(g.asset); }
    for (const frames of Object.values(await json('arcade/art/native-additive/ki2/particles/meta.json'))) for (const g of frames) if (g.asset) list.push(g.asset);
    return list; }
  // in parts of 250: one preload of all 1992 took 81 ms of one frame on the Switch before its first picture
  const warmFx = async (app) => { try { const t = nx.now(), list = await fxAssets(), parts = []; for (let i = 0; i < list.length && !fightSeen; i += 250) parts.push(await app.tex.preload(list.slice(i, i + 250), { concurrency: 2, upload: false }));
    const lease = { release: () => { for (const l of parts.splice(0)) l.release(); } }; if (fightSeen) lease.release(); else fxLease = lease; nx.print('warm-up: ' + list.length + ' fight effect pictures in ' + ((nx.now() - t) / 1000).toFixed(1) + ' s'); } catch (e) { nx.print('warm-up: fight effects failed: ' + e.message); } if (ann) await warmAnn(app); };
  // a fight's own preload (it uploads) has them now: let go, as fighter-warm.js's releaseAll (menus' own preloads keep them)
  const P = KITextures.prototype, pre = P.preload; P.preload = async function (assets, opt = {}) { const fight = typeof KINativeTest !== 'undefined' && globalThis.__app?.screen instanceof KINativeTest, r = await pre.call(this, assets, opt); if (fight && opt.upload !== false) { fightSeen = true; fxLease?.release(); fxLease = null; } return r; };
  setInterval(() => { const app = globalThis.__app, sc = app?.screen; if (!app?.tex) return;
    const menu = (typeof KIMainMenu !== 'undefined' && sc instanceof KIMainMenu) || (typeof KISelect !== 'undefined' && sc instanceof KISelect) || (typeof KIUltimateLadderScreen !== 'undefined' && sc instanceof KIUltimateLadderScreen);
    if (fx && !fxStarted && menu) { if (!menuAt) menuAt = nx.now(); else if (nx.now() - menuAt > 1500 && globalThis.KINativeFighterData) { fxStarted = true; warmFx(app); } } else menuAt = 0;
    if (opp && globalThis.KIFighterWarm && typeof KIUltimateLadderScreen !== 'undefined' && sc instanceof KIUltimateLadderScreen && sc.view !== 'results' && app.nativeTesting) { const c = app.ladderRun?.current, ch = c && KIRoster.cast.find((x) => x.id === c.id), key = ch && c.id + ':' + (c.color | 0); if (key && key !== oppKey) { oppKey = key; const t = nx.now(); KIFighterWarm.warm(app, 1, ch, c.color | 0); KIFighterWarm.settled().then(() => nx.print('warm-up: ladder opponent ' + c.id + ' in ' + ((nx.now() - t) / 1000).toFixed(1) + ' s')); if (stw && c.stageId && stageKey !== c.stageId) { stageKey = c.stageId; warmStage(app, c.stageId); } } }
    else if (!(typeof KINativeTest !== 'undefined' && sc instanceof KINativeTest)) oppKey = null;
    // the stage props' lease: kept until that fight has loaded (its own props preload has them by then), or another screen
    if (stageLease && !(typeof KIUltimateLadderScreen !== 'undefined' && sc instanceof KIUltimateLadderScreen) && !(typeof KINativeTest !== 'undefined' && sc instanceof KINativeTest && !sc.loadingComplete)) { stageLease.release(); stageLease = null; stageKey = null; } }, 250);
})();
// ?debug: the fight screen's state every 5 s
if (/debug/.test(nx.query)) setInterval(() => { const s = __app.screen, w = s?.world; nx.print('STATE ' + JSON.stringify({ screen: s?.constructor?.name, text: s?.root?.querySelector('.nt-alert')?.textContent?.slice(0, 90), vs: s?.vsLoading?.textContent?.slice(-60), error: s?.loadError && String(s.loadError), complete: s?.loadingComplete, phase: w?.match?.phase, t: w?.t, hp: w?.actors?.slice(0, 2).map(a => a.read(0x54, 2)), worldErrors: w?.errors, stage: s?.stageId })); }, 5000);
// ?debug: each change of player 1's held buttons, with where both fighters are and what they are doing
if (/debug/.test(nx.query)) { let was = 0; setInterval(() => { const s = __app.screen, w = s?.world, h = s?.held?.[0] ?? 0; if (!w || h === was) return; was = h; nx.print('HELD ' + h.toString(2) + ' t ' + w.t + ' x ' + w.actors.slice(0, 2).map(a => ((a.read(4, 4) | 0) / 256).toFixed(0)) + ' hp ' + w.actors.slice(0, 2).map(a => a.read(0x54, 2))); }, 16); }
// ?bake (PC): makes the metal titles and writes them raw; bake.py turns them into pictures
if (/&bake/.test(nx.query)) (async () => {
  const out = {}, put = (key, list) => { out[key] = list.map((c, i) => { nx.write(`native/bake/${key}_${i}.rgba`, c.pixels); return { file: `metal/${key}_${i}.png`, w: c.width, h: c.height, sw: c.style.width, sh: c.style.height, overlap: c.dataset.overlap, cls: c.className || '' }; }); };
  const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
  put('ready', bake_.metalTitle(await load('img/fight-hud/title_ready.png'), bake_.READY)); for (const k in bake_.TITLE_ART) put(k, bake_.metalTitle(await load(bake_.TITLE_ART[k]), { blood: k === 'ultimate' }));
  for (const t of ['PLAYER 1 WINS', 'PLAYER 2 WINS', 'DRAW']) put('banner-' + t.replace(/ /g, '-'), [bake_.bannerTitle(t)]); if (__app.screen?.root) { const T = await new Promise((ok) => { globalThis.titleMade_ = ok; const c = document.createElement('canvas'); c.width = 1440; c.height = 1080; document.body.append(c); new KITitleFX(c); }); const l = { metal: T.metal, chrome: T.chrome, word: T.word, black: T.black }; T.letters.forEach((L, i) => { l['letter' + i] = L.cv; }); out.title = Object.keys(l).map((k) => { nx.write(`native/bake/title_${k}.rgba`, l[k].pixels); return { file: `title/${k}.png`, raw: `title_${k}`, w: l[k].width, h: l[k].height }; }); }
  nx.write('native/bake/metal.json', JSON.stringify(out, null, 1)); nx.print('baked'); nx.quit();
})();
// ?go=<expression>: straight to a screen (tests), with app as the game's own object
(() => { const g = new URLSearchParams(nx.query).get('go'); if (g) setTimeout(() => { const app = globalThis.__app; app.sfxStop?.(); new Function('app', g)(app); }, 300); })();
// ?boxes=<selector>: where those elements are and how they look, after 4 s
(() => { const g = new URLSearchParams(nx.query).get('boxes'); if (g) setTimeout(() => { for (const e of document.querySelectorAll(g)) { const r = e.getBoundingClientRect(), b = page_.boxes.get(e); nx.print('BOX ' + e.localName + '.' + e.className + ' ' + [r.x, r.y, r.width, r.height].map(v => Math.round(v / 1.5)) + ' ' + (b ? b.d + ' bg ' + (b.cs['background-color'] || '') + ' ' + (b.cs['background-image'] || '').slice(0, 80) + ' op ' + (b.cs.opacity ?? '') + ' top ' + b.cs.top + ' bottom ' + b.cs.bottom + ' ai ' + b.cs['align-items'] + (b.look ? ' look' : '') : 'no box')); } }, 4000); })();
// ?stagecheck: js/stagecheck.js
if (/stagecheck/.test(nx.query)) nx.run('native/stagecheck.js');
// ?arccheck=1|2: js/arccheck.js
if (/arccheck/.test(nx.query)) nx.run('native/arccheck.js');
// ?shakegen: js/shakegen.js (native/shakes.json)
if (/shakegen/.test(nx.query)) setTimeout(() => nx.run('native/shakegen.js'), 0);
// ?dscheck: js/dscheck.js (Direct Stream decoders, C against script)
if (/dscheck/.test(nx.query)) setTimeout(() => nx.run('native/dscheck.js'), 0);
stT_('rest of boot.js');
