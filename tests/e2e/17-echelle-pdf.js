/* Échelle LumiPlan écrite dans le PDF exporté (/VP /Measure, lue par Bluebeam/Acrobat) puis relue à la réouverture. */
const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3];
let fail = 0; const check = (n, c, extra) => { console.log(`${c ? 'OK  ' : 'ÉCHEC'} ${n}${extra != null ? ' — ' + extra : ''}`); if (!c) fail++; };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (f) => { const pg = await (await b.newContext()).newPage(); pg.on('pageerror', e => errs.push('PAGEERR ' + e.message)); pg.on('dialog', d => d.accept()); await pg.goto(URL); await pg.waitForTimeout(500); await pg.setInputFiles('#filePdf', f); await pg.waitForTimeout(1500); return pg; };
  let pg = await open(SP + '/test.pdf');
  await pg.evaluate(() => { const S = LumiPlan.state; S.scales[1] = Object.assign({}, LP.SCALE_PRESETS.find(p => p.label === '1/8" = 1\'-0"'), { unit: 'ft' }); S.scales[2] = Object.assign({}, LP.SCALE_PRESETS.find(p => p.label === '1:50'), { unit: 'mm' }); LP.app.changed(); });
  for (const fn of ['exportNative', 'exportPdf']) {
    const b64 = await pg.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn);
    const f = `${SP}/vp_${fn}.pdf`; fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    const p2 = await open(f);
    const sc = await p2.evaluate(() => [1, 2].map(n => LumiPlan.state.scales[n] && LumiPlan.state.scales[n].label + (LumiPlan.state.scales[n].fromPdf ? ' (PDF)' : '')));
    check(`${fn} : échelles relues depuis le PDF`, sc[0] === '1/8" = 1\'-0" (PDF)' && sc[1] === '1:50 (PDF)', JSON.stringify(sc));
  }
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
  process.exit(fail || errs.length ? 1 : 0);
})();
