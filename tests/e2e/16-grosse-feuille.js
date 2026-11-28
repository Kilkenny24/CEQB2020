/* Feuille chargée : 3000 luminaires + 1500 câbles. L'export aplati plantait au-delà d'environ 1000 symboles. */
const { chromium } = require('playwright');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1906, height: 960 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message)); pg.on('dialog', d => d.accept());
  await pg.goto(URL); await pg.waitForTimeout(600);
  await pg.setInputFiles('#filePdf', SP + '/revA.pdf'); await pg.waitForTimeout(1500);
  const r = await pg.evaluate(async () => {
    const S = LumiPlan.state, out = {};
    const sym = S.library.find(s => /2×4/.test(s.name));
    const list = [];
    for (let i = 0; i < 3000; i++) { const a = LP.app.newAnnot('symbol', [[50 + (i % 60) * 40, 50 + Math.floor(i / 60) * 30]]); a.sym = JSON.parse(JSON.stringify(sym)); a.mode = sym.mode; a.dimL = sym.dimL; a.dimW = sym.dimW; a.rot = 0; a.tag = 'C'; a.showTag = true; list.push(a); }
    for (let i = 0; i < 1500; i++) { const c = LP.app.newAnnot('cable', [[0, 0], [0, 0]]); c.from = list[i].id; c.to = list[i + 1].id; c.ctype = '120V'; list.push(c); }
    S.annots.push(...list);
    for (const fn of ['exportPdf', 'exportNative']) {
      const t = performance.now();
      try { const u = await LumiPlan[fn](); out[fn] = `${(u.length / 1e6).toFixed(1)} Mo en ${((performance.now() - t) / 1000).toFixed(1)} s`; } catch (e) { out[fn] = 'ÉCHEC ' + e.message; }
    }
    return out;
  });
  for (const [k, v] of Object.entries(r)) console.log(`${/ÉCHEC/.test(v) ? 'ÉCHEC' : 'OK  '} ${k} (4500 annotations) — ${v}`);
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
  process.exit(Object.values(r).some(v => /ÉCHEC/.test(v)) || errs.length ? 1 : 0);
})();
