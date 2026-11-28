const { chromium } = require('playwright');
const fs = require('fs');
const SP = process.argv[2], URL = process.argv[3];
let fail = 0; const check = (n, c, extra) => { console.log(`${c ? 'OK  ' : 'ÉCHEC'} ${n}${extra != null ? ' — ' + extra : ''}`); if (!c) fail++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1906, height: 960 } });
  let pg = await ctx.newPage();
  const errs = [];
  const watch = (p) => { p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); }); p.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Coordination' : undefined)); };
  watch(pg);
  await pg.goto(URL); await pg.waitForTimeout(600);
  await pg.setInputFiles('#filePdf', SP + '/test.pdf'); await pg.waitForTimeout(1500);
  // annotations de chaque nature
  await pg.evaluate(() => {
    const S = LumiPlan.state, lib = S.library;
    const mk = (s, x, y) => { const a = LP.app.newAnnot('symbol', [[x, y]]); a.sym = JSON.parse(JSON.stringify(s)); a.mode = s.mode; a.dimL = s.dimL; a.dimW = s.dimW; a.rot = 0; a.tag = s.tag; a.showTag = true; return a; };
    const lum = lib.find(s => /2×4/.test(s.name)), ctl = lib.find(s => LP.isControlSym(s)), urg = lib.find(s => /urgence/i.test(s.cat || ''));
    const t = LP.app.newAnnot('text', [[300, 300], [460, 340]]); t.text = 'Vérifier avec Marie (interne)';
    const r = LP.app.newAnnot('rect', [[500, 300], [600, 380]]);
    LP.app.addAnnots([mk(lum, 200, 200), mk(lum, 260, 200), mk(ctl, 320, 200), mk(urg, 380, 200), t, r]);
  });
  await pg.click('.tabs [data-tab=layers]'); await pg.waitForTimeout(300);
  const counts = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#tab-layers tr[data-id]')].map(tr => [tr.dataset.id, tr.querySelector('.num').textContent])));
  const c0 = await counts();
  check('calques automatiques', c0.lum === '2/2' && c0.ctl === '1/1' && c0.urg === '1/1' && c0.ann === '2/2', JSON.stringify(c0));
  // texte → Notes internes (via propriétés)
  await pg.evaluate(() => { const S = LumiPlan.state; const t = S.annots.find(a => a.type === 'text'); LP.app.setTool('select'); S.sel = new Set([t.id]); LP.app.refreshProps(); });
  await pg.selectOption('#props [data-layer]', 'u-int'); await pg.waitForTimeout(200);
  check('texte dans Notes internes', await pg.evaluate(() => LumiPlan.state.annots.find(a => a.type === 'text').layer === 'u-int'));
  // nouveau calque par les propriétés
  await pg.evaluate(() => { const S = LumiPlan.state; const r = S.annots.find(a => a.type === 'rect'); S.sel = new Set([r.id]); LP.app.refreshProps(); });
  await pg.selectOption('#props [data-layer]', '+'); await pg.waitForTimeout(200);
  check('nouveau calque « Coordination »', await pg.evaluate(() => { const r = LumiPlan.state.annots.find(a => a.type === 'rect'); return LP.layers.state.map[r.layer].name; }) === 'Coordination');
  // masquer Luminaires : plus dessinés ni cliquables
  await pg.click('.tabs [data-tab=layers]');
  await pg.uncheck('#tab-layers tr[data-id=lum] input[data-f=vis]');
  const box = await pg.locator('#overlayCanvas').boundingBox();
  const [sx, sy] = await pg.evaluate(() => LP.app.toScreen(200, 200));
  await pg.mouse.click(box.x + sx, box.y + sy);
  check('luminaire masqué non sélectionnable', await pg.evaluate(() => LumiPlan.state.sel.size) === 0);
  await pg.keyboard.press('Control+a');
  check('Ctrl+A ignore le calque masqué', await pg.evaluate(() => LumiPlan.state.sel.size) === 4, await pg.evaluate(() => LumiPlan.state.sel.size));
  await pg.evaluate(() => { LumiPlan.state.sel.clear(); LP.app.drawOverlay(); });
  await pg.screenshot({ path: SP + '/ly1.png' });
  // export : Notes internes exclues ; Luminaires masqués à l'écran mais exportés
  const save = async (fn, f) => { const b64 = await pg.evaluate(async (fn) => { const u = await LumiPlan[fn](); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, fn); fs.writeFileSync(f, Buffer.from(b64, 'base64')); };
  await save('exportNative', SP + '/ly_native.pdf'); await save('exportPdf', SP + '/ly_flat.pdf');
  const proj = await pg.evaluate(() => JSON.stringify(LumiPlan.buildProject()));
  // réouverture du PDF natif
  const ctx2 = await b.newContext({ viewport: { width: 1906, height: 960 } });
  pg = await ctx2.newPage(); watch(pg);
  await pg.goto(URL); await pg.waitForTimeout(600);
  await pg.setInputFiles('#filePdf', SP + '/ly_native.pdf'); await pg.waitForTimeout(1500);
  const re = await pg.evaluate(() => { const S = LumiPlan.state; return { n: S.annots.length, text: S.annots.some(a => a.type === 'text'), pdfLayer: S.annots.filter(a => LP.layers.layerOf(a) === 'pdf').length }; });
  check('note interne absente du PDF exporté', !re.text && re.n === 5, JSON.stringify(re));
  check("annotations LumiPlan relues ≠ « commentaires d'origine »", re.pdfLayer === 0);
  // projet : calques et réglages restaurés
  fs.writeFileSync(SP + '/ly_proj.json', proj);
  await pg.setInputFiles('#filePdf', SP + '/test.pdf'); await pg.waitForTimeout(1200);
  await pg.evaluate(async (p) => { LumiPlan.applyProject(JSON.parse(p), true); }, proj); await pg.waitForTimeout(500);
  const st = await pg.evaluate(() => { const L = LP.layers.state; return { lumVis: L.map.lum.vis, int: L.map['u-int'].print, coord: Object.values(L.map).some(l => l.name === 'Coordination') }; });
  check('calques restaurés avec le projet', st.lumVis === false && st.int === false && st.coord, JSON.stringify(st));
  // PDF Bluebeam : commentaires d'autrui dans leur calque
  if (fs.existsSync(SP + '/bb/E200.pdf')) {
    await pg.setInputFiles('#filePdf', SP + '/bb/E200.pdf'); await pg.waitForTimeout(3500);
    const bb = await pg.evaluate(() => LumiPlan.state.annots.filter(a => LP.layers.layerOf(a) === 'pdf').length);
    check("plan Bluebeam : 67 commentaires dans « Commentaires d'origine »", bb === 67, bb);
    await pg.click('.tabs [data-tab=layers]');
    await pg.uncheck('#tab-layers tr[data-id=pdf] input[data-f=print]');
    await save('exportNative', SP + '/ly_bb.pdf');
    const n = require('child_process').execSync(`python3 -I -c "from pypdf import PdfReader; p=PdfReader('${SP}/ly_bb.pdf').pages[0]; a=p.get('/Annots'); print(len(a.get_object()) if a else 0)" 2>/dev/null`).toString().trim();
    check('commentaires exclus retirés du PDF (2 instantanés non importés conservés)', n === '2', n);
  }
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
  process.exit(fail || errs.length ? 1 : 0);
})();
