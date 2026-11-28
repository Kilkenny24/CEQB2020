const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1906, height: 960 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  pg.on('dialog', d => d.accept());
  await pg.goto(URL); await pg.waitForTimeout(600);
  await pg.click('#startNewSheet'); await pg.fill('#shName', 'Rotation'); await pg.click('#shOk');
  await pg.waitForTimeout(1500);
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const S = 18, O = 36;
  const clickPage = async (x, y) => { const [sx, sy] = await pg.evaluate(([x, y]) => LP.app.toScreen(x, y), [x, y]); await pg.mouse.click(box.x + sx, box.y + sy); };
  await pg.keyboard.press('u');
  await clickPage(O + 4 * S, O + 4 * S); await clickPage(O + 24 * S, O + 19 * S);
  await pg.keyboard.press('d'); await clickPage(O + 10 * S, O + 19 * S);
  await pg.selectOption('#ceilType', '2x4'); await clickPage(O + 14 * S, O + 10 * S);
  await pg.locator('.sym-item', { hasText: 'Encastré 2×4' }).first().click();
  await clickPage(O + 10 * S, O + 9 * S); await clickPage(O + 18 * S, O + 9 * S);
  await pg.keyboard.press('Escape');
  await pg.evaluate(() => { const a = LP.app.newAnnot('text', [[300, 500], [460, 540]]); a.text = 'Note horizontale'; LP.app.addAnnots([a]); LumiPlan.state.sel.clear(); });
  const dump = () => pg.evaluate(() => { const S = LumiPlan.state; return { w: Math.round(S.vp.width), h: Math.round(S.vp.height), rot: JSON.stringify(S.rot), A: S.annots.filter(a => a.type !== 'calibrate').map(a => `${a.type}${a.rot ? '@' + a.rot : ''}${a.ceil ? '/ceil' + a.ceil.rot : ''}:${a.pts.map(p => p.map(Math.round).join(',')).join(' ')}`) }; });
  const d0 = await dump();
  console.log('avant :', d0.w + 'x' + d0.h, d0.A.join(' | '));
  await pg.click('#btnFit'); await pg.waitForTimeout(300);
  await pg.screenshot({ path: SP + '/rot0.png' });
  await pg.click('#btnRotR'); await pg.waitForTimeout(900);
  const d1 = await dump();
  console.log('droite :', d1.w + 'x' + d1.h, d1.rot, d1.A.join(' | '));
  await pg.click('#btnFit'); await pg.waitForTimeout(500);
  await pg.screenshot({ path: SP + '/rot1.png' });
  // snap toujours sur la grille après rotation
  console.log('snap :', await pg.evaluate(() => JSON.stringify(LP.app.baseToView([36, 36]))));
  const save = async (fn, f) => { const b64 = await pg.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn); fs.writeFileSync(f, Buffer.from(b64, 'base64')); };
  await save('exportNative', SP + '/rot_native.pdf');
  await save('exportPdf', SP + '/rot_flat.pdf');
  // Ctrl+Z → retour exact
  await pg.keyboard.press('Control+z'); await pg.waitForTimeout(700);
  const d2 = await dump();
  console.log('annuler identique :', JSON.stringify(d2) === JSON.stringify(d0), d2.w + 'x' + d2.h);
  // 4 quarts de tour → identité (à l'arrondi près)
  for (let i = 0; i < 4; i++) { await pg.keyboard.press('Control+Shift+ArrowLeft'); await pg.waitForTimeout(500); }
  const d3 = await dump();
  console.log('4×gauche identique :', JSON.stringify(d3.A) === JSON.stringify(d0.A), d3.rot);
  // Pages : toutes les pages
  await pg.evaluate(() => LP.app.rotatePages([1], 180)); await pg.waitForTimeout(500);
  console.log('180 :', (await dump()).A.slice(0, 2).join(' | '));
  // réouverture de l'export natif pivoté
  await pg.evaluate(() => { LumiPlan.state.dirty = false; });
  await pg.evaluate(() => indexedDB.deleteDatabase('lumiplan'));
  await pg.setInputFiles('#filePdf', SP + '/rot_native.pdf');
  await pg.waitForTimeout(1800);
  const d4 = await dump();
  console.log('réouvert :', d4.w + 'x' + d4.h, d4.rot, d4.A.join(' | '));
  console.log('snap réouvert :', await pg.evaluate(() => JSON.stringify(LP.app.baseToView([36, 36]))));
  console.log('réouvert = pivoté :', JSON.stringify(d4.A.sort()) === JSON.stringify(d1.A.slice().sort()));
  await pg.click('#btnFit'); await pg.waitForTimeout(500);
  await pg.screenshot({ path: SP + '/rot2.png' });
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
})();
