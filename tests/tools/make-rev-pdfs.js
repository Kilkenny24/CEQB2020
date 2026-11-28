// Jeu de plans d'essai : révision A (E-101, E-102) et révision B (E-001 ajoutée, E-101 modifiée)
const L = require(require('path').join(__dirname, '../../vendor/pdf-lib/pdf-lib.min.js'));
const fs = require('fs');
const out = process.argv[2];

async function sheet(doc, name, opts) {
  const f = await doc.embedFont(L.StandardFonts.Helvetica);
  const fb = await doc.embedFont(L.StandardFonts.HelveticaBold);
  const p = doc.addPage([2592, 1728]); // 36 × 24 po
  const k = 0.75; // plan au 1/8" = 1'-0" : 1 pi = 9 pt
  // Cadre et cartouche
  p.drawRectangle({ x: 36, y: 36, width: 2520, height: 1656, borderWidth: 2, borderColor: L.rgb(0, 0, 0) });
  p.drawRectangle({ x: 2200, y: 36, width: 356, height: 300, borderWidth: 1.5, borderColor: L.rgb(0, 0, 0) });
  p.drawText('PLAN D\'ÉCLAIRAGE — NIVEAU 1', { x: 2215, y: 290, size: 16, font: fb });
  p.drawText(`FEUILLE : ${name}`, { x: 2215, y: 250, size: 14, font: f });
  p.drawText('ÉCHELLE : 1/8" = 1\'-0"', { x: 2215, y: 215, size: 14, font: f });
  p.drawText(`RÉVISION : ${opts.rev}`, { x: 2215, y: 180, size: 14, font: f });
  // Murs (épaisseur 6 po) : grille de locaux
  const wall = (x, y, w, h) => p.drawRectangle({ x, y, width: w, height: h, color: L.rgb(0.25, 0.25, 0.25) });
  const X0 = 200, Y0 = 300, W = 1800, H = 1100;
  wall(X0, Y0, W, 5); wall(X0, Y0 + H, W, 5); wall(X0, Y0, 5, H); wall(X0 + W, Y0, 5, H + 5);
  wall(X0, Y0 + 500, W, 5); // corridor
  for (const x of opts.walls) wall(X0 + x, Y0, 5, 500);
  for (const x of [450, 900, 1350]) wall(X0 + x, Y0 + 640, 5, 460);
  wall(X0, Y0 + 640, W, 5);
  // Étiquettes de locaux
  for (const [t, x, y] of opts.rooms) p.drawText(t, { x: X0 + x, y: Y0 + y, size: 12, font: fb });
  p.drawText('CORRIDOR 100', { x: X0 + 800, y: Y0 + 560, size: 12, font: fb });
  p.drawText('Note : luminaires de type A dans les salles de classe.', { x: X0, y: Y0 - 60, size: 10, font: f });
  return p;
}
function labels(doc, names) {
  const ctx = doc.context;
  const nums = [];
  names.forEach((n, i) => { nums.push(i, ctx.obj({ P: L.PDFString.of(n) })); });
  doc.catalog.set(L.PDFName.of('PageLabels'), ctx.obj({ Nums: nums }));
}
(async () => {
  const roomsA = [['SALLE 101', 150, 250], ['SALLE 102', 600, 250], ['SALLE 103', 1050, 250], ['SALLE 104', 1500, 250], ['BUREAU 110', 150, 850], ['BUREAU 111', 600, 850], ['ATELIER 112', 1050, 850], ['RANGEMENT 113', 1500, 850]];
  const A = await L.PDFDocument.create();
  await sheet(A, 'E-101', { rev: 'A', walls: [450, 900, 1350], rooms: roomsA });
  await sheet(A, 'E-102', { rev: 'A', walls: [600, 1200], rooms: [['SALLE 201', 200, 250], ['SALLE 202', 800, 250], ['SALLE 203', 1400, 250]] });
  labels(A, ['E-101', 'E-102']);
  fs.writeFileSync(out + '/revA.pdf', await A.save());

  const B = await L.PDFDocument.create();
  const f = await B.embedFont(L.StandardFonts.HelveticaBold);
  const leg = B.addPage([2592, 1728]);
  leg.drawText('E-001 LÉGENDE ET NOTES GÉNÉRALES', { x: 200, y: 1500, size: 28, font: f });
  // E-101 : un mur déplacé (900 → 1000) et un local ajouté (SALLE 105)
  await sheet(B, 'E-101', { rev: 'B', walls: [450, 1000, 1350], rooms: roomsA.map((r) => (r[0] === 'SALLE 103' ? ['SALLE 103', 1120, 250] : r)).concat([['SALLE 105', 1700, 120]]) });
  await sheet(B, 'E-102', { rev: 'B', walls: [600, 1200], rooms: [['SALLE 201', 200, 250], ['SALLE 202', 800, 250], ['SALLE 203', 1400, 250]] });
  labels(B, ['E-001', 'E-101', 'E-102']);
  fs.writeFileSync(out + '/revB.pdf', await B.save());
  console.log('ok');
})();
