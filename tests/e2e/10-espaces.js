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
  await pg.goto(URL); await pg.waitForTimeout(600);
  await pg.click('#startNewSheet');
  await pg.fill('#shName', 'Bureau Tremblay');
  await pg.click('#shOk');
  await pg.waitForTimeout(1800);
  console.log('1. document :', await pg.textContent('#docTitle'), '| échelle :', await pg.evaluate(() => JSON.stringify(LumiPlan.state.scales[1])), '| grille :', await pg.evaluate(() => JSON.stringify(LP.space.GRID[1])));
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const S = 18, O = 36; // 1' = 18 pt au 1/4" ; origine de la grille
  const clickPage = async (x, y, opt) => { const [sx, sy] = await pg.evaluate(([x, y]) => LP.app.toScreen(x, y), [x, y]); await pg.mouse.click(box.x + sx, box.y + sy, opt); };
  // 2. Local rectangulaire 20' × 15' (clics décalés de ~4 pt : le magnétisme doit corriger)
  await clickPage(O + 4 * S + 3, O + 4 * S - 4); await clickPage(O + 24 * S - 2, O + 19 * S + 4);
  // 3. Local en L (polygone) à droite
  await pg.selectOption('#roomMode', 'poly');
  for (const [x, y] of [[28, 4], [44, 4], [44, 12], [36, 12], [36, 19], [28, 19]]) await clickPage(O + x * S + 2, O + y * S - 2);
  await pg.keyboard.press('Enter');
  const rooms = await pg.evaluate(() => { const sc = LumiPlan.state.scales[1]; return LumiPlan.state.annots.filter(a => a.type === 'room').map(a => `${a.name} ${a.pts.length} sommets, ${LP.fmtArea(LP.polyArea(a.pts) * sc.mpp * sc.mpp, 'ft')}, H ${LP.fmtDim(a.h, 'ft', false)}, coin (${((a.pts[0][0] - 36) / 18).toFixed(2)}', ${((a.pts[0][1] - 36) / 18).toFixed(2)}')`); });
  console.log('2-3. locaux :\n   ' + rooms.join('\n   '));
  // 4. Porte sur le mur du bas du local 1, puis plafonds
  await pg.keyboard.press('d');
  await clickPage(O + 10 * S, O + 19 * S + 1);
  await pg.selectOption('#ceilType', '2x4');
  await clickPage(O + 14 * S, O + 10 * S);
  await pg.selectOption('#ceilType', '2x2');
  await clickPage(O + 32 * S, O + 15 * S);
  console.log('4. porte :', await pg.evaluate(() => { const d = LumiPlan.state.annots.find(a => a.type === 'door'); return d ? `mur ${d.seg}, position ${(d.t * 20).toFixed(2)}' sur 20', largeur ${LP.fmtDim(d.w, 'ft', false)}` : 'aucune'; }),
    '| plafonds :', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'room').map(a => a.ceil ? a.ceil.type : '—').join(', ')));
  // 5. Luminaire 2×4 dans le local 1 : hauteur reprise du local
  await pg.locator('.sym-item', { hasText: 'Encastré 2×4' }).first().click();
  await clickPage(O + 10 * S, O + 9 * S); await clickPage(O + 18 * S, O + 9 * S);
  await pg.keyboard.press('Escape');
  await pg.evaluate(() => { const r = LumiPlan.state.annots.find(a => a.type === 'room'); LumiPlan.state.sel = new Set([r.id]); LP.app.setTool('select'); LumiPlan.state.sel = new Set([r.id]); LP.app.refreshProps(); });
  await pg.check('#props [data-rm=applyLum]');
  await pg.fill('#props [data-rm=h]', `9'`); await pg.press('#props [data-rm=h]', 'Tab');
  console.log('5. hauteurs luminaires :', await pg.evaluate(() => LumiPlan.state.annots.filter(a => a.type === 'symbol').map(a => LP.fmtDim(a.mh, 'ft', false)).join(', ')), '| local 1 :', await pg.evaluate(() => LP.fmtDim(LumiPlan.state.annots.find(a => a.type === 'room').h, 'ft', false)));
  await pg.click('#btnFit'); await pg.waitForTimeout(500);
  await pg.evaluate(() => { LumiPlan.state.sel.clear(); LP.app.refreshProps(); LP.app.drawOverlay(); });
  await pg.screenshot({ path: SP + '/s_room.png' });
  // 6. Exports et réouverture
  const save = async (fn, f) => { const b64 = await pg.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn); fs.writeFileSync(f, Buffer.from(b64, 'base64')); };
  await save('exportNative', SP + '/room_native.pdf');
  await save('exportPdf', SP + '/room_flat.pdf');
  await pg.evaluate(() => { LumiPlan.state.dirty = false; });
  await pg.evaluate(() => indexedDB.deleteDatabase('lumiplan'));
  await pg.setInputFiles('#filePdf', SP + '/room_native.pdf');
  await pg.waitForTimeout(1800);
  console.log('6. réouverture :', await pg.evaluate(() => { const S = LumiPlan.state; return `échelle ${S.scales[1] && S.scales[1].label}, grille ${!!LP.space.GRID[1]}, ${S.annots.filter(a => a.type === 'room').length} locaux, ${S.annots.filter(a => a.type === 'door').length} porte(s) rattachée(s) : ${S.annots.filter(a => a.type === 'door').every(d => LP.env.ext.roomById(d.room))}`; }));
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
})();
