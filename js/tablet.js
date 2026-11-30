/*
 * Mode tablette (iPad + Apple Pencil, et autres tablettes à stylet).
 *  - le crayon dessine / sélectionne (outil courant), avec la pression ;
 *  - un doigt déplace le plan, deux doigts zooment ; double-tape = page entière ;
 *  - paume ignorée pendant et juste après l'écriture ;
 *  - option « Dessiner au doigt » pour une tablette sans crayon (deux doigts restent la navigation) ;
 *  - palette flottante à gros boutons : crayon, marqueur, gomme, couleurs, épaisseurs, annuler.
 */
(function () {
  'use strict';
  const LP = window.LP;
  const app = LP.app;
  const { S, $, hooks } = app;
  const viewer = $('#viewer');
  const body = document.body;

  const KEY = 'lumiplan-tablette';
  const isIPad = /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const touchDevice = isIPad || (navigator.maxTouchPoints > 1 && window.matchMedia && matchMedia('(pointer: coarse)').matches);

  const PEN_COLORS = ['#d00000', '#1f5fd6', '#138a3a', '#111111'];
  const MARK_COLORS = ['#ffd400', '#7ee081', '#ff8ad8', '#7cc8ff'];
  const PEN_W = [0.75, 1.5, 3];
  const MARK_W = [6, 10, 16];
  const T = { on: false, finger: false, panels: false, mode: 'pen', pen: { color: PEN_COLORS[0], w: 1 }, mark: { color: MARK_COLORS[0], w: 1 } };
  try { Object.assign(T, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* préférences illisibles */ }
  const saveT = () => { try { localStorage.setItem(KEY, JSON.stringify({ on: T.on, finger: T.finger, panels: T.panels, mode: T.mode, pen: T.pen, mark: T.mark })); } catch (e) { /* ignoré */ } };

  /* ---------------- Style de l'encre selon crayon / marqueur ---------------- */
  function applyInkStyle() {
    const d = app.defaultsFor('ink');
    if (T.mode === 'mark') Object.assign(d, { stroke: T.mark.color, width: MARK_W[T.mark.w] || 10, opacity: 0.4, dash: 'solid' });
    else Object.assign(d, { stroke: T.pen.color, width: PEN_W[T.pen.w] || 1.5, opacity: 1, dash: 'solid' });
  }

  /* ---------------- Gestes : doigts, crayon, paume ---------------- */
  const touches = new Map(); // pointerId -> {x, y}
  let gesture = null;        // {kind:'pan'|'pinch', ...}
  let penDown = false, penUpAt = 0, lastTap = null;
  let passId = null;         // doigt transmis à l'outil (option « Dessiner au doigt »)
  const ignored = new Set(); // contacts écartés (paume)

  const pos = (e) => { const r = viewer.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const stop = (e) => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  const view = () => ({ zoom: S.zoom, x: S.pan.x, y: S.pan.y });

  function startGesture() {
    const pts = [...touches.values()];
    if (pts.length >= 2) {
      const [a, b] = pts;
      gesture = { kind: 'pinch', d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, m0: [(a.x + b.x) / 2, (a.y + b.y) / 2], v0: view(), moved: true };
    } else if (pts.length === 1) {
      gesture = { kind: 'pan', p0: [pts[0].x, pts[0].y], v0: view(), t0: Date.now(), moved: false };
    } else gesture = null;
  }
  function moveGesture() {
    if (!gesture) return;
    const pts = [...touches.values()];
    if (gesture.kind === 'pan' && pts.length === 1) {
      const dx = pts[0].x - gesture.p0[0], dy = pts[0].y - gesture.p0[1];
      if (!gesture.moved && Math.hypot(dx, dy) < 6) return;
      gesture.moved = true;
      app.setView(gesture.v0.zoom, gesture.v0.x + dx, gesture.v0.y + dy);
    } else if (gesture.kind === 'pinch' && pts.length >= 2) {
      const [a, b] = pts;
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, m = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      const v0 = gesture.v0;
      const z = Math.max(0.05, Math.min(64, v0.zoom * d / gesture.d0)), k = z / v0.zoom;
      // le point du plan sous le milieu des doigts suit les doigts
      app.setView(z, m[0] - (gesture.m0[0] - v0.x) * k, m[1] - (gesture.m0[1] - v0.y) * k);
    }
  }

  function onDown(e) {
    if (!T.on || !S.vp) return;
    if (e.pointerType === 'pen') {
      penDown = true;
      // Paume posée avant le crayon : on annule son déplacement et on l'ignore jusqu'à ce qu'elle se lève
      if (gesture && touches.size) { if (gesture.moved && gesture.kind === 'pan') app.setView(gesture.v0.zoom, gesture.v0.x, gesture.v0.y); for (const id of touches.keys()) ignored.add(id); touches.clear(); gesture = null; }
      if (passId != null) { app.cancelDrawing(); passId = null; }
      return; // le crayon va à l'outil courant
    }
    if (e.pointerType !== 'touch') return; // souris / trackpad : comportement de bureau
    if (penDown || Date.now() - penUpAt < 350) { ignored.add(e.pointerId); stop(e); return; }
    const [x, y] = pos(e);
    // Dessin au doigt : le premier doigt va à l'outil ; un deuxième doigt l'annule et passe en navigation
    if (T.finger && touches.size === 0 && passId == null && S.tool !== 'pan') {
      passId = e.pointerId;
      touches.set(e.pointerId, { x, y });
      return; // transmis à l'application
    }
    if (passId != null && e.pointerId !== passId) { app.cancelDrawing(); passId = null; }
    touches.set(e.pointerId, { x, y });
    try { viewer.setPointerCapture(e.pointerId); } catch (err) { /* ignoré */ }
    startGesture();
    stop(e);
  }
  function onMove(e) {
    if (!T.on) return;
    if (e.pointerType !== 'touch') return;
    if (ignored.has(e.pointerId)) { stop(e); return; }
    if (!touches.has(e.pointerId)) return;
    const [x, y] = pos(e);
    touches.set(e.pointerId, { x, y });
    if (e.pointerId === passId) return; // dessin au doigt en cours
    moveGesture();
    stop(e);
  }
  function onUp(e) {
    if (!T.on) return;
    if (e.pointerType === 'pen') { penDown = false; penUpAt = Date.now(); erasing = false; return; }
    if (e.pointerType !== 'touch') return;
    if (ignored.delete(e.pointerId)) { stop(e); return; }
    if (!touches.has(e.pointerId)) return;
    const [x, y] = pos(e);
    touches.delete(e.pointerId);
    if (e.pointerId === passId) { passId = null; erasing = false; return; }
    const g = gesture;
    if (g && g.kind === 'pan' && !g.moved && e.type === 'pointerup' && Date.now() - g.t0 < 350) tap(x, y);
    startGesture(); // un doigt levé pendant un pincement : on continue en déplacement
    stop(e);
  }
  function tap(x, y) {
    const now = Date.now();
    if (lastTap && now - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) { lastTap = null; app.fit(); return; }
    lastTap = { t: now, x, y };
    if (S.tool === 'select') app.selectAt(app.toPage(x, y));
  }
  // Phase de capture : avant les gestionnaires de la zone de dessin
  viewer.addEventListener('pointerdown', onDown, true);
  viewer.addEventListener('pointermove', onMove, true);
  viewer.addEventListener('pointerup', onUp, true);
  viewer.addEventListener('pointercancel', onUp, true);
  // Safari : empêcher le zoom de la page entière par pincement
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => { if (T.on) e.preventDefault(); }, { passive: false }));

  /* ---------------- Gomme : efface les traits à main levée touchés ---------------- */
  let erasing = false, erasedUndo = false;
  function eraseAt(p) {
    const tol = 9 / S.zoom;
    const hit = S.annots.filter((a) => a.page === S.pageNum && a.type === 'ink' && !hooks.hidden.some((f) => f(a)) && LP.hitAnnotation(a, p[0], p[1], tol));
    if (!hit.length) return;
    if (!erasedUndo) { app.pushUndo(); erasedUndo = true; }
    const ids = new Set(hit.map((a) => a.id));
    S.annots = S.annots.filter((a) => !ids.has(a.id));
    ids.forEach((id) => S.sel.delete(id));
    app.changed();
  }
  hooks.tool.eraser = {
    down(p) { erasing = true; erasedUndo = false; eraseAt(p); },
    move(p, e) { if (erasing && (e.buttons || e.pressure > 0)) eraseAt(p); else if (erasing && !e.buttons) erasing = false; },
    cancel() { erasing = false; },
  };
  window.addEventListener('pointerup', () => { erasing = false; });

  /* ---------------- Palette ---------------- */
  const pal = document.createElement('div');
  pal.id = 'tabletPalette';
  viewer.appendChild(pal);
  const TOOLS = [
    ['select', 'select', 'Sélection'], ['pen', 'pen', 'Crayon'], ['mark', 'marker', 'Marqueur'], ['eraser', 'eraser', 'Gomme (traits à main levée)'],
    ['text', 'text', 'Texte'], ['cloud', 'cloud', 'Nuage'], ['symbol', 'symbol', 'Symbole (luminaire choisi dans la bibliothèque)'],
  ];
  function current() {
    if (S.tool === 'ink') return T.mode === 'mark' ? 'mark' : 'pen';
    return S.tool;
  }
  function renderPalette() {
    const cur = current();
    const marker = cur === 'mark';
    const cols = marker ? MARK_COLORS : PEN_COLORS, st = marker ? T.mark : T.pen;
    const showStyle = cur === 'pen' || cur === 'mark';
    pal.innerHTML = `<div class="tp-group">${TOOLS.map(([id, ic, lbl]) => `<button data-t="${id}" class="${cur === id ? 'on' : ''}" title="${lbl}">${LP.icon(ic)}</button>`).join('')}</div>
      ${showStyle ? `<div class="tp-group">${cols.map((c) => `<button class="tp-col ${st.color === c ? 'on' : ''}" data-c="${c}" title="Couleur"><span style="background:${c}"></span></button>`).join('')}</div>
      <div class="tp-group">${[0, 1, 2].map((i) => `<button class="tp-w ${st.w === i ? 'on' : ''}" data-w="${i}" title="${['Fin', 'Moyen', 'Épais'][i]}"><span style="width:${4 + i * 5}px;height:${4 + i * 5}px;background:${st.color}"></span></button>`).join('')}</div>` : ''}
      <div class="tp-group"><button data-a="undo" title="Annuler">${LP.icon('undo')}</button><button data-a="redo" title="Rétablir">${LP.icon('redo')}</button></div>
      <div class="tp-group"><button data-a="fit" title="Page entière (ou double-tape au doigt)">${LP.icon('fit')}</button>
        <button data-a="panels" class="${T.panels ? 'on' : ''}" title="Afficher les panneaux (bibliothèque, propriétés)">${LP.icon('panels')}</button>
        <button data-a="finger" class="${T.finger ? 'on' : ''}" title="${T.finger ? 'Le doigt dessine (deux doigts : déplacer / zoomer)' : 'Le doigt déplace le plan ; touchez pour dessiner au doigt'}">${LP.icon(T.finger ? 'pen' : 'hand')}</button></div>`;
    pal.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => chooseTool(b.dataset.t));
    pal.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { st.color = b.dataset.c; applyInkStyle(); saveT(); renderPalette(); });
    pal.querySelectorAll('[data-w]').forEach((b) => b.onclick = () => { st.w = +b.dataset.w; applyInkStyle(); saveT(); renderPalette(); });
    pal.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'undo') $('#btnUndo').click();
      else if (a === 'redo') $('#btnRedo').click();
      else if (a === 'fit') app.fit();
      else if (a === 'panels') { T.panels = !T.panels; body.classList.toggle('tablet-panels', T.panels); saveT(); renderPalette(); setTimeout(() => window.dispatchEvent(new Event('resize')), 50); }
      else if (a === 'finger') { T.finger = !T.finger; saveT(); renderPalette(); app.toast(T.finger ? 'Le doigt dessine ; deux doigts déplacent et zooment' : 'Le doigt déplace le plan, deux doigts zooment ; le crayon dessine', 5000); }
    });
  }
  function chooseTool(id) {
    if (id === 'pen' || id === 'mark') { T.mode = id; applyInkStyle(); saveT(); app.setTool('ink'); }
    else app.setTool(id);
    renderPalette();
  }
  hooks.toolChange.push(() => { if (T.on) renderPalette(); });

  /* ---------------- Activation ---------------- */
  function setMode(on, quiet) {
    T.on = on;
    body.classList.toggle('tablet', on);
    body.classList.toggle('tablet-panels', on && T.panels);
    btn.classList.toggle('active', on);
    if (on) { applyInkStyle(); renderPalette(); }
    saveT();
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
    if (!quiet) app.toast(on ? 'Mode tablette : le crayon dessine, un doigt déplace, deux doigts zooment, double-tape = page entière' : 'Mode tablette désactivé', 6000);
  }
  const btn = document.createElement('button');
  btn.id = 'btnTablet';
  btn.className = 'tb-btn';
  btn.title = 'Mode tablette (iPad, crayon)';
  btn.innerHTML = LP.icon('tablet');
  const theme = $('#btnTheme');
  theme.parentNode.insertBefore(btn, theme);
  btn.onclick = () => setMode(!T.on);

  // Première ouverture sur iPad / tablette : activé d'office ; ensuite, le dernier choix est conservé
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignoré */ }
  if (stored ? stored.on : touchDevice) setMode(true, !touchDevice);

  LP.tablet = { state: T, setMode, isIPad, touchDevice };
})();
