const { chromium } = require('playwright');
const URL = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1500, height: 1100 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  let answer = 'Projet ABC';
  pg.on('dialog', d => d.accept(answer));
  await pg.goto(URL); await pg.waitForTimeout(700);
  const order = (n = 8) => pg.evaluate((n) => LumiPlan.state.library.slice(0, n).map(s => `${s.cat.slice(0, 4)}:${s.name.slice(0, 12)}`).join(' | '), n);
  const item = (n) => pg.locator('.sym-item', { hasText: n }).first();
  const cat = (n) => pg.locator('.sym-cat', { hasText: n }).first();
  // Glisser réaliste : petit premier mouvement, puis déplacement progressif
  async function drag(src, dst, dy) {
    const a = await src.boundingBox(), c = await dst.boundingBox();
    await pg.mouse.move(a.x + 60, a.y + a.height / 2); await pg.mouse.down();
    await pg.mouse.move(a.x + 64, a.y + a.height / 2, { steps: 3 });
    await pg.mouse.move(c.x + 60, c.y + (dy != null ? dy : c.height / 2), { steps: 12 });
    await pg.mouse.up(); await pg.waitForTimeout(150);
  }
  console.log('départ :', await order());
  await drag(item('Détecteur plafond'), item('Encastré 2×4'), 4);
  console.log('1. détecteur avant 2×4 :', await order());
  await item('Suspendu').hover(); await item('Suspendu').locator('[data-a=more]').click();
  await pg.locator('#popMenu button', { hasText: 'Monter' }).click();
  console.log('2. Suspendu monté :', await order());
  await pg.locator('.sym-newcat').scrollIntoViewIfNeeded();
  await drag(item('Gradateur'), pg.locator('.sym-newcat'));
  console.log('3. nouvelle catégorie :', await pg.evaluate(() => LumiPlan.state.library.find(s => s.name === 'Gradateur').cat));
  await pg.evaluate(() => { document.getElementById('left').scrollTop = 0; });
  await drag(cat('Urgence'), cat('Luminaires'), 3);
  console.log('4. catégories :', await pg.evaluate(() => [...new Set(LumiPlan.state.library.map(s => s.cat))].join(' > ')));
  console.log('ERR', errs.join('\n') || 'aucune');
  await b.close();
})();
