// build.js: the whole Switch package, as one zip, from the player's own KI Ultimate install and the port's release files.
// The same code runs in the browser (app.js: folders through the File System Access API, the zip to a file the player
// picks) and in Node (test/build-node.mjs).
//   src: the player's KI Ultimate folder, the one that holds ki-ultimate/ and ki-arcade/ (list, isFile, isDir, size,
//        bytes, stream); rel: the release files (manifest, bytes(path)); sink: where the zip goes (write, close)
//   opts: makeArc(game, cText) -> module bytes (Clang in a worker), makeIcon(png) -> JPEG (or null: no icon),
//        customPacks (default true), log(text), progress(done, total, what)
'use strict';
import { ZipWriter } from './zip.js';
import { pakList, pakLayout, pakStream } from './pak.js';
import { skyBin, skyStages } from './sky.js';
import { nroSetIcon } from './nro.js';

const GAME = 'ki-ultimate/', DATA = 'ki-arcade/', OUT = 'switch/ki-ultimate/';
const dec = new TextDecoder();

// what must be there: the game folder of the right version, built (its generated arcade program and art), and the data
export async function check(src, rel) {
  const problems = [], need = async (p, what) => { if (!(await src.isFile(p)) && !(await src.isDir(p))) problems.push(what + ' (' + p + ')'); };
  if (!(await src.isDir('ki-ultimate')) || !(await src.isDir('ki-arcade')))
    return { ok: false, problems: ['This is not a KI Ultimate install folder: choose the folder that holds both ki-ultimate and ki-arcade (by default "KI Ultimate" in your user folder).'] };
  let version = null;
  try { version = JSON.parse(dec.decode(await src.bytes(GAME + 'version.json'))).version; } catch { problems.push('ki-ultimate/version.json could not be read'); }
  if (version && version !== rel.manifest.game_version) problems.push('This install is KI Ultimate ' + version + '; this package is for ' + rel.manifest.game_version + '. Install that version (or use the installer made for yours).');
  await need(GAME + 'index.html', 'the game'); await need(GAME + 'js/engine/gen/ki1.js', 'the KI1 program the game builds from your ROMs');
  await need(GAME + 'js/engine/gen/ki2.js', 'the KI2 program the game builds from your ROMs'); await need(GAME + 'img/Ultimate.png', 'the title logo');
  for (const f of ['out/kinst_l15d.bin', 'out/kinst2_l14.bin', 'disk/kinst.raw', 'disk/kinst2.raw', 'out/art/kinst2/stages']) await need(DATA + f, 'the arcade data');
  if (problems.length) problems.push('If the game\'s own setup did not finish, run it again first (it continues where it stopped), then try again here.');
  return { ok: !problems.length, version, problems };
}

//   opts.writer: in place of the zip, anything with addBytes(name, bytes), addStream(name, chunks) and close() (the Windows
//   setup's folder writer, installer/lib/nxpack.mjs); opts.readme: where README.txt goes (default: the zip's top)
export async function build(src, rel, sink, opts) {
  const log = opts.log || (() => {}), M = rel.manifest, zip = opts.writer || new ZipWriter(sink);
  let done = 0, total = 0, arcErr = null;
  // a failed arcade module stops the build at once (at the next file written), not after gigabytes more
  const prog = (what, n = 0) => { if (arcErr) throw arcErr; done += n; opts.progress?.(done, total, what); };
  const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';

  // the arcade modules first: they take longest (Clang), and the rest is written while they are made
  log('Making the arcade programs for the Switch from your files (KI1 and KI2)...');
  const arcs = [1, 2].map(async (g) => {
    const name = 'ki' + g, cfg = globalThis.arcgen.CFG[name];
    const rom = await src.bytes(DATA + 'out/' + cfg.bin), js = dec.decode(await src.bytes(GAME + 'js/engine/gen/' + name + '.js'));
    const aiP = GAME + 'js/engine/gen/ai-' + name + '.js', ai = (await src.isFile(aiP)) ? dec.decode(await src.bytes(aiP)) : null;
    const { c, blocks } = globalThis.arcgen(name, rom, js, ai, (...a) => log(a.join(' ')));
    log('KI' + g + ': ' + blocks + ' blocks of C, compiling...');
    const mod = await opts.makeArc(g, c); log('KI' + g + ' arcade module ready (' + (mod.length / 1048576).toFixed(1) + ' MB, ' + secs() + ')'); return mod;
  });
  arcs.forEach((p) => p.catch((e) => { arcErr ||= e; }));

  // what goes in, and how big it is
  log('Listing your game files...');
  const gameList = await pakList(src, ['js', 'assets', 'audio', 'css', 'img', 'index.html', 'moves', 'Stages', 'version.json'].map((t) => ({ path: t, real: GAME + t })));
  const arcadeFiles = await pakList(src, [{ path: 'arcade', real: DATA + 'out' }]);
  const skies = await skyStages(src, DATA + 'out/art/kinst2/stages');
  const disks = []; for (const d of ['kinst.raw', 'kinst2.raw']) disks.push({ name: d, size: await src.size(DATA + 'disk/' + d) });
  const packs = [];
  if (opts.customPacks !== false && (await src.isDir(GAME + 'Custom Characters and Stages'))) {
    async function walk(rel) { for (const e of await src.list(GAME + rel)) { const p = rel + '/' + e.name; if (e.dir) await walk(p); else packs.push({ path: p, size: await src.size(GAME + p) }); } }
    await walk('Custom Characters and Stages');
  }
  const sum = (l) => l.reduce((a, b) => a + b.size, 0);
  total = sum(gameList) + sum(arcadeFiles) + sum(disks) + sum(packs) + M.files.reduce((a, b) => a + b.size, 0) + skies.length * 50e6;
  log(`${gameList.length} game files, ${arcadeFiles.length} arcade files, ${skies.length} KI2 skies, ${packs.length} custom pack files: about ${(total / 1e9).toFixed(1)} GB`);

  // the NRO, with an icon made from the player's own title logo
  let nro = await rel.bytes(M.nro);
  if (opts.makeIcon) { try { nro = nroSetIcon(nro, await opts.makeIcon(await src.bytes(GAME + 'img/Ultimate.png'))); } catch (e) { log('(no icon: ' + e.message + ')'); } }
  await zip.addBytes(OUT + 'ki-port.nro', nro, { deflate: false }); prog('NRO');
  // the port's own files (scripts, fonts, its art, the shader cache)
  for (const f of M.files) { await zip.addBytes(OUT + f.path, await rel.bytes(f.src)); prog(f.path, f.size); }
  // what the port's updater (js/update.js) compares a release with: these files as they are now
  await zip.addBytes(OUT + 'native/update/installed.json', new TextEncoder().encode(JSON.stringify({ port_release: M.port_release, game_version: M.game_version, arc_abi: M.arc_abi, date: M.date, files: Object.fromEntries(M.files.map((f) => [f.path, f.sha256])) })));
  log('Port files added (' + M.files.length + ')');

  // game.pak: the game's scripts, pictures, sounds (as the browser would load them)
  { const lay = pakLayout(gameList, true); log('game.pak: ' + lay.count + ' files, ' + (lay.size / 1e6).toFixed(0) + ' MB');
    await zip.addStream(OUT + 'game.pak', pakStream(src, gameList, lay, (n) => prog('game.pak', n))); }
  // arcade.pak: the arcade data the game's setup extracted from your ROMs and disk images
  { const lay = pakLayout(arcadeFiles, false); log('arcade.pak: ' + lay.count + ' files, ' + (lay.size / 1e6).toFixed(0) + ' MB');
    await zip.addStream(OUT + 'arcade.pak', pakStream(src, arcadeFiles, lay, (n) => prog('arcade.pak', n))); }
  // the hard-disk images, as the game reads them
  for (const d of disks) { await zip.addStream(OUT + 'disk/' + d.name, (async function* () { for await (const c of src.stream(DATA + 'disk/' + d.name)) { prog(d.name, c.length); yield c; } })()); }
  // the KI2 skies, in the port's own form
  for (const s of skies) { const { bytes } = await skyBin(await src.bytes(s.file)); await zip.addBytes(OUT + 'native/sky/' + s.stage + '.bin', bytes, { deflate: false }); prog('sky ' + s.stage, 50e6); }
  log('Skies done (' + skies.length + ')');
  for (const p of packs) { await zip.addStream(OUT + p.path, src.stream(GAME + p.path)); prog(p.path, p.size); }
  if (packs.length) log('Custom characters and stages added');

  log('Waiting for the arcade programs...');
  const mods = await Promise.all(arcs);
  for (let g = 1; g <= 2; g++) await zip.addBytes(OUT + 'native/arc_ki' + g + '.bin', mods[g - 1]);
  await zip.addBytes(opts.readme || 'README.txt', new TextEncoder().encode(readme(M)));
  const r = await zip.close();
  log(`Done: ${r.files} files, ${(r.bytes / 1e9).toFixed(2)} GB in ${secs()}`);
  return r;
}

function readme(M) {
  return `KI Ultimate NX ${M.port_version} for Nintendo Switch (homebrew)
Made by the KI Ultimate NX installer from your own KI Ultimate install (game version ${M.game_version}).
It holds files built from your own arcade ROMs and disk images: it is for your own use. Do not share it.

Install
  1. Copy the switch folder to the root of your SD card (it becomes sdmc:/switch/ki-ultimate/).
     If an older copy is there, let the new files replace the old ones.
  2. Start "KI Ultimate NX" from the homebrew menu. Start the homebrew menu through a game (hold R while
     starting a game), not the album, so the port gets the full memory.
  3. The first start takes a few seconds longer: the port compiles the game's scripts once (native/qbc.bin).

Controls
  Switch layout: A confirms, B goes back, + is Start. A second controller is player 2. The touch screen works
  as the mouse wherever the game wants one.

The port: KI Ultimate NX by Thorhax (ko-fi.com/thorhax). The game: KI Ultimate (github.com/BranchUnknown/ki-ultimate).
Killer Instinct is a trademark of Microsoft; this is a fan project, not affiliated with Microsoft, Rare or Nintendo.
`;
}
