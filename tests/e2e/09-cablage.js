const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1906, height: 960 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  pg.on('dialog', d => { console.log('   [dialogue] ' + d.message().split('\n')[0]); d.accept(); });
  await pg.goto(URL);
  await pg.evaluate(() => { delete window.showOpenFilePicker; });
  await pg.setInputFiles('#filePdf', SP + '/revA.pdf');
  await pg.waitForTimeout(1500);
  await pg.click('#sbApply');
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const clickPage = async (x, y) => { const [sx, sy] = await pg.evaluate(([x, y]) => LP.app.toScreen(x, y), [x, y]); await pg.mouse.click(box.x + sx, box.y + sy); };
  const place = async (name, pts) => { await pg.locator('.sym-item', { hasText: name }).first().click(); for (const [x, y] of pts) await clickPage(x, y); await pg.keyboard.press('Escape'); };
  // Salle 101 : 3 encastrés 2×4 sur une rangée (y fixe), panneau de contrôle au mur, gradateur
  const Y = 1728 - 700;
  await place('Encastré 2×4', [[260, Y], [360, Y], [460, Y]]);
  await place("Panneau de contrôle d'éclairage", [[260, 1728 - 820]]);
  const ids = await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'symbol').map(a => a.id));
  console.log('1. hauteurs à la pose :', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'symbol').map(a => a.sym.name.slice(0, 12) + '=' + (a.mh != null ? LP.fmtDim(a.mh, 'ft', false) : 'aucune')).join(', ')));
  await pg.evaluate((id) => { LumiPlan.state.sel = new Set([id]); LP.app.refreshProps(); }, ids[3]);
  console.log('   champ Hauteur pour le panneau :', await pg.locator('#props input[data-k=mh]').count());
  // T2 à 12' : la différence de hauteur compte entre deux luminaires
  await pg.evaluate((id) => { LumiPlan.state.sel = new Set([id]); LP.app.refreshProps(); }, ids[1]);
  await pg.fill('#props input[data-k=mh]', `12'`); await pg.press('#props input[data-k=mh]', 'Tab');
  // Sélection mixte (T1 + panneau) : seul le luminaire change
  await pg.evaluate((ids) => { LumiPlan.state.sel = new Set([ids[0], ids[3]]); LP.app.refreshProps(); }, ids);
  await pg.fill('#props input[data-k=mh]', `9'`); await pg.press('#props input[data-k=mh]', 'Tab');
  console.log('   après sélection mixte à 9\' :', await pg.evaluate((ids) => ids.map(id => { const a = LumiPlan.state.annots.find(x => x.id === id); return a.mh != null ? LP.fmtDim(a.mh, 'ft', false) : 'aucune'; }).join(', '), ids));

  // 2. DMX en chaîne : panneau → T1 → T2 → T3
  await pg.selectOption('#cableType', 'DMX');
  await clickPage(260, 1728 - 820); await clickPage(260, Y); await clickPage(360, Y); await clickPage(460, Y);
  await pg.keyboard.press('Escape');
  // 120 V et 0-10 V entre panneau et T1 (même paire) ; puis 24 V doit être refusé (4e type)
  for (const t of ['120V', '0-10V', '24V']) {
    await pg.selectOption('#cableType', t);
    await clickPage(260, 1728 - 820); await clickPage(260, Y);
    await pg.keyboard.press('Escape');
  }
  const info = await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'cable').map(a => { const g = LP.cableGeom(a, LP.env); const L = LP.cables.lengthOf(a); return `${a.ctype} lane=${LP.env.ext.cableLane(a)} mid=(${g.mid.map(v => v.toFixed(0))}) total=${L ? (L.total / 0.3048).toFixed(2) + "'" : '?'}`; }));
  console.log('2. câbles :\n   ' + info.join('\n   '));
  // Vérification du calcul : T1 → T2 = 100 pt au 1/8" = 100/9 pi ; courbe un peu plus longue ; + 2 × 1' ; × 1,10
  console.log('   attendu T1→T2 (droite, Δh 3\') ≈', (((100 / 9) + 3 + 2) * 1.1).toFixed(2) + "' min ; panneau→T1 (droite, Δh 0) ≈", (((120 / 9) + 2) * 1.1).toFixed(2) + "' min");

  // 3. Affichage : étiquettes avec longueurs, hauteurs
  await pg.click('.tabs [data-tab=cables]');
  await pg.check('#cbLen'); await pg.check('#cbH');
  await pg.waitForTimeout(200);
  console.log('3. onglet :', (await pg.locator('#tab-cables table').first().innerText()).replace(/\n/g, ' | ').replace(/\t/g, ' '));
  const [cx, cy] = await pg.evaluate(() => LP.app.toScreen(360, 1728 - 760));
  await pg.mouse.move(box.x + cx, box.y + cy);
  for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, -300); await pg.waitForTimeout(30); }
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: SP + '/c1.png' });

  // 4. Déplacer T2 : le câble suit ; supprimer T3 : son câble disparaît
  await pg.evaluate((id) => { const a = LumiPlan.state.annots.find(x => x.id === id); a.pts[0][1] -= 40; LP.app.changed(); }, ids[1]);
  const follow = await pg.evaluate((id) => { const c = LumiPlan.state.annots.find(a => a.type === 'cable' && a.to === id); return LP.cableGeom(c, LP.env).p1[1].toFixed(0); }, ids[1]);
  console.log('4. extrémité suit T2 :', follow, '(attendu', (1728 - 700 - 40), ')');
  await pg.evaluate((id) => { LumiPlan.state.sel = new Set([id]); }, ids[2]);
  await pg.locator('#viewer').focus(); await pg.keyboard.press('Delete');
  console.log('   après suppression de T3 :', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'cable').length), 'câbles (attendu 4)');
  // 5. Copier-coller T1 + T2 + leur câble : le câble copié relie les copies
  await pg.evaluate((ids) => { const S = LumiPlan.state; const c = S.annots.find(a => a.type === 'cable' && a.from === ids[0] && a.to === ids[1]); S.sel = new Set([ids[0], ids[1], c.id]); }, ids);
  await pg.keyboard.press('Control+c'); await pg.keyboard.press('Control+v');
  console.log('5. après collage :', await pg.evaluate(() => { const S = LumiPlan.state; const cs = S.annots.filter(a => a.type === 'cable'); const ok = cs.every(c => LP.env.ext.byId(c.from) && LP.env.ext.byId(c.to)); return cs.length + ' câbles, tous reliés : ' + ok; }));
  await pg.keyboard.press('Control+z');

  // 6. Exports et réouverture
  const save = async (fn, f) => { const b64 = await pg.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn); fs.writeFileSync(f, Buffer.from(b64, 'base64')); };
  await save('exportNative', SP + '/c_native.pdf');
  await save('exportPdf', SP + '/c_flat.pdf');
  await pg.evaluate(() => { LumiPlan.state.dirty = false; });
  await pg.evaluate(() => indexedDB.deleteDatabase('lumiplan'));
  await pg.setInputFiles('#filePdf', SP + '/c_native.pdf');
  await pg.waitForTimeout(1800);
  console.log('6. PDF rouvert :', await pg.evaluate(() => { const cs = LumiPlan.state.annots.filter(a => a.type === 'cable'); return cs.length + ' câbles, reliés : ' + cs.every(c => LP.env.ext.byId(c.from) && LP.env.ext.byId(c.to)); }));
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
})();
