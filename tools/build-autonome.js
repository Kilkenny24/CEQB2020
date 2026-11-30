#!/usr/bin/env node
/*
 * Construit des versions « fichier unique » de LumiPlan et de l'Atelier :
 * CSS, scripts et bibliothèques sont intégrés dans le HTML, qui fonctionne
 * donc seul (même ouvert depuis un zip ou téléchargé isolément).
 *
 *   node tools/build-autonome.js   →   dist/LumiPlan.html, dist/Atelier.html
 */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function inline(htmlFile, outName, links) {
  let html = read(htmlFile);
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) => `<style>\n${read(href)}\n</style>`);
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    // « </script » dans le code fermerait la balise : on l'échappe (sans effet sur le JavaScript)
    const js = read(src).replace(/<\/script/gi, '<\\/script');
    return `<script>/* ${src} */\n${js}\n</script>`;
  });
  for (const [from, to] of links) html = html.split(`href="${from}"`).join(`href="${to}"`);
  // Le contrôle « fichiers manquants » n'a pas lieu d'être dans la version autonome
  html = html.replace(/<script id="loadCheck">[\s\S]*?<\/script>/, '');
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', outName), html);
  console.log(`dist/${outName} : ${(Buffer.byteLength(html) / 1e6).toFixed(2)} Mo`);
}

inline('index.html', 'LumiPlan.html', [['atelier.html', 'Atelier.html']]);
inline('atelier.html', 'Atelier.html', [['index.html', 'LumiPlan.html']]);

/*
 * Version iPad / tablette : dist/ipad/ à publier sur un hébergement https (GitHub Pages, Netlify, serveur interne…).
 * Safari ne fait pas fonctionner un fichier HTML ouvert depuis l'app Fichiers : il faut une adresse https.
 * Une fois la page ouverte, « Partager › Sur l'écran d'accueil » l'installe comme une application, utilisable
 * hors ligne (service worker). Les PDF ne quittent jamais l'iPad : tout est traité localement.
 */
function buildIpad() {
  const crypto = require('crypto');
  const out = path.join(root, 'dist', 'ipad');
  fs.mkdirSync(out, { recursive: true });
  const head = `<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" type="image/png" href="icon-180.png">
<meta name="theme-color" content="#1c222b">`;
  const reg = `<script>if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(function () {});</script>`;
  let html = fs.readFileSync(path.join(root, 'dist', 'LumiPlan.html'), 'utf8')
    .replace('</head>', head + '\n</head>').replace('</body>', reg + '\n</body>');
  fs.writeFileSync(path.join(out, 'index.html'), html);
  const atelier = fs.readFileSync(path.join(root, 'dist', 'Atelier.html'), 'utf8').split('href="LumiPlan.html"').join('href="index.html"');
  fs.writeFileSync(path.join(out, 'Atelier.html'), atelier);
  for (const f of ['icon-180.png', 'icon-512.png']) fs.copyFileSync(path.join(root, 'tools', 'ipad', f), path.join(out, f));
  fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({
    name: 'LumiPlan', short_name: 'LumiPlan', lang: 'fr-CA', start_url: './', scope: './', display: 'standalone',
    background_color: '#1c222b', theme_color: '#1c222b',
    icons: [{ src: 'icon-180.png', sizes: '180x180', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }],
  }, null, 2));
  const files = ['./', 'index.html', 'Atelier.html', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
  const version = crypto.createHash('sha1').update(html + atelier).digest('hex').slice(0, 10);
  fs.writeFileSync(path.join(out, 'sw.js'), `/* LumiPlan hors ligne — version ${version} (régénéré par tools/build-autonome.js) */
const CACHE = 'lumiplan-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Hors ligne d'abord ; une nouvelle version publiée est prise au lancement suivant
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
`);
  console.log(`dist/ipad/ : application installable (version ${version})`);
}
buildIpad();
