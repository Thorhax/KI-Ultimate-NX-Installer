// nro.js: the NRO's homebrew menu icon replaced. The release NRO has none (an icon of the game's own art would be game
// art in a release); the installer makes one from the player's own copy (icon.js) and puts it in here.
// An NRO's assets follow its code: "ASET", version, then {offset, size} (u64, from the ASET) of the icon, the NACP and the
// RomFS. They are written again as icon, NACP, RomFS, as elf2nro does.
'use strict';

export function nroSetIcon(nro, jpeg) {
  const v = new DataView(nro.buffer, nro.byteOffset, nro.byteLength);
  if (v.getUint32(0x10, true) !== 0x304F524E) throw new Error('nro: not an NRO');
  const n = v.getUint32(0x18, true);
  if (v.getUint32(n, true) !== 0x54455341) throw new Error('nro: no assets');
  const sec = (i) => { const o = n + 8 + i * 16; return { off: Number(v.getBigUint64(o, true)), size: Number(v.getBigUint64(o + 8, true)) }; };
  const nacp = sec(1), romfs = sec(2), get = (s) => nro.subarray(n + s.off, n + s.off + s.size);
  const H = 0x38, iconOff = H, nacpOff = iconOff + jpeg.length, romfsOff = nacpOff + nacp.size;
  const out = new Uint8Array(n + romfsOff + romfs.size), w = new DataView(out.buffer);
  out.set(nro.subarray(0, n)); w.setUint32(n, 0x54455341, true); w.setUint32(n + 4, 0, true);
  [[iconOff, jpeg.length], [nacpOff, nacp.size], [romfsOff, romfs.size]].forEach(([o, s], i) => { w.setBigUint64(n + 8 + i * 16, BigInt(o), true); w.setBigUint64(n + 16 + i * 16, BigInt(s), true); });
  out.set(jpeg, n + iconOff); out.set(get(nacp), n + nacpOff); if (romfs.size) out.set(get(romfs), n + romfsOff);
  return out;
}
