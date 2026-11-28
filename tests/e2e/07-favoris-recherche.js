const { chromium } = require('playwright');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1900, height: 912 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('dialog', d => { errs.push('DIALOG ' + d.message().slice(0, 80)); d.accept(); });
  await pg.goto(URL);
  await pg.setInputFiles('#filePdf', SP + '/test.pdf');
  await pg.waitForTimeout(1500);
  await pg.selectOption('#scaleSelect', { label: '1/8" = 1\'-0"' });
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const at = (x, y) => [box.x + x, box.y + y];
  await pg.locator('.sym-item', { hasText: 'Encastré 2×4' }).first().click();
  await pg.mouse.click(...at(300, 300));
  await pg.keyboard.press('Escape'); // retour à Sélection, rien de sélectionné
  console.log('boutons visibles :', await pg.locator('#ribbon [data-action]').allInnerTexts());
  // Réseau grille sans sélection → demande de cliquer le modèle
  await pg.click('#ribbon [data-action=grid]');
  console.log('message :', await pg.textContent('#statusMsg'));
  await pg.mouse.click(...at(300, 300));
  await pg.waitForTimeout(200);
  console.log('panneau :', await pg.textContent('#propTitle'));
  await pg.screenshot({ path: SP + '/u1.png' });
  await pg.click('#props [data-ar-act=apply]');
  console.log('après grille 3×3 :', await pg.evaluate(() => LumiPlan.state.annots.length));
  // Dupliquer sans sélection
  await pg.keyboard.press('Escape');
  await pg.mouse.click(...at(900, 650)); // clic dans le vide → désélection
  await pg.click('#ribbon [data-action=dup]');
  await pg.mouse.click(...at(300, 300));
  await pg.waitForTimeout(200);
  console.log('après Dupliquer :', await pg.evaluate(() => LumiPlan.state.annots.length));
  console.log('ERRORS:', errs.join('\n') || 'aucune');
  await b.close();
})();
