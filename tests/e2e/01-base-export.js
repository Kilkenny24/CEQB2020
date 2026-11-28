const { chromium } = require('playwright');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('dialog', d => { d.accept(d.type() === 'prompt' ? "20'" : undefined); });
  await pg.goto(URL);
  await pg.setInputFiles('#filePdf', SP + '/test.pdf');
  await pg.waitForTimeout(1500);
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const at = (x, y) => [box.x + x, box.y + y];
  const dragDraw = async (x0, y0, x1, y1) => { await pg.mouse.move(...at(x0, y0)); await pg.mouse.down(); await pg.mouse.move(...at(x1, y1), { steps: 5 }); await pg.mouse.up(); };
  await pg.keyboard.press('k'); await dragDraw(300, 300, 500, 300);
  await pg.waitForTimeout(200);
  await dragDraw(300, 400, 600, 450); // longueur
  await pg.locator('.sym-item').nth(0).click();
  for (const [x, y] of [[350, 200], [420, 200], [490, 200]]) await pg.mouse.click(...at(x, y));
  await pg.locator('.sym-item').nth(2).click();
  for (const [x, y] of [[350, 250], [450, 250]]) await pg.mouse.click(...at(x, y));
  await pg.locator('.sym-item').nth(9).click(); await pg.mouse.click(...at(560, 250));
  await pg.locator('.sym-item').nth(12).click(); await pg.mouse.click(...at(620, 250));
  await pg.keyboard.press('Escape'); await pg.keyboard.press('c'); await dragDraw(700, 150, 850, 260);
  await pg.keyboard.press('t'); await dragDraw(700, 300, 880, 340);
  await pg.keyboard.type('Vérifier type C — hauteur à confirmer'); await pg.keyboard.press('Control+Enter');
  await pg.keyboard.press('q'); await dragDraw(450, 250, 500, 480);
  await pg.keyboard.type('Luminaire C: 4000K'); await pg.keyboard.press('Control+Enter');
  await pg.keyboard.press('b');
  for (const [x, y] of [[750, 420], [850, 420], [850, 520]]) await pg.mouse.click(...at(x, y));
  await pg.mouse.dblclick(...at(750, 520));
  await pg.keyboard.press('a'); await dragDraw(150, 500, 250, 560);
  await pg.keyboard.press('e'); await dragDraw(150, 580, 260, 640);
  await pg.keyboard.press('i'); await dragDraw(300, 580, 500, 610);
  await pg.keyboard.press('v');
  await dragDraw(350, 200, 360, 180); // déplacer un symbole
  await pg.locator('.tabs button[data-tab=list]').click();
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: SP + '/s1.png' });
  console.log(JSON.stringify(await pg.evaluate(() => ({ n: LumiPlan.state.annots.length, types: LumiPlan.state.annots.map(a => a.type).join(','), scales: LumiPlan.state.scales }))));
  console.log(await pg.locator('#countTable').innerText());
  console.log(await pg.locator('#qtyTable').innerText());
  const exp = async (f) => {
    const b64 = await pg.evaluate(async () => { const u = await LumiPlan.exportPdf(); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); });
    require('fs').writeFileSync(f, Buffer.from(b64, 'base64'));
  };
  await exp(SP + '/out.pdf');
  { const b64 = await pg.evaluate(async () => { const u = await LumiPlan.exportNative(); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }); require('fs').writeFileSync(SP + '/out_nat.pdf', Buffer.from(b64, 'base64')); }
  await pg.evaluate(() => LumiPlan.goPage(2));
  await pg.waitForTimeout(800);
  await pg.keyboard.press('r'); await dragDraw(350, 300, 500, 400);
  await pg.locator('.tabs button[data-tab=symbols]').click();
  await pg.locator('.sym-item').nth(2).click(); await pg.mouse.click(...at(450, 500));
  await pg.keyboard.press('t'); await pg.mouse.click(...at(400, 250)); await pg.keyboard.type('Page tournée'); await pg.keyboard.press('Control+Enter');
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: SP + '/s2.png' });
  await exp(SP + '/out2.pdf');
  // Rouvrir le PDF exporté pour vérifier le rendu des annotations aplaties
  await pg.evaluate(() => { LumiPlan.state.dirty = false; });
  await pg.setInputFiles('#filePdf', SP + '/out2.pdf');
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: SP + '/s3.png' });
  await pg.evaluate(() => LumiPlan.goPage(2));
  await pg.waitForTimeout(1000);
  await pg.screenshot({ path: SP + '/s4.png' });
  console.log('ERRORS:\n' + errs.join('\n'));
  await b.close();
})();
