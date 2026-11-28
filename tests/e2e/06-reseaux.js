const { chromium } = require('playwright');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1500, height: 950 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('dialog', d => { errs.push('DIALOG ' + d.message().slice(0, 90)); d.accept(); });
  await pg.goto(URL);
  await pg.setInputFiles('#filePdf', SP + '/test.pdf');
  await pg.waitForTimeout(1500);
  await pg.selectOption('#scaleSelect', { label: '1/8" = 1\'-0"' });
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const at = (x, y) => [box.x + x, box.y + y];
  const count = (name) => pg.evaluate((n) => LumiPlan.state.annots.filter(a => a.type === 'symbol' && a.sym.name === n).length, name);
  const sym = (n) => pg.locator('.sym-item', { hasText: n }).first().click();
  const fillAr = async (k, v) => { await pg.fill(`#props [data-ar="${k}"]`, String(v)); await pg.press(`#props [data-ar="${k}"]`, 'Tab'); await pg.waitForTimeout(80); };

  // 1. Poser un 2×4, le sélectionner, Dupliquer
  await sym('Encastré 2×4'); await pg.mouse.click(...at(200, 200));
  await pg.keyboard.press('Escape');
  await pg.mouse.click(...at(200, 200));
  await pg.click('#props [data-act=dup]');
  console.log('1. après Dupliquer :', await count('Encastré 2×4'));
  await pg.keyboard.press('Control+z');
  console.log('   après Ctrl+Z    :', await count('Encastré 2×4'));

  // 2. Réseau grille 4 × 3 à 8' × 10'
  await pg.mouse.click(...at(200, 200));
  await pg.click('#props [data-act=argrid]');
  await fillAr('grid.cols', 4); await fillAr('grid.rows', 3);
  await fillAr('grid.sx', `8'`); await fillAr('grid.sy', `10'`);
  await pg.screenshot({ path: SP + '/r1.png' });
  console.log('2. panneau :', (await pg.locator('#props').innerText()).split('\n').slice(-3).join(' | '));
  await pg.click('#props [data-ar-act=apply]');
  console.log('   2×4 après grille :', await count('Encastré 2×4'));
  const pts = await pg.evaluate(() => { const s = LumiPlan.state; const sc = s.scales[1]; const xs = s.annots.filter(a => a.sym && a.sym.name === 'Encastré 2×4').map(a => a.pts[0]); const x0 = Math.min(...xs.map(p => p[0])); const ux = [...new Set(xs.map(p => Math.round((p[0] - x0) * sc.mpp / 0.3048 * 100) / 100))].sort((a, b) => a - b); return ux.join(', '); });
  console.log('   colonnes (pi depuis la 1re) :', pts);

  // 3. Réseau par espacement : downlight dans une pièce
  await sym('Encastré (downlight)'); await pg.mouse.click(...at(500, 600));
  await pg.keyboard.press('Escape');
  await pg.mouse.click(...at(500, 600));
  await pg.click('#props [data-act=arzone]');
  await pg.mouse.move(...at(450, 450)); await pg.mouse.down(); await pg.mouse.move(...at(800, 650), { steps: 8 }); await pg.mouse.up();
  await pg.waitForTimeout(150);
  await fillAr('zone.sx', `8'`); await fillAr('zone.sy', `8'`);
  console.log('3. espacement :', (await pg.locator('#props').innerText()).replace(/\n/g, ' | ').slice(0, 260));
  await pg.screenshot({ path: SP + '/r2.png' });
  await pg.selectOption('#props [data-ar="zone.by"]', 'count');
  await fillAr('zone.cols', 4); await fillAr('zone.rows', 2);
  console.log('   par nombre :', (await pg.locator('#props').innerText()).split('\n').filter(l => /copie|c\/c|murs/.test(l)).join(' | '));
  await pg.click('#props [data-ar-act=apply]');
  console.log('   downlights :', await count('Encastré (downlight)'), '(modèle retiré)');

  // 4. Ligne (Maj) avec un linéaire orienté
  await sym('Linéaire DEL'); await pg.mouse.click(...at(300, 560));
  await pg.keyboard.press('Escape');
  await pg.mouse.click(...at(300, 560));
  await pg.click('#props [data-act=arzone]');
  await pg.keyboard.down('Shift');
  await pg.mouse.move(...at(250, 580)); await pg.mouse.down(); await pg.mouse.move(...at(650, 580), { steps: 8 }); await pg.mouse.up();
  await pg.keyboard.up('Shift');
  await pg.waitForTimeout(150);
  console.log('   DEBUG sel=', await pg.evaluate(() => LumiPlan.state.sel.size), 'props=', (await pg.locator('#props').innerText()).replace(/\n/g,' | ').slice(0,200));
  await fillAr('zone.sx', `10'`);
  console.log('4. ligne :', (await pg.locator('#props').innerText()).split('\n').filter(l => /copie|Ligne/.test(l)).join(' | '));
  await pg.click('#props [data-ar-act=apply]');
  console.log('   linéaires :', await count('Linéaire DEL'), 'rotations', await pg.evaluate(() => [...new Set(LumiPlan.state.annots.filter(a => a.sym && a.sym.name === 'Linéaire DEL').map(a => a.rot))].join(',')));
  await pg.keyboard.press('Control+z');
  console.log('   annulé :', await count('Linéaire DEL'));
  await pg.screenshot({ path: SP + '/r3.png' });
  console.log('ERRORS:\n' + errs.join('\n'));
  await b.close();
})();
