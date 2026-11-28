const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  pg.on('dialog', d => d.accept());
  await pg.goto(URL);
  await pg.fill('#authorInput', 'Sébastien'); await pg.press('#authorInput', 'Tab');
  await pg.setInputFiles('#filePdf', SP + '/annot.pdf');
  await pg.waitForTimeout(2000);
  console.log('worker fake?', await pg.evaluate(() => !!globalThis.pdfjsWorker));
  console.log('imported:', await pg.evaluate(() => JSON.stringify(LumiPlan.state.annots.map(a => [a.type, a.author, (a.comment || a.text || '').slice(0, 25), (a.replies || []).length]))));
  await pg.locator('.tabs button[data-tab=list]').click();
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: SP + '/n1.png' });

  // Sélectionner la note de Marie via la liste et modifier son commentaire + répondre
  await pg.locator('#annotList .item', { hasText: 'Note' }).first().click();
  await pg.fill('#props textarea[data-k=comment]', 'Le détecteur doit couvrir toute la salle ET le corridor.');
  await pg.press('#props textarea[data-k=comment]', 'Tab');
  await pg.fill('#newReply', 'Ajouté au plan rév. B.');
  await pg.click('#btnReply');
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: SP + '/n2.png' });
  // Supprimer la flèche de Luc
  await pg.locator('#annotList .item', { hasText: 'Flèche' }).first().click();
  await pg.keyboard.press('Delete');
  // Déplacer le nuage (flèche clavier ×10)
  await pg.locator('#annotList .item', { hasText: 'Nuage' }).first().click();
  await pg.locator('#viewer').focus();
  for (let i = 0; i < 3; i++) await pg.keyboard.press('Shift+ArrowRight');
  // Ajouter un symbole
  await pg.locator('.tabs button[data-tab=symbols]').click();
  await pg.locator('.sym-item').nth(0).click();
  const box = await pg.locator('#overlayCanvas').boundingBox();
  await pg.mouse.click(box.x + 300, box.y + 400);
  await pg.keyboard.press('Escape');
  const b64 = await pg.evaluate(async () => { const u = await LumiPlan.exportNative(); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); });
  fs.writeFileSync(SP + '/native.pdf', Buffer.from(b64, 'base64'));

  // Réouverture du PDF exporté
  await pg.evaluate(() => { LumiPlan.state.dirty = false; });
  await pg.evaluate(() => indexedDB.deleteDatabase('lumiplan'));
  await pg.setInputFiles('#filePdf', SP + '/native.pdf');
  await pg.waitForTimeout(2000);
  console.log('reimported:', await pg.evaluate(() => JSON.stringify(LumiPlan.state.annots.map(a => [a.type, a.author, (a.comment || a.text || a.tag || '').slice(0, 30), (a.replies || []).map(r => r.author + ':' + r.text)]))));
  await pg.screenshot({ path: SP + '/n3.png' });
  console.log('ERRORS:\n' + errs.join('\n'));
  await b.close();
})();
