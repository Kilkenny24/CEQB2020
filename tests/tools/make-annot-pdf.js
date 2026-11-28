// PDF de test avec annotations natives de « collègues » (style Bluebeam/Acrobat)
const L = require(require('path').join(__dirname, '../../vendor/pdf-lib/pdf-lib.min.js'));
const fs = require('fs');
(async () => {
  const d = await L.PDFDocument.create();
  const f = await d.embedFont(L.StandardFonts.Helvetica);
  const p = d.addPage([1728, 1152]);
  for (let x = 100; x < 1728; x += 200) p.drawLine({ start: { x, y: 50 }, end: { x, y: 1100 }, thickness: 1, color: L.rgb(.6, .6, .6) });
  p.drawText('E-201 PLAN ECLAIRAGE', { x: 100, y: 1110, size: 24, font: f });
  const ctx = d.context, N = (s) => L.PDFName.of(s), H = (t) => L.PDFHexString.fromText(t), S = (t) => L.PDFString.of(t);
  const refs = [];
  const add = (o, extra = {}) => { const dict = ctx.obj(o); for (const [k, v] of Object.entries(extra)) dict.set(N(k), v); const r = ctx.register(dict); refs.push(r); return r; };
  const date = S("D:20261110093000-05'00'");
  const cloud = add({ Type: 'Annot', Subtype: 'Square', Rect: [190, 690, 520, 910], RD: [10, 10, 10, 10], C: [1, 0, 0], BS: { W: 2 }, BE: { S: 'C', I: 1 }, F: 4 },
    { T: H('Marie Tremblay'), Contents: H('Revoir la disposition des luminaires de ce local'), Subj: H('Cloud'), M: date, CreationDate: date, BSIColumnData: ctx.obj([H('Ouvert')]) });
  add({ Type: 'Annot', Subtype: 'FreeText', Rect: [600, 900, 900, 960], DA: S('/Helv 14 Tf 0 0 1 rg'), BS: { W: 1 }, F: 4 },
    { T: H('Jean Côté'), Contents: H('Type B à remplacer par type B2 (3000K)'), M: date, Subj: H('Text Box') });
  add({ Type: 'Annot', Subtype: 'FreeText', IT: 'FreeTextCallout', Rect: [600, 600, 900, 760], RD: [0, 0, 0, 100], CL: [620, 610, 700, 660, 700, 660], DA: S('/Helv 12 Tf 1 0 0 rg'), BS: { W: 1 }, LE: 'OpenArrow', F: 4 },
    { T: H('Jean Côté'), Contents: H('Vérifier hauteur de montage'), M: date, Subj: H('Callout') });
  const note = add({ Type: 'Annot', Subtype: 'Text', Rect: [1000, 900, 1020, 920], C: [1, 1, 0], Name: 'Comment', F: 28 },
    { T: H('Marie Tremblay'), Contents: H('Le détecteur doit couvrir toute la salle.'), M: date, CreationDate: date });
  const popup = add({ Type: 'Annot', Subtype: 'Popup', Rect: [1030, 800, 1230, 920], Open: false }, { Parent: note });
  ctx.lookup(note).set(N('Popup'), popup);
  add({ Type: 'Annot', Subtype: 'Text', Rect: [1000, 900, 1020, 920], C: [1, 1, 0], Name: 'Comment', F: 28, RT: 'R' },
    { T: H('Jean Côté'), Contents: H("D'accord, j'ajoute un second détecteur."), M: S("D:20261111140000-05'00'"), IRT: note });
  add({ Type: 'Annot', Subtype: 'Line', Rect: [1090, 490, 1410, 610], L: [1100, 500, 1400, 600], LE: ['None', 'OpenArrow'], C: [0, 0.5, 0], BS: { W: 2 }, F: 4 },
    { T: H('Luc Gagnon'), Contents: H('Circuit vers panneau P1'), M: date });
  add({ Type: 'Annot', Subtype: 'Polygon', Rect: [1190, 690, 1510, 910], Vertices: [1200, 700, 1500, 700, 1500, 900, 1300, 900], C: [0, 0, 1], IC: [0.8, 0.9, 1], CA: 0.6, BS: { W: 1 }, F: 4 },
    { T: H('Luc Gagnon'), Contents: H('Zone gradation lumière du jour'), M: date });
  add({ Type: 'Annot', Subtype: 'Ink', Rect: [190, 290, 510, 410], InkList: [[200, 300, 300, 400, 400, 300, 500, 400], [200, 350, 500, 350]], C: [0.5, 0, 0.5], BS: { W: 3 }, F: 4 },
    { T: H('Marie Tremblay'), M: date });
  add({ Type: 'Annot', Subtype: 'Highlight', Rect: [95, 1100, 400, 1140], QuadPoints: [98, 1138, 400, 1138, 98, 1104, 400, 1104], C: [1, 1, 0], F: 4 },
    { T: H('Jean Côté'), Contents: H('Titre à corriger'), M: date });
  // Tampon (non pris en charge) : doit rester intact
  const ap = ctx.register(ctx.formXObject([L.pushGraphicsState(), L.setFillingRgbColor(0, 0.6, 0), L.rectangle(0, 0, 120, 40), L.fill(), L.popGraphicsState()], { BBox: [0, 0, 120, 40] }));
  add({ Type: 'Annot', Subtype: 'Stamp', Rect: [1500, 1000, 1620, 1040], Name: 'Approved', F: 4, AP: { N: ap } }, { T: H('Chef de projet') });
  p.node.set(N('Annots'), ctx.obj(refs));
  fs.writeFileSync(process.argv[2], await d.save());
})();
