/*
 * Plan réel annoté dans Bluebeam (non versionné : document client).
 * Lancer : node tests/run.js --bluebeam chemin/vers/plan.pdf
 * Vérifie : import des commentaires, opacité de remplissage Bluebeam, échelle intégrée (/VP),
 * exports aplati / natif sans erreur et réouverture sans perte.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3], F = SP + '/bb/E200.pdf';
let fail = 0; const check = (n, c, extra) => { console.log(`${c ? 'OK  ' : 'ÉCHEC'} ${n}${extra != null ? ' — ' + extra : ''}`); if (!c) fail++; };
(async () => {
  if (!fs.existsSync(F)) { console.log('IGNORÉ : aucun plan Bluebeam fourni (--bluebeam)'); process.exit(0); }
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1906, height: 960 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  pg.on('dialog', d => d.accept());
  await pg.goto(URL); await pg.waitForTimeout(600);
  await pg.setInputFiles('#filePdf', F); await pg.waitForTimeout(3500);
  const r = await pg.evaluate(() => { const S = LumiPlan.state; return { n: S.annots.length, filled: S.annots.filter(a => ['rect', 'polygon', 'ellipse', 'cloud'].includes(a.type) && a.style.fill && a.style.fill !== 'none').map(a => a.style.fillOpacity), boxed: S.annots.filter(a => a.type === 'text' && a.style.width > 0).map(a => a.style.stroke), scale: S.scales[1] }; });
  check('commentaires importés', r.n > 0, r.n);
  check('remplissages Bluebeam semi-transparents conservés', r.filled.every(v => v != null && v < 1), JSON.stringify([...new Set(r.filled)]));
  check('cadre des zones de texte ≠ blanc', r.boxed.every(c => c.toLowerCase() !== '#ffffff'), JSON.stringify([...new Set(r.boxed)]));
  check('échelle lue dans le PDF', !!(r.scale && r.scale.fromPdf), r.scale && r.scale.label);
  const save = async (fn, f) => { const b64 = await pg.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn); fs.writeFileSync(f, Buffer.from(b64, 'base64')); };
  await pg.evaluate(() => { const S = LumiPlan.state; const t = S.annots.find(a => a.type === 'text'); t.text += ' (vu)'; const q = S.annots.find(a => a.type === 'rect'); q.pts.forEach(p => { p[0] += 20; }); LP.app.changed(); });
  await save('exportNative', SP + '/bb_native.pdf');
  await save('exportPdf', SP + '/bb_flat.pdf');
  await pg.setInputFiles('#filePdf', SP + '/bb_native.pdf'); await pg.waitForTimeout(3500);
  const r2 = await pg.evaluate(() => { const S = LumiPlan.state; return { n: S.annots.length, edited: S.annots.some(a => a.type === 'text' && /\(vu\)/.test(a.text)), fo: S.annots.filter(a => ['rect', 'polygon', 'ellipse', 'cloud'].includes(a.type) && a.style.fillOpacity != null).length }; });
  check('réouverture du PDF natif : rien de perdu', r2.n === r.n && r2.edited && r2.fo === r.filled.length, JSON.stringify(r2));
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
  process.exit(fail || errs.length ? 1 : 0);
})();
