//ZVUČNI EFEEKTI
const SFX_PATHS = {
  basic:     'assets/audio/basic-click.wav',
  paint:     'assets/audio/paint-click.wav',
  delete:    'assets/audio/delete-click.wav',
  correct:   'assets/audio/correctanswer.wav',
  incorrect: 'assets/audio/incorrectanswer.ogg',
  applause:  'assets/audio/applause.wav',
  loss:      'assets/audio/loss.mp3',
};

// Kreiramo audio elemente unaprijed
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

//====================================================================================
// ZVUK - CITANJE TEKSTA NAGLAS (Web Speech API - ugradjeno u browser, radi bez interneta)
//====================================================================================
let ttsVoice = null;
function pickKidVoice() {
  if (!window.speechSynthesis) return;
  const voices = window.speechSynthesis.getVoices();
  // Trazimo prijateljski MUSKI engleski glas - da bude DOSLJEDNO isti pol svuda u aplikaciji
  // (ranije je zavisilo od browsera/OS-a pa je negdje ispalo zensko, negdje musko)
  const isFemale = v => /female/i.test(v.name);
  const isMale   = v => !isFemale(v) && /male|david|mark|guy|daniel|alex\b|fred\b|george|james|ryan|thomas/i.test(v.name);
  ttsVoice = voices.find(v => /en/i.test(v.lang) && isMale(v))
          || voices.find(v => /en/i.test(v.lang) && !isFemale(v))
          || voices.find(v => /en/i.test(v.lang))
          || voices[0] || null;
}
if (window.speechSynthesis) {
  pickKidVoice();
  window.speechSynthesis.onvoiceschanged = pickKidVoice; // Glasovi se ucitavaju asinhrono
}

let currentSpeakBtn = null; // Dugme koje trenutno "pulsira" dok traje citanje (za vizuelni fidbek)
let musicPausedForSpeech = false; // Pratimo da li smo MI pauzirali muziku (da je ne pokrenemo ako je dijete samo iskljucilo)

// Cita dati tekst naglas. btn (opciono) dobija '.speaking' klasu dok traje citanje.
function speakText(text, btn) {
  if (!window.speechSynthesis || !text) return;
  window.speechSynthesis.cancel(); // Prekidamo prethodno citanje da se glasovi ne preklapaju
  if (currentSpeakBtn) currentSpeakBtn.classList.remove('speaking');

  // Uklanjamo emoji i visak razmaka - TTS ih ili glasno "opisuje" ili cudno izgovara
  const clean = text.replace(/[\u{1F1E6}-\u{1FFFF}\u{2190}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F]/gu, ' ')
                     .replace(/\s+/g, ' ')
                     .trim();
  if (!clean) return;

  // Privremeno UTISAMO pozadinsku muziku dok traje govor - da se ne preklapaju
  if (musicOn && !music.paused) {
    music.pause();
    musicPausedForSpeech = true;
  }
  const resumeMusicAfterSpeech = () => {
    if (musicPausedForSpeech) {
      musicPausedForSpeech = false;
      if (musicOn) music.play().catch(() => {}); // Vracamo je SAMO ako je dijete u medjuvremenu nije samo iskljucilo
    }
  };

  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang  = 'en-US';
  utter.rate  = 0.92;  // Malo sporije od podrazumijevanog - lakse za djecu da isprate
  utter.pitch = 1.15;  // Malo visi ton - toplije/vedrije zvuci, prijatnije za djecu
  if (ttsVoice) utter.voice = ttsVoice;

  const clearBtn = () => { if (btn) btn.classList.remove('speaking'); if (currentSpeakBtn === btn) currentSpeakBtn = null; };
  utter.onend   = () => { clearBtn(); resumeMusicAfterSpeech(); };
  utter.onerror = () => { clearBtn(); resumeMusicAfterSpeech(); };
  if (btn) { currentSpeakBtn = btn; btn.classList.add('speaking'); }

  window.speechSynthesis.speak(utter);
}

// Koristi se na KLIK dugmadi (za razliku od automatskog/hover citanja): ako je BAS ovo
// dugme trenutno ono koje prica, klik ga PREKIDA (bez ponovnog pokretanja). Ako nije -
// ili se ponovo klikne kasnije - normalno pokrece citanje od pocetka.
function speakToggle(text, btn) {
  if (btn && currentSpeakBtn === btn && window.speechSynthesis && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel(); // cancel() sam okida onend/onerror koji ce ocistiti stanje i muziku
    return;
  }
  speakText(text, btn);
}

// Delegirani klik za SVA "🔊 procitaj naglas" dugmad koja imaju data-speak-text, ili
// se oslanjaju na tekst iz najblizeg .ex-info-box / .prop-group konteksta
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.ex-speak-btn');
  if (!btn) return;
  e.stopPropagation();
  playSound('basic');
  const explicit = btn.dataset.speakText;
  if (explicit) { speakToggle(explicit, btn); return; }
  const textEl = btn.closest('.ex-info-box')?.querySelector('.ex-info-text');
  if (textEl) speakToggle(textEl.textContent, btn);
});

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
  { type: 'arrow',     label: 'ARROW'     }, // Strelica
  { type: 'cloud',     label: 'CLOUD'     }, // Oblak
  { type: 'lightning', label: 'LIGHTNING' }, // Munja
];

//Random boje za oblike
const SHAPE_COLORS = ['#4d96ff','#ff6b6b','#ffd93d','#6bcb77'];

//Kvadratici gotovih boja
const SWATCHES = [
  '#ff6b6b','#ff8e53','#ffd93d','#6bcb77','#4d96ff',
  '#c77dff','#f72585','#1e3a8a','#1b5e20','#000000',
  '#555555','#aaaaaa','#ffffff','#ffe0b2','#fb5607',
];

//STANJE APLIKACIJE
let shapes   = [];   // Niz svih oblika koji trenutno postoje na canvasu
let selected = null; // Referenca na trenutno selektovani oblik

//ALAT - trenutno aktivan alat: 'select' (podrazumevano), 'pen' ili 'eraser'
let activeTool   = 'select';
let penColor     = '#ff6b6b'; // Trenutna boja olovke
let penSize      = 6;         // Trenutna debljina olovke u pikselima
let currentStroke = null;     // Stroke koji se trenutno crta (niz tacaka)
let rawStrokePoints = null;   // Sirove apsolutne tacke trenutnog poteza (dok se ne zavrsi i konvertuje u lokalni format)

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

//DUGMAD ZA ALATE - PEN / ERASER / RULER PEN
const btnPen    = document.getElementById('btn-pen');
const btnEraser = document.getElementById('btn-eraser');
const btnRuler  = document.getElementById('btn-ruler');

// Postavlja aktivan alat i azurira izgled dugmadi + panel sa osobinama
function setTool(tool) {
  // Klik na vec aktivan alat ga iskljucuje (vracamo se na select mod)
  activeTool = (activeTool === tool) ? 'select' : tool;
  btnPen.classList.toggle('active',    activeTool === 'pen');
  btnEraser.classList.toggle('active', activeTool === 'eraser');
  btnRuler.classList.toggle('active',  activeTool === 'ruler');
  // Kad pređemo na pen/eraser/ruler, deselektujemo trenutni oblik
  if (activeTool !== 'select') deselect();
  if (activeTool !== 'eraser') eraserPos = null; // Sklanjamo kruznicu ako vise nije eraser aktivan
  updateCanvasCursor();
  updatePanel();
  redraw();
}

btnPen.addEventListener('click',    () => { playSound('basic'); setTool('pen'); });
btnEraser.addEventListener('click', () => { playSound('basic'); setTool('eraser'); });
btnRuler.addEventListener('click',  () => { playSound('basic'); setTool('ruler'); });

// Azurira kursor na canvasu u zavisnosti od aktivnog alata
function updateCanvasCursor() {
  if (activeTool === 'pen' || activeTool === 'ruler') canvas.style.cursor = 'crosshair';
  else if (activeTool === 'eraser')  canvas.style.cursor = 'none'; // Sakrivamo sistemski kursor - crtamo svoju kruznicu
  else                                canvas.style.cursor = 'default';
}

// Kad mis napusti canvas, sakrivamo kruznicu gumice i zavrsavamo eventualno brisanje
canvas.addEventListener('mouseleave', () => {
  eraserPos = null;
  if (interactMode === 'erasing') interactMode = null;
  lastEraseX = null; lastEraseY = null;
  redraw();
});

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
  btn.addEventListener('click', () => {
    playSound('basic');
    if (activeTool !== 'select') { activeTool = 'select'; btnPen.classList.remove('active'); btnEraser.classList.remove('active'); btnRuler.classList.remove('active'); updateCanvasCursor(); }
    addShape(s.type);
  });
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
    case 'arrow':    return open + `<polygon points="20,2 31,17 25,17 25,38 15,38 15,17 9,17" fill="${c}"/></svg>`;
    case 'cloud':    return open + `<circle cx="13" cy="25" r="8" fill="${c}"/><circle cx="21" cy="15" r="10" fill="${c}"/><circle cx="29" cy="24" r="7" fill="${c}"/><rect x="8" y="21" width="25" height="11" rx="5.5" fill="${c}"/></svg>`;
    case 'lightning':return open + `<polygon points="21,2 9,22 18,22 15,38 33,15 22,15" fill="${c}"/></svg>`;
    default:         return open + `<circle cx="20" cy="20" r="16" fill="${c}"/></svg>`; //rezervni slucaj
  }
}

//DODAVANJE NOVOG OBLIKA NA CANVAS
function addShape(type) {
  // Kreiramo novi objekat oblika sa podrazumijevanim vrijednostima
  const fillColor = SHAPE_COLORS[shapes.length % SHAPE_COLORS.length]; // Boja
  const shape = {
    type,
    // Postavljamo oblik na sredinu canvasa sa malim slučajnim pomakom
    x:        canvas.width  / 2 + (Math.random() - 0.5) * 100,
    y:        canvas.height / 2 + (Math.random() - 0.5) * 80,
    w:        70, // Širina oblika
    h:        70, // Visina oblika
    fill:     fillColor,
    rotation: 0,  // Rotacija u stepenima
    scale:    1,  // Skala (1 = 100%)
    flipX:    0,  // 3D rotacija oko X-ose u stepenima (0-360, simulira okretanje "gore-dole")
    flipY:    0,  // 3D rotacija oko Y-ose u stepenima (0-360, simulira okretanje "lijevo-desno")
    borderColor:     fillColor, // Ivica - pocetno ista boja kao fill (vizuelno "nevidljiva")
    borderThickness: 3,         // Ivica - pocetna debljina (postoji, samo se ne vidi dok je ista boja)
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
  updateAnimRunningHighlight(); // Potamni red u listi animacija koji pripada ovom obliku (ako postoji)
  syncAnimButtonStates(); // Osvjezi koje dugme ponasanja izgleda "aktivno" za ovaj oblik
}

// Poništava selekciju i sakriva sadržaj desnog panela
function deselect() {
  selected = null;
  updatePanel();
  updateAnimRunningHighlight();
  syncAnimButtonStates();
}

//CRTANJE SVEGA NA CANVASU
// Briše canvas i ponovo crta pozadinu i sve oblike
function redraw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height); // Briše cijeli canvas
  drawBackground(); // Crta pozadinsku sliku
  shapes.forEach(s => drawShape(s)); // Crta svaki oblik redom
  drawEraserCursor(); // Crta kruznicu gumice ako je eraser aktivan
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
  ctx.globalAlpha = shape.opacity ?? 1; // Podrzava Twinkle animaciju (treperi providnost)
  ctx.translate(shape.x, shape.y);
  ctx.rotate(shape.rotation * Math.PI / 180);
  ctx.scale(shape.scale, shape.scale);

  // 3D-stil "okretanje" oko X i Y ose - simulirano stiskanjem po odgovarajucoj osi (cos ugla)
  // Y-axis rotacija (okretanje lijevo-desno) stiska HORIZONTALNU sirinu
  // X-axis rotacija (okretanje gore-dole) stiska VERTIKALNU visinu
  // Radi za OBA tipa - i za oblike i za slobodne crteze olovkom (stroke)
  const flipScaleX = Math.cos((shape.flipY || 0) * Math.PI / 180);
  const flipScaleY = Math.cos((shape.flipX || 0) * Math.PI / 180);
  ctx.scale(flipScaleX, flipScaleY);

  if (shape.type === 'stroke') {
    // Stroke (slobodno crtanje olovkom) - linija u lokalnim (centriranim) koordinatama, bez ivice
    drawStrokePath(shape);
  } else {
    ctx.beginPath();
    drawPath(shape.type, shape.w, shape.h);
    ctx.fillStyle = shape.fill;
    ctx.fill();
    // Ivica (border) - crtamo je PREKO popune, debljina raste sa skalom oblika kao i ostatak
    if (shape.borderThickness > 0) {
      ctx.lineWidth   = shape.borderThickness;
      ctx.strokeStyle = shape.borderColor;
      ctx.lineJoin    = 'round';
      ctx.stroke();
    }
  }
  ctx.restore();

  // Handles se crtaju u screen koordinatama, izvan ctx.save/restore - identicno za sve tipove
  if (shape === selected) drawHandles(shape);
}

// Crta liniju stroke-a u njegovom lokalnom koordinatnom sistemu (tacke su vec relativne na centar)
function drawStrokePath(shape) {
  if (!shape.points || shape.points.length < 1) return;
  ctx.strokeStyle = shape.fill;
  ctx.lineWidth   = shape.size;
  ctx.lineCap     = 'round';
  ctx.lineJoin    = 'round';
  ctx.beginPath();
  if (shape.points.length === 1) {
    // Jedna tacka (klik bez pomjeranja) - crtamo mali krug da se nesto vidi
    ctx.arc(shape.points[0].x, shape.points[0].y, shape.size / 2, 0, Math.PI * 2);
    ctx.fillStyle = shape.fill;
    ctx.fill();
  } else {
    ctx.moveTo(shape.points[0].x, shape.points[0].y);
    for (let i = 1; i < shape.points.length; i++) ctx.lineTo(shape.points[i].x, shape.points[i].y);
    ctx.stroke();
  }
}

// Racuna bounding box (centar x,y i dimenzije w,h) za niz APSOLUTNIH tacaka stroke-a,
// i vraca tacke konvertovane u LOKALNI koordinatni sistem (relativne na centar)
function computeStrokeBounds(absPoints, padSize) {
  const xs = absPoints.map(p => p.x), ys = absPoints.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const w  = Math.max(maxX - minX, padSize); // Minimalna sirina = debljina linije (da handle box ima smisla i za tacku)
  const h  = Math.max(maxY - minY, padSize);
  const localPoints = absPoints.map(p => ({ x: p.x - cx, y: p.y - cy }));
  return { x: cx, y: cy, w, h, points: localPoints };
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
  const handles = {
    NW:  rot2d(-hw, -hh),
    NE:  rot2d( hw, -hh),
    SE:  rot2d( hw,  hh),
    SW:  rot2d(-hw,  hh),
    rot: rot2d(0, -(hh + 28)),
    top: rot2d(0, -hh),
  };
  // Side-handle (sredina ivice) - SAMO za pravougaonik/kvadrat, omogucava skaliranje JEDNE strane
  if (shape.type === 'rect' || shape.type === 'square') {
    handles.E = rot2d( hw, 0); // Desna ivica - mijenja sirinu
    handles.W = rot2d(-hw, 0); // Lijeva ivica - mijenja sirinu
    handles.N = rot2d(0, -hh); // Gornja ivica - mijenja visinu
    handles.S = rot2d(0,  hh); // Donja ivica - mijenja visinu
  }
  return handles;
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

  // Side-handle kvadratici (samo za rect/square) - skaliraju SAMO jednu stranu
  if (h.E) {
    [h.E, h.W, h.N, h.S].forEach(p => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rot);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#ff8c42';
      ctx.lineWidth = 2;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
    });
  }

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
  // Side-handle (samo postoje za rect/square) - skaliraju SAMO jednu stranu (sirinu ili visinu)
  if (h.E && Math.hypot(wx - h.E.x, wy - h.E.y) < T) return 'side-E';
  if (h.W && Math.hypot(wx - h.W.x, wy - h.W.y) < T) return 'side-W';
  if (h.N && Math.hypot(wx - h.N.x, wy - h.N.y) < T) return 'side-N';
  if (h.S && Math.hypot(wx - h.S.x, wy - h.S.y) < T) return 'side-S';
  return null;
}

// Crta geometrijsku putanju za svaki tip oblika (centrirana na koordinatnom ishodištu)
function drawPath(type, w, h) {
  const hw = w / 2; // Polovina širine
  const hh = h / 2; // Polovina visine
  switch (type) {
    case 'rect':
    case 'square':
      ctx.rect(-hw, -hh, w, h);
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
      ctx.closePath(); // Bez ovoga se ivica na donjem vrhu crta sa "butt" krajem umjesto glatkim
                        // spojem - izgleda kao mala rečka/zarez kad se oblik uveca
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
    case 'arrow':
      // Strelica koja pocetno pokazuje gore - jasna orijentacija
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw * 0.6, -hh * 0.15);
      ctx.lineTo(hw * 0.28, -hh * 0.15);
      ctx.lineTo(hw * 0.28, hh);
      ctx.lineTo(-hw * 0.28, hh);
      ctx.lineTo(-hw * 0.28, -hh * 0.15);
      ctx.lineTo(-hw * 0.6, -hh * 0.15);
      ctx.closePath();
      break;
    case 'cloud': {
      // Oblak - zaobljena verzija "bumpy" poligona (isti obris kao Cloud u Connect the
      // Dots igri), zaglađena kroz quadraticCurveTo. Svaka prava tacka poligona je
      // kontrolna tacka krive, pa kriva UVIJEK ispupčuje NA VAN (ka toj tacki) - ne
      // moze slucajno napraviti konkavan "krunast" izgled kao prethodna rucno
      // podesena bezier verzija.
      const pts = [
        [-0.60,  0.10], [-0.70, -0.20], [-0.44, -0.40], [-0.30, -0.30],
        [-0.20, -0.56], [ 0.20, -0.56], [ 0.36, -0.30], [ 0.60, -0.40],
        [ 0.76, -0.16], [ 0.64,  0.10],
      ].map(([px, py]) => ({ x: px * hw, y: py * hh }));
      const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const start = mid(pts[pts.length - 1], pts[0]);
      ctx.moveTo(start.x, start.y);
      for (let i = 0; i < pts.length; i++) {
        const next = pts[(i + 1) % pts.length];
        const m = mid(pts[i], next);
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
      }
      ctx.closePath();
      break;
    }
    case 'lightning':
      // Munja - klasicni cik-cak "bolt" oblik
      ctx.moveTo(hw * 0.15, -hh);
      ctx.lineTo(-hw * 0.5,  hh * 0.15);
      ctx.lineTo(-hw * 0.05, hh * 0.15);
      ctx.lineTo(-hw * 0.25, hh);
      ctx.lineTo(hw * 0.55, -hh * 0.15);
      ctx.lineTo(hw * 0.05, -hh * 0.15);
      ctx.closePath();
      break;
    default:
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
  }
}

//DETEKCIJA KLIKA NA OBLIK
// Provjerava da li je tacka (mx,my) blizu nekog segmenta stroke-a (za eraser/select)
function hitStroke(stroke, mx, my) {
  if (!stroke.points || !stroke.points.length) return false;
  const tol = stroke.size / 2 + 6;
  if (stroke.points.length === 1) {
    return Math.hypot(mx - stroke.points[0].x, my - stroke.points[0].y) <= tol;
  }
  for (let i = 0; i < stroke.points.length - 1; i++) {
    const a = stroke.points[i], b = stroke.points[i + 1];
    if (distToSegment(mx, my, a.x, a.y, b.x, b.y) <= tol) return true;
  }
  return false;
}

// Najkraca distanca od tacke (px,py) do linijskog segmenta (x1,y1)-(x2,y2)
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

// Vraća najgornji oblik ispod kursora (mx, my), ili null ako nema pogotka
function getShapeAt(mx, my) {
  // Prolazimo kroz oblike od gornjeg prema donjem (nazad ka naprijed)
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s  = shapes[i];
    const dx = mx - s.x; // Razlika u X od centra oblika
    const dy = my - s.y; // Razlika u Y od centra oblika
    // Rotiramo tačku miša u lokalni koordinatni prostor oblika
    // da bismo ispravno provjerili pogodak i za rotirane/skalirane oblike
    const rad = -s.rotation * Math.PI / 180;
    const lx  = (dx * Math.cos(rad) - dy * Math.sin(rad)) / s.scale;
    const ly  = (dx * Math.sin(rad) + dy * Math.cos(rad)) / s.scale;

    if (s.type === 'stroke') {
      // Stroke tacke su vec u lokalnom koordinatnom sistemu (relativne na centar, pre rotacije/skale)
      if (hitStroke(s, lx, ly)) return s;
      continue;
    }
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
let origW        = 0; // Pocetna sirina oblika pri side-handle skaliranju (samo jedna strana)
let origH        = 0; // Pocetna visina oblika pri side-handle skaliranju
let origX        = 0; // Pocetna pozicija centra (X) - side-handle pomijera centar dok skalira jednu stranu
let origY         = 0; // Pocetna pozicija centra (Y)

canvas.addEventListener('mousedown',  onPointerDown);
canvas.addEventListener('touchstart', onPointerDown, { passive: false });
canvas.addEventListener('mousemove',  onPointerMove);
canvas.addEventListener('touchmove',  onPointerMove, { passive: false });
canvas.addEventListener('mouseup',    onPointerUp);
canvas.addEventListener('touchend',   onPointerUp);

function onPointerDown(e) {
  e.preventDefault();
  const { x, y } = getPos(e);

  // PEN / RULER PEN MOD - pocinjemo novi potez (cuvamo sirove apsolutne tacke dok se crta)
  if (activeTool === 'pen' || activeTool === 'ruler') {
    rawStrokePoints = [{ x, y }];
    currentStroke = { type: 'stroke', fill: penColor, size: penSize, x, y, w: penSize, h: penSize, rotation: 0, scale: 1, points: [{ x: 0, y: 0 }] };
    shapes.push(currentStroke);
    redraw();
    return;
  }

  // ERASER MOD - brisemo ono sto je odmah ispod kruznice, i nastavljamo dok se drzi pritisnuto
  if (activeTool === 'eraser') {
    eraserPos = { x, y };
    eraseAt(x, y);
    lastEraseX = x; lastEraseY = y;
    interactMode = 'erasing';
    return;
  }

  // Provjeri handle prvo
  const handle = getHandleAt(x, y);
  if (handle && selected && !isShapeAnimatingSpecial(selected)) {
    interactMode = handle;
    dragStartX   = x;
    dragStartY   = y;
    origScale    = selected.scale;
    origW        = selected.w;
    origH        = selected.h;
    origX        = selected.x;
    origY        = selected.y;
    canvas.style.cursor = handle.startsWith('side-') ? 'ew-resize' : (handle === 'rotate' ? 'crosshair' : 'nwse-resize');
    return;
  }

  // Provjeri klik na oblik
  const hit = getShapeAt(x, y);
  if (hit) {
    selectShape(hit);
    if (isShapeAnimatingSpecial(hit)) {
      // Oblik kontrolisan Special animacijom (Gravity/Size Sort/itd) se moze selektovati,
      // ali se ne moze rucno prevlaciti dok ta animacija radi - ona sama upravlja pozicijom
      interactMode = null;
    } else {
      // OBICNE animacije (Move/Rotate/Scale/X-Spin/Y-Spin/Twinkle) NE blokiraju rucno
      // pomjeranje - dijete moze slobodno prevuci oblik dok animacija i dalje radi,
      // animacija ce jednostavno nastaviti od nove pozicije
      interactMode = 'move';
      dragging     = true;
      dragOffX     = x - hit.x;
      dragOffY     = y - hit.y;
      canvas.style.cursor = 'grabbing';
    }
  } else {
    deselect();
  }
  redraw();
}

// Trenutna pozicija kursora gumice (za crtanje kruznice na canvasu)
let eraserPos = null;

// "Siječe" sve strokes ispod kruga gumice na poziciji (x,y), polumjera eraserSize/2.
// Tacke koje upadnu u krug se brisu; ako to podijeli liniju na dva dijela, nastaju dva nova stroke-a.
function eraseAt(x, y) {
  const r = penSize; // Polumjer gumice = trenutna debljina olovke (podesiva istim sliderom)
  const next = [];
  let erasedSomething = false;

  shapes.forEach(s => {
    if (s.type !== 'stroke') { next.push(s); return; } // Oblike gumica ne dira

    // BRZA PROVJERA (broad-phase): ako je gumica predaleko od bounding-kruga ovog
    // stroke-a, odmah ga preskacemo bez skupe per-tacka provjere. Ovo drasticno
    // smanjuje opterecenje kad na canvasu ima vise poteza.
    const boundingRadius = Math.hypot(s.w, s.h) / 2 * s.scale; // Polu-dijagonala bounding boxa (sigurna nadprocjena)
    const distToCenter   = Math.hypot(x - s.x, y - s.y);
    if (distToCenter > boundingRadius + r) { next.push(s); return; }

    // Transformisemo poziciju gumice u LOKALNI koordinatni sistem ovog stroke-a
    // (jer svaki stroke moze imati svoju rotaciju/skalu/poziciju)
    const dx  = x - s.x, dy = y - s.y;
    const rad = -s.rotation * Math.PI / 180;
    const lx  = (dx * Math.cos(rad) - dy * Math.sin(rad)) / s.scale;
    const ly  = (dx * Math.sin(rad) + dy * Math.cos(rad)) / s.scale;
    const localR = r / s.scale; // Polumjer gumice takodje skaliramo u lokalni prostor

    // Razdvajamo tacke stroke-a (vec lokalne) u segmente koji su VAN kruga gumice
    let segment = [];
    const absSegments = [];
    const flushSegment = () => {
      if (segment.length > 0) { absSegments.push(segment); segment = []; }
    };

    for (let i = 0; i < s.points.length; i++) {
      const p = s.points[i];
      const inside = Math.hypot(p.x - lx, p.y - ly) <= localR;
      if (inside) {
        erasedSomething = true;
        flushSegment(); // Tacka je obrisana - prekidamo trenutni segment ovdje
      } else {
        segment.push(p);
      }
    }
    flushSegment(); // Dodajemo posljednji preostali segment, ako postoji

    if (absSegments.length === 0) {
      // Cijeli stroke je obrisan
      removeAnimationsForShapes([s]);
      if (s === selected) deselect();
      return;
    }
    if (absSegments.length === 1 && absSegments[0].length === s.points.length) {
      // Nista nije obrisano iz ovog stroke-a - ostaje nepromjenjen
      next.push(s);
      return;
    }

    // Stroke je presjecen - svaki preostali segment postaje NOVI stroke sa sopstvenim
    // bounding boxom. Lokalne tacke segmenta prvo vracamo u apsolutne (screen) koordinate
    // primjenom trenutne transformacije ovog stroke-a, pa onda computeStrokeBounds racuna novi centar.
    const cosR = Math.cos(s.rotation * Math.PI / 180), sinR = Math.sin(s.rotation * Math.PI / 180);
    absSegments.forEach(seg => {
      const absPoints = seg.map(p => {
        const sx = p.x * s.scale, sy = p.y * s.scale; // Skaliranje
        return {
          x: s.x + sx * cosR - sy * sinR, // Rotacija + translacija na centar stroke-a
          y: s.y + sx * sinR + sy * cosR,
        };
      });
      const bounds = computeStrokeBounds(absPoints, s.size);
      next.push({ type: 'stroke', fill: s.fill, size: s.size, x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h, rotation: 0, scale: 1, points: bounds.points });
    });

    if (s === selected) deselect(); // Originalni stroke je promijenjen/podijeljen - deselektujemo
    removeAnimationsForShapes([s]); // Original vise ne postoji kao objekat - njegova animacija (ako je bilo) se gasi
  });

  if (erasedSomething) {
    shapes = next;
    eraseUsedThisChallenge = true; // Pratimo za Challenge Mode zadatak "draw then erase"
    redraw();
  }
}

// Crta kruznicu gumice na trenutnoj poziciji kursora (vizuelni feedback velicine/pozicije)
function drawEraserCursor() {
  if (activeTool !== 'eraser' || !eraserPos) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(eraserPos.x, eraserPos.y, penSize, 0, Math.PI * 2);
  ctx.strokeStyle = '#4d96ff';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.fillStyle = 'rgba(77,150,255,0.08)';
  ctx.fill();
  ctx.setLineDash([]);
  ctx.restore();
}

// Pamtimo zadnju tacku na kojoj je stvarno izvrsено brisanje, da throttle-ujemo pozive
// dok korisnik brzo pomjera mis (sprjecava nepotrebno cesto obradjivanje istog poteza)
let lastEraseX = null, lastEraseY = null;

function onPointerMove(e) {
  e.preventDefault();
  const { x, y } = getPos(e);

  // ERASER MOD - kruznica uvijek prati kursor; brise samo dok je dugme/prst pritisnuto
  if (activeTool === 'eraser') {
    eraserPos = { x, y };
    if (interactMode === 'erasing') {
      // Throttle: obradjujemo brisanje samo ako se mis pomjerio bar 1/4 velicine gumice
      // od zadnje obradjene tacke - sprjecava suvisno cesto presjecanje strokes-a
      const minStep = Math.max(penSize / 4, 2);
      if (lastEraseX === null || Math.hypot(x - lastEraseX, y - lastEraseY) >= minStep) {
        eraseAt(x, y);
        lastEraseX = x; lastEraseY = y;
      } else {
        redraw(); // I dalje pomjeramo kruznicu vizuelno, samo ne radimo skupu provjeru
      }
    } else {
      redraw();
    }
    return;
  }

  // PEN MOD - dodajemo tacke u trenutni potez, relativno na pocetni centar (currentStroke.x/y)
  if (activeTool === 'pen' && currentStroke) {
    rawStrokePoints.push({ x, y });
    currentStroke.points.push({ x: x - currentStroke.x, y: y - currentStroke.y });
    redraw();
    return;
  }

  // RULER PEN MOD - UVIJEK savrsena prava linija: umjesto dodavanja tacaka, samo
  // AZURIRAMO krajnju tacku na trenutnu poziciju misa/prsta (pocetna tacka ostaje fiksna)
  if (activeTool === 'ruler' && currentStroke) {
    rawStrokePoints[1] = { x, y };
    rawStrokePoints.length = 2;
    currentStroke.points[1] = { x: x - currentStroke.x, y: y - currentStroke.y };
    currentStroke.points.length = 2;
    redraw();
    return;
  }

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
      const newScale = Math.min(10.0, Math.max(0.15, origScale * dist / baseDist));
      selected.scale = newScale;
      const ss = document.getElementById('scale-slider');
      const sv = document.getElementById('scale-val');
      if (ss) { ss.value = Math.round(newScale * 100); sv.textContent = Math.round(newScale * 100) + '%'; }
    }
    redraw();
    return;
  }

  // SIDE-HANDLE (samo rect/square) - skalira SAMO jednu stranu (sirinu ili visinu), druga strana ostaje fiksna
  if (interactMode && interactMode.startsWith('side-') && selected) {
    const side = interactMode.slice(5); // 'E', 'W', 'N' ili 'S'
    // Transformisemo trenutnu pozociju misa u LOKALNI (nerotirani) koordinatni sistem oblika
    const dx  = x - origX, dy = y - origY;
    const rad = -selected.rotation * Math.PI / 180;
    const lx  = (dx * Math.cos(rad) - dy * Math.sin(rad)) / selected.scale;
    const ly  = (dx * Math.sin(rad) + dy * Math.cos(rad)) / selected.scale;
    const MIN_SIZE = 12; // Minimalna sirina/visina u logickim jedinicama (sprjecava da oblik "ispadne naopako")

    if (side === 'E' || side === 'W') {
      // Fiksna ivica je suprotna strana (W ako vucemo E, i obrnuto), u LOKALNOM prostoru na pocetku drag-a
      const fixedLocalX = side === 'E' ? -origW / 2 : origW / 2;
      const newW = Math.max(MIN_SIZE, Math.abs(lx - fixedLocalX));
      selected.w = newW;
      // Novi centar (u lokalnom prostoru fiksne tacke) - pa ga vracamo u svjetski (apsolutni) prostor
      const newCenterLocalX = (fixedLocalX + (side === 'E' ? fixedLocalX + newW : fixedLocalX - newW)) / 2;
      const cosR = Math.cos(selected.rotation * Math.PI / 180), sinR = Math.sin(selected.rotation * Math.PI / 180);
      selected.x = origX + (newCenterLocalX * selected.scale) * cosR;
      selected.y = origY + (newCenterLocalX * selected.scale) * sinR;
    } else {
      // N ili S - identicna logika, samo za visinu (Y-osu)
      const fixedLocalY = side === 'S' ? -origH / 2 : origH / 2;
      const newH = Math.max(MIN_SIZE, Math.abs(ly - fixedLocalY));
      selected.h = newH;
      const newCenterLocalY = (fixedLocalY + (side === 'S' ? fixedLocalY + newH : fixedLocalY - newH)) / 2;
      const cosR = Math.cos(selected.rotation * Math.PI / 180), sinR = Math.sin(selected.rotation * Math.PI / 180);
      selected.x = origX - (newCenterLocalY * selected.scale) * sinR;
      selected.y = origY + (newCenterLocalY * selected.scale) * cosR;
    }
    redraw();
    return;
  }

  // Hover kursor
  if (!interactMode) {
    const handle = getHandleAt(x, y);
    if (handle === 'rotate')             canvas.style.cursor = 'crosshair';
    else if (handle && handle.startsWith('scale')) canvas.style.cursor = 'nwse-resize';
    else if (handle === 'side-E' || handle === 'side-W') canvas.style.cursor = 'ew-resize';
    else if (handle === 'side-N' || handle === 'side-S') canvas.style.cursor = 'ns-resize';
    else canvas.style.cursor = getShapeAt(x, y) ? 'grab' : 'default';
  }
}

// Dodaje medjutacke duz prave linije (svakih ~spacing piksela) - potrebno za Ruler Pen
// poteze, koji imaju samo 2 tacke (pocetak/kraj), pa ih gumica inace ne moze brisati
// djelimicno (tacka-po-tacku algoritam u eraseAt bi obrisao SVE ili NISTA). Buduci da su
// dodate tacke tacno na pravoj liniji, vizuelno se nista ne mijenja - i dalje je prava linija.
function densifyPoints(points, spacing = 4) {
  if (points.length < 2) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dist  = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.round(dist / spacing));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

function onPointerUp() {
  if ((activeTool === 'pen' || activeTool === 'ruler') && currentStroke) {
    // Zavrsen potez - re-centriramo na pravi bounding box centar (bolje za rotaciju/skalu kasnije)
    const ptsForBounds = activeTool === 'ruler' ? densifyPoints(rawStrokePoints) : rawStrokePoints;
    const bounds = computeStrokeBounds(ptsForBounds, currentStroke.size);
    currentStroke.x = bounds.x;
    currentStroke.y = bounds.y;
    currentStroke.w = bounds.w;
    currentStroke.h = bounds.h;
    currentStroke.points = bounds.points;
    currentStroke = null;
    rawStrokePoints = null;
    drewThisChallenge = true; // Pratimo za Challenge Mode zadatak "draw then erase"
    redraw();
  }
  interactMode = null;
  dragging     = false;
  lastEraseX = null; lastEraseY = null; // Reset throttle pozicije za sljedeci potez gumice
  updateCanvasCursor();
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
  // Klik na kvadratić: mijenjamo boju selektovanog oblika
  sw.addEventListener('click', () => {
    if (!selected) return;
    playSound('paint');
    selected.fill = hex;                                   // Postavljamo novu boju
    document.getElementById('custom-color').value = hex;  // Sinhronizujemo custom color picker
    refreshSwatches(hex);                                  // Označavamo aktivni kvadratić
    colorsPickedThisChallenge.add(hex.toLowerCase()); // Pratimo za Challenge Mode zadatke sa bojama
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
  colorsPickedThisChallenge.add(e.target.value.toLowerCase()); // Pratimo za Challenge Mode zadatke sa bojama
  redraw();
});

//KONTROLE ZA IVICU (BORDER) - ista paleta boja (SWATCHES), posebna sekcija u panelu

// Gradimo kvadratiće boja za ivicu
const borderColorGrid = document.getElementById('border-color-grid');
SWATCHES.forEach(hex => {
  const sw = document.createElement('div');
  sw.className = 'swatch';
  sw.style.background = hex;
  if (hex === '#ffffff') sw.style.outline = '1.5px solid #ddd';
  // Klik na kvadratić: mijenjamo boju ivice selektovanog oblika
  sw.addEventListener('click', () => {
    if (!selected || selected.type === 'stroke') return; // Ivica postoji samo za oblike, ne za crteze
    playSound('paint');
    selected.borderColor = hex;
    document.getElementById('border-custom-color').value = hex;
    refreshBorderSwatches(hex);
    redraw();
  });
  borderColorGrid.appendChild(sw);
});

// Ažurira koji je kvadratić boje ivice označen kao aktivan
function refreshBorderSwatches(activeHex) {
  borderColorGrid.querySelectorAll('.swatch').forEach((sw, i) => {
    sw.dataset.hex = SWATCHES[i];
    sw.classList.toggle('active', SWATCHES[i] === activeHex);
  });
}

// Custom color picker za ivicu
document.getElementById('border-custom-color').addEventListener('input', e => {
  if (!selected || selected.type === 'stroke') return;
  playSound('paint');
  selected.borderColor = e.target.value;
  refreshBorderSwatches(e.target.value);
  redraw();
});

// Slider za debljinu ivice (0 = nema ivice)
const borderThicknessSlider = document.getElementById('border-thickness-slider');
const borderThicknessVal    = document.getElementById('border-thickness-val');
borderThicknessSlider.addEventListener('input', () => {
  if (!selected || selected.type === 'stroke') return;
  selected.borderThickness = Number(borderThicknessSlider.value);
  borderThicknessVal.textContent = borderThicknessSlider.value + 'px';
  redraw();
});

//KONTROLE ZA OLOVKU (PEN PANEL) - ista paleta boja (SWATCHES) kao za oblike

// Gradimo kvadratiće boja za olovku
const penColorGrid = document.getElementById('pen-color-grid');
SWATCHES.forEach(hex => {
  const sw = document.createElement('div');
  sw.className = 'swatch';
  sw.style.background = hex;
  if (hex === '#ffffff') sw.style.outline = '1.5px solid #ddd';
  sw.addEventListener('click', () => {
    if (selected && selected.type === 'stroke') {
      // Ako je neki vec nacrtan potez selektovan, mijenjamo NJEGOVU boju
      selected.fill = hex;
      redraw();
    } else {
      // Inace mijenjamo boju za SLJEDECI potez
      penColor = hex;
    }
    document.getElementById('pen-custom-color').value = hex;
    refreshPenSwatches(hex);
  });
  penColorGrid.appendChild(sw);
});

// Ažurira koji je kvadratić boje za olovku označen kao aktivan
function refreshPenSwatches(activeHex) {
  penColorGrid.querySelectorAll('.swatch').forEach((sw, i) => {
    sw.dataset.hex = SWATCHES[i];
    sw.classList.toggle('active', SWATCHES[i] === activeHex);
  });
}

// Custom color picker za olovku
document.getElementById('pen-custom-color').addEventListener('input', e => {
  if (selected && selected.type === 'stroke') {
    selected.fill = e.target.value;
    redraw();
  } else {
    penColor = e.target.value;
  }
  refreshPenSwatches(e.target.value);
});

// Slider za debljinu olovke
const penSizeSlider = document.getElementById('pen-size-slider');
const penSizeVal     = document.getElementById('pen-size-val');
const penSizeDot     = document.getElementById('pen-size-dot');
penSizeSlider.addEventListener('input', () => {
  const val = Number(penSizeSlider.value);
  penSizeVal.textContent = val + 'px';
  penSizeDot.style.width  = Math.min(val, 36) + 'px';
  penSizeDot.style.height = Math.min(val, 36) + 'px';
  penSizeDot.style.background = (selected && selected.type === 'stroke') ? selected.fill : penColor;
  if (selected && selected.type === 'stroke') {
    // Ako je nacrtan potez selektovan, mijenjamo NJEGOVU debljinu uzivo
    selected.size = val;
    redraw();
  } else {
    // Inace postavljamo debljinu za SLJEDECI potez
    penSize = val;
  }
});

// Undo - brise zadnji nacrtani potez (samo dok nista nije selektovano)
document.getElementById('btn-pen-undo').addEventListener('click', () => {
  const lastStrokeIdx = (() => {
    for (let i = shapes.length - 1; i >= 0; i--) if (shapes[i].type === 'stroke') return i;
    return -1;
  })();
  if (lastStrokeIdx === -1) return; // Nema nista za undo
  removeAnimationsForShapes([shapes[lastStrokeIdx]]);
  shapes.splice(lastStrokeIdx, 1);
  redraw();
});

// Clear All Drawing / Delete This Drawing - kontekstualno dugme
document.getElementById('btn-pen-clear').addEventListener('click', () => {
  if (selected && selected.type === 'stroke') {
    // Brisemo samo selektovan potez
    removeAnimationsForShapes([selected]);
    shapes = shapes.filter(s => s !== selected);
    deselect();
  } else {
    // Brisemo SVE poteze olovkom (ostavljamo oblike kako jesu)
    removeAnimationsForShapes(shapes.filter(s => s.type === 'stroke'));
    shapes = shapes.filter(s => s.type !== 'stroke');
  }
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

// Sliderovi za X-Axis i Y-Axis Spin (3D-stil okretanje, samo za oblike, ne za strokes)
const flipXSlider = document.getElementById('flipx-slider');
const flipXVal    = document.getElementById('flipx-val');
const flipYSlider = document.getElementById('flipy-slider');
const flipYVal    = document.getElementById('flipy-val');

flipXSlider.addEventListener('input', () => {
  if (!selected) return;
  selected.flipX = Number(flipXSlider.value);
  flipXVal.textContent = flipXSlider.value + '°';
  redraw();
});

flipYSlider.addEventListener('input', () => {
  if (!selected) return;
  selected.flipY = Number(flipYSlider.value);
  flipYVal.textContent = flipYSlider.value + '°';
  redraw();
});

// Slider za debljinu (Thickness) - vidljiv samo kad je selektovan stroke (crtez olovkom)
const thicknessSlider = document.getElementById('thickness-slider');
const thicknessVal    = document.getElementById('thickness-val');
thicknessSlider.addEventListener('input', () => {
  if (!selected || selected.type !== 'stroke') return;
  selected.size = Number(thicknessSlider.value);
  thicknessVal.textContent = thicknessSlider.value + 'px';
  redraw();
});

// Dugme za dupliranje – duplira cijelu grupu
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

// Briše trenutno selektovani oblik
function deleteSelected() {
  if (!selected) return;
  const mates = groupMates(selected); // Svi oblici iste grupe
  removeAnimationsForShapes(mates);
  shapes = shapes.filter(s => !mates.includes(s)); // Brišemo cijelu grupu
  deselect();
  redraw();
}

//DUGMAD U ZAGLAVLJU
// Delete All (u Properties panelu)
document.getElementById('btn-clear-props').addEventListener('click', () => {
  playSound('delete');
  removeAnimationsForShapes(shapes);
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
  const empty    = document.getElementById('empty-state');   // Prazno stanje (nema selekcije)
  const content  = document.getElementById('props-content'); // Sadržaj sa osobinama oblika
  const penProps = document.getElementById('pen-props');      // Sadržaj sa osobinama olovke
  const title    = document.getElementById('props-title');
  const penUndoBtn  = document.getElementById('btn-pen-undo');
  const penClearBtn = document.getElementById('btn-pen-clear');

  // Slucaj 1: aktivan je pen, ruler ili eraser alat (bez selekcije) - prikazujemo podesavanja olovke
  if (!selected && (activeTool === 'pen' || activeTool === 'eraser' || activeTool === 'ruler')) {
    empty.style.display    = 'none';
    content.style.display  = 'none';
    penProps.style.display = 'flex';
    const isEraser = activeTool === 'eraser';
    title.textContent      = isEraser ? '🧽 Eraser Size' : (activeTool === 'ruler' ? '📏 Ruler Pen Settings' : '✏️ Pen Settings');
    document.getElementById('pen-color-group').style.display = isEraser ? 'none' : 'flex';
    document.getElementById('pen-size-label').textContent     = isEraser ? 'Eraser Size' : 'Thickness';
    penSizeSlider.value     = penSize;
    penSizeVal.textContent  = penSize + 'px';
    penSizeDot.style.width  = penSizeDot.style.height = Math.min(penSize, 36) + 'px';
    penSizeDot.style.background = isEraser ? '#cfd8dc' : penColor;
    document.getElementById('pen-custom-color').value = penColor;
    refreshPenSwatches(penColor);
    penUndoBtn.style.display  = isEraser ? 'none' : 'flex';
    penClearBtn.textContent   = '🗑 Clear All Drawing';
    document.getElementById('pen-actions-group').style.display = 'flex';
    return;
  }

  // Slucaj 2: selektovan je oblik ILI stroke – prikazujemo standardne osobine (isti panel za oba)
  if (selected) {
    empty.style.display   = 'none';
    content.style.display = 'flex';
    penProps.style.display = 'none';
    title.textContent     = selected.type === 'stroke' ? '✏️ Selected Drawing' : '✏️ Properties';
    // Sinhronizujemo slidere i color picker sa vrijednostima selektovanog oblika
    rotateSlider.value    = selected.rotation;
    rotateVal.textContent = selected.rotation + '°';
    scaleSlider.value     = Math.round(selected.scale * 100);
    scaleVal.textContent  = Math.round(selected.scale * 100) + '%';
    document.getElementById('custom-color').value = selected.fill;
    refreshSwatches(selected.fill);
    // Border sekcija je vidljiva SAMO za oblike (rect/circle/itd), ne za stroke
    const thicknessGroup = document.getElementById('thickness-group');
    const borderGroup   = document.getElementById('border-group');
    const borderDivider = document.getElementById('border-divider');
    // X/Y-Axis Spin sliderovi su vidljivi za OBA tipa - i za oblike i za slobodne crteze olovkom
    flipXSlider.value    = selected.flipX || 0;
    flipXVal.textContent = (selected.flipX || 0) + '°';
    flipYSlider.value    = selected.flipY || 0;
    flipYVal.textContent = (selected.flipY || 0) + '°';
    if (selected.type === 'stroke') {
      thicknessGroup.style.display = 'flex';
      thicknessSlider.value    = selected.size;
      thicknessVal.textContent = selected.size + 'px';
      borderGroup.style.display   = 'none';
      borderDivider.style.display = 'none';
    } else {
      thicknessGroup.style.display = 'none';
      borderGroup.style.display   = 'flex';
      borderDivider.style.display = 'block';
      borderThicknessSlider.value     = selected.borderThickness;
      borderThicknessVal.textContent  = selected.borderThickness + 'px';
      document.getElementById('border-custom-color').value = selected.borderColor;
      refreshBorderSwatches(selected.borderColor);
    }
  } else {
    // Slucaj 3: nema selekcije niti aktivnog alata – prikazujemo poruku
    empty.style.display    = 'flex';
    content.style.display  = 'none';
    penProps.style.display = 'none';
    title.textContent      = '✏️ Properties';
  }
}

redraw(); // Početno iscrtavanje canvasa (samo pozadina)

// ── CHALLENGE SYSTEM ──────────────────────────────────────────────────────────

const CHALLENGES = {
  easy: [
    { desc: '🔺 Add 3 shapes to the canvas!',                check: () => shapes.length >= 3,                                               pts: 10, hint: 'Tap any shape button 3 times. Easy peasy!' },
    { desc: '⭕ Pop a circle onto the canvas!',               check: () => shapes.some(s => s.type === 'circle'),                            pts: 10, hint: 'It\'s the round button - shaped like a ball!' },
    { desc: '⭐ Add a sparkly star!',                         check: () => shapes.some(s => s.type === 'star'),                              pts: 10, hint: 'Look for the shiny star button on the left!' },
    { desc: '🧩 Add 2 shapes that look different!',          check: () => new Set(shapes.map(s => s.type)).size >= 2,                       pts: 10, hint: 'Pick any two buttons that don\'t look the same!' },
    { desc: '💖 Add a heart to your canvas!',                 check: () => shapes.some(s => s.type === 'heart'),                             pts: 10, hint: 'It\'s the cute heart-shaped button!' },
    { desc: '☁️ Add a fluffy cloud to the canvas!',           check: () => shapes.some(s => s.type === 'cloud'),                             pts: 10, hint: 'Look for the puffy cloud-shaped button!' },
    { desc: '⚡ Add a zig-zag lightning bolt!',               check: () => shapes.some(s => s.type === 'lightning'),                         pts: 10, hint: 'It\'s the bolt-shaped button, like a storm!' },
    { desc: '🌈 Color a shape with your favorite color!',     check: () => colorsPickedThisChallenge.size >= 1,                              pts: 10, hint: 'Tap a shape, then pick a color square on the right!' },
    { desc: '✏️ Draw one little squiggle with the Pen!',      check: () => shapes.some(s => s.type === 'stroke'),                            pts: 10, hint: 'Tap the PEN button up top, then draw on the canvas!' },
  ],
  medium: [
    { desc: '🖼️ Fill your canvas with 5 shapes!',            check: () => shapes.length >= 5,                                               pts: 25, hint: 'Just keep tapping shape buttons - 1, 2, 3, 4, 5!' },
    { desc: '🔄 Spin a shape around - past 45°!',            check: () => shapes.some(s => s.rotation > 45 && s.rotation < 315),           pts: 25, hint: 'Tap a shape, then slide the Rotation slider!' },
    { desc: '💖⭐ Add both a heart AND a star!',              check: () => shapes.some(s=>s.type==='heart') && shapes.some(s=>s.type==='star'), pts: 25, hint: 'You need the heart button AND the star button!' },
    { desc: '🎨 Use 3 different colors!',                     check: () => colorsPickedThisChallenge.size >= 3,                              pts: 25, hint: 'Tap a shape, then try a new color square each time!' },
    { desc: '🔍 Make a shape bigger - past 150%!',            check: () => shapes.some(s => s.scale > 1.5),                                  pts: 25, hint: 'Tap a shape, then push the Scale slider to the right!' },
    { desc: '🖍️ Give a shape a colorful border!',            check: () => shapes.some(s => s.borderThickness > 0 && s.borderColor.toLowerCase() !== s.fill.toLowerCase()), pts: 25, hint: 'Tap a shape, scroll to Border Color, and pick a new color!' },
    { desc: '📏 Stretch a square into a rectangle!',          check: () => shapes.some(s => (s.type === 'square' || s.type === 'rect') && Math.abs(s.w - s.h) > 20), pts: 25, hint: 'Tap a rectangle or square, then drag one of its little side handles!' },
    { desc: '🧽 Draw something, then erase a little bit!',    check: () => drewThisChallenge && eraseUsedThisChallenge,                      pts: 25, hint: 'Draw with the Pen, then tap the Eraser and rub a tiny spot!' },
    { desc: '🎬 Bring a shape to life - start any animation!', check: () => animationStartedThisChallenge,                                    pts: 25, hint: 'Tap a shape, then tap one of the 5 Animation buttons below the Shapes!' },
    { desc: '➡️ Add an arrow, then spin it past 45°!',        check: () => shapes.some(s => s.type === 'arrow' && s.rotation > 45 && s.rotation < 315), pts: 25, hint: 'Add the arrow shape, tap it, then slide the Rotation slider!' },
  ],
  hard: [
    { desc: '🎉 8 shapes with 4 different colors!',           check: () => shapes.length >= 8 && colorsPickedThisChallenge.size >= 4,       pts: 50, hint: 'Add lots of shapes and pick a new color often!' },
    { desc: '🧸 Try out 5 different shape types!',            check: () => new Set(shapes.map(s => s.type)).size >= 5,                       pts: 50, hint: 'Tap 5 different buttons from the Shapes panel!' },
    { desc: '⭕⭕ Add 6 circles to the canvas!',               check: () => shapes.filter(s => s.type === 'circle').length >= 6,              pts: 50, hint: 'Tap the circle button 6 times in a row!' },
    { desc: '⚖️ Balance it out: 3 shapes on each side!',      check: () => {
        const mid = canvas.width / 2;
        return shapes.filter(s=>s.x < mid-20).length >= 3 && shapes.filter(s=>s.x > mid+20).length >= 3;
      }, pts: 50, hint: 'Put 3 shapes on the left, then 3 more on the right!' },
    { desc: '🌪️ Spin a shape on its X-Axis or Y-Axis!',      check: () => shapes.some(s => (s.flipX || 0) > 20 || (s.flipY || 0) > 20),     pts: 50, hint: 'Tap a shape, then try the X-Axis or Y-Axis Spin sliders!' },
    { desc: '👯 Make a copy of a shape with Duplicate!',      check: () => shapes.some(s => s.groupId),                                      pts: 50, hint: 'Tap a shape, then tap the Duplicate button!' },
    { desc: '🏗️ Build a tiny scene: 6 shapes + 1 drawing!',  check: () => shapes.filter(s => s.type !== 'stroke').length >= 6 && shapes.some(s => s.type === 'stroke'), pts: 50, hint: 'Add 6 shapes, then doodle something with the Pen too!' },
    { desc: '🌀 Get 2 shapes moving at the same time!',       check: () => activeAnimations.length >= 2,                                     pts: 50, hint: 'Animate one shape, then select a different one and animate it too!' },
    { desc: '✏️🌀 Draw with the Pen, then spin your drawing on the X or Y-Axis!', check: () => shapes.some(s => s.type === 'stroke' && ((s.flipX || 0) > 20 || (s.flipY || 0) > 20)), pts: 50, hint: 'Draw a squiggle, tap it, then try the X-Axis or Y-Axis Spin sliders!' },
    { desc: '🌍 Add some shapes, then use Gravity to make everything fall!', check: () => shapes.length >= 3 && activeAnimations.some(a => a.behavior === 'gravity'), pts: 50, hint: 'Add a few shapes, then tap the "Gravity" button under Special Animations!' },
  ],
};

// Pratimo da li je olovka/eraser/boja koristena tokom TRENUTNOG zadatka (resetuje se na svaki novi challenge)
let eraseUsedThisChallenge = false;
let drewThisChallenge      = false;
let colorsPickedThisChallenge = new Set(); // Boje koje je dijete SVJESNO odabralo (klikom na swatch/custom color)
let animationStartedThisChallenge = false; // Pratimo za Challenge Mode zadatak "pokreni animaciju"

const LEVEL_ORDER    = ['easy', 'medium', 'hard'];
const TOTAL_CHALLENGES = Object.values(CHALLENGES).reduce((sum, arr) => sum + arr.length, 0);
let challengeLevelIdx = 0;
let currentChallenge  = null;
let challengeScore    = 0;
let challengeLives    = 3;
let completedCount    = 0;
let hintsLeft         = 3; // Dozvoljena su 3 hinta za CIJELU rundu (resetuje se samo na fullResetChallenge)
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
  hintsLeft         = 3;
  usedIdx = { easy: [], medium: [], hard: [] };
  document.getElementById('challenge-score').textContent = '0';
  document.getElementById('challenge-badge').textContent = '⭐ EASY';
  document.getElementById('challenge-badge').className   = 'challenge-badge easy';
  document.getElementById('challenge-text').textContent  = 'Get ready...';
  document.getElementById('challenge-text').className    = 'challenge-text';
  document.getElementById('btn-challenge-check').disabled = true;
  updateLivesUI();
  updateHintUI();
  // Automatski pokreni prvi challenge
  setTimeout(() => {
    const next = pickNextChallenge();
    if (next) { currentChallenge = next; setChallengeUI(); }
  }, 800);
}

// Azurira tekst i disabled stanje Hint dugmeta - prati i preostale hintove i da li je zadatak aktivan
function updateHintUI() {
  const btn = document.getElementById('btn-challenge-hint');
  btn.textContent = `💡 Hint (${hintsLeft} left)`;
  btn.disabled = hintsLeft <= 0 || !currentChallenge;
}


let challengeModeOn = false;

// Ukljucuje Challenge Mode (poziva se automatski preko URL parametra ?mode=challenge sa mode-select.html)
function toggleChallengeMode() {
  challengeModeOn = !challengeModeOn;
  const bar = document.getElementById('challenge-bar');
  bar.style.display = challengeModeOn ? 'flex' : 'none';

  // Azuriramo bedz trenutnog moda u headeru (ikona, tekst, boja)
  const badge     = document.getElementById('mode-badge');
  const badgeIcon = document.getElementById('mode-badge-icon');
  const badgeText = document.getElementById('mode-badge-text');
  badge.classList.toggle('challenge-mode', challengeModeOn);
  badgeIcon.textContent = challengeModeOn ? '🏆' : '🎨';
  badgeText.textContent = challengeModeOn ? 'Challenge Mode' : 'Freestyle Mode';
}

// Ako je korisnik dosao sa mode-select.html birajuci "Challenge Mode", automatski pokrecemo Challenge bar i prvi zadatak
const urlMode = new URLSearchParams(window.location.search).get('mode');
if (urlMode === 'challenge' && !challengeModeOn) { toggleChallengeMode(); fullResetChallenge(); }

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
  eraseUsedThisChallenge = false; // Reset za zadatak "draw then erase" - racuna se samo akcije TOKOM ovog zadatka
  drewThisChallenge      = false;
  colorsPickedThisChallenge.clear();
  animationStartedThisChallenge = false;
  updateHintUI();
  speakText(currentChallenge.desc, document.getElementById('btn-challenge-speak')); // Automatski procita novi zadatak
}

document.getElementById('btn-challenge-speak').addEventListener('click', () => {
  if (!currentChallenge) return;
  playSound('basic');
  speakToggle(currentChallenge.desc, document.getElementById('btn-challenge-speak'));
});

// btn-new-challenge je uklonjen - novi challenge se pokrece automatski nakon 3s po tacnom odgovoru

document.getElementById('btn-challenge-hint').addEventListener('click', () => {
  if (!currentChallenge || hintsLeft <= 0) return;
  playSound('basic');
  hintsLeft--;
  updateHintUI();
  const text = document.getElementById('challenge-text');
  const originalDesc = currentChallenge.desc;
  text.textContent = `💡 ${currentChallenge.hint}`;
  text.className   = 'challenge-text challenge-hint-text';
  speakText(currentChallenge.hint, document.getElementById('btn-challenge-speak')); // Cita hint naglas
  // Hint se prikazuje 4 sekunde, pa se vraca na opis zadatka (osim ako se zadatak u medjuvremenu zavrsi/promijeni)
  setTimeout(() => {
    if (currentChallenge && currentChallenge.desc === originalDesc) {
      text.textContent = originalDesc;
      text.className   = 'challenge-text';
    }
  }, 4000);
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

    // Level up provjera prije nego sto nullujemo currentChallenge
    const key = currentChallenge.level;
    const leveledUp = usedIdx[key].length >= CHALLENGES[key].length && challengeLevelIdx < LEVEL_ORDER.length - 1;
    if (leveledUp) challengeLevelIdx++;

    text.textContent = leveledUp
      ? `🎉 Well done! +${currentChallenge.pts} points! 🆙 Level up!`
      : `🎉 Well done! +${currentChallenge.pts} points!`;
    text.className = 'challenge-text challenge-result-text ok';
    document.getElementById('btn-challenge-check').disabled = true;
    currentChallenge = null;
    updateHintUI();

    if (completedCount >= TOTAL_CHALLENGES) {
      setTimeout(showCongrats, 1200);
    } else {
      // Automatski novi challenge nakon 3 sekunde
      setTimeout(() => {
        if (challengeLives <= 0) return;
        const next = pickNextChallenge();
        if (!next) { showCongrats(); return; }
        currentChallenge = next;
        setChallengeUI();
      }, 3000);
    }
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
  e.stopPropagation(); // Sprječavamo da event dođe do document listenera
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
// ── PROP-INFO TOOLTIPS ──────────────────────────────────────────────────────
let activeTooltip = null;
let activeTooltipTimer = null;

function closeTooltip() {
  if (activeTooltip) { activeTooltip.remove(); activeTooltip = null; }
  if (activeTooltipTimer) { clearTimeout(activeTooltipTimer); activeTooltipTimer = null; }
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.prop-info-btn');
  if (btn) {
    e.stopPropagation();
    speakToggle(btn.dataset.tip, btn); // Cita objasnjenje naglas kad se pritisne "?" (ponovni klik zaustavlja)
    if (activeTooltip && activeTooltip._src === btn) { closeTooltip(); return; }
    closeTooltip();

    const tip = document.createElement('div');
    tip.className   = 'prop-tooltip';
    tip.textContent = btn.dataset.tip;
    tip._src        = btn;
    // Sakrij prije ubacivanja u DOM da sprijecimo treptanje na poziciji 0,0
    tip.style.opacity = '0';
    document.body.appendChild(tip);

    // Pozicioniramo odmah - offsetWidth/offsetHeight su dostupni odmah nakon appendChild
    const btnR  = btn.getBoundingClientRect();
    const tipW  = tip.offsetWidth;
    const tipH  = tip.offsetHeight;
    const margin = 8;

    let left = btnR.left + btnR.width / 2 - tipW / 2;
    let top  = btnR.top - tipH - 10;

    if (left + tipW + margin > window.innerWidth) left = window.innerWidth - tipW - margin;
    if (left < margin) left = margin;

    if (top < margin) {
      top = btnR.bottom + 10;
      tip.classList.add('prop-tooltip--below');
    }

    tip.style.left = left + 'px';
    tip.style.top  = top  + 'px';
    // Sad prikazi - bez skoka jer je vec na pravom mjestu
    tip.style.opacity = '1';

    activeTooltip = tip;
    // Auto-close nakon 5.5s
    activeTooltipTimer = setTimeout(closeTooltip, 5500);
  } else {
    closeTooltip();
  }
});


//====================================================================================
// ANIMACIJA - "Single Float" mod
//====================================================================================
// Dijete moze animirati VISE oblika ISTOVREMENO, svaki sa svojim ponasanjem
// (Move/Rotate/Scale/X-Spin/Y-Spin). Svako ponasanje samo mijenja postojeca polja
// oblika (x, y, rotation, scale, flipX, flipY) koje drawShape() vec zna nacrtati.
//
// Kasnije ce se ovaj isti engine (jedna zajednicka requestAnimationFrame petlja +
// stepAnimation()) prosiriti sa jos 4 moda (Chaotic Roam, Collision Break, Orbit,
// Flock) koji ce animirati VISE oblika PO ISTOM pravilu odjednom.
//
// Dostupno SAMO u Freestyle modu (u Challenge modu se ovaj panel uopste ne gradi).
//====================================================================================

let activeAnimations = [];    // Niz SVIH trenutno aktivnih animacija: {id, shape, behavior, vx, vy, scaleDir, base...}

// Redoslijed pravaca za Move ponasanje - UVIJEK ovim tacnim redom: dolje, desno, gore, lijevo.
// Pravac se mijenja na SVAKIH MOVE_DIR_INTERVAL frejmova (vremenski, ne kad udari o ivicu),
// ciklicno, nikad nasumicno.
const MOVE_DIRS = [
  { vx: 0,  vy: 1  }, // dolje
  { vx: 1,  vy: 0  }, // desno
  { vx: 0,  vy: -1 }, // gore
  { vx: -1, vy: 0  }, // lijevo
];
const MOVE_DIR_INTERVAL = 90; // ~1.5s pri 60fps - koliko dugo se ide u jednom pravcu prije promjene
const GRAVITY          = 0.45; // Ubrzanje nadole po frejmu (px/frame^2) - Gravity ponasanje
const BOUNCE_DAMPING   = 0.62; // Koliko brzine ostane nakon odskoka (energija se gubi svakim odbijanjem)

// COUNT WITH ME - dijeljeno stanje (isto za SVE oblike u ovom modu, da zajedno formiraju broj)
const COUNT_CYCLE_INTERVAL = 240; // ~4s pri 60fps - koliko dugo ostaje na jednom broju
const COUNT_UNIFORM_SIZE   = 34;  // Ciljna vizuelna velicina (px) SVIH oblika dok traje Count With Me
let   countNumber           = 1;
let   countTimer            = 0;

// Brojevi 1-9 kao 3x5 mreza tacaka (jednostavan "dot-matrix" font) - 'X' = aktivna tacka
const DIGIT_PATTERNS = {
  1: ['.X.', 'XX.', '.X.', '.X.', 'XXX'],
  2: ['XXX', '..X', 'XXX', 'X..', 'XXX'],
  3: ['XXX', '..X', 'XXX', '..X', 'XXX'],
  4: ['X.X', 'X.X', 'XXX', '..X', '..X'],
  5: ['XXX', 'X..', 'XXX', '..X', 'XXX'],
  6: ['XXX', 'X..', 'XXX', 'X.X', 'XXX'],
  7: ['XXX', '..X', '..X', '..X', '..X'],
  8: ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'],
  9: ['XXX', 'X.X', 'XXX', '..X', 'XXX'],
};

// Racuna ciljne tacke za dati broj oblika, tako da zajedno nacrtaju TRENUTNI broj (dot-matrix)
function computeCountTargets(count, number) {
  const rows = DIGIT_PATTERNS[number] || DIGIT_PATTERNS[1];
  const cells = [];
  rows.forEach((row, r) => { [...row].forEach((ch, c) => { if (ch === 'X') cells.push({ r, c }); }); });

  const cx = canvas.width / 2, cy = canvas.height / 2;
  const cellSize = Math.min(canvas.width, canvas.height) * 0.09;
  const originX  = cx - cellSize;      // Mreza je 3 kolone siroka (0,1,2) - centriramo oko srednje
  const originY  = cy - cellSize * 2;  // Mreza je 5 redova visoka (0..4) - centriramo oko srednjeg reda

  const targets = [];
  for (let i = 0; i < count; i++) {
    let cell;
    if (count >= cells.length) {
      cell = cells[i % cells.length]; // Vise oblika nego tacaka - reciklira ih redom
    } else {
      // MANJE oblika nego tacaka - RAVNOMJERNO ih rasporedjujemo duz CIJELOG broja
      // (od vrha do dna), umjesto da se sve zbiju na prve tacke odozgo (kao ranije,
      // zbog cega je npr. broj "1" sa samo 1-2 oblika izgledao kao jedna tacka na vrhu)
      const idx = count === 1 ? Math.floor((cells.length - 1) / 2)
                               : Math.round(i * (cells.length - 1) / (count - 1));
      cell = cells[idx];
    }
    targets.push({ x: originX + cell.c * cellSize, y: originY + cell.r * cellSize });
  }
  return targets;
}

// Poziva se SVAKI frejm iz animLoop - azurira ciljne tacke svih "count" oblika, i mijenja
// broj (1->2->...->9->1) svakih COUNT_CYCLE_INTERVAL frejmova, izgovarajuci ga naglas (TTS)
function updateCountFormation() {
  const countEntries = activeAnimations.filter(a => a.behavior === 'count');
  if (countEntries.length === 0) return;
  countTimer++;
  if (countTimer === 1 || countTimer > COUNT_CYCLE_INTERVAL) {
    if (countTimer > COUNT_CYCLE_INTERVAL) {
      countNumber = countNumber >= 9 ? 1 : countNumber + 1;
      countTimer = 0;
    }
    speakText(String(countNumber)); // Izgovara broj naglas svaki put kad se (re)formira
    const targets = computeCountTargets(countEntries.length, countNumber);
    countEntries.forEach(entry => {
      const idx = Math.min(entry.countIndex ?? 0, targets.length - 1);
      entry.countTarget = targets[idx];
    });
  }
}

// LETTER MATCH - ISTI mehanizam kao Count With Me, samo umjesto brojeva 1-9 ide kroz
// slova A-Z (dijeljeno stanje, dot-matrix formacija, TTS izgovara slovo naglas)
const LETTER_CYCLE_INTERVAL = 240; // ~4s pri 60fps - koliko dugo ostaje na jednom slovu
const LETTERS               = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
let   letterIndex            = 0;
let   letterTimer            = 0;

// Slova A-Z kao 3x5 mreza tacaka (isti "dot-matrix" font stil kao DIGIT_PATTERNS)
const LETTER_PATTERNS = {
  A: ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'],
  B: ['XX.', 'X.X', 'XX.', 'X.X', 'XX.'],
  C: ['.XX', 'X..', 'X..', 'X..', '.XX'],
  D: ['XX.', 'X.X', 'X.X', 'X.X', 'XX.'],
  E: ['XXX', 'X..', 'XX.', 'X..', 'XXX'],
  F: ['XXX', 'X..', 'XX.', 'X..', 'X..'],
  G: ['.XX', 'X..', 'X.X', 'X.X', '.XX'],
  H: ['X.X', 'X.X', 'XXX', 'X.X', 'X.X'],
  I: ['XXX', '.X.', '.X.', '.X.', 'XXX'],
  J: ['..X', '..X', '..X', 'X.X', '.X.'],
  K: ['X.X', 'X.X', 'XX.', 'X.X', 'X.X'],
  L: ['X..', 'X..', 'X..', 'X..', 'XXX'],
  M: ['X.X', 'XXX', 'X.X', 'X.X', 'X.X'],
  N: ['X.X', 'XX.', 'X.X', '.XX', 'X.X'],
  O: ['.X.', 'X.X', 'X.X', 'X.X', '.X.'],
  P: ['XX.', 'X.X', 'XX.', 'X..', 'X..'],
  Q: ['.X.', 'X.X', 'X.X', '.XX', '..X'],
  R: ['XX.', 'X.X', 'XX.', 'X.X', 'X.X'],
  S: ['.XX', 'X..', '.X.', '..X', 'XX.'],
  T: ['XXX', '.X.', '.X.', '.X.', '.X.'],
  U: ['X.X', 'X.X', 'X.X', 'X.X', '.X.'],
  V: ['X.X', 'X.X', 'X.X', '.X.', '.X.'],
  W: ['X.X', 'X.X', 'X.X', 'XXX', 'X.X'],
  X: ['X.X', 'X.X', '.X.', 'X.X', 'X.X'],
  Y: ['X.X', 'X.X', '.X.', '.X.', '.X.'],
  Z: ['XXX', '..X', '.X.', 'X..', 'XXX'],
};

// Racuna ciljne tacke za dati broj oblika, tako da zajedno nacrtaju TRENUTNO slovo -
// ISTA logika kao computeCountTargets, samo cita iz LETTER_PATTERNS
function computeLetterTargets(count, letter) {
  const rows = LETTER_PATTERNS[letter] || LETTER_PATTERNS.A;
  const cells = [];
  rows.forEach((row, r) => { [...row].forEach((ch, c) => { if (ch === 'X') cells.push({ r, c }); }); });

  const cx = canvas.width / 2, cy = canvas.height / 2;
  const cellSize = Math.min(canvas.width, canvas.height) * 0.09;
  const originX  = cx - cellSize;
  const originY  = cy - cellSize * 2;

  const targets = [];
  for (let i = 0; i < count; i++) {
    let cell;
    if (count >= cells.length) {
      cell = cells[i % cells.length];
    } else {
      const idx = count === 1 ? Math.floor((cells.length - 1) / 2)
                               : Math.round(i * (cells.length - 1) / (count - 1));
      cell = cells[idx];
    }
    targets.push({ x: originX + cell.c * cellSize, y: originY + cell.r * cellSize });
  }
  return targets;
}

// Poziva se SVAKI frejm iz animLoop - azurira ciljne tacke svih "letters" oblika, i mijenja
// slovo (A->B->...->Z->A) svakih LETTER_CYCLE_INTERVAL frejmova, izgovarajuci ga naglas (TTS)
function updateLetterFormation() {
  const letterEntries = activeAnimations.filter(a => a.behavior === 'letters');
  if (letterEntries.length === 0) return;
  letterTimer++;
  if (letterTimer === 1 || letterTimer > LETTER_CYCLE_INTERVAL) {
    if (letterTimer > LETTER_CYCLE_INTERVAL) {
      letterIndex = (letterIndex + 1) % LETTERS.length;
      letterTimer = 0;
    }
    const letter = LETTERS[letterIndex];
    speakText(letter); // Izgovara slovo naglas svaki put kad se (re)formira
    const targets = computeLetterTargets(letterEntries.length, letter);
    letterEntries.forEach(entry => {
      const idx = Math.min(entry.letterIndex ?? 0, targets.length - 1);
      entry.letterTarget = targets[idx];
    });
  }
}

// SIZE SORT - dijeljeno stanje: oblici se poredjaju u red od najmanjeg ka najvecem, pa
// obrnuto, naizmjenicno - ista logika kao "Bigger or Smaller" vjezba, samo automatizovano
const SIZE_SORT_CYCLE_INTERVAL = 240; // ~4s pri 60fps - koliko dugo ostaje u jednom redoslijedu
let   sizeSortAscending         = true;
let   sizeSortTimer             = 0;

// Sortira DATE unose po velicini njihovog oblika i dodijeli svakom ciljnu tacku u redu
function computeSizeSortTargets(entries) {
  const cy = canvas.height / 2;
  const sorted = [...entries].sort((a, b) => {
    const sizeA = Math.max(shapeHalfExtent(a.shape).hw, shapeHalfExtent(a.shape).hh);
    const sizeB = Math.max(shapeHalfExtent(b.shape).hw, shapeHalfExtent(b.shape).hh);
    return sizeSortAscending ? sizeA - sizeB : sizeB - sizeA;
  });
  const W = canvas.width * 0.8, startX = canvas.width * 0.1;
  sorted.forEach((entry, i) => {
    const t = sorted.length === 1 ? 0.5 : i / (sorted.length - 1);
    entry.sizeSortTarget = { x: startX + t * W, y: cy };
  });
}

// Poziva se SVAKI frejm iz animLoop - azurira redoslijed i naizmjenicno mijenja smjer
// (najmanji->najveci, pa najveci->najmanji...) svakih SIZE_SORT_CYCLE_INTERVAL frejmova
function updateSizeSortFormation() {
  const entries = activeAnimations.filter(a => a.behavior === 'sizesort');
  if (entries.length === 0) return;
  sizeSortTimer++;
  if (sizeSortTimer === 1 || sizeSortTimer > SIZE_SORT_CYCLE_INTERVAL) {
    if (sizeSortTimer > SIZE_SORT_CYCLE_INTERVAL) {
      sizeSortAscending = !sizeSortAscending;
      sizeSortTimer = 0;
    }
    speakText(sizeSortAscending ? 'Smallest to biggest!' : 'Biggest to smallest!');
    computeSizeSortTargets(entries);
  }
}

// LEARN COLORS - boji SVE oblike u istu, trenutnu boju i izgovori njeno ime naglas (TTS),
// pa nakon par sekundi predje na SLJEDECU od 10 osnovnih boja - uci djecu nazive boja
const COLOR_LEARN_LIST = [
  { name: 'Red',    hex: '#e53935' },
  { name: 'Orange', hex: '#ff8c42' },
  { name: 'Yellow', hex: '#ffd93d' },
  { name: 'Green',  hex: '#6bcb77' },
  { name: 'Blue',   hex: '#4d96ff' },
  { name: 'Purple', hex: '#c77dff' },
  { name: 'Pink',   hex: '#ff6fb1' },
  { name: 'Brown',  hex: '#8d6e63' },
  { name: 'Black',  hex: '#333333' },
  { name: 'White',  hex: '#ffffff' },
];
const COLOR_LEARN_CYCLE_INTERVAL = 200; // ~3.3s pri 60fps - dovoljno da TTS stigne izgovoriti rijec
let   colorLearnIndex             = 0;
let   colorLearnTimer             = 0;

// Poziva se SVAKI frejm iz animLoop - mijenja boju SVIH "colorlearn" oblika odjednom i
// izgovara je naglas svakih COLOR_LEARN_CYCLE_INTERVAL frejmova
function updateColorLearnFormation() {
  const entries = activeAnimations.filter(a => a.behavior === 'colorlearn');
  if (entries.length === 0) return;
  colorLearnTimer++;
  if (colorLearnTimer === 1 || colorLearnTimer > COLOR_LEARN_CYCLE_INTERVAL) {
    if (colorLearnTimer > COLOR_LEARN_CYCLE_INTERVAL) {
      colorLearnIndex = (colorLearnIndex + 1) % COLOR_LEARN_LIST.length;
      colorLearnTimer = 0;
    }
    const color = COLOR_LEARN_LIST[colorLearnIndex];
    entries.forEach(entry => { entry.shape.fill = color.hex; });
    speakText(color.name);
    redraw();
  }
}

// Poziva se SVAKI frejm iz animLoop - provjerava sudare izmedju SVIH parova "bumper"
// oblika i odbija ih jedne od drugih (jednostavna elasticna kolizija, jednake "mase")
function resolveBumperCollisions() {
  const bumpers = activeAnimations.filter(a => a.behavior === 'collision');
  for (let i = 0; i < bumpers.length; i++) {
    for (let j = i + 1; j < bumpers.length; j++) {
      const a = bumpers[i], b = bumpers[j];
      const sa = a.shape, sb = b.shape;
      const ra = Math.max(shapeHalfExtent(sa).hw, shapeHalfExtent(sa).hh);
      const rb = Math.max(shapeHalfExtent(sb).hw, shapeHalfExtent(sb).hh);
      const dx = sb.x - sa.x, dy = sb.y - sa.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const minDist = ra + rb;
      if (dist < minDist) {
        // Normalizovan pravac sudara - razdvajamo ih da se ne "ljepe" jedno u drugo
        const nx = dx / dist, ny = dy / dist;
        const overlap = (minDist - dist) / 2;
        sa.x -= nx * overlap; sa.y -= ny * overlap;
        sb.x += nx * overlap; sb.y += ny * overlap;
        // Razmjena brzine duz normale sudara (jednake "mase")
        const avn = a.vx * nx + a.vy * ny;
        const bvn = b.vx * nx + b.vy * ny;
        a.vx += (bvn - avn) * nx; a.vy += (bvn - avn) * ny;
        b.vx += (avn - bvn) * nx; b.vy += (avn - bvn) * ny;
      }
    }
  }
}
let animFrameId       = null; // requestAnimationFrame handle za zajednicku petlju
let animIdCounter      = 0;

// Animation panel se gradi u OBA moda (Freestyle i Challenge) - sve novosti su dostupne svuda
buildAnimationPanel();

function isShapeAnimating(shape) {
  return activeAnimations.some(a => a.shape === shape);
}

// Special Animations (primjenjuju se na SVE oblike odjednom) - lista njihovih kljuceva,
// koristi se da razlikujemo "obicna" ponasanja (koja SMIJU da se slazu vise odjednom na
// istom obliku) od "special" (koja i dalje zahtijevaju potpuno slobodan oblik)
const SPECIAL_BEHAVIORS = ['gravity', 'sizesort', 'collision', 'count', 'colorlearn', 'letters'];
function isShapeAnimatingSpecial(shape) {
  return activeAnimations.some(a => a.shape === shape && SPECIAL_BEHAVIORS.includes(a.behavior));
}

// Nema vise posebnog "Animate" dugmeta ni faze biranja oblika - pet dugmica ponasanja je
// UVIJEK vidljivo, i klik odmah pokrece animaciju na TRENUTNO selektovanom obliku
function buildAnimationPanel() {
  // Vizuelno odvojeno od Shapes iznad, istim panel-divider elementom kao Pen/Eraser
  const divider = document.createElement('div');
  divider.className = 'panel-divider';
  leftPanel.appendChild(divider);

  const title = document.createElement('div');
  title.className = 'panel-title';
  title.textContent = 'Animation';
  leftPanel.appendChild(title);

  const animPanel = document.createElement('div');
  animPanel.className = 'anim-panel';
  animPanel.id = 'anim-panel';
  leftPanel.appendChild(animPanel);

  // Pet dugmica ponasanja - trajno vidljiva, bez picking/config faze
  const configSection = document.createElement('div');
  configSection.className = 'anim-config';
  configSection.id = 'anim-config';
  configSection.innerHTML = `
    <div class="anim-hint" id="anim-hint">👆 Select a shape, then pick how it moves:</div>
    <button class="abtn abtn-anim" data-b="move">↔️ Move</button>
    <button class="abtn abtn-anim" data-b="rotate">🔄 Rotate</button>
    <button class="abtn abtn-anim" data-b="scale">📏 Scale</button>
    <button class="abtn abtn-anim" data-b="flipx">↕️ X-Spin</button>
    <button class="abtn abtn-anim" data-b="flipy">↔️ Y-Spin</button>
    <button class="abtn abtn-anim" data-b="twinkle">✨ Twinkle</button>
  `;
  animPanel.appendChild(configSection);
  configSection.querySelectorAll('.abtn-anim').forEach(btn => {
    btn.addEventListener('click', () => startBehaviorOnSelected(btn.dataset.b));
    // ZVUK - hover preko dugmeta (nakon kratke pauze) izgovara njegovo ime naglas
    let hoverTimer = null;
    btn.addEventListener('mouseenter', () => {
      hoverTimer = setTimeout(() => speakText(btn.textContent, btn), 250);
    });
    btn.addEventListener('mouseleave', () => { if (hoverTimer) clearTimeout(hoverTimer); });
  });

  // SPECIAL ANIMATIONS - jasno odvojen podnaslov + 4 dugmeta koja NE trazi selekciju,
  // nego se odmah primjenjuju na SVE oblike trenutno na canvasu odjednom
  const specialTitle = document.createElement('div');
  specialTitle.className = 'panel-title special-anim-title';
  specialTitle.textContent = 'Special Animations';
  animPanel.appendChild(specialTitle);

  const specialGrid = document.createElement('div');
  specialGrid.className = 'special-anim-grid';
  specialGrid.innerHTML = `
    <button class="abtn abtn-special" data-special="gravity">🌍 Gravity</button>
    <button class="abtn abtn-special" data-special="sizesort">📊 Size Sort</button>
    <button class="abtn abtn-special" data-special="collision">💥 Collision</button>
    <button class="abtn abtn-special" data-special="count">🔢 Count With Me</button>
    <button class="abtn abtn-special" data-special="colorlearn">🎨 Learn Colors</button>
    <button class="abtn abtn-special" data-special="letters">🔤 Learn Letters</button>
  `;
  animPanel.appendChild(specialGrid);
  specialGrid.querySelectorAll('.abtn-special').forEach(btn => {
    btn.addEventListener('click', () => toggleSpecialForAll(btn.dataset.special));
    let hoverTimer = null;
    btn.addEventListener('mouseenter', () => {
      hoverTimer = setTimeout(() => speakText(btn.textContent, btn), 250);
    });
    btn.addEventListener('mouseleave', () => { if (hoverTimer) clearTimeout(hoverTimer); });
  });

  // Lista vec pokrenutih animacija - svaka sa svojim Stop dugmetom
  const runningList = document.createElement('div');
  runningList.className = 'anim-running-list';
  runningList.id = 'anim-running-list';
  animPanel.appendChild(runningList);
}

// TOGGLE za Special Animations dugmad: ako VEC postoji bilo koja animacija ovog tipa,
// klik ih SVE zaustavlja (dugme se vraca u pocetnu boju); inace pokrece na svim oblicima
function toggleSpecialForAll(behavior) {
  const runningOfType = activeAnimations.filter(a => a.behavior === behavior);
  if (runningOfType.length > 0) {
    playSound('basic');
    runningOfType.forEach(entry => stopAnimation(entry.id));
    if (behavior === 'count' || behavior === 'letters') removeTempAnimShapes();
    return;
  }
  startSpecialForAll(behavior);
}

// Pravi jednostavan "fiktivni" oblik (obicna kruznica, nasumicna boja) SAMO da bi Count
// With Me / Learn Letters imali dovoljno oblika za potpunu formaciju. Oznacen je sa
// _tempForAnim=true da ga kasnije prepoznamo i uklonimo cim animacija zavrsi.
function createTempAnimShape() {
  const fillColor = SHAPE_COLORS[Math.floor(Math.random() * SHAPE_COLORS.length)];
  const shape = {
    type: 'circle',
    x: canvas.width  / 2 + (Math.random() - 0.5) * 100,
    y: canvas.height / 2 + (Math.random() - 0.5) * 80,
    w: 70, h: 70,
    fill: fillColor,
    rotation: 0, scale: 1, flipX: 0, flipY: 0,
    borderColor: fillColor, borderThickness: 3,
    _tempForAnim: true,
  };
  shapes.push(shape);
  return shape;
}

// Uklanja SVE fiktivne oblike koji vise nisu animirani (tj. cija je animacija upravo
// zaustavljena) - poziva se odmah nakon sto se Count With Me / Learn Letters iskljuci
function removeTempAnimShapes() {
  const before = shapes.length;
  shapes = shapes.filter(s => !(s._tempForAnim && !isShapeAnimating(s)));
  if (shapes.length !== before) {
    if (selected && !shapes.includes(selected)) deselect();
    redraw();
  }
}

// Pokrece dato "Special" ponasanje na SVIM oblicima trenutno na canvasu (koji vec nisu
// animirani) - ne trazi selekciju, za razliku od ostalih pet ponasanja.
function startSpecialForAll(behavior) {
  // Count With Me i Learn Letters trebaju BAREM 17 oblika da bi se broj/slovo moglo
  // potpuno formirati - ako ih ima manje, dopunjujemo fiktivnim (privremenim) oblicima,
  // koji se automatski uklanjaju cim se ova animacija iskljuci (removeTempAnimShapes)
  if (behavior === 'count' || behavior === 'letters') {
    const freeCount = shapes.filter(s => !isShapeAnimating(s)).length;
    const missing   = 17 - freeCount;
    for (let i = 0; i < missing; i++) createTempAnimShape();
  }

  const targetShapes = shapes.filter(s => !isShapeAnimating(s));
  if (targetShapes.length === 0) return;
  playSound('basic');
  if (behavior === 'count')      { countNumber = 1; countTimer = 0; }
  if (behavior === 'sizesort')   { sizeSortAscending = true; sizeSortTimer = 0; }
  if (behavior === 'colorlearn') { colorLearnIndex = 0; colorLearnTimer = 0; }
  if (behavior === 'letters')    { letterIndex = 0; letterTimer = 0; }
  targetShapes.forEach((shape, i) => {
    startAnimation(shape, behavior);
    if (behavior === 'count') {
      const entry = activeAnimations[activeAnimations.length - 1];
      entry.countIndex = i;
    }
    if (behavior === 'letters') {
      const entry = activeAnimations[activeAnimations.length - 1];
      entry.letterIndex = i;
    }
  });
}

// Klik na neko od pet dugmica ponasanja - radi direktno nad trenutno selektovanim oblikom.
// TOGGLE: ako selektovan oblik VEC ima bas OVU animaciju pokrenutu, klik je ZAUSTAVLJA
// (dugme se vraca u pocetnu boju) umjesto da pokusa pokrenuti novu.
// VISE OBICNIH PONASANJA ODJEDNOM: za razliku od Special Animations, ovih pet dugmica se
// SLOBODNO KOMBINUJU na istom obliku (npr. Move + Rotate + Scale sve odjednom) - blokira se
// SAMO ako je oblik trenutno zauzet nekom Special animacijom (Gravity/Size Sort/itd), jer
// bi se tu pozicija/transformacija direktno sudarala.
function startBehaviorOnSelected(behavior) {
  const shape = selected;
  const hint  = document.getElementById('anim-hint');

  if (shape) {
    const existing = activeAnimations.find(a => a.shape === shape && a.behavior === behavior);
    if (existing) { playSound('basic'); stopAnimation(existing.id); return; }
  }

  if (!shape || isShapeAnimatingSpecial(shape)) {
    // Nema validnog oblika za animiranje - kratko zatreperi hint umjesto da se nesto pokrene
    if (hint) {
      hint.textContent = !shape ? '👆 Tap a shape first!' : 'That shape can\u2019t be animated!';
      hint.classList.add('anim-hint-alert');
      setTimeout(() => {
        hint.textContent = '👆 Select a shape, then pick how it moves:';
        hint.classList.remove('anim-hint-alert');
      }, 1400);
    }
    return;
  }
  playSound('basic');
  startAnimation(shape, behavior);
}

function behaviorLabel(behavior) {
  return {
    move: '↔️ Move', rotate: '🔄 Rotate', scale: '📏 Scale', flipx: '↕️ X-Spin', flipy: '↔️ Y-Spin', twinkle: '✨ Twinkle',
    gravity: '🌍 Gravity', sizesort: '📊 Size Sort', collision: '💥 Collision', count: '🔢 Count With Me', colorlearn: '🎨 Learn Colors', letters: '🔤 Learn Letters',
  }[behavior] || behavior;
}

// Pokrece animaciju za dati oblik/ponasanje i dodaje je u activeAnimations - POSTOJECE
// animacije ostalih oblika NASTAVLJAJU da rade
function startAnimation(shape, behavior) {
  if (!shape || !behavior) return;
  animationStartedThisChallenge = true; // Pratimo za Challenge Mode zadatak

  const entry = {
    id: animIdCounter++,
    shape, behavior,
    vx: 0, vy: 0, scaleDir: 1,
    baseX: shape.x, baseY: shape.y,
    baseRotation: shape.rotation,
    baseScale: shape.scale,
    baseFlipX: shape.flipX || 0,
    baseFlipY: shape.flipY || 0,
    baseOpacity: shape.opacity ?? 1,
    baseFill: shape.fill,
    baseBorderColor: shape.borderColor,
    baseBorderThickness: shape.borderThickness,
  };

  if (behavior === 'twinkle') {
    entry.twinkleT = Math.random() * Math.PI * 2; // Nasumicna pocetna faza - vise oblika ne trepere sinhronizovano
  }

  if (behavior === 'colorlearn') {
    // Privremena tanka siva ivica - inace bi npr. BIJELA boja bila nevidljiva na
    // bijeloj pozadini canvasa. Original border se vraca kad se animacija zaustavi.
    shape.borderColor     = '#333333';
    shape.borderThickness = Math.max(shape.borderThickness || 0, 3);
  }

  if (behavior === 'move') {
    // Uvijek krece DOLJE prvo, pa ce redom prelaziti dolje->desno->gore->lijevo->dolje...
    // svakih MOVE_DIR_INTERVAL frejmova (vremenski, ne po udaru u ivicu)
    entry.dirIndex   = 0;
    entry.moveTimer  = 0;
    entry.speed      = 3 + Math.random() * 2; // Nasumicna brzina (3-5 px/frame), pravac je fiksan
    entry.vx = MOVE_DIRS[0].vx * entry.speed;
    entry.vy = MOVE_DIRS[0].vy * entry.speed;
  }

  if (behavior === 'gravity') {
    // Pocinje mirno (vy=0) pa gravitacija postepeno ubrzava pad - blagi nasumican
    // pocetni horizontalni "gurnu" da se oblici ne poklapaju kad padaju sa iste visine
    entry.vx = (Math.random() - 0.5) * 3;
    entry.vy = 0;
  }

  if (behavior === 'collision') {
    // Krece u NASUMICNOM pravcu i odbija se od ivica canvasa I od drugih Collision oblika
    entry.speed = 2.5 + Math.random() * 1.5;
    const angle = Math.random() * Math.PI * 2;
    entry.vx = Math.cos(angle) * entry.speed;
    entry.vy = Math.sin(angle) * entry.speed;
  }

  if (behavior === 'sizesort') {
    entry.sizeSortTarget = null; // Popunjava se u updateSizeSortFormation() prvog frejma
  }

  if (behavior === 'count') {
    entry.countTarget = null; // Popunjava se u updateCountFormation() prvog frejma
    // Sve oblike privremeno svodimo na ISTU vizuelnu velicinu (i manju od uobicajene) -
    // brojevi se puno jasnije vide kad su sve "tacke" ujednacene, umjesto da se mijesaju
    // velike i male forme. Originalna skala se vraca automatski pri Stop-u (baseScale).
    const maxDim = Math.max(shape.w, shape.h) || 1;
    shape.scale = COUNT_UNIFORM_SIZE / maxDim;
  }

  if (behavior === 'letters') {
    entry.letterTarget = null; // Popunjava se u updateLetterFormation() prvog frejma
    // Ista logika kao Count With Me - ujednacena velicina da slova budu citljiva
    const maxDim = Math.max(shape.w, shape.h) || 1;
    shape.scale = COUNT_UNIFORM_SIZE / maxDim;
  }

  activeAnimations.push(entry);

  // Ako je oblik koji smo upravo pokrenuli trenutno selektovan, deselektujemo ga da se
  // handle kvadrati ne "vuku" po ekranu dok se krece
  if (selected === shape) deselect();

  addRunningRow(entry);
  syncAnimButtonStates(); // Dugme postaje "aktivno" (druga boja) cim animacija krene

  // VAZNO: zakazujemo preko requestAnimationFrame umjesto direktnog poziva animLoop().
  // Kad se pokrece VISE oblika odjednom (Size Sort/Count With Me/Collision - petlja koja
  // zove startAnimation za svaki oblik redom), direktan poziv bi animLoop() izvrsio
  // SINHRONO odmah nakon PRVOG oblika, dok ostali jos nisu ni dodani u activeAnimations -
  // formacija bi se tada izracunala sa samo 1 oblikom, i ostali bi "zakasnili" do sljedeceg
  // ciklusa. Ovako se prvi frejm izvrsava tek kad SVI oblici iz petlje vec postoje.
  if (!animFrameId) animFrameId = requestAnimationFrame(animLoop);
}

// Dodaje red u listu "trenutno animirano" sa svojim Stop dugmetom
function addRunningRow(entry) {
  const list = document.getElementById('anim-running-list');
  const row = document.createElement('div');
  row.className = 'anim-running-row';
  row.id = `anim-row-${entry.id}`;
  row.innerHTML = `
    <span class="anim-row-label">${behaviorLabel(entry.behavior)}</span>
    <button class="anim-row-stop" title="Stop">⏹</button>
  `;
  row.querySelector('.anim-row-stop').addEventListener('click', () => {
    playSound('basic');
    stopAnimation(entry.id);
  });
  list.appendChild(row);
  updateAnimRunningHighlight();
}

// Potamni red(ove) u listi aktivnih animacija ciji oblik je TRENUTNO selektovan na canvasu,
// da dijete odmah vidi koja animacija pripada obliku koji je kliknulo
function updateAnimRunningHighlight() {
  activeAnimations.forEach(entry => {
    const row = document.getElementById(`anim-row-${entry.id}`);
    if (row) row.classList.toggle('is-selected-shape', entry.shape === selected);
  });
}

// Azurira '.active' izgled SVE dugmadi ponasanja (i pojedinacnih i Special Animations) da
// odgovara STVARNOM stanju - poziva se nakon svakog start/stop animacije i svake promjene
// selekcije, da dugme UVIJEK tacno pokazuje da li je "ukljuceno" ili ne.
function syncAnimButtonStates() {
  // Pojedinacna ponasanja (Move/Rotate/Scale/X-Spin/Y-Spin) - aktivno SAMO ako TRENUTNO
  // selektovan oblik ima bas TU animaciju pokrenutu
  document.querySelectorAll('.abtn-anim').forEach(btn => {
    const isActive = !!(selected && activeAnimations.some(a => a.shape === selected && a.behavior === btn.dataset.b));
    btn.classList.toggle('active', isActive);
  });
  // Special Animations (Gravity/Size Sort/Collision/Count With Me) - aktivno ako POSTOJI BILO KOJA
  // animacija tog tipa (primjenjuju se na sve oblike, ne na pojedinacnu selekciju)
  document.querySelectorAll('.abtn-special').forEach(btn => {
    const isActive = activeAnimations.some(a => a.behavior === btn.dataset.special);
    btn.classList.toggle('active', isActive);
  });
}

// Zaustavlja SAMO jednu konkretnu animaciju (po id-u) - ostale nastavljaju da rade
// Koje osobine oblika svako ponasanje KONTROLISE - kad se animacija zaustavi, vracamo
// SAMO te osobine na pocetnu vrijednost. Ovo je kljucno sada kad VISE obicnih ponasanja
// moze raditi ISTOVREMENO na istom obliku (npr. Move + Rotate) - zaustavljanje Rotate-a
// ne smije "pregaziti" poziciju koju u medjuvremenu pomjera aktivni Move.
const BEHAVIOR_RESET_PROPS = {
  move: ['x', 'y'], rotate: ['rotation'], scale: ['scale'], flipx: ['flipX'], flipy: ['flipY'], twinkle: ['opacity'],
  gravity: ['x', 'y'], sizesort: ['x', 'y'], collision: ['x', 'y'], count: ['x', 'y', 'scale'],
  colorlearn: ['fill', 'borderColor', 'borderThickness'], letters: ['x', 'y', 'scale'],
};

function stopAnimation(id) {
  const idx = activeAnimations.findIndex(a => a.id === id);
  if (idx === -1) return;
  const entry = activeAnimations[idx];

  // Vracamo SAMO osobine koje OVO ponasanje kontrolise (vidi BEHAVIOR_RESET_PROPS gore)
  const shape    = entry.shape;
  const baseVals = { x: entry.baseX, y: entry.baseY, rotation: entry.baseRotation, scale: entry.baseScale, flipX: entry.baseFlipX, flipY: entry.baseFlipY, opacity: entry.baseOpacity, fill: entry.baseFill, borderColor: entry.baseBorderColor, borderThickness: entry.baseBorderThickness };
  const props    = BEHAVIOR_RESET_PROPS[entry.behavior] || Object.keys(baseVals);
  props.forEach(p => { shape[p] = baseVals[p]; });

  activeAnimations.splice(idx, 1);
  const row = document.getElementById(`anim-row-${id}`);
  if (row) row.remove();
  syncAnimButtonStates(); // Dugme se vraca u pocetnu boju cim se animacija zaustavi
  redraw();

  if (activeAnimations.length === 0 && animFrameId) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }
}

// Zaustavlja/uklanja animacije za oblike koji su OBRISANI (bilo kojim putem - Delete, Delete All,
// Undo, gumica...), da ne ostane "duh" animacija koja i dalje pomjera oblik kog vise nema na canvasu
function removeAnimationsForShapes(removedShapes) {
  if (!removedShapes || removedShapes.length === 0) return;
  activeAnimations
    .filter(a => removedShapes.includes(a.shape))
    .map(a => a.id) // Kopiramo id-eve prije brisanja, jer stopAnimation mijenja activeAnimations
    .forEach(id => stopAnimation(id));
}

function animLoop() {
  if (activeAnimations.length === 0) { animFrameId = null; return; }
  updateCountFormation();
  updateSizeSortFormation();
  updateColorLearnFormation();
  updateLetterFormation();
  activeAnimations.forEach(entry => stepAnimation(entry));
  resolveBumperCollisions();
  redraw();
  animFrameId = requestAnimationFrame(animLoop);
}

// Racuna polu-sirinu/polu-visinu oblika (uzima u obzir trenutnu skalu) - za odbijanje od ivica
function shapeHalfExtent(shape) {
  return { hw: (shape.w / 2) * shape.scale, hh: (shape.h / 2) * shape.scale };
}

// Jedan "korak" animacije za JEDNU stavku - mijenja tacno ono polje na obliku koje
// odgovara izabranom ponasanju
function stepAnimation(entry) {
  const shape = entry.shape;
  switch (entry.behavior) {
    case 'move': {
      // Ide pravolinijski MOVE_DIR_INTERVAL frejmova, pa prelazi na SLJEDECI pravac u fiksnom
      // nizu MOVE_DIRS (dolje -> desno -> gore -> lijevo -> dolje...), bez obzira na ivice.
      // Ivice canvasa samo zadrzavaju oblik unutra (klizi duz zida) dok ne dodje na red promjena.
      const { hw, hh } = shapeHalfExtent(shape);
      shape.x += entry.vx;
      shape.y += entry.vy;
      shape.x = Math.min(Math.max(shape.x, hw), canvas.width  - hw);
      shape.y = Math.min(Math.max(shape.y, hh), canvas.height - hh);

      entry.moveTimer++;
      if (entry.moveTimer >= MOVE_DIR_INTERVAL) {
        entry.moveTimer = 0;
        entry.dirIndex  = (entry.dirIndex + 1) % MOVE_DIRS.length;
        const d = MOVE_DIRS[entry.dirIndex];
        entry.vx = d.vx * entry.speed;
        entry.vy = d.vy * entry.speed;
      }
      break;
    }
    case 'rotate':
      // Kontinuirana rotacija u mjestu (0-360, pa ispocetka)
      shape.rotation = (shape.rotation + 2.5) % 360;
      break;
    case 'scale':
      // Skaliranje naprijed-nazad izmedju 50% i 160%
      shape.scale += 0.012 * entry.scaleDir;
      if (shape.scale >= 1.6) { shape.scale = 1.6; entry.scaleDir = -1; }
      if (shape.scale <= 0.5) { shape.scale = 0.5; entry.scaleDir = 1; }
      break;
    case 'flipx':
      // Kontinuirano "okretanje" oko X-ose (isti efekat kao X-Axis Spin slajder u Properties)
      shape.flipX = ((shape.flipX || 0) + 3) % 360;
      break;
    case 'flipy':
      // Kontinuirano "okretanje" oko Y-ose (isti efekat kao Y-Axis Spin slajder u Properties)
      shape.flipY = ((shape.flipY || 0) + 3) % 360;
      break;
    case 'twinkle':
      // Nezno "treperi" - providnost glatko osciluje izmedju 0.3 i 1 (sinusni talas),
      // svaki oblik krece sa nasumicnom fazom pa vise oblika ne trepere sinhronizovano
      entry.twinkleT += 0.06;
      shape.opacity = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(entry.twinkleT));
      break;
    case 'colorlearn':
      // Nema po-frejm kretanja - boja se mijenja u updateColorLearnFormation() svakih
      // COLOR_LEARN_CYCLE_INTERVAL frejmova, za SVE oblike odjednom
      break;
    case 'gravity': {
      // Gravitacija: vy se svakim frejmom malo povecava (ubrzanje nadole), kao pravi pad
      const { hw, hh } = shapeHalfExtent(shape);
      entry.vy += GRAVITY;
      shape.x  += entry.vx;
      shape.y  += entry.vy;

      // Odbijanje od lijevog/desnog zida - brzina se obrne i smanji (gubitak energije)
      if (shape.x - hw <= 0)            { shape.x = hw;                 entry.vx = Math.abs(entry.vx) * BOUNCE_DAMPING; }
      if (shape.x + hw >= canvas.width) { shape.x = canvas.width - hw;  entry.vx = -Math.abs(entry.vx) * BOUNCE_DAMPING; }

      // Odbijanje od plafona
      if (shape.y - hh <= 0) { shape.y = hh; entry.vy = Math.abs(entry.vy) * BOUNCE_DAMPING; }

      // Odbijanje od poda - svaki odskok slabiji, dok se konacno ne "smiri" na podu
      if (shape.y + hh >= canvas.height) {
        shape.y = canvas.height - hh;
        entry.vy = -Math.abs(entry.vy) * BOUNCE_DAMPING;
        if (Math.abs(entry.vy) < 1.5) entry.vy = 0; // Suzbija beskonacno sitno "drhtanje"
        entry.vx *= 0.98; // Blago trenje po podu
      }
      break;
    }
    case 'sizesort': {
      // Nezno "klizi" ka svojoj ciljnoj tacki u redu (sortirano po velicini) -
      // entry.sizeSortTarget azurira updateSizeSortFormation() svaki frejm iz animLoop
      if (!entry.sizeSortTarget) break;
      shape.x += (entry.sizeSortTarget.x - shape.x) * 0.06;
      shape.y += (entry.sizeSortTarget.y - shape.y) * 0.06;
      break;
    }
    case 'collision': {
      // Nasumican pravac, odbija se od zidova I od DRUGIH Collision oblika (resolveBumperCollisions)
      const { hw, hh } = shapeHalfExtent(shape);
      shape.x += entry.vx;
      shape.y += entry.vy;
      if (shape.x - hw <= 0)             { shape.x = hw;                 entry.vx = Math.abs(entry.vx); }
      if (shape.x + hw >= canvas.width)  { shape.x = canvas.width - hw;  entry.vx = -Math.abs(entry.vx); }
      if (shape.y - hh <= 0)             { shape.y = hh;                 entry.vy = Math.abs(entry.vy); }
      if (shape.y + hh >= canvas.height) { shape.y = canvas.height - hh; entry.vy = -Math.abs(entry.vy); }
      break;
    }
    case 'count': {
      // Nezno "klizi" ka svojoj ciljnoj tacki u trenutnom broju (dot-matrix formacija) -
      // entry.countTarget azurira updateCountFormation() svaki frejm iz animLoop
      if (!entry.countTarget) break;
      shape.x += (entry.countTarget.x - shape.x) * 0.08;
      shape.y += (entry.countTarget.y - shape.y) * 0.08;
      break;
    }
    case 'letters': {
      // Isto kao 'count', samo za trenutno slovo (dot-matrix formacija A-Z) -
      // entry.letterTarget azurira updateLetterFormation() svaki frejm iz animLoop
      if (!entry.letterTarget) break;
      shape.x += (entry.letterTarget.x - shape.x) * 0.08;
      shape.y += (entry.letterTarget.y - shape.y) * 0.08;
      break;
    }
  }
}
