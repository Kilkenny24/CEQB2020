const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3], IM = SP + '/imgs/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1906, height: 960 } });
  let pg = await ctx.newPage();
  const errs = [];
  const watch = (p) => { p.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' @ ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); }); p.on('dialog', d => { console.log('   [dialogue] ' + d.message().split('\n')[0]); d.accept(); }); };
  watch(pg);
  await pg.goto(URL); await pg.waitForTimeout(600);
  await pg.setInputFiles('#filePdf', SP + '/test.pdf'); await pg.waitForTimeout(1500);
  const info = () => pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'image').map(a => { const u = LumiPlan.state.images[a.img] || ''; const [x0, y0] = a.pts[0], [x1, y1] = a.pts[1]; return `${a.name}: ${a.px} ${a.pxSrc ? '(src ' + a.pxSrc + ')' : ''} ${u.slice(5, 15)} box ${Math.round(Math.abs(x1 - x0))}x${Math.round(Math.abs(y1 - y0))} rot ${a.rot}`; }));
  // 1. bouton Image → sélecteur multiple
  const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.click('#btnImage')]);
  await fc.setFiles(['photo.jpg', 'exif6.jpg', 'logo.png', 'img.webp', 'anim.gif', 'shot.bmp'].map(f => IM + f));
  await pg.waitForTimeout(2500);
  console.log('1. insérées :\n   ' + (await info()).join('\n   '));
  console.log('   sélection :', await pg.evaluate(() => LumiPlan.state.sel.size), '| toast :', await pg.textContent('#statusMsg'));
  // orientation EXIF : le haut (rouge) de l'image corrigée doit être en haut
  console.log('   exif corrigé (pixel haut rouge) :', await pg.evaluate(async () => { const a = LumiPlan.state.annots.find(x => x.name === 'exif6'); const im = new Image(); im.src = LumiPlan.state.images[a.img]; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return Array.from(g.getImageData(im.width / 2, 10, 1, 1).data.slice(0, 3)).join(','); }));
  console.log('   logo transparent conservé :', await pg.evaluate(async () => { const a = LumiPlan.state.annots.find(x => x.name === 'logo'); const im = new Image(); im.src = LumiPlan.state.images[a.img]; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(2, 2, 1, 1).data[3]; }));
  // 2. ne garder que logo sélectionné ; redimensionner par le coin bas-droit (proportions)
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const scr = (x, y) => pg.evaluate(([x, y]) => LP.app.toScreen(x, y), [x, y]);
  await pg.evaluate(() => { const S = LumiPlan.state; S.annots.filter(a => a.type === 'image').forEach((a, i) => { const w = 120, h = w / a.aspect; a.pts = [[60 + i * 140, 80], [60 + i * 140 + w, 80 + h]]; }); const l = S.annots.find(a => a.name === 'logo'); S.sel = new Set([l.id]); LP.app.refreshProps(); LP.app.drawOverlay(); });
  let lg = await pg.evaluate(() => LumiPlan.state.annots.find(a => a.name === 'logo').pts);
  let [sx, sy] = await scr(lg[1][0], lg[1][1]);
  await pg.mouse.move(box.x + sx, box.y + sy); await pg.mouse.down(); await pg.mouse.move(box.x + sx + 120, box.y + sy + 10, { steps: 5 }); await pg.mouse.up();
  const r1 = await pg.evaluate(() => { const a = LumiPlan.state.annots.find(a => a.name === 'logo'); const w = a.pts[1][0] - a.pts[0][0], h = a.pts[1][1] - a.pts[0][1]; return `${w.toFixed(1)}x${h.toFixed(1)} ratio ${(w / h).toFixed(3)} (attendu ${a.aspect.toFixed(3)})`; });
  console.log('2. coin (proportions) :', r1);
  lg = await pg.evaluate(() => LumiPlan.state.annots.find(a => a.name === 'logo').pts);
  [sx, sy] = await scr(lg[1][0], lg[1][1]);
  await pg.keyboard.down('Shift');
  await pg.mouse.move(box.x + sx, box.y + sy); await pg.mouse.down(); await pg.mouse.move(box.x + sx - 60, box.y + sy + 80, { steps: 5 }); await pg.mouse.up();
  await pg.keyboard.up('Shift');
  console.log('   Maj+coin (déformé) :', await pg.evaluate(() => { const a = LumiPlan.state.annots.find(a => a.name === 'logo'); const w = a.pts[1][0] - a.pts[0][0], h = a.pts[1][1] - a.pts[0][1]; return `ratio ${(w / h).toFixed(3)}`; }));
  // 3. propriétés : proportions, largeur, rotation, opacité
  await pg.click('#props [data-img-act=ratio]');
  await pg.fill('#props [data-img=w]', '3'); await pg.press('#props [data-img=w]', 'Tab');
  await pg.click('#props [data-img-act=rotr]');
  await pg.fill('#props [data-k="style.opacity"]', '0.6');
  console.log('3. props :', (await info()).find(s => s.startsWith('logo')), '| desc :', await pg.evaluate(() => LP.describeAnnotation(LumiPlan.state.annots.find(a => a.name === 'logo'), LP.env)));
  // 4. coller une capture (Ctrl+V) et déposer un fichier
  const n0 = await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'image').length);
  const png = fs.readFileSync(IM + 'logo.png').toString('base64');
  await pg.evaluate(async (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], 'capture.png', { type: 'image/png' })); document.activeElement.blur(); document.querySelector('#viewer').focus(); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }, png);
  await pg.waitForTimeout(800);
  const jpg = fs.readFileSync(IM + 'img.webp').toString('base64');
  await pg.evaluate(async (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], 'depose.webp', { type: 'image/webp' })); const v = document.querySelector('#viewer'); const r = v.getBoundingClientRect(); v.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 500, clientY: r.top + 400 })); }, jpg);
  await pg.waitForTimeout(800);
  console.log('4. collage + dépôt :', n0, '→', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'image').length), '| ids identiques logo/capture (dédoublonné) :', await pg.evaluate(() => { const i = LumiPlan.state.annots.filter(a => a.type === 'image'); return i.find(a => a.name === 'logo').img === i.find(a => a.name === 'capture').img; }));
  // 5. copier-coller interne toujours fonctionnel
  await pg.evaluate(() => { const a = LumiPlan.state.annots.find(a => a.name === 'anim'); LumiPlan.state.sel = new Set([a.id]); });
  await pg.click('#overlayCanvas', { position: { x: 5, y: 5 }, modifiers: [] }).catch(() => {});
  await pg.evaluate(() => { const a = LumiPlan.state.annots.find(a => a.name === 'anim'); LumiPlan.state.sel = new Set([a.id]); document.querySelector('#viewer').focus(); });
  await pg.keyboard.press('Control+c'); await pg.keyboard.press('Control+v'); await pg.waitForTimeout(400);
  console.log('5. Ctrl+C/Ctrl+V interne :', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.name === 'anim').length), 'gif');
  await pg.keyboard.press('Control+z'); await pg.waitForTimeout(200);
  await pg.click('#btnFit'); await pg.waitForTimeout(500);
  await pg.evaluate(() => { LumiPlan.state.sel.clear(); LP.app.refreshProps(); LP.app.drawOverlay(); });
  await pg.screenshot({ path: SP + '/img1.png' });
  // 6. exports
  const save = async (fn, f) => { const b64 = await pg.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn); fs.writeFileSync(f, Buffer.from(b64, 'base64')); };
  await save('exportNative', SP + '/img_native.pdf');
  await save('exportPdf', SP + '/img_flat.pdf');
  const before = (await info()).sort();
  // 7. rotation de page
  await pg.click('#btnRotR'); await pg.waitForTimeout(700);
  console.log('7. après rotation page :', (await info()).find(s => s.startsWith('logo')));
  await pg.keyboard.press('Control+z'); await pg.waitForTimeout(500);
  // 8. réouverture dans un navigateur « vierge » (aucune image en mémoire)
  const ctx2 = await b.newContext({ viewport: { width: 1906, height: 960 } });
  pg = await ctx2.newPage(); watch(pg);
  await pg.goto(URL); await pg.waitForTimeout(600);
  await pg.setInputFiles('#filePdf', SP + '/img_native.pdf'); await pg.waitForTimeout(2000);
  const after = (await info()).sort();
  console.log('8. réouverture natif :', after.length, 'images | identiques :', JSON.stringify(after) === JSON.stringify(before));
  if (JSON.stringify(after) !== JSON.stringify(before)) console.log('   avant', before, '\n   après', after);
  console.log('   images chargées :', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'image').every(a => !!LumiPlan.state.images[a.img])));
  await pg.click('#btnFit'); await pg.waitForTimeout(600);
  await pg.screenshot({ path: SP + '/img2.png' });
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
})();
