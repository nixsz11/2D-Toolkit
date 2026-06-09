//ZVUČNI EFEKTI
const SFX_PATHS = {
  basic:     'assets/audio/basic-click.wav',
  paint:     'assets/audio/paint-click.wav',
  delete:    'assets/audio/delete-click.wav',
  correct:   'assets/audio/correctanswer.wav',
  incorrect: 'assets/audio/incorrectanswer.ogg',
  applause:  'assets/audio/applause.wav',
  loss:      'assets/audio/loss.mp3',
};

// Kreiramo audio elemente unaprijed – browser ih može reproducirati
// bez blokade jer se pozivaju direktno unutar click event handlera
const SFX_CACHE = {};
Object.entries(SFX_PATHS).forEach(([key, path]) => {
  const a = new Audio(path);
  a.preload = 'auto';
  SFX_CACHE[key] = a;
});

function playSound(sfx) {
  const a = SFX_CACHE[sfx];
  if (!a) return;
  a.currentTime = 0;
  a.play().catch(() => {});
}

//TIPOVI OBLIKA U LIJEVOM PANELU
// Lista svih oblika koji se prikazuju kao dugmad u lijevoj koloni
const SHAPE_TYPES = [
  { type: 'rect',     label: 'RECT'     }, // Pravougaonik
  { type: 'square',   label: 'SQUARE'   }, // Kvadrat
  { type: 'circle',   label: 'CIRCLE'   }, // Krug
  { type: 'triangle', label: 'TRIANGLE' }, // Trougao
  { type: 'star',     label: 'STAR'     }, // Zvijezda
  { type: 'heart',    label: 'HEART'    }, // Srce
  { type: 'pentagon', label: 'PENTAGON' }, // Pentagon
  { type: 'diamond',  label: 'DIAMOND'  }, // Dijamant
  { type: 'hexagon',  label: 'HEXAGON'  }, // Šestougaonik
];

//Random boje za oblike
const SHAPE_COLORS = ['#4d96ff','#ff6b6b','#ffd93d','#6bcb77'];

//Kvadratici gotovih boja
const SWATCHES = [
  '#ff6b6b','#ff8e53','#ffd93d','#6bcb77','#4d96ff',
  '#c77dff','#f72585','#3a86ff','#06d6a0','#000000',
  '#555555','#aaaaaa','#ffffff','#ffe0b2','#fb5607',
];

//STANJE APLIKACIJE
let shapes   = [];   // Niz svih oblika koji trenutno postoje na canvasu
let selected = null; // Referenca na trenutno selektovani oblik

// Praćenje prevlačenja (drag) mišem / prstom
let dragging = false; // Da li je korisnik u toku prevlačenja
let dragOffX = 0;     // Horizontalni pomak od centra oblika do mjesta klika
let dragOffY = 0;     // Vertikalni pomak od centra oblika do mjesta klika

// Pomoćna: vraća sve oblike koji dijele isti groupId kao dati oblik
function groupMates(shape) {
  if (!shape || !shape.groupId) return [shape];
  return shapes.filter(s => s.groupId === shape.groupId);
}

//POSTAVLJANJE CANVASA
const canvas = document.getElementById('canvas'); // HTML element canvas
const ctx    = canvas.getContext('2d');            // 2D kontekst za crtanje

// Učitavamo pozadinsku sliku
const bgImage = new Image();
bgImage.src = 'assets/images/bg.png';
bgImage.onload = () => redraw();

// Mijenjamo veličinu canvasa kada se prozoru promijeni velicina
function resizeCanvas() {
  const wrap = canvas.parentElement;
  canvas.width  = Math.min(wrap.clientWidth  - 40, 900);
  canvas.height = Math.min(wrap.clientHeight - 40, 620);
  redraw();
}
window.addEventListener('resize', resizeCanvas); //promjena velicine prozora
resizeCanvas(); //odmah se poziva

//DUGMAD U LIJEVOM PANELU
const leftPanel = document.querySelector('.left-panel');

// Za svaki tip oblika kreiramo dugme sa ikonom i labelom
SHAPE_TYPES.forEach((s, i) => {
  const btn = document.createElement('button');
  btn.className = 'shape-btn';
  btn.innerHTML = `
    <div class="shape-icon">${makeSVGIcon(s.type, SHAPE_COLORS[i % SHAPE_COLORS.length])}</div>
    <div class="label">${s.label}</div>`;
  // Klik na dugme: reprodukuje zvuk i dodaje novi oblik na canvas
  btn.addEventListener('click', () => { playSound('basic'); addShape(s.type); });
  leftPanel.appendChild(btn);
});

// Vraća mali SVG prikaz oblika za dugme
function makeSVGIcon(type, color) {
  const open = `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">`;
  const c = color;
  switch (type) {
    case 'rect':     return open + `<rect x="3" y="8" width="34" height="24" rx="3" fill="${c}"/></svg>`;
    case 'square':   return open + `<rect x="5" y="5" width="30" height="30" rx="3" fill="${c}"/></svg>`;
    case 'circle':   return open + `<circle cx="20" cy="20" r="16" fill="${c}"/></svg>`;
    case 'triangle': return open + `<polygon points="20,3 38,37 2,37" fill="${c}"/></svg>`;
    case 'star':     return open + `<polygon points="20,2 24.9,15.5 39.5,15.5 27.8,24.2 32.6,37.7 20,29.5 7.4,37.7 12.2,24.2 0.5,15.5 15.1,15.5" fill="${c}"/></svg>`;
    case 'heart':    return open + `<path d="M20,35 C10,28 2,22 2,13 C2,7 7,3 13,5 C16,6 18,9 20,12 C22,9 24,6 27,5 C33,3 38,7 38,13 C38,22 30,28 20,35Z" fill="${c}"/></svg>`;
    case 'pentagon': return open + `<polygon points="20,2 38,15 31,36 9,36 2,15" fill="${c}"/></svg>`;
    case 'diamond':  return open + `<polygon points="20,2 38,20 20,38 2,20" fill="${c}"/></svg>`;
    case 'hexagon':  return open + `<polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="${c}"/></svg>`;
    default:         return open + `<circle cx="20" cy="20" r="16" fill="${c}"/></svg>`; //rezervni slucaj
  }
}

//DODAVANJE NOVOG OBLIKA NA CANVAS
function addShape(type) {
  // Kreiramo novi objekat oblika sa podrazumijevanim vrijednostima
  const shape = {
    type,
    // Postavljamo oblik na sredinu canvasa sa malim slučajnim pomakom
    x:        canvas.width  / 2 + (Math.random() - 0.5) * 100,
    y:        canvas.height / 2 + (Math.random() - 0.5) * 80,
    w:        70, // Širina oblika
    h:        70, // Visina oblika
    fill:     SHAPE_COLORS[shapes.length % SHAPE_COLORS.length], // Boja
    rotation: 0,  // Rotacija u stepenima
    scale:    1,  // Skala (1 = 100%)
  };
  // Pravougaonici su širi nego viši
  if (type === 'rect') { shape.w = 100; shape.h = 60; }

  shapes.push(shape);   // Dodajemo oblik u niz
  selectShape(shape);   // Odmah ga selektujemo
  redraw();             // Osvježavamo prikaz
}

//SELEKTOVANJE / DESELEKTOVANJE OBLIKA
// Postavlja dati oblik kao selektovani i ažurira desni panel
function selectShape(shape) {
  selected = shape;
  updatePanel(); // Ažuriramo prikaz u desnom panelu sa osobinama oblika
}

// Poništava selekciju i sakriva sadržaj desnog panela
function deselect() {
  selected = null;
  updatePanel();
}

//CRTANJE SVEGA NA CANVASU
// Briše canvas i ponovo crta pozadinu i sve oblike
function redraw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height); // Briše cijeli canvas
  drawBackground(); // Crta pozadinsku sliku
  shapes.forEach(s => drawShape(s)); // Crta svaki oblik redom
}

// Crta pozadinsku sliku blago providno
function drawBackground() {
  if (bgImage.complete && bgImage.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = 0.12;
    const size = Math.min(canvas.width, canvas.height) * 0.85;
    const scale = size / Math.min(bgImage.naturalWidth, bgImage.naturalHeight);
    const w = bgImage.naturalWidth  * scale;
    const h = bgImage.naturalHeight * scale;
    const x = (canvas.width  - w) / 2;
    const y = (canvas.height - h) / 2;
    ctx.drawImage(bgImage, x, y, w, h);
    ctx.restore();
  }
}

// Crta jedan oblik sa svim transformacijama
function drawShape(shape) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.translate(shape.x, shape.y);
  ctx.rotate(shape.rotation * Math.PI / 180);
  ctx.scale(shape.scale, shape.scale);
  ctx.fillStyle = shape.fill;
  ctx.beginPath();
  drawPath(shape.type, shape.w, shape.h);
  ctx.fill();
  ctx.restore();

  // Handles se crtaju u screen koordinatama, izvan ctx.save/restore
  if (shape === selected) drawHandles(shape);
}

// Računa pozicije svih 5 handle tačaka u screen koordinatama
function getHandlePositions(shape) {
  const pad = 12;
  const hw  = shape.w / 2 * shape.scale + pad;
  const hh  = shape.h / 2 * shape.scale + pad;
  const rot = shape.rotation * Math.PI / 180;
  function rot2d(lx, ly) {
    return {
      x: shape.x + lx * Math.cos(rot) - ly * Math.sin(rot),
      y: shape.y + lx * Math.sin(rot) + ly * Math.cos(rot),
    };
  }
  return {
    NW:  rot2d(-hw, -hh),
    NE:  rot2d( hw, -hh),
    SE:  rot2d( hw,  hh),
    SW:  rot2d(-hw,  hh),
    rot: rot2d(0, -(hh + 28)),
    top: rot2d(0, -hh),
  };
}

// Crta okvir selekcije i handle tačke u screen koordinatama
function drawHandles(shape) {
  const h   = getHandlePositions(shape);
  const pad = 12;
  const hw  = shape.w / 2 * shape.scale + pad;
  const hh  = shape.h / 2 * shape.scale + pad;
  const rot = shape.rotation * Math.PI / 180;

  // Rotirani okvir selekcije
  ctx.save();
  ctx.translate(shape.x, shape.y);
  ctx.rotate(rot);
  ctx.strokeStyle = '#4d96ff';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 3]);
  ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
  ctx.setLineDash([]);
  ctx.restore();

  // Linija prema rotate handle
  ctx.beginPath();
  ctx.moveTo(h.top.x, h.top.y);
  ctx.lineTo(h.rot.x, h.rot.y);
  ctx.strokeStyle = '#6bcb77';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 4 scale handleovi (bijeli krug, plava ivica)
  [h.NW, h.NE, h.SE, h.SW].forEach(p => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = '#4d96ff';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Rotate handle (bijeli krug, zelena ivica)
  ctx.beginPath();
  ctx.arc(h.rot.x, h.rot.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = '#6bcb77';
  ctx.lineWidth = 2;
  ctx.stroke();
}

// Provjerava da li je (wx,wy) na nekom handle – vraća ime handle-a ili null
function getHandleAt(wx, wy) {
  if (!selected) return null;
  const h = getHandlePositions(selected);
  const T = 14; // piksel tolerancija
  if (Math.hypot(wx - h.rot.x, wy - h.rot.y) < T) return 'rotate';
  if (Math.hypot(wx - h.NW.x,  wy - h.NW.y)  < T) return 'scale-NW';
  if (Math.hypot(wx - h.NE.x,  wy - h.NE.y)  < T) return 'scale-NE';
  if (Math.hypot(wx - h.SE.x,  wy - h.SE.y)  < T) return 'scale-SE';
  if (Math.hypot(wx - h.SW.x,  wy - h.SW.y)  < T) return 'scale-SW';
  return null;
}

// Crta geometrijsku putanju za svaki tip oblika (centrirana na koordinatnom ishodištu)
function drawPath(type, w, h) {
  const hw = w / 2; // Polovina širine
  const hh = h / 2; // Polovina visine
  switch (type) {
    case 'rect':
    case 'square':
      ctx.roundRect(-hw, -hh, w, h, 6);
      break;
    case 'circle':
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(0, -hh); ctx.lineTo(hw, hh); ctx.lineTo(-hw, hh);
      ctx.closePath();
      break;
    case 'star': {
      const outer = hw;
      const inner = hw * 0.42;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outer : inner; // Parni = spoljašnji, neparni = unutrašnji
        const a = (i * Math.PI / 5) - Math.PI / 2;
        i === 0 ? ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
                : ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      break;
    }
    case 'heart':
      ctx.moveTo(0, hh * 0.6);
      ctx.bezierCurveTo(-hw * 1.1, 0,         -hw * 1.1, -hh * 0.8, 0, -hh * 0.2);
      ctx.bezierCurveTo( hw * 1.1, -hh * 0.8,  hw * 1.1,  0,        0,  hh * 0.6);
      break;
    case 'pentagon':
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI / 5) - Math.PI / 2; // Pomičemo da vrh bude gore
        i === 0 ? ctx.moveTo(Math.cos(a) * hw, Math.sin(a) * hw)
                : ctx.lineTo(Math.cos(a) * hw, Math.sin(a) * hw);
      }
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(0, -hh); ctx.lineTo(hw, 0); ctx.lineTo(0, hh); ctx.lineTo(-hw, 0);
      ctx.closePath();
      break;
    case 'hexagon':
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI / 3) - Math.PI / 6; // Pomičemo da ravna strana bude gore i dolje
        i === 0 ? ctx.moveTo(Math.cos(a) * hw, Math.sin(a) * hw)
                : ctx.lineTo(Math.cos(a) * hw, Math.sin(a) * hw);
      }
      ctx.closePath();
      break;
    default:
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
  }
}

//DETEKCIJA KLIKA NA OBLIK
// Vraća najgornji oblik ispod kursora (mx, my), ili null ako nema pogotka
function getShapeAt(mx, my) {
  // Prolazimo kroz oblike od gornjeg prema donjem (nazad ka naprijed)
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s  = shapes[i];
    const dx = mx - s.x; // Razlika u X od centra oblika
    const dy = my - s.y; // Razlika u Y od centra oblika
    // Rotiramo tačku miša u lokalni koordinatni prostor oblika
    // da bismo ispravno provjerili pogodak i za rotirane oblike
    const rad = -s.rotation * Math.PI / 180;
    const lx  = (dx * Math.cos(rad) - dy * Math.sin(rad)) / s.scale;
    const ly  = (dx * Math.sin(rad) + dy * Math.cos(rad)) / s.scale;
    // Provjeravamo da li je tačka unutar bounding boxa oblika (+10px tolerancija)
    if (Math.abs(lx) <= s.w / 2 + 10 && Math.abs(ly) <= s.h / 2 + 10) return s;
  }
  return null; // Nije kliknut nijedan oblik
}

// Interakcija mišem i dodirom
function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  const src  = e.touches ? e.touches[0] : e;
  return { x: src.clientX - rect.left, y: src.clientY - rect.top };
}

let interactMode = null; // 'move' | 'rotate' | 'scale-NW' | ...
let dragStartX   = 0;
let dragStartY   = 0;
let origScale    = 1;

canvas.addEventListener('mousedown',  onPointerDown);
canvas.addEventListener('touchstart', onPointerDown, { passive: false });
canvas.addEventListener('mousemove',  onPointerMove);
canvas.addEventListener('touchmove',  onPointerMove, { passive: false });
canvas.addEventListener('mouseup',    onPointerUp);
canvas.addEventListener('touchend',   onPointerUp);

function onPointerDown(e) {
  e.preventDefault();
  const { x, y } = getPos(e);

  // Provjeri handle prvo
  const handle = getHandleAt(x, y);
  if (handle && selected) {
    interactMode = handle;
    dragStartX   = x;
    dragStartY   = y;
    origScale    = selected.scale;
    canvas.style.cursor = handle === 'rotate' ? 'crosshair' : 'nwse-resize';
    return;
  }

  // Provjeri klik na oblik
  const hit = getShapeAt(x, y);
  if (hit) {
    selectShape(hit);
    interactMode = 'move';
    dragging     = true;
    dragOffX     = x - hit.x;
    dragOffY     = y - hit.y;
    canvas.style.cursor = 'grabbing';
  } else {
    deselect();
  }
  redraw();
}

function onPointerMove(e) {
  e.preventDefault();
  const { x, y } = getPos(e);

  if (interactMode === 'move' && dragging && selected) {
    const dx = (x - dragOffX) - selected.x;
    const dy = (y - dragOffY) - selected.y;
    groupMates(selected).forEach(s => { s.x += dx; s.y += dy; });
    redraw();
    return;
  }

  if (interactMode === 'rotate' && selected) {
    const angle = Math.atan2(y - selected.y, x - selected.x) * 180 / Math.PI + 90;
    selected.rotation = Math.round(((angle % 360) + 360) % 360);
    const rs = document.getElementById('rotate-slider');
    const rv = document.getElementById('rotate-val');
    if (rs) { rs.value = Math.round(selected.rotation); rv.textContent = Math.round(selected.rotation) + '°'; }
    redraw();
    return;
  }

  if (interactMode && interactMode.startsWith('scale-') && selected) {
    const dist     = Math.hypot(x - selected.x, y - selected.y);
    const baseDist = Math.hypot(dragStartX - selected.x, dragStartY - selected.y);
    if (baseDist > 0) {
      const newScale = Math.min(3.0, Math.max(0.15, origScale * dist / baseDist));
      selected.scale = newScale;
      const ss = document.getElementById('scale-slider');
      const sv = document.getElementById('scale-val');
      if (ss) { ss.value = Math.round(newScale * 100); sv.textContent = Math.round(newScale * 100) + '%'; }
    }
    redraw();
    return;
  }

  // Hover kursor
  if (!interactMode) {
    const handle = getHandleAt(x, y);
    if (handle === 'rotate')             canvas.style.cursor = 'crosshair';
    else if (handle && handle.startsWith('scale')) canvas.style.cursor = 'nwse-resize';
    else canvas.style.cursor = getShapeAt(x, y) ? 'grab' : 'default';
  }
}

function onPointerUp() {
  interactMode = null;
  dragging     = false;
  canvas.style.cursor = 'default';
}

// Pomicanje selektovanog oblika strelicama na tastaturi
document.addEventListener('keydown', e => {
  if (!selected) return; // Ignorišemo ako nema selekcije
  const step = 5; // Korak pomicanja u pikselima
  let dx = 0, dy = 0;
  if (e.key === 'ArrowLeft')  dx = -step;
  if (e.key === 'ArrowRight') dx =  step;
  if (e.key === 'ArrowUp')    dy = -step;
  if (e.key === 'ArrowDown')  dy =  step;
  if (dx || dy) groupMates(selected).forEach(s => { s.x += dx; s.y += dy; });
  // Delete / Backspace briše selektovani oblik
  if (e.key === 'Delete' || e.key === 'Backspace') { playSound('delete'); deleteSelected(); }
  redraw();
});

//KONTROLE DESNOG PANELA

// Gradimo kvadratiće boja (swatches) u paleti boja
const colorGrid = document.getElementById('color-grid');
SWATCHES.forEach(hex => {
  const sw = document.createElement('div');
  sw.className = 'swatch';
  sw.style.background = hex;
  if (hex === '#ffffff') sw.style.outline = '1.5px solid #ddd';
  // Klik na kvadratić: mjenjamo boju selektovanog oblika
  sw.addEventListener('click', () => {
    if (!selected) return;
    playSound('paint');
    selected.fill = hex;                                   // Postavljamo novu boju
    document.getElementById('custom-color').value = hex;  // Sinhronizujemo custom color picker
    refreshSwatches(hex);                                  // Označavamo aktivni kvadratić
    redraw();
  });
  colorGrid.appendChild(sw);
});

// Ažurira koji je kvadratić boje označen kao aktivan
function refreshSwatches(activeHex) {
  // Prvo prolazimo jednom da bismo označili svaki swatch sa hex vrijednošću
  colorGrid.querySelectorAll('.swatch').forEach((sw, i) => {
    sw.dataset.hex = SWATCHES[i]; // Čuvamo hex u data atributu za poređenje
    sw.classList.toggle('active', SWATCHES[i] === activeHex); // Aktiviramo odgovarajući
  });
}

// Custom color picker – promjena boje direktno iz input[type=color]
document.getElementById('custom-color').addEventListener('input', e => {
  if (!selected) return;
  playSound('paint');
  selected.fill = e.target.value; // Primjenjujemo odabranu boju
  refreshSwatches(e.target.value);
  redraw();
});

// Slider za rotaciju – mijenja ugao rotacije cijele grupe
const rotateSlider = document.getElementById('rotate-slider');
const rotateVal    = document.getElementById('rotate-val');
rotateSlider.addEventListener('input', () => {
  if (!selected) return;
  const delta = Number(rotateSlider.value) - selected.rotation; // Razlika u odnosu na staro
  groupMates(selected).forEach(s => s.rotation = (s.rotation + delta + 360) % 360);
  rotateVal.textContent = rotateSlider.value + '°';
  redraw();
});

// Slider za skalu – mijenja veličinu cijele grupe
const scaleSlider = document.getElementById('scale-slider');
const scaleVal    = document.getElementById('scale-val');
scaleSlider.addEventListener('input', () => {
  if (!selected) return;
  const newScale = scaleSlider.value / 100;
  const ratio    = newScale / selected.scale; // Koliko se promijenila skala
  const cx = groupMates(selected).reduce((s, sh) => s + sh.x, 0) / groupMates(selected).length;
  const cy = groupMates(selected).reduce((s, sh) => s + sh.y, 0) / groupMates(selected).length;
  groupMates(selected).forEach(s => {
    // Skaliramo poziciju svakog oblika u odnosu na centar grupe
    s.x = cx + (s.x - cx) * ratio;
    s.y = cy + (s.y - cy) * ratio;
    s.scale = s.scale * ratio;
  });
  scaleVal.textContent = scaleSlider.value + '%';
  redraw();
});

// Dugme za dupliranje – duplicira cijelu grupu
document.getElementById('btn-dup').addEventListener('click', () => {
  if (!selected) return;
  playSound('basic');
  const mates    = groupMates(selected);
  const newGroup = 'g_' + Date.now(); // Novi groupId za kopiju
  const clones   = mates.map(s => ({ ...s, x: s.x + 20, y: s.y + 20, groupId: newGroup }));
  shapes.push(...clones);
  // Selektujemo klon koji odgovara selektovanom originalu
  const idx = mates.indexOf(selected);
  selectShape(clones[idx]);
  redraw();
});

// Dugme za brisanje oblika iz desnog panela
document.getElementById('btn-delete').addEventListener('click', () => { playSound('delete'); deleteSelected(); });

// Briše trenutno selektovani oblik (ili cijelu grupu ako je dio predloška)
function deleteSelected() {
  if (!selected) return;
  const mates = groupMates(selected); // Svi oblici iste grupe
  shapes = shapes.filter(s => !mates.includes(s)); // Brišemo cijelu grupu
  deselect();
  redraw();
}

//DUGMAD U ZAGLAVLJU
// Delete All (u Properties panelu)
document.getElementById('btn-clear-props').addEventListener('click', () => {
  playSound('delete');
  shapes = [];
  deselect();
  redraw();
});

//Save dugme
document.getElementById('btn-save').addEventListener('click', () => {
  playSound('basic');
  const prev = selected;
  deselect();

  // Čistimo canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Bijela pozadina (umjesto transparentne i bg.png loga)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  // Crtamo samo oblike, bez pozadinske slike
  shapes.forEach(s => drawShape(s));

  const link = document.createElement('a');
  link.download = 'my-artwork.png';
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Vraćamo normalan prikaz
  selected = prev;
  updatePanel();
  redraw();
});

//AŽURIRANJE DESNOG PANELA SA OSOBINAMA
// Prikazuje ili sakriva sadržaj desnog panela u zavisnosti od selekcije
function updatePanel() {
  const empty   = document.getElementById('empty-state');   // Prazno stanje (nema selekcije)
  const content = document.getElementById('props-content'); // Sadržaj sa osobinama

  if (selected) {
    // Postoji selektovani oblik – prikazujemo osobine
    empty.style.display   = 'none';
    content.style.display = 'flex';
    // Sinhronizujemo slidere i color picker sa vrijednostima selektovanog oblika
    rotateSlider.value    = selected.rotation;
    rotateVal.textContent = selected.rotation + '°';
    scaleSlider.value     = Math.round(selected.scale * 100);
    scaleVal.textContent  = Math.round(selected.scale * 100) + '%';
    document.getElementById('custom-color').value = selected.fill;
    refreshSwatches(selected.fill);
  } else {
    // Nema selekcije – prikazujemo poruku
    empty.style.display   = 'flex';
    content.style.display = 'none';
  }
}

redraw(); // Početno iscrtavanje canvasa (samo pozadina)

// ── CHALLENGE SYSTEM ──────────────────────────────────────────────────────────

const CHALLENGES = {
  easy: [
    { desc: 'Add at least 3 shapes to the canvas!',        check: () => shapes.length >= 3,                                               pts: 10 },
    { desc: 'Add a circle to the canvas!',                  check: () => shapes.some(s => s.type === 'circle'),                            pts: 10 },
    { desc: 'Add a star to the canvas!',                    check: () => shapes.some(s => s.type === 'star'),                              pts: 10 },
    { desc: 'Add at least 2 different types of shapes!',    check: () => new Set(shapes.map(s => s.type)).size >= 2,                       pts: 10 },
    { desc: 'Add a heart to the canvas!',                   check: () => shapes.some(s => s.type === 'heart'),                             pts: 10 },
  ],
  medium: [
    { desc: 'Create a scene with at least 5 shapes!',       check: () => shapes.length >= 5,                                               pts: 25 },
    { desc: 'Rotate a shape more than 45°!',                check: () => shapes.some(s => s.rotation > 45 && s.rotation < 315),           pts: 25 },
    { desc: 'Add both a heart and a star!',                 check: () => shapes.some(s=>s.type==='heart') && shapes.some(s=>s.type==='star'), pts: 25 },
    { desc: 'Use at least 3 different fill colors!',        check: () => new Set(shapes.map(s => s.fill.toLowerCase())).size >= 3,         pts: 25 },
    { desc: 'Scale a shape above 150%!',                    check: () => shapes.some(s => s.scale > 1.5),                                  pts: 25 },
  ],
  hard: [
    { desc: '8 shapes using at least 4 different colors!',  check: () => shapes.length >= 8 && new Set(shapes.map(s=>s.fill)).size >= 4,   pts: 50 },
    { desc: 'Use at least 5 different shape types!',        check: () => new Set(shapes.map(s => s.type)).size >= 5,                       pts: 50 },
    { desc: 'Add at least 6 circles to the canvas!',        check: () => shapes.filter(s => s.type === 'circle').length >= 6,              pts: 50 },
    { desc: 'Symmetry: 3 shapes on each side of the canvas!', check: () => {
        const mid = canvas.width / 2;
        return shapes.filter(s=>s.x < mid-20).length >= 3 && shapes.filter(s=>s.x > mid+20).length >= 3;
      }, pts: 50 },
    { desc: '10 shapes, each with a unique color!',         check: () => shapes.length >= 10 && new Set(shapes.map(s=>s.fill)).size >= 10, pts: 50 },
  ],
};

const LEVEL_ORDER    = ['easy', 'medium', 'hard'];
const TOTAL_CHALLENGES = Object.values(CHALLENGES).reduce((sum, arr) => sum + arr.length, 0);
let challengeLevelIdx = 0;
let currentChallenge  = null;
let challengeScore    = 0;
let challengeLives    = 3;
let completedCount    = 0;
let usedIdx = { easy: [], medium: [], hard: [] };

function updateLivesUI() {
  for (let i = 1; i <= 3; i++) {
    document.getElementById('life-' + i).classList.toggle('lost', i > challengeLives);
  }
}

function loseLife() {
  if (challengeLives <= 0) return;
  challengeLives--;
  updateLivesUI();
  const livesEl = document.getElementById('challenge-lives');
  livesEl.style.transform = 'scale(1.2)';
  setTimeout(() => livesEl.style.transform = '', 300);
  if (challengeLives === 0) setTimeout(showGameOver, 600);
}

function showGameOver() {
  playSound('loss');
  document.getElementById('gameover-score').textContent = challengeScore;
  document.getElementById('gameover-overlay').style.display = 'flex';
}

function showCongrats() {
  // Applause traje 3 sekunde pa staje
  const appl = new Audio('assets/audio/applause.wav');
  appl.play().catch(() => {});
  setTimeout(() => { appl.pause(); appl.currentTime = 0; }, 3000);
  document.getElementById('congrats-score').textContent = challengeScore;
  document.getElementById('congrats-overlay').style.display = 'flex';
}

function fullResetChallenge() {
  challengeLevelIdx = 0;
  currentChallenge  = null;
  challengeScore    = 0;
  challengeLives    = 3;
  completedCount    = 0;
  usedIdx = { easy: [], medium: [], hard: [] };
  document.getElementById('challenge-score').textContent = '0';
  document.getElementById('challenge-badge').textContent = '⭐ EASY';
  document.getElementById('challenge-badge').className   = 'challenge-badge easy';
  document.getElementById('challenge-text').textContent  = 'Click 🎯 New Challenge to get a task!';
  document.getElementById('challenge-text').className    = 'challenge-text';
  document.getElementById('btn-challenge-check').disabled = true;
  document.getElementById('btn-new-challenge').disabled   = false;
  updateLivesUI();
}

let challengeModeOn = false;
document.getElementById('btn-challenge-mode').addEventListener('click', () => {
  playSound('basic');
  challengeModeOn = !challengeModeOn;
  const bar = document.getElementById('challenge-bar');
  const btn = document.getElementById('btn-challenge-mode');
  bar.style.display = challengeModeOn ? 'flex' : 'none';
  btn.classList.toggle('active', challengeModeOn);
  btn.textContent = challengeModeOn ? '🏆 Exit Challenge' : '🏆 Challenge Mode';
});

function pickNextChallenge() {
  const key  = LEVEL_ORDER[challengeLevelIdx];
  const pool = CHALLENGES[key];
  let avail  = pool.map((_,i)=>i).filter(i => !usedIdx[key].includes(i));
  if (!avail.length) {
    if (challengeLevelIdx < LEVEL_ORDER.length - 1) { challengeLevelIdx++; return pickNextChallenge(); }
    return null;
  }
  const idx = avail[Math.floor(Math.random() * avail.length)];
  usedIdx[key].push(idx);
  return { ...pool[idx], level: key };
}

function setChallengeUI() {
  const badge = document.getElementById('challenge-badge');
  const text  = document.getElementById('challenge-text');
  badge.textContent = currentChallenge.level.toUpperCase();
  badge.className   = 'challenge-badge ' + currentChallenge.level;
  text.textContent  = currentChallenge.desc;
  text.className    = 'challenge-text';
  document.getElementById('btn-challenge-check').disabled = false;
}

document.getElementById('btn-new-challenge').addEventListener('click', () => {
  if (challengeLives <= 0) return;
  if (currentChallenge) return; // Ne može dok je zadatak aktivan
  playSound('basic');
  const next = pickNextChallenge();
  if (!next) { showCongrats(); return; }
  currentChallenge = next;
  setChallengeUI();
  document.getElementById('btn-new-challenge').disabled = true; // Disable dok je zadatak aktivan
});

document.getElementById('btn-challenge-check').addEventListener('click', () => {
  if (!currentChallenge || challengeLives <= 0) return;
  const text = document.getElementById('challenge-text');
  if (currentChallenge.check()) {
    playSound('correct');
    challengeScore += currentChallenge.pts;
    completedCount++;
    const scoreEl = document.getElementById('challenge-score');
    scoreEl.textContent = challengeScore;
    scoreEl.style.transform = 'scale(1.4)';
    setTimeout(() => scoreEl.style.transform = '', 300);
    text.textContent = `🎉 Well done! +${currentChallenge.pts} points!`;
    text.className = 'challenge-text challenge-result-text ok';
    document.getElementById('btn-challenge-check').disabled = true;
    const key = currentChallenge.level;
    if (usedIdx[key].length >= CHALLENGES[key].length && challengeLevelIdx < LEVEL_ORDER.length - 1) {
      challengeLevelIdx++;
      setTimeout(() => { text.textContent += ' 🆙 Level up!'; }, 700);
    }
    currentChallenge = null;
    document.getElementById('btn-new-challenge').disabled = false; // Može uzeti novi
    if (completedCount >= TOTAL_CHALLENGES) setTimeout(showCongrats, 1200);
  } else {
    playSound('incorrect');
    loseLife();
    text.textContent = '❌ Not done yet, keep going!';
    text.className = 'challenge-text challenge-result-text fail';
    setTimeout(() => { if (currentChallenge && challengeLives > 0) setChallengeUI(); }, 1800);
  }
});

document.getElementById('btn-challenge-reset').addEventListener('click', () => {
  playSound('basic');
  fullResetChallenge();
});

document.getElementById('btn-congrats-close').addEventListener('click', () => {
  document.getElementById('congrats-overlay').style.display = 'none';
  fullResetChallenge();
});

document.getElementById('btn-gameover-close').addEventListener('click', () => {
  document.getElementById('gameover-overlay').style.display = 'none';
  fullResetChallenge();
});

//POZADINSKA MUZIKA
const music    = document.getElementById('bg-music'); // Audio element iz HTML-a
const musicBtn = document.getElementById('btn-music'); // Dugme za uključenje/isključenje
music.volume   = 0.35; // Glasnoća muzike – 45%
let musicOn = false;   // Pratimo da li muzika svira
let started = false;   // Pratimo da li je muzika uopste pokrenuta

// Pokušava pokrenuti muziku 
function startMusic() {
  if (started) return; // Ne pokušavamo ponovo ako je već pokrenuta
  started = true;
  music.play().then(() => {
    musicOn = true;
    musicBtn.textContent = '🎵 Music';
    musicBtn.classList.remove('btn-music-pulse'); // Zaustavljamo animaciju pulsa
  }).catch(() => {
    started = false; // Ako browser blokira, dozvoljavamo ponovni pokušaj
  });
}

// Pokrećemo muziku na BILO KOJOJ korisničkoj interakciji sa stranicom
['pointerdown', 'keydown'].forEach(evt => {
  document.addEventListener(evt, startMusic);
});

// Klik na dugme muzike
musicBtn.addEventListener('click', (e) => {
  e.stopPropagation(); // Sprečavamo da event dođe do document listenera
  playSound('basic');
  if (!started) {
    startMusic(); // Ako muzika nikad nije pokrenuta, pokrenemo je
    return;
  }
  if (musicOn) {
    // Muzika svira – pauziramo
    music.pause();
    musicOn = false;
    musicBtn.textContent = '🔇 Music';
  } else {
    // Muzika pauzirana – nastavljamo
    music.play();
    musicOn = true;
    musicBtn.textContent = '🎵 Music';
  }
});