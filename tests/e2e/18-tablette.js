/*
 * Mode tablette, iPad simulé dans Chromium : crayon (pression), doigts (déplacer, pincer, double-tape), paume, gomme,
 * marqueur, dessin au doigt. Les événements « pointer » sont synthétiques : le comportement exact de Safari reste à
 * confirmer sur un vrai iPad.
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3];
let fail = 0; const check = (n, c, extra) => { console.log(`${c ? 'OK  ' : 'ÉCHEC'} ${n}${extra != null ? ' — ' + extra : ''}`); if (!c) fail++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPad Pro 11 landscape'] });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  pg.on('dialog', d => d.accept());
  await pg.goto(URL); await pg.waitForTimeout(700);
  check('mode tablette activé d\'office sur iPad', await pg.evaluate(() => document.body.classList.contains('tablet') && LP.tablet.isIPad));
  await pg.setInputFiles('#filePdf', SP + '/test.pdf'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => {
    window.__pe = (type, id, ptype, x, y, pressure) => {
      const c = document.querySelector('#overlayCanvas'), r = c.getBoundingClientRect();
      c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: ptype, clientX: r.left + x, clientY: r.top + y, pressure: pressure != null ? pressure : (type === 'pointerup' ? 0 : 0.5), buttons: type === 'pointerup' ? 0 : 1, button: type === 'pointermove' ? -1 : 0, isPrimary: true, bubbles: true, cancelable: true, composed: true }));
    };
    window.__stroke = async (id, ptype, pts, pr) => { __pe('pointerdown', id, ptype, ...pts[0], pr && pr[0]); for (let i = 1; i < pts.length; i++) { __pe('pointermove', id, ptype, ...pts[i], pr && pr[i]); await new Promise(r => setTimeout(r, 4)); } __pe('pointerup', id, ptype, ...pts[pts.length - 1], 0); };
  });
  const st = () => pg.evaluate(() => ({ n: LumiPlan.state.annots.length, ink: LumiPlan.state.annots.filter(a => a.type === 'ink').length, zoom: +LumiPlan.state.zoom.toFixed(4), pan: [Math.round(LumiPlan.state.pan.x), Math.round(LumiPlan.state.pan.y)] }));
  const line = (x0, y0, x1, y1, n = 30) => Array.from({ length: n }, (_, i) => [x0 + (x1 - x0) * i / (n - 1), y0 + (y1 - y0) * i / (n - 1) + Math.sin(i / 3) * 6]);
  const press = (n) => Array.from({ length: n }, (_, i) => +(0.15 + 0.8 * Math.sin(Math.PI * i / (n - 1))).toFixed(2));
  // 1. crayon
  await pg.click('#tabletPalette [data-t=pen]');
  await pg.evaluate((a) => __stroke(10, 'pen', a.p, a.pr), { p: line(200, 300, 600, 330), pr: press(30) });
  await pg.waitForTimeout(400); // fenêtre anti-paume après le crayon
  const ink = await pg.evaluate(() => { const a = LumiPlan.state.annots.filter(x => x.type === 'ink').pop(); return a && { n: a.pts.length, pr: a.pr && [Math.min(...a.pr), Math.max(...a.pr)], color: a.style.stroke, op: a.style.opacity }; });
  check('trait au crayon avec pression', ink && ink.pr && ink.pr[0] < 0.3 && ink.pr[1] > 0.9 && ink.n > 10, JSON.stringify(ink));
  // 2. un doigt : déplacement, aucun trait
  let s0 = await st();
  await pg.evaluate(() => __stroke(20, 'touch', [[400, 400], [450, 420], [500, 440], [520, 460]]));
  let s1 = await st();
  check('un doigt déplace le plan sans dessiner', s1.ink === s0.ink && s1.pan[0] - s0.pan[0] === 120 && s1.pan[1] - s0.pan[1] === 60, `${JSON.stringify(s0.pan)} → ${JSON.stringify(s1.pan)}`);
  // 3. deux doigts : zoom, le point sous les doigts reste sous les doigts
  const before = await pg.evaluate(() => LP.app.toPage(500, 400));
  await pg.evaluate(async () => { __pe('pointerdown', 31, 'touch', 450, 400); __pe('pointerdown', 32, 'touch', 550, 400); for (let i = 1; i <= 10; i++) { __pe('pointermove', 31, 'touch', 450 - i * 5, 400); __pe('pointermove', 32, 'touch', 550 + i * 5, 400); await new Promise(r => setTimeout(r, 4)); } __pe('pointerup', 31, 'touch', 400, 400); __pe('pointerup', 32, 'touch', 600, 400); });
  const s2 = await st(); const after = await pg.evaluate(() => LP.app.toPage(500, 400));
  check('pincement : zoom ×2 centré sur les doigts', Math.abs(s2.zoom / s1.zoom - 2) < 0.01 && Math.hypot(after[0] - before[0], after[1] - before[1]) < 0.5 && s2.ink === s1.ink, `zoom ${s1.zoom} → ${s2.zoom}, dérive ${Math.hypot(after[0] - before[0], after[1] - before[1]).toFixed(2)} pt`);
  // 4. paume posée puis crayon : la paume est annulée et ignorée
  await pg.evaluate(async () => { __pe('pointerdown', 40, 'touch', 700, 500); __pe('pointermove', 40, 'touch', 720, 510); __pe('pointermove', 40, 'touch', 740, 520); });
  await pg.evaluate((p) => __stroke(11, 'pen', p, null), line(300, 200, 500, 220, 15));
  await pg.evaluate(async () => { __pe('pointermove', 40, 'touch', 800, 600); __pe('pointerup', 40, 'touch', 800, 600); });
  const s3 = await st();
  check('paume : vue rétablie, trait du crayon conservé', JSON.stringify(s3.pan) === JSON.stringify(s2.pan) && s3.ink === s2.ink + 1, `${JSON.stringify(s2.pan)} → ${JSON.stringify(s3.pan)}, traits ${s2.ink} → ${s3.ink}`);
  // 5. contact juste après le crayon : ignoré
  await pg.evaluate(() => __stroke(41, 'touch', [[400, 400], [480, 400]]));
  check('contact juste après l\'écriture ignoré', JSON.stringify((await st()).pan) === JSON.stringify(s3.pan));
  await pg.waitForTimeout(400);
  // 6. double-tape : page entière
  await pg.evaluate(async () => { __stroke(50, 'touch', [[300, 300], [300, 300]]); await new Promise(r => setTimeout(r, 80)); await __stroke(51, 'touch', [[302, 301], [302, 301]]); });
  const fit = await pg.evaluate(() => { const z = LumiPlan.state.zoom; LP.app.fit(); return Math.abs(LumiPlan.state.zoom - z) < 1e-6; });
  check('double-tape = page entière', fit);
  // 7. marqueur
  await pg.click('#tabletPalette [data-t=mark]');
  await pg.evaluate((p) => __stroke(12, 'pen', p, null), line(200, 450, 700, 450));
  const mk = await pg.evaluate(() => { const a = LumiPlan.state.annots.filter(x => x.type === 'ink').pop(); return { c: a.style.stroke, w: a.style.width, o: a.style.opacity }; });
  check('marqueur jaune translucide', mk.c === '#ffd400' && mk.w === 10 && mk.o === 0.4, JSON.stringify(mk));
  // 8. gomme : efface le premier trait, Annuler le rétablit
  const n8 = (await st()).ink;
  await pg.click('#tabletPalette [data-t=eraser]');
  const p0 = await pg.evaluate(() => { const a = LumiPlan.state.annots.find(x => x.type === 'ink'); const q = a.pts[Math.floor(a.pts.length / 2)]; return LP.app.toScreen(q[0], q[1]); });
  await pg.evaluate((p) => __stroke(13, 'pen', [[p[0], p[1] - 30], [p[0], p[1]], [p[0], p[1] + 30]], null), p0);
  const n8b = (await st()).ink;
  await pg.click('#tabletPalette [data-a=undo]');
  check('gomme efface un trait ; Annuler le rétablit', n8b === n8 - 1 && (await st()).ink === n8, `${n8} → ${n8b} → ${(await st()).ink}`);
  // 9. dessin au doigt ; un 2e doigt annule le trait en cours et zoome
  await pg.click('#tabletPalette [data-t=pen]');
  await pg.click('#tabletPalette [data-a=finger]');
  await pg.waitForTimeout(400);
  const n9 = (await st()).ink;
  await pg.evaluate((p) => __stroke(60, 'touch', p, null), line(250, 500, 450, 520, 12));
  const n9b = (await st()).ink;
  const z9 = (await st()).zoom;
  await pg.evaluate(async () => { __pe('pointerdown', 61, 'touch', 300, 300); __pe('pointermove', 61, 'touch', 320, 300); __pe('pointerdown', 62, 'touch', 400, 300); for (let i = 1; i <= 5; i++) { __pe('pointermove', 61, 'touch', 320 - i * 10, 300); __pe('pointermove', 62, 'touch', 400 + i * 10, 300); } __pe('pointerup', 61, 'touch', 270, 300); __pe('pointerup', 62, 'touch', 450, 300); });
  const s9 = await st();
  check('dessin au doigt ; deux doigts = zoom sans trait parasite', n9b === n9 + 1 && s9.ink === n9b && s9.zoom > z9, `traits ${n9} → ${n9b} → ${s9.ink}, zoom ${z9} → ${s9.zoom}`);
  await pg.click('#tabletPalette [data-a=finger]');
  // 10. tape au doigt (outil Sélection) : sélectionne
  await pg.click('#tabletPalette [data-t=select]'); await pg.evaluate(() => LP.app.fit()); await pg.waitForTimeout(200);
  const q = await pg.evaluate(() => { const a = LumiPlan.state.annots.filter(x => x.type === 'ink').pop(); const m = a.pts[Math.floor(a.pts.length / 2)]; return LP.app.toScreen(m[0], m[1]); });
  await pg.evaluate((p) => __stroke(70, 'touch', [p, p]), q);
  check('tape au doigt sélectionne', await pg.evaluate(() => LumiPlan.state.sel.size) === 1);
  await pg.evaluate(() => { LumiPlan.state.sel.clear(); LP.app.drawOverlay(); });
  await pg.screenshot({ path: SP + '/tab_land.png' });
  // 11. export : la pression est rendue et conservée
  const b64 = await pg.evaluate(async () => { const u = await LumiPlan.exportNative(); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); });
  fs.writeFileSync(SP + '/tab_native.pdf', Buffer.from(b64, 'base64'));
  await pg.setInputFiles('#filePdf', SP + '/tab_native.pdf'); await pg.waitForTimeout(1500);
  check('pression conservée après réouverture', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'ink' && a.pr).length) >= 2);
  // 12. portrait : palette visible et dans l'écran
  await pg.setViewportSize({ width: 834, height: 1194 }); await pg.waitForTimeout(500);
  const pb = await pg.locator('#tabletPalette').boundingBox();
  check('palette visible en portrait', pb && pb.x >= 0 && pb.x + pb.width <= 834 && pb.y + pb.height <= 1194, JSON.stringify(pb));
  await pg.screenshot({ path: SP + '/tab_port.png' });
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
  process.exit(fail || errs.length ? 1 : 0);
})();
