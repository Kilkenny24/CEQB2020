const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  pg.on('dialog', d => { errs.push('DIALOG ' + d.message().slice(0, 80)); d.accept(); });
  await pg.goto(URL);
  await pg.setInputFiles('#filePdf', SP + '/test.pdf');
  await pg.waitForTimeout(1500);
  await pg.selectOption('#scaleSelect', { label: '1/8" = 1\'-0"' });
  await pg.waitForTimeout(200);
  console.log('lib:', (await pg.locator('#symbolList').innerText()).split('\n').slice(0, 8).join(' | '));
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const at = (x, y) => [box.x + x, box.y + y];
  const sym = (name) => pg.locator('.sym-item', { hasText: name }).first().click();
  const info = () => pg.evaluate(() => LumiPlan.state.annots.map(a => { const s = LP.symbolSize(a.sym, a, LP.env.scaleFor(a.page)); return `${a.sym.name} p${a.page} ${a.mode} L=${(a.dimL / 0.0254).toFixed(2)}in -> ${s.w.toFixed(1)}x${s.h.toFixed(1)}pt rot=${a.rot}${s.provisional ? ' PROVISOIRE' : ''}`; }).join('\n'));

  await sym('Encastré 2×4'); await pg.mouse.click(...at(300, 300));
  await sym('Détecteur plafond'); await pg.mouse.click(...at(400, 300));
  await sym('Linéaire DEL');
  await pg.mouse.move(...at(300, 450)); await pg.mouse.down(); await pg.mouse.move(...at(500, 452), { steps: 8 });
  await pg.screenshot({ path: SP + '/d1.png' });
  await pg.mouse.up();
  console.log(await info());

  // Modifier la longueur du 2×4 placé
  await pg.keyboard.press('Escape');
  await pg.locator('.tabs button[data-tab=list]').click();
  await pg.locator('#annotList .item', { hasText: 'Encastré 2×4' }).first().click();
  await pg.fill('#props input[data-k=dimL]', `2'-6 1/2"`); await pg.press('#props input[data-k=dimL]', 'Enter');
  await pg.waitForTimeout(100);
  await pg.fill('#props input[data-k=dimW]', '18'); await pg.press('#props input[data-k=dimW]', 'Enter');
  await pg.waitForTimeout(100);
  console.log('props dimL/dimW:', await pg.inputValue('#props input[data-k=dimL]'), '/', await pg.inputValue('#props input[data-k=dimW]'));
  console.log('count table:', (await pg.locator('#countTable').innerText()).replace(/\n/g, ' | '));

  // Changement d'échelle : 1/4" -> les luminaires à l'échelle doublent, pas le détecteur
  await pg.selectOption('#scaleSelect', { label: '1/4" = 1\'-0"' });
  console.log('--- 1/4"\n' + await info());

  // Symbole métrique
  await pg.selectOption('#unitSelect', 'mm');
  await pg.locator('.tabs button[data-tab=symbols]').click();
  await pg.click('#btnNewSymbol');
  await pg.fill('#symForm [name=name]', 'Linéaire 1200 mm');
  await pg.selectOption('#symForm [name=shape]', 'linear');
  await pg.fill('#symForm [name=dimL]', '1200');
  await pg.fill('#symForm [name=dimW]', '75');
  await pg.screenshot({ path: SP + '/d2.png' });
  await pg.click('#symOk');
  console.log('new sym:', await pg.evaluate(() => { const s = LumiPlan.state.currentSym; return `${s.mode} ${s.dimL} x ${s.dimW}`; }));
  // Page 2 non calibrée
  await pg.evaluate(() => LumiPlan.goPage(2));
  await pg.waitForTimeout(600);
  await pg.mouse.click(...at(450, 400));
  console.log('--- page 2\n' + (await info()).split('\n').pop());
  await pg.evaluate(() => LumiPlan.goPage(1));
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: SP + '/d3.png' });
  // Exports
  const n = await pg.evaluate(async () => (await LumiPlan.exportNative()).length + (await LumiPlan.exportPdf()).length);
  console.log('exports ok, bytes', n);
  console.log('ERRORS:\n' + errs.join('\n'));
  await b.close();
})();
