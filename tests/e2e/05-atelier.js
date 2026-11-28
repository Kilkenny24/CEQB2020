const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], ROOT = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1500, height: 950 } });
  const errs = [];
  const lumi = await c.newPage();
  lumi.on('pageerror', e => errs.push('LUMI ' + e.message));
  lumi.on('dialog', d => d.accept());
  await lumi.goto(ROOT + '/index.html'); await lumi.waitForTimeout(800);

  const at = await c.newPage();
  at.on('pageerror', e => errs.push('ATELIER ' + e.message));
  at.on('console', m => { if (m.type() === 'error') errs.push('ATELIER console ' + m.text()); });
  let answer = '{tag}';
  at.on('dialog', d => d.accept(answer));
  await at.goto(ROOT + '/atelier.html'); await at.waitForTimeout(800);

  await at.click('#btnNew');
  await at.fill('#symProps [data-s=name]', 'Downlight carré + photo'); await at.press('#symProps [data-s=name]', 'Tab');
  await at.fill('#symProps [data-s=cat]', 'Projet Hôpital'); await at.press('#symProps [data-s=cat]', 'Tab');
  await at.fill('#symProps [data-s=dimL]', `2'`); await at.press('#symProps [data-s=dimL]', 'Tab');
  await at.fill('#symProps [data-s=dimW]', `1'`); await at.press('#symProps [data-s=dimW]', 'Tab');
  await at.waitForTimeout(200);
  const st = await at.locator('#ed').boundingBox();
  const cx = st.x + st.width / 2, cy = st.y + st.height / 2;
  const dr = async (x0, y0, x1, y1) => { await at.mouse.move(cx + x0, cy + y0); await at.mouse.down(); await at.mouse.move(cx + x1, cy + y1, { steps: 6 }); await at.mouse.up(); };
  // Rectangle extérieur (outil rect déjà actif)
  await dr(-300, -150, 300, 150);
  await at.keyboard.press('c'); await dr(-200, 0, -150, 0);           // cercle (reste rond)
  await at.keyboard.press('a'); await dr(200, 0, 260, 0);             // arc
  await at.keyboard.press('l'); await dr(-300, 150, 300, -150);       // diagonale
  await at.keyboard.press('b');                                         // courbe
  for (const [x, y] of [[-250, 100], [-100, 40], [50, 110], [200, 60]]) await at.mouse.click(cx + x, cy + y);
  await at.keyboard.press('Enter');
  await at.keyboard.press('t'); await at.mouse.click(cx, cy + 20);    // texte {tag}
  // Image avec retrait du fond blanc
  await at.setInputFiles('#fileImg', SP + '/photo.png');
  await at.waitForTimeout(400);
  await at.check('#imgBg');
  await at.dispatchEvent('#imgBg', 'input');
  await at.waitForTimeout(200);
  console.log('image:', await at.textContent('#imgInfo'));
  await at.screenshot({ path: SP + '/a0.png' });
  await at.click('#imgOk');
  await at.waitForTimeout(400);
  // SVG
  await at.setInputFiles('#fileSvg', SP + '/picto.svg');
  await at.waitForTimeout(400);
  const types = await at.evaluate(() => Atelier.state.cur.prims.map(p => p.t).join(','));
  console.log('éléments:', types);
  await at.keyboard.press('Escape');
  await at.screenshot({ path: SP + '/a1.png' });

  // Envoyer vers LumiPlan (onglet ouvert)
  await at.click('#btnSendOne');
  await at.waitForTimeout(800);
  console.log('LumiPlan toast:', await lumi.textContent('#statusMsg'));
  const hasSym = await lumi.evaluate(() => LumiPlan.state.library.some(s => s.name === 'Downlight carré + photo' && s.shape === 'custom'));
  console.log('reçu dans LumiPlan:', hasSym);

  // Reprendre des symboles LumiPlan (conversion)
  await at.click('#btnFromLumi');
  await at.waitForTimeout(300);
  await at.locator('#pickList label', { hasText: 'Encastré 2×4' }).locator('input').check();
  await at.locator('#pickList label', { hasText: 'Détecteur plafond' }).locator('input').check();
  await at.click('#pickOk');
  await at.waitForTimeout(300);
  console.log('convertis:', await at.evaluate(() => Atelier.state.bank.symbols.map(s => `${s.name}:${s.prims.length}`).join(' | ')));
  await at.screenshot({ path: SP + '/a2.png' });

  // Utilisation dans LumiPlan + exports
  await lumi.bringToFront();
  await lumi.setInputFiles('#filePdf', SP + '/test.pdf'); await lumi.waitForTimeout(1500);
  await lumi.selectOption('#scaleSelect', { label: '1/4" = 1\'-0"' });
  await lumi.locator('.sym-item', { hasText: 'Downlight carré + photo' }).first().click();
  const lb = await lumi.locator('#overlayCanvas').boundingBox();
  await lumi.mouse.click(lb.x + 400, lb.y + 300);
  await lumi.mouse.click(lb.x + 470, lb.y + 300);
  await lumi.keyboard.press('Escape');
  // zoom
  await lumi.mouse.move(lb.x + 435, lb.y + 300);
  for (let i = 0; i < 6; i++) { await lumi.mouse.wheel(0, -300); await lumi.waitForTimeout(30); }
  await lumi.waitForTimeout(700);
  await lumi.screenshot({ path: SP + '/a3.png' });
  const save = async (fn, f) => { const b64 = await lumi.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn); fs.writeFileSync(f, Buffer.from(b64, 'base64')); };
  await save('exportNative', SP + '/at_native.pdf');
  await save('exportPdf', SP + '/at_flat.pdf');
  console.log('ERRORS:\n' + errs.join('\n'));
  await b.close();
})();
