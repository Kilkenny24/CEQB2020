/*
 * Calques : regroupent les annotations pour les masquer à l'écran et/ou les exclure du PDF exporté.
 * Calques automatiques (selon la nature de l'annotation) + calques créés par l'utilisateur
 * (ex. « Notes internes », jamais exporté). Une annotation peut être placée dans un calque
 * personnalisé ; sinon elle suit son calque automatique.
 */
(function () {
  'use strict';
  const LP = window.LP;
  const app = LP.app;
  const { S, $, esc, hooks } = app;

  const AUTO = [
    { id: 'lum', name: 'Luminaires' },
    { id: 'urg', name: "Éclairage d'urgence" },
    { id: 'ctl', name: "Contrôles d'éclairage" },
    { id: 'cab', name: 'Câblage' },
    { id: 'esp', name: 'Locaux, portes, plafonds' },
    { id: 'mes', name: 'Mesures' },
    { id: 'ann', name: 'Annotations' },
    { id: 'img', name: 'Images' },
    { id: 'tab', name: 'Tableau des luminaires' },
    { id: 'pdf', name: "Commentaires d'origine du PDF" },
  ];
  const DEFAULT_CUSTOM = [{ id: 'u-int', name: 'Notes internes', vis: true, print: false }];
  let L = fresh();

  function fresh() {
    const o = { order: [], map: {} };
    for (const a of AUTO) { o.order.push(a.id); o.map[a.id] = { id: a.id, name: a.name, vis: true, print: true, auto: true }; }
    for (const c of DEFAULT_CUSTOM) { o.order.push(c.id); o.map[c.id] = Object.assign({ auto: false }, c); }
    return o;
  }

  function autoLayer(a) {
    if (a.src && !a.src.lp) return 'pdf'; // annotation d'un autre logiciel (Bluebeam, Acrobat…)
    switch (a.type) {
      case 'symbol': {
        if (LP.isControlSym(a.sym)) return 'ctl';
        const t = `${(a.sym && a.sym.cat) || ''} ${(a.sym && a.sym.name) || ''}`;
        return /urgence|sortie|secours|exit|emergency/i.test(t) ? 'urg' : 'lum';
      }
      case 'cable': return 'cab';
      case 'room': case 'door': return 'esp';
      case 'length': case 'polylength': case 'area': case 'calibrate': return 'mes';
      case 'image': return 'img';
      case 'schedule': return 'tab';
      default: return 'ann';
    }
  }
  function layerOf(a) { return a.layer && L.map[a.layer] ? a.layer : autoLayer(a); }
  const isShown = (a) => L.map[layerOf(a)].vis !== false;
  const isPrinted = (a) => L.map[layerOf(a)].print !== false;

  hooks.hidden.push((a) => !isShown(a));
  hooks.noExport.push((a) => !isPrinted(a));

  /* ---------------- Persistance (projet) ---------------- */
  hooks.save.push((ext) => {
    ext.layers = { order: L.order, map: Object.fromEntries(L.order.map((id) => [id, { name: L.map[id].name, vis: L.map[id].vis, print: L.map[id].print, auto: !!L.map[id].auto }])) };
  });
  hooks.load.push((ext) => {
    L = fresh();
    const s = ext && ext.layers;
    if (!s || !s.map) return;
    for (const id of s.order || Object.keys(s.map)) {
      const v = s.map[id];
      if (!v) continue;
      if (L.map[id]) Object.assign(L.map[id], { vis: v.vis !== false, print: v.print !== false }, L.map[id].auto ? {} : { name: v.name || L.map[id].name });
      else if (!v.auto) { L.map[id] = { id, name: v.name || 'Calque', vis: v.vis !== false, print: v.print !== false, auto: false }; L.order.push(id); }
    }
  });
  hooks.open.push(() => { L = fresh(); render(); });

  /* ---------------- Propriétés : choix du calque ---------------- */
  hooks.propsTail.push((target) => {
    if (!target.length) return '';
    const cur = new Set(target.map((a) => a.layer && L.map[a.layer] ? a.layer : ''));
    const one = cur.size === 1 ? [...cur][0] : null;
    const autoNames = [...new Set(target.map((a) => L.map[autoLayer(a)].name))].join(', ');
    const customs = L.order.filter((id) => !L.map[id].auto);
    return `<label>Calque <select data-layer>
        <option value="" ${one === '' ? 'selected' : ''}>Automatique (${esc(autoNames)})</option>
        ${customs.map((id) => `<option value="${id}" ${one === id ? 'selected' : ''}>${esc(L.map[id].name)}${L.map[id].print ? '' : ' — non exporté'}</option>`).join('')}
        ${one == null ? '<option value="*" selected>(plusieurs)</option>' : ''}
        <option value="+">Nouveau calque…</option></select></label>`;
  });
  hooks.propsBind.push((box, target) => {
    const sel = box.querySelector('[data-layer]');
    if (!sel) return;
    sel.addEventListener('change', () => {
      let v = sel.value;
      if (v === '*') return;
      if (v === '+') { v = createLayer(); if (!v) return app.refreshProps(); }
      app.pushUndo();
      for (const a of target) { if (v) a.layer = v; else delete a.layer; }
      const ly = L.map[v || autoLayer(target[0])];
      if (ly && !ly.vis) S.sel.clear();
      app.changed(); app.refreshProps(); render();
      if (v && !L.map[v].print) app.toast(`${target.length} annotation(s) dans « ${L.map[v].name} » : visibles ici, absentes du PDF exporté`, 6000);
    });
  });

  function createLayer() {
    const name = prompt('Nom du nouveau calque :', 'Calque ' + (L.order.filter((id) => !L.map[id].auto).length + 1));
    if (!name || !name.trim()) return null;
    const id = 'u-' + LP.uid();
    L.map[id] = { id, name: name.trim(), vis: true, print: true, auto: false };
    L.order.push(id);
    app.changed();
    return id;
  }

  /* ---------------- Onglet Calques ---------------- */
  function counts() {
    const m = {};
    for (const id of L.order) m[id] = { here: 0, all: 0 };
    for (const a of S.annots) { const c = m[layerOf(a)]; c.all++; if (a.page === S.pageNum) c.here++; }
    return m;
  }
  function render() {
    const box = $('#tab-layers');
    if (!box) return;
    const c = counts();
    const excluded = S.annots.filter((a) => !isPrinted(a)).length;
    let h = `<p class="hint">👁 visible à l'écran · <b>PDF</b> inclus dans le PDF exporté. Les calques vides sont grisés.</p>
      <table class="ly-table"><thead><tr><th></th><th>Calque</th><th class="num" title="Feuille courante / tout le document">Nb</th><th title="Visible à l'écran">👁</th><th title="Inclus dans le PDF exporté">PDF</th><th></th></tr></thead><tbody>`;
    for (const id of L.order) {
      const ly = L.map[id], n = c[id];
      h += `<tr data-id="${id}" class="${n.all ? '' : 'empty'}">
        <td>${ly.auto ? '' : '<span class="ly-own" title="Calque personnalisé">●</span>'}</td>
        <td class="ly-name" title="Cliquer pour sélectionner ses annotations sur la feuille">${esc(ly.name)}</td>
        <td class="num">${n.here}<small>/${n.all}</small></td>
        <td><input type="checkbox" data-f="vis" ${ly.vis ? 'checked' : ''}></td>
        <td><input type="checkbox" data-f="print" ${ly.print ? 'checked' : ''}></td>
        <td>${ly.auto ? '' : `<button data-a="ren" title="Renommer">${LP.icon('edit')}</button><button data-a="del" title="Supprimer le calque (ses annotations reviennent à leur calque automatique)">${LP.icon('trash')}</button>`}</td></tr>`;
    }
    h += `</tbody></table>
      <div class="row"><button id="lyNew">${LP.icon('plus')}Nouveau calque</button><button id="lyAll">Tout afficher</button></div>
      ${excluded ? `<p class="hint" style="color:var(--danger)"><b>${excluded}</b> annotation(s) ne seront pas dans le PDF exporté.</p>` : ''}
      <p class="hint">Pour placer des annotations dans un calque personnalisé : sélectionnez-les, puis choisissez le <b>Calque</b> dans les propriétés.
      Un calque exclu de l'export est retiré du fichier exporté (pas seulement masqué) : vos notes internes ne peuvent pas être réaffichées par le destinataire.
      Exclure « Commentaires d'origine du PDF » retire aussi ces commentaires du PDF exporté.</p>`;
    box.innerHTML = h;
    box.querySelectorAll('tr[data-id]').forEach((tr) => {
      const id = tr.dataset.id, ly = L.map[id];
      tr.querySelectorAll('input[data-f]').forEach((cb) => cb.addEventListener('change', () => {
        ly[cb.dataset.f] = cb.checked;
        if (cb.dataset.f === 'vis' && !cb.checked) for (const a of S.annots) if (S.sel.has(a.id) && layerOf(a) === id) S.sel.delete(a.id);
        app.changed(); app.refreshProps(); render();
      }));
      tr.querySelector('.ly-name').addEventListener('click', () => {
        if (!ly.vis) { app.toast('Calque masqué : affichez-le d\'abord'); return; }
        const ids = S.annots.filter((a) => a.page === S.pageNum && layerOf(a) === id).map((a) => a.id);
        app.setTool('select'); S.sel = new Set(ids); app.refreshProps(); app.drawOverlay();
        app.toast(`${ids.length} annotation(s) du calque « ${ly.name} » sélectionnée(s) sur cette feuille`);
      });
      const ren = tr.querySelector('[data-a=ren]'), del = tr.querySelector('[data-a=del]');
      if (ren) ren.addEventListener('click', () => { const v = prompt('Nouveau nom :', ly.name); if (v && v.trim()) { ly.name = v.trim(); app.changed(); render(); app.refreshProps(); } });
      if (del) del.addEventListener('click', () => {
        const n = S.annots.filter((a) => a.layer === id).length;
        if (!confirm(`Supprimer le calque « ${ly.name} » ?${n ? `\n${n} annotation(s) reviendront à leur calque automatique (elles ne sont pas supprimées).` : ''}`)) return;
        app.pushUndo();
        S.annots.forEach((a) => { if (a.layer === id) delete a.layer; });
        delete L.map[id]; L.order = L.order.filter((x) => x !== id);
        app.changed(); render(); app.refreshProps();
      });
    });
    box.querySelector('#lyNew').onclick = () => { if (createLayer()) render(); };
    box.querySelector('#lyAll').onclick = () => { L.order.forEach((id) => { L.map[id].vis = true; }); app.changed(); render(); };
  }
  hooks.panels.push(render);

  LP.layers = { layerOf, autoLayer, isShown, isPrinted, get state() { return L; }, createLayer };
})();
