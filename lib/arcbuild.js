// arcbuild.js: an arcade module (native/arc_kiN.bin) from the player's files: arcgen.js makes the C (from the program in
// ki-arcade/out and the game's own translation, js/engine/gen/kiN.js), Clang and LLD (built for WebAssembly, run by
// wasi.js) compile and link it for the Switch's CPU, arcmod.js turns the result into the module arc.c loads.
// FLAGS must stay as build.sh's ARCFLAGS.
'use strict';
import { runWasi, MemFS } from './wasi.js';

export const FLAGS = ['--target=aarch64-none-elf', '-mcpu=cortex-a57', '-O2', '-fPIC', '-ffp-contract=off', '-fno-math-errno', '-fno-strict-aliasing', '-ffreestanding', '-DARC_MODULE', '-w'];
export const LINK = ['-shared', '--hash-style=sysv', '-z', 'norelro', '-z', 'max-page-size=4096'];

// clang: a compiled WebAssembly.Module of the llvm multi-call program; c: the C text; arcH: arc.h's text -> the .so's bytes
export async function compileArc(clang, game, c, arcH, log = () => {}) {
  const fs = new MemFS(), d = new TextDecoder(), name = 'arc_ki' + game;
  fs.write('/w/arc.h', arcH); fs.write('/w/' + name + '.c', c);
  let err = ''; const stderr = (b) => { err += d.decode(b); };
  const t0 = Date.now();
  let code = await runWasi(clang, { args: ['clang', ...FLAGS, '-I/w', '-c', '/w/' + name + '.c', '-o', '/w/' + name + '.o'], fs, stderr });
  if (code || !fs.read('/w/' + name + '.o')) throw new Error('clang (KI' + game + ') stopped with ' + code + ': ' + err.slice(-2000));
  log('KI' + game + ' compiled in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  code = await runWasi(clang, { args: ['ld.lld', ...LINK, '-o', '/w/' + name + '.so', '/w/' + name + '.o'], fs, stderr });
  const so = fs.read('/w/' + name + '.so');
  if (code || !so) throw new Error('ld.lld (KI' + game + ') stopped with ' + code + ': ' + err.slice(-2000));
  return so.slice();
}
