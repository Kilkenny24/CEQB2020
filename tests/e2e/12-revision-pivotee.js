const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1906, height: 960 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  let answer = '1';
  pg.on('dialog', d => { if (d.type() === 'alert') console.log('   [alerte] ' + d.message().split('\n').slice(0, 4).join(' / ')); d.accept(answer); });
  await pg.goto(URL);
  // Sélecteurs natifs du système indisponibles en test : on force les champs fichier
  await pg.evaluate(() => { delete window.showOpenFilePicker; });
  // Faux fichier projet pour vérifier l'enregistrement automatique
  await pg.evaluate(() => {
    window.__writes = [];
    window.showSaveFilePicker = async (o) => ({ name: o.suggestedName, createWritable: async () => { let buf = ''; return { write: async (bl) => { buf = await bl.text(); }, close: async () => { window.__writes.push(buf.length); window.__last = buf; } }; } });
  });
  await pg.fill('#authorInput', 'Sébastien'); await pg.press('#authorInput', 'Tab');
  await pg.setInputFiles('#filePdf', SP + '/revA.pdf');
  await pg.waitForTimeout(1800);
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const toScr = (x, y) => pg.evaluate(([x, y]) => LP.app.toScreen(x, y), [x, y]);
  const clickPage = async (x, y) => { const [sx, sy] = await toScr(x, y); await pg.mouse.click(box.x + sx, box.y + sy); };

  // 1. Échelle lue dans le cartouche
  await pg.click('#sbApply');
  console.log('1. échelle p1 :', await pg.evaluate(() => JSON.stringify(LumiPlan.state.scales[1])));

  // 2. Recherche
  await pg.keyboard.press('Control+f');
  await pg.keyboard.type('salle 10');
  await pg.waitForTimeout(900);
  console.log('2. recherche :', (await pg.textContent('#searchResults .sr-head')).trim());
  await pg.keyboard.press('Enter'); await pg.keyboard.press('Enter');
  await pg.waitForTimeout(400);
  console.log('   page affichée :', await pg.evaluate(() => LumiPlan.state.pageNum), '| zoom', await pg.textContent('#zoomLabel'));
  await pg.screenshot({ path: SP + '/f_search.png' });
  await pg.keyboard.press('Escape');
  await pg.click('#btnFit');

  // 3. Favori ★ sur la touche 1, puis pose avec la touche 1
  const item = pg.locator('.sym-item', { hasText: 'Encastré 2×4' }).first();
  await item.hover(); await item.locator('[data-a=hot]').click();
  await pg.locator('#viewer').focus();
  await pg.keyboard.press('1');
  console.log('3. touche 1 →', await pg.evaluate(() => LumiPlan.state.tool + ' / ' + LumiPlan.state.currentSym.name));
  // Locaux SALLE 101-104 : (X0+x, Y0+y) en espace PDF ; page 1728 de haut
  const rooms = [[350 + 75, 1728 - (300 + 250)], [800 + 75, 1728 - 550], [1250 + 75, 1728 - 550], [1700 + 75, 1728 - 550]];
  for (const [x, y] of rooms) { await clickPage(x, y - 60); await clickPage(x, y + 60); }
  await pg.keyboard.press('Escape');
  // Downlight (A) + détecteur dans le bureau 110
  await pg.locator('.sym-item', { hasText: 'Encastré (downlight)' }).first().click();
  await clickPage(400, 1728 - 1150); await clickPage(480, 1728 - 1150);
  await pg.locator('.sym-item', { hasText: 'Détecteur plafond' }).first().click();
  await clickPage(440, 1728 - 1100);
  await pg.keyboard.press('Escape');
  console.log('   symboles posés :', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'symbol').length));

  // 4. Circuits et zones : sélection multiple par rectangle (salles 101-102) puis saisie
  const [ax, ay] = await toScr(210, 1728 - 800); const [bx, by] = await toScr(1095, 1728 - 310);
  await pg.mouse.move(box.x + ax, box.y + ay); await pg.mouse.down(); await pg.mouse.move(box.x + bx, box.y + by, { steps: 6 }); await pg.mouse.up();
  console.log('4. sélection :', await pg.evaluate(() => LumiPlan.state.sel.size));
  await pg.fill('#props input[data-k=circuit]', 'P1-12'); await pg.press('#props input[data-k=circuit]', 'Tab');
  await pg.fill('#props input[data-k=zone]', 'Z1'); await pg.press('#props input[data-k=zone]', 'Tab');
  await pg.evaluate(() => { const S = LumiPlan.state; S.annots.filter(a => a.type === 'symbol' && !a.circuit).forEach((a, i) => { a.circuit = a.sym.cat === 'Contrôles' ? '' : 'P1-14'; a.zone = i % 2 ? 'Z2' : 'Z3'; }); LP.app.changed(); });

  // 5. Tableau : données du type C, puis placement sur la feuille
  await pg.click('.tabs [data-tab=schedule]');
  await pg.click('.sch-card[data-tag="C"] .sch-head');
  await pg.fill('.sch-card[data-tag="C"] input[data-f=desc]', 'Encastré DEL 2×4, lentille prismatique');
  await pg.fill('.sch-card[data-tag="C"] input[data-f=mfr]', 'Fabricant X');
  await pg.fill('.sch-card[data-tag="C"] input[data-f=model]', 'TRF-24-4000LM-35K');
  await pg.fill('.sch-card[data-tag="C"] input[data-f=watts]', '32');
  await pg.press('.sch-card[data-tag="C"] input[data-f=watts]', 'Tab');
  await pg.click('.sch-card[data-tag="A"] .sch-head');
  await pg.fill('.sch-card[data-tag="A"] input[data-f=desc]', 'Downlight DEL 6 po');
  await pg.fill('.sch-card[data-tag="A"] input[data-f=watts]', '14.5');
  await pg.press('.sch-card[data-tag="A"] input[data-f=watts]', 'Tab');
  await pg.click('#tab-schedule h3, #tab-schedule .hint').catch(() => {});
  await pg.waitForTimeout(300);
  console.log('5. totaux :', (await pg.textContent('.sch-total')).replace(/\s+/g, ' ').trim());
  await pg.click('#schPlace');
  await pg.waitForTimeout(300);
  console.log('   tableau placé :', await pg.evaluate(() => { const a = LumiPlan.state.annots.find(x => x.type === 'schedule'); const d = LP.env.ext.scheduleData(a); return d.rows.map(r => r.join('|')).join(' // ') + ' // ' + d.foot; }));

  // 6. Couleurs par circuit + inscriptions
  await pg.selectOption('#colorBy', 'circuit');
  await pg.click('#btnShowCircuit');
  await pg.click('.tabs [data-tab=circuits]');
  await pg.waitForTimeout(200);
  console.log('6. circuits :', (await pg.locator('#tab-circuits table').first().innerText()).replace(/\n/g, ' | ').replace(/\t/g, ' '));
  console.log('   zones :', (await pg.locator('#tab-circuits table').nth(1).innerText()).replace(/\n/g, ' | ').replace(/\t/g, ' '));
  await pg.click('#btnFit');
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: SP + '/f_main.png' });

  // 7. Enregistrement : premier Ctrl+S puis enregistrement automatique
  await pg.keyboard.press('Control+s');
  await pg.waitForTimeout(400);
  const w0 = await pg.evaluate(() => window.__writes.length);
  await pg.evaluate(() => { const a = LumiPlan.state.annots.find(x => x.type === 'symbol'); a.comment = 'modif auto'; LP.app.changed(); });
  await pg.waitForTimeout(3200);
  console.log('7. écritures fichier :', w0, '→', await pg.evaluate(() => window.__writes.length), '| état :', await pg.textContent('#saveState'));
  console.log('   projet contient le tableau :', await pg.evaluate(() => JSON.parse(window.__last).ext.schedule.types.C.model));

  // Exports
  const save = async (fn, f) => { const b64 = await pg.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn); fs.writeFileSync(f, Buffer.from(b64, 'base64')); };
  await save('exportNative', SP + '/f_native.pdf');
  await save('exportPdf', SP + '/f_flat.pdf');
  console.log('   exports PDF ok');

  await pg.click('#btnRotR'); await pg.waitForTimeout(800);
  const before = await pg.evaluate(() => { const S = LumiPlan.state; return JSON.stringify({ rot: S.rot, p: S.pageNum, s: S.annots.filter(a => a.page === S.pageNum && a.type === 'symbol').map(a => a.pts[0].map(Math.round).join(',') + '@' + (a.rot||0)).sort() }); });
  console.log('ROT avant :', before);
  await pg.evaluate((b) => { window.__p = JSON.stringify(JSON.parse(b).p); }, before);
  // 8. Nouvelle révision
  await pg.click('#btnRevision');
  await pg.setInputFiles('#fileRev', SP + '/revB.pdf');
  await pg.waitForSelector('#revDialog[open]');
  console.log('8. correspondance :', await pg.evaluate(() => [...document.querySelectorAll('#revDialog select[data-old]')].map(s => s.dataset.old + '→' + s.value).join(', ')));
  await pg.check('#revClouds');
  await pg.click('#revGo');
  await pg.waitForFunction(() => !document.querySelector('#revDialog[open]'), null, { timeout: 60000 });
  await pg.waitForTimeout(800);
  console.log('   document :', await pg.textContent('#docTitle'), '|', await pg.textContent('#docPage'));
  console.log('   zones par page :', await pg.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(LP.revision.state.boxes).map(([k, v]) => [k, v.length])))));
  console.log('   annotations par page :', await pg.evaluate(() => { const m = {}; LumiPlan.state.annots.forEach(a => m[a.page] = (m[a.page] || 0) + 1); return JSON.stringify(m); }));
  console.log('   échelles :', await pg.evaluate(() => Object.keys(LumiPlan.state.scales).join(',')), '| types du tableau :', await pg.evaluate(() => Object.keys(JSON.parse(JSON.stringify(LumiPlan.buildProject().ext.schedule.types))).join(',')));
  await pg.evaluate(() => LP.app.goPage(2));
  await pg.waitForTimeout(600);
  const after = await pg.evaluate(() => { const S = LumiPlan.state; return JSON.stringify({ rot: S.rot, p: S.pageNum, s: S.annots.filter(a => a.page === S.pageNum && a.type === 'symbol').map(a => a.pts[0].map(Math.round).join(',') + '@' + (a.rot||0)).sort() }); });
  { const A = JSON.parse(after), B = JSON.parse(before); const ok = JSON.stringify(A.s) === JSON.stringify(B.s) && JSON.stringify(Object.values(A.rot)) === JSON.stringify(Object.values(B.rot)); console.log((ok ? 'OK  ' : 'ÉCHEC') + ' révision pivotée : rotation et symboles reportés identiques'); }
  console.log('nuages dans la page :', await pg.evaluate(() => { const S = LumiPlan.state; return S.annots.filter(a => a.type === 'cloud').map(a => a.page + ':' + a.pts.map(p => p.map(Math.round).join(',')).join(' ')).slice(0, 4).join(' | ') + ' / vp ' + Math.round(S.vp.width) + 'x' + Math.round(S.vp.height); }));
  await pg.screenshot({ path: SP + '/f_rev.png' });
  await pg.click('.tabs [data-tab=pages]');
  await pg.click('#btnDiffNext');
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: SP + '/f_rev2.png' });
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
})();
