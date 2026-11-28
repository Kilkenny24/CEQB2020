#!/usr/bin/env node
/*
 * Tests de bout en bout de LumiPlan (navigateur Chromium piloté par Playwright).
 *
 *   node tests/run.js                      tous les tests, sur index.html
 *   node tests/run.js --dist               sur la version autonome dist/LumiPlan.html
 *   node tests/run.js rotation images      seulement les tests dont le nom contient ces mots
 *   node tests/run.js --bluebeam plan.pdf  ajoute le test sur un vrai plan annoté dans Bluebeam
 *                                          (document client : jamais versionné)
 *
 * Prérequis : Node 18+, Playwright et Chromium (npm i -g playwright && npx playwright install chromium),
 * Python 3 avec pypdf pour le test des calques (pip install pypdf).
 * Chaque test écrit ses captures et PDF dans un dossier temporaire, affiché à la fin.
 */
'use strict';
const { spawnSync, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dist = args.includes('--dist');
const bbIdx = args.indexOf('--bluebeam');
const bluebeam = bbIdx >= 0 ? path.resolve(args[bbIdx + 1]) : null;
const filters = args.filter((a, i) => !a.startsWith('--') && (bbIdx < 0 || i !== bbIdx + 1));

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lumiplan-tests-'));
fs.cpSync(path.join(__dirname, 'fixtures'), work, { recursive: true });
if (bluebeam) { fs.mkdirSync(path.join(work, 'bb')); fs.copyFileSync(bluebeam, path.join(work, 'bb', 'E200.pdf')); }

const pageUrl = 'file://' + path.join(ROOT, dist ? 'dist/LumiPlan.html' : 'index.html');
const rootUrl = 'file://' + ROOT;
let nodePath = process.env.NODE_PATH || '';
try { nodePath = [nodePath, execSync('npm root -g').toString().trim()].filter(Boolean).join(path.delimiter); } catch (e) { /* npm absent */ }

// Signature des arguments selon le test
const argsFor = (name) => (/04-/.test(name) ? [pageUrl] : /05-/.test(name) ? [work, rootUrl] : [work, pageUrl]);
const FAIL_RE = /ÉCHEC|PAGEERR|^console: |page\.evaluate:|(identiques?|pivoté|chargées)\s*:\s*false/m;

const files = fs.readdirSync(path.join(__dirname, 'e2e')).filter((f) => f.endsWith('.js')).sort()
  .filter((f) => !filters.length || filters.some((w) => f.includes(w)));
let failed = 0;
const t0 = Date.now();
for (const f of files) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, 'e2e', f), ...argsFor(f)], { cwd: work, env: Object.assign({}, process.env, { NODE_PATH: nodePath }), encoding: 'utf8', timeout: 300000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const errSection = (out.split('ERRORS:')[1] || '').trim();
  const bad = r.status !== 0 || FAIL_RE.test(out) || (errSection && !/^aucune/.test(errSection));
  const skipped = /^IGNORÉ/m.test(out);
  console.log(`${bad ? '✗' : skipped ? '–' : '✓'} ${f.padEnd(32)} ${((Date.now() - t) / 1000).toFixed(1)} s${skipped ? '  (ignoré)' : ''}`);
  if (bad || args.includes('--verbose')) console.log(out.split('\n').map((l) => '    ' + l).join('\n'));
  if (bad) failed++;
}
console.log(`\n${files.length - failed}/${files.length} réussis en ${((Date.now() - t0) / 1000).toFixed(0)} s — sorties : ${work}`);
process.exit(failed ? 1 : 0);
