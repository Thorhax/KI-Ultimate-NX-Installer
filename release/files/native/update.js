// native/update.js: Options › Updates and the main menu's update check, on the Switch. The game's js/ui/updates.js asks its local
// server (serve.ps1, which runs tools/updater) at api/update/*; env.js hands those requests here, and this answers as that server
// does. New versions of the port's own files (the NRO, these scripts, the art and fonts, Mesa's shader cache) come from the
// installer page's release on GitHub: release/manifest.json, signed (manifest.json.sig, ECDSA P-256 over its exact bytes, checked
// against KEY_ below; installer/make_release.py signs it), then every file checked against the SHA-256 the manifest gives.
// The player's own files (game.pak, arcade.pak, the disks, skies and arcade modules the installer made) and everything else of
// theirs (settings, saves, replays, custom packs, personal.js) are never touched; an update that needs new ones (another game
// version, another arcade module ABI) says to run the installer again instead.
// Files that changed are downloaded into native/update/stage/; host.c (update_swap) puts them in place at exit, keeping the old
// ones in native/update/old/ (Roll Back Update), and the NRO starts again (location.reload is nx.relaunch here).
// native/update-url.txt, if there, names another release folder (a test server).
(() => {
  'use strict';
  const BASE_ = 'https://raw.githubusercontent.com/Thorhax/KI-Ultimate-NX-Installer/main/release/';
  const KEY_ = 'BNuC2YhKQUXTtiSMx6/zp81ttMn+PwrRo1rsksCfJHMvHAXjxsjnq8b98vyafCKl+z6R7Q1J3vg+hwMov4L6gYA=';
  const U = 'native/update/', STAGE = U + 'stage/', OLD = U + 'old/', CHUNK = 4 << 20;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
  const readJson = (p) => { try { const b = nx.read(p); return b ? JSON.parse(nx.text(b)) : null; } catch (e) { return null; } };
  const hex = (b) => { let s = ''; for (const x of new Uint8Array(b)) s += (x < 16 ? '0' : '') + x.toString(16); return s; };
  const sha = (b) => hex(nx.sha256(b));
  let game_ = null; const gameVersion = () => game_ ||= readJson('version.json')?.version || '?';
  const ver = (rel) => gameVersion() + ' NX ' + rel;
  const base = () => { try { const b = nx.read('native/update-url.txt'); const u = b && nx.text(b).trim(); if (u) return u.endsWith('/') ? u : u + '/'; } catch (e) {} return BASE_; };
  const channel = () => { try { return localStorage.getItem('kiu.updates.channel') === 'beta' ? 'beta' : 'stable'; } catch (e) { return 'stable'; } };
  const isCache = (p) => p.startsWith('native/glcache/');   // Mesa adds to its cache as it goes: only a missing file is fetched
  // what the swap at exit left (host.c writes a failure itself), and what is installed now (written with each update; the installer
  // writes one too)
  const result = readJson(U + 'result.json');
  const S = { state: result?.state || 'idle', result: result?.result, version: result?.version, updatedAt: result?.updatedAt, message: result?.message || '', opId: '', progress: null, lastCheck: null };
  let running = false, restart = 0, plan = null, ops = 0;
  const say = (state, message, progress = null) => { S.state = state; S.message = message; S.progress = progress; };
  const fail = (message, code) => { const e = new Error(message); e.code = code; throw e; };

  // ---- the files: every file under a folder, a file's SHA-256 here
  const walk = (dir, out = []) => { for (const f of nx.list(dir) || []) { if (f.dir) walk(dir + f.name + '/', out); else out.push(dir + f.name); } return out; };
  const clear = (dir) => { for (const p of walk(dir)) nx.remove(p); };
  const localSha = (p) => { if (nx.size(p) < 0) return null; const b = nx.read(p); return b ? sha(b) : null; };
  // the NRO's code, without its assets (the installer and the updater put the player's own icon in those)
  const nroBody = (b) => { const v = new DataView(b); if (b.byteLength < 0x40 || v.getUint32(0x10, true) !== 0x304F524E) return null; const n = v.getUint32(0x18, true); return n <= b.byteLength ? b.slice(0, n) : null; };
  // the release NRO (no icon) with the icon of the one running (installer/lib/nro.js nroSetIcon, which this follows)
  const withIcon = (nro, from) => {
    const sec = (v, n, i) => ({ off: Number(v.getBigUint64(n + 8 + i * 16, true)), size: Number(v.getBigUint64(n + 16 + i * 16, true)) });
    const fv = new DataView(from), fn = fv.getUint32(0x18, true); if (fv.getUint32(fn, true) !== 0x54455341) return nro;
    const ic = sec(fv, fn, 0); if (!ic.size) return nro; const jpeg = new Uint8Array(from, fn + ic.off, ic.size);
    const v = new DataView(nro), n = v.getUint32(0x18, true); if (v.getUint32(n, true) !== 0x54455341) return nro;
    const nacp = sec(v, n, 1), romfs = sec(v, n, 2), H = 0x38, iconOff = H, nacpOff = iconOff + jpeg.length, romfsOff = nacpOff + nacp.size;
    const src = new Uint8Array(nro), out = new Uint8Array(n + romfsOff + romfs.size), w = new DataView(out.buffer);
    out.set(src.subarray(0, n)); w.setUint32(n, 0x54455341, true); w.setUint32(n + 4, 0, true);
    [[iconOff, jpeg.length], [nacpOff, nacp.size], [romfsOff, romfs.size]].forEach(([o, s], i) => { w.setBigUint64(n + 8 + i * 16, BigInt(o), true); w.setBigUint64(n + 16 + i * 16, BigInt(s), true); });
    out.set(jpeg, n + iconOff); out.set(src.subarray(n + nacp.off, n + nacp.off + nacp.size), n + nacpOff); if (romfs.size) out.set(src.subarray(n + romfs.off, n + romfs.off + romfs.size), n + romfsOff);
    return out.buffer; };

  // ---- the server
  async function get(url, range) {
    let r; try { r = await fetch(url, { cache: 'no-store', headers: range ? { Range: 'bytes=' + range[0] + '-' + range[1] } : {} }); } catch (e) { fail('Could not reach the update server.', 'offline'); }
    if (r.status === 404) fail('The update server has no release here yet.', 'missing');
    if (!r.ok) fail('The update server answered ' + r.status + '.', 'server');
    return { status: r.status, body: await r.arrayBuffer() };
  }
  // a file in 4 MB parts where the server takes ranges (progress as it comes), else whole
  async function getFile(url, size, onBytes) {
    if (size <= CHUNK) { const b = (await get(url)).body; onBytes(b.byteLength); return b; }
    const out = new Uint8Array(size); let at = 0;
    while (at < size) { const r = await get(url, [at, Math.min(size, at + CHUNK) - 1]);
      if (r.status !== 206) { onBytes(r.body.byteLength - at); return r.body; }   // the whole file
      out.set(new Uint8Array(r.body).subarray(0, size - at), at); at += r.body.byteLength; onBytes(r.body.byteLength); }
    return out.buffer;
  }
  async function manifest() {
    const b = base(), m = (await get(b + 'manifest.json')).body; let sig = null;
    try { sig = nx.base64(nx.text((await get(b + 'manifest.json.sig')).body).trim()); } catch (e) { if (e.code === 'offline') throw e; }
    if (!sig || sig.byteLength !== 64 || !nx.ecVerify(nx.base64(KEY_), m, sig)) fail('The update information is not signed by this port: it failed its security check and was ignored.', 'signature');
    let j; try { j = JSON.parse(nx.text(m)); } catch (e) { fail('The update information could not be read.', 'server'); }
    if (!Number.isInteger(j.port_release) || !Array.isArray(j.files)) fail('The update information is for another kind of updater.', 'server');
    for (const f of j.files) if (typeof f.path !== 'string' || f.path.includes('..') || f.path.startsWith('/') || !/^[0-9a-f]{64}$/.test(f.sha256)) fail('The update information lists a file it may not.', 'server');
    return j;
  }
  // why this release cannot go in over what is here (null: it can)
  const blocker = (m) => m.game_version !== gameVersion() ? 'This version of the port is for KI Ultimate ' + m.game_version + ' and your files are ' + gameVersion() + '. Update KI Ultimate on your PC, then make a new package with the installer page.'
    : m.arc_abi !== nx.arcAbi ? 'This version of the port needs new arcade modules. Make a new package with the installer page (your saves and settings carry over).' : null;
  const installed = () => readJson(U + 'installed.json');
  // what an update from m would download (without hashing: by what installed.json says is here)
  function estimate(m) { const had = installed()?.files || {}; let n = m.nro_size || 0;
    for (const f of m.files) if (isCache(f.path) ? nx.size(f.path) < 0 : had[f.path] !== f.sha256) n += f.size; return n; }

  // ---- the operations, run one at a time; status() reports each as it goes
  async function check() {
    say('checking', 'Checking for updates');
    try { const m = await manifest(), newer = m.port_release > nx.release, why = newer ? blocker(m) : null;
      const notes = (why ? why + '\n\n' : '') + (m.notes || '');
      S.lastCheck = { ok: true, channel: channel(), current: ver(nx.release), latest: m.game_version + ' NX ' + m.port_release, updateAvailable: newer, downloadSize: newer ? estimate(m) : 0, changelog: notes ? { en: notes } : undefined, checkedAt: new Date().toISOString() };
    } catch (e) { S.lastCheck = { ok: false, channel: channel(), code: e.code || 'error', error: e.message, current: ver(nx.release) }; }
    say('idle', '');
  }
  // download what differs from m into native/update/stage/ (repair: m is this same version)
  async function fetchFiles(m, repair) {
    say('verifying', 'Checking files', { files: 0, totalFiles: m.files.length + 1 }); clear(STAGE); plan = null;
    const todo = [];
    for (let i = 0; i < m.files.length; i++) { const f = m.files[i];
      if (isCache(f.path) ? nx.size(f.path) < 0 : localSha(f.path) !== f.sha256) todo.push(f);
      if (i % 8 === 7) { S.progress = { files: i + 1, totalFiles: m.files.length + 1 }; await wait(0); } }
    const mine = nx.read(nx.self); if (!mine) fail('Could not read ' + nx.self + '.');
    const body = nroBody(mine), nro = !repair || !body || sha(body) !== m.nro_body_sha256;
    const total = todo.reduce((a, f) => a + f.size, 0) + (nro ? m.nro_size : 0); let got = 0;
    const tick = (n) => { got += n; S.progress = { bytes: got, totalBytes: total }; };
    say('downloading', 'Downloading', { bytes: 0, totalBytes: total });
    const b = base();
    for (let i = 0; i < todo.length; i += 4) {   // four at a time
      await Promise.all(todo.slice(i, i + 4).map(async (f) => { const d = await getFile(b + f.src, f.size, tick);
        if (d.byteLength !== f.size || sha(d) !== f.sha256) fail(f.path + ' did not download correctly. Nothing was changed.');
        if (!nx.write(STAGE + f.path, d) || nx.size(STAGE + f.path) !== f.size) fail('Could not write ' + STAGE + f.path + ' (is the SD card full?). Nothing was changed.'); })); }
    if (nro) { const d = await getFile(b + m.nro, m.nro_size, tick);
      if (sha(d) !== m.nro_sha256) fail('The NRO did not download correctly. Nothing was changed.');
      const out = withIcon(d, mine); if (!nx.write(STAGE + 'ki-port.nro', out) || nx.size(STAGE + 'ki-port.nro') !== out.byteLength) fail('Could not write the new NRO (is the SD card full?). Nothing was changed.'); }
    const files = {}; for (const f of m.files) files[f.path] = f.sha256;
    nx.write(STAGE + 'installed.json', JSON.stringify({ port_release: m.port_release, game_version: m.game_version, arc_abi: m.arc_abi, date: m.date, files }));
    plan = { m, todo, nro, repair };
    return todo.length + (nro ? 1 : 0);
  }
  // the list host.c works through at exit, and what to say once it has
  // (a repair keeps no copies: Roll Back still goes to the version before the last update)
  function stageApply(res) {
    const { m, todo, nro } = plan, L = [], keep = res !== 'repaired', bak = (p) => keep ? OLD + p : '';
    if (keep) clear(OLD);   // the backup of this update replaces the last one
    for (const f of todo) L.push(STAGE + f.path + '\t' + f.path + '\t' + (isCache(f.path) ? '' : bak(f.path)));
    if (nro) L.push(STAGE + 'ki-port.nro\t' + nx.self + '\t' + (keep ? OLD + nx.self : U + 'repair/' + nx.self));   // never without a copy: no NRO, no game
    L.push(STAGE + 'installed.json\t' + U + 'installed.json\t' + bak(U + 'installed.json'));
    if (keep) { nx.write(STAGE + 'old-info.json', JSON.stringify({ release: nx.release, version: ver(nx.release) })); L.push(STAGE + 'old-info.json\t' + OLD + 'info.json\t'); }
    nx.write(STAGE + 'result.json', JSON.stringify({ state: 'done', result: res, version: m.game_version + ' NX ' + m.port_release, updatedAt: res + '-' + Date.now() }));
    L.push(STAGE + 'result.json\t' + U + 'result.json\t');
    if (!nx.write(U + 'apply.txt', L.join('\n') + '\n')) fail('Could not write ' + U + 'apply.txt. Nothing was changed.');
  }
  const done = (state, res, message) => { nx.write(U + 'result.json', JSON.stringify({ state, result: res, version: ver(nx.release), message, updatedAt: res + '-' + Date.now() })); };
  const ready = () => { running = false; restart = 1; };   // status() is down once (the game's restartAndReload), then up: location.reload

  const OPS = {
    async check() { await check(); },
    async download() { say('checking', 'Checking for updates'); const m = await manifest(); if (m.port_release <= nx.release) fail('There is no newer version to download.'); const why = blocker(m); if (why) fail(why);
      await fetchFiles(m, false); say('ready', 'Ready to install'); },
    async apply() { if (!plan || S.state !== 'ready') fail('Download the update first.'); stageApply('updated'); say('installing', 'Installing'); ready(); },
    async repair() {
      try { const m = await manifest(); if (m.port_release !== nx.release) fail(m.port_release > nx.release ? 'A newer version is out: install it from Check for Updates instead (it replaces every file of the port).' : 'The update server has an older version than this one, so it cannot repair it.');
        const why = blocker(m); if (why) fail(why);
        const n = await fetchFiles(m, true); if (n) { stageApply('repaired'); say('installing', 'Repairing ' + n + ' file' + (n > 1 ? 's' : '')); }
        else { clear(STAGE); done('done', 'repaired'); say('done', 'Every file was as it should be.'); } }
      catch (e) { clear(STAGE); done('failed', 'failed', e.message); say('failed', e.message); }
      ready(); },
    async rollback() { const info = readJson(OLD + 'info.json'); if (!info) fail('There is no earlier version to go back to.');
      const L = walk(OLD).filter((p) => p !== OLD + 'info.json').map((p) => p + '\t' + p.slice(OLD.length) + '\t');
      nx.write(STAGE + 'result.json', JSON.stringify({ state: 'done', result: 'rolled-back', version: info.version, updatedAt: 'rolled-back-' + Date.now() }));
      L.push(STAGE + 'result.json\t' + U + 'result.json\t', OLD + 'info.json\t' + U + 'rolled-back.json\t');
      if (nx.size(OLD + U + 'installed.json') < 0) nx.remove(U + 'installed.json');   // the version before had none (the installer's own, or older)
      if (!nx.write(U + 'apply.txt', L.join('\n') + '\n')) fail('Could not write ' + U + 'apply.txt.');
      say('installing', 'Rolling back'); ready(); },
  };
  async function start(op) {
    if (running) return { ok: false, error: 'busy' };
    const run = OPS[op]; if (!run) return { ok: false, error: 'Not on the Switch.' };
    const opId = op + '-' + ++ops; S.opId = opId; running = true;   // each operation says what it is doing
    const p = run().then(() => { if (op !== 'repair' && op !== 'rollback' && op !== 'apply') running = false; },
      (e) => { nx.print('update ' + op + ': ' + e.message); say('failed', e.message); running = false; });
    if (op === 'apply' || op === 'rollback') { await p; if (S.state === 'failed') return { ok: false, error: S.message }; }
    return { ok: true, opId };
  }
  function status() {
    if (restart > 0) { restart--; return json({ ok: false }, 503); }
    const here = nx.self && !nx.self.includes(':') && nx.size(nx.self) > 0;
    return json({ mode: 'release', devCheckout: false, managed: here, available: true, running, canRollback: !running && nx.size(OLD + 'info.json') >= 0,
      version: { version: ver(nx.release), build: 'NX ' + nx.release, releaseDate: installed()?.date },
      status: { state: S.state, opId: S.opId, message: S.message, progress: S.progress, lastCheck: S.lastCheck, result: S.result, version: S.version, updatedAt: S.updatedAt } });
  }
  globalThis.nxUpdate_ = (p, o) => {
    const op = p.slice('api/update/'.length);
    if (op === 'status') return status();
    if (String(o?.method || 'GET').toUpperCase() !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
    return start(op).then((r) => json(r));
  };
})();
