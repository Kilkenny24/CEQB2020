/* Version iPad (dist/ipad) : servie en http local, installée par le service worker, puis rechargée sans réseau. */
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const SP = process.argv[2];
const DIR = path.join(__dirname, '..', '..', 'dist', 'ipad');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let fail = 0; const check = (n, c, extra) => { console.log(`${c ? 'OK  ' : 'ÉCHEC'} ${n}${extra != null ? ' — ' + extra : ''}`); if (!c) fail++; };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(DIR, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(DIR) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPad Pro 11 landscape'] });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERR ' + e.message)); pg.on('dialog', d => { console.log('  [dialogue] ' + d.message()); d.accept(); });
  await pg.goto(url); await pg.waitForTimeout(800);
  const sw = await pg.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  check('service worker installé', sw);
  const man = await pg.evaluate(async () => (await fetch('manifest.webmanifest')).json());
  check('manifeste : application plein écran', man.display === 'standalone' && man.icons.length === 2);
  await pg.waitForTimeout(500);
  srv.close(); await ctx.setOffline(true);
  await pg.reload(); await pg.waitForTimeout(1200);
  check('fonctionne hors ligne', await pg.evaluate(() => !!(window.LumiPlan && document.body.classList.contains('tablet') && document.querySelector('#tabletPalette'))));
  await pg.setInputFiles('#filePdf', SP + '/test.pdf'); await pg.waitForTimeout(1500);
  check('ouvre un PDF hors ligne', await pg.evaluate(() => LumiPlan.state.numPages) === 2, await pg.evaluate(() => LumiPlan.state.numPages + ' / ' + document.querySelector('#statusMsg').textContent));
  console.log('ERRORS:\n' + (errs.join('\n') || 'aucune'));
  await b.close();
  process.exit(fail || errs.length ? 1 : 0);
})();
