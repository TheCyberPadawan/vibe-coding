// Glisser des éléments d'une page à l'autre : ajouts, textes d'origine du PDF, copie avec Alt, annulation.
//   ATELIER_SMOKE=1 ATELIER_SMOKE_JS=scripts/test-pages.js electron .
(async () => {
  const A = window.__atelier, { S } = A, L = PDFLib, R = {};
  await A.fontsReady;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const doc = await L.PDFDocument.create(), helv = await doc.embedFont(L.StandardFonts.Helvetica);
  const p1 = doc.addPage([420, 595]); doc.addPage([420, 595]);
  p1.drawText('Bonjour le monde', { x: 60, y: 500, size: 14, font: helv, color: L.rgb(0.8, 0.1, 0.1) });
  p1.drawRectangle({ x: 60, y: 300, width: 80, height: 40, color: L.rgb(0.2, 0.4, 0.8) });
  // Titre espacé, une lettre par opération (comme Chromium) : on n'en prendra que le dernier mot
  let x = 60; for (const ch of 'CE QUE JE FAIS') { if (ch !== ' ') p1.drawText(ch, { x, y: 420, size: 10, font: helv }); x += helv.widthOfTextAtSize(ch, 10) + 1.4; }
  await A.addFiles([new File([await doc.save()], 'pages.pdf', { type: 'application/pdf' })], true);
  const v1 = A.V.get(S.pages[0].id), v2 = A.V.get(S.pages[1].id);
  for (let k = 0; k < 50 && !(v1.shapes && v2.shapes); k++) await wait(100);
  const at = (v, x, y) => { const r = v.el.getBoundingClientRect(), [vx, vy] = v.vp.convertToViewportPoint(x, y); return { clientX: r.left + vx, clientY: r.top + vy }; };
  const fire = (el, type, pt, extra = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, isPrimary: true, ...pt, ...extra }));
  // La suite du geste va à l'élément qui capture le pointeur (la page), comme dans le navigateur
  const dragTo = async (el, from, to, extra = {}, cap = el) => {
    fire(el, 'pointerdown', from, extra); fire(cap, 'pointermove', { clientX: from.clientX + 5, clientY: from.clientY + 5 }, extra);
    fire(cap, 'pointermove', to, extra); fire(cap, 'pointerup', to, extra); await wait(800);
  };
  await wait(1500);   // pages dessinées : la couleur du texte est prélevée sur la page affichée

  // 1. Texte du PDF glissé sur la page 2 : il y devient un texte modifiable, l'original disparaît de la page 1
  const word = A.vHit(v1, [70, 504]);
  await dragTo(v1.el, at(v1, 70, 504), at(v2, 110, 554));
  let q = S.pages[1], t = q.annots.find(a => a.type === 'text' && a.text === 'Bonjour le monde');
  R.textOnPage2 = !!t && Math.abs(t.x - 100) < 1.5 && Math.abs(t.y - 550) < 1.5 || JSON.stringify(q.annots.map(a => [a.text, a.x, a.y]));
  R.textColor = t?.color === '#cc1a1a' || Math.abs(parseInt(t?.color?.slice(1, 3), 16) - 204) < 12 || t?.color;
  R.originalRemoved = S.pages[0].vedits?.[word.ord]?.del === true;
  R.selectedOnPage2 = S.sel?.pid === q.id && A.selAnnots()[0] === t;
  R.toast = document.querySelector('#toast').textContent;
  // Une seule annulation remet tout comme avant
  A.undo(); await wait(300);
  R.undo = !S.pages[1].annots.length && !S.pages[0].vedits;
  await wait(600);

  // 2. Un seul mot d'un titre écrit lettre par lettre : « FAIS », avec son espacement
  const letters = v1.shapes.filter(s => s.kind === 'text' && s.box.y0 < 430 && s.box.y1 > 418).sort((a, b) => a.box.x0 - b.box.x0);
  const fais = letters.slice(-4);
  S.vsel = { pid: S.pages[0].id, ords: fais.map(s => String(s.ord)) };
  const c = fais[0].box;
  await dragTo(v1.el, at(v1, c.x0 + 2, c.y0 + 3), at(v2, c.x0 + 2, c.y0 + 3));
  t = S.pages[1].annots.find(a => a.type === 'text');
  R.partialWord = t?.text === 'FAIS' || t?.text;
  R.partialSpacing = Math.abs((t?.ls || 0) - 0.14) < 0.02 || t?.ls;
  R.partialRestKept = letters.slice(0, -4).every(s => !S.pages[0].vedits?.[s.ord]);
  A.undo(); await wait(600);

  // 3. Un ajout (rectangle) glissé sur la page 2 ; avec Alt, une copie y va et l'original reste
  S.pages[0].annots.push({ id: 'r1', type: 'shape', kind: 'rect', x: 250, y: 200, w: 60, h: 40, r: 0, stroke: '#111111', fill: '', width: 2 });
  A.setSel(S.pages[0].id, 'r1'); await wait(50);
  const node = () => v1.g.querySelector('[data-aid="r1"] rect');
  await dragTo(node(), at(v1, 252, 202), at(v2, 252, 302), {}, v1.svg);
  R.annotMoved = !S.pages[0].annots.some(a => a.id === 'r1') && S.pages[1].annots.some(a => a.id === 'r1' && Math.abs(a.y - 300) < 1);
  A.undo(); await wait(300);
  A.setSel(S.pages[0].id, 'r1'); await wait(50);
  await dragTo(node(), at(v1, 252, 202), at(v2, 252, 302), { altKey: true }, v1.svg);
  R.altCopy = S.pages[0].annots.some(a => a.id === 'r1') && S.pages[1].annots.some(a => a.type === 'shape' && a.id !== 'r1');
  A.undo(); await wait(300);

  // 4. Une forme du PDF ne change pas de page : elle reste où elle était
  const blue = A.vHit(v1, [100, 320]);
  await dragTo(v1.el, at(v1, 100, 320), at(v2, 100, 320));
  R.shapeStays = !S.pages[0].vedits?.[blue.ord] && !S.pages[1].annots.length;
  // Glisser sur la même page marche toujours
  await dragTo(v1.el, at(v1, 100, 320), at(v1, 130, 320));
  R.samePage = Math.abs((S.pages[0].vedits?.[blue.ord]?.m || [])[4] - 30) < 0.5;
  S.dirty = false;
  return R;
})()
