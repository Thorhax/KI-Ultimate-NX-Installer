// icon.js (browser): the homebrew menu icon, 256 x 256 JPEG, from the title logo of the player's own copy
// (ki-ultimate/img/Ultimate.png) over the title screen's colours, dark above and fire below.
'use strict';

export async function makeIcon(png) {
  const bmp = await createImageBitmap(new Blob([png], { type: 'image/png' }));
  const c = new OffscreenCanvas(256, 256), g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 256);
  [[0, '#120e24'], [0.42, '#1f1430'], [0.6, '#5a1a12'], [0.78, '#b4440f'], [0.92, '#e07a1c'], [1, '#f0a030']].forEach(([o, col]) => bg.addColorStop(o, col));
  g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
  const w = 248, h = Math.round(w * bmp.height / bmp.width);
  g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 10; g.drawImage(bmp, (256 - w) / 2, Math.round(118 - h / 2), w, h);
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  return new Uint8Array(await blob.arrayBuffer());
}
