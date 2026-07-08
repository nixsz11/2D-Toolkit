//EXERCISE MODE - glavna logika
// Ucitava tip vjezbe iz URL parametra (?type=dots/rotate/resize/flip/half) i vodi
// dijete kroz niz vjezbi te kategorije, jednu po jednu, automatski.
// Lijevi/desni panel se dinamicki popunjavaju ovisno o kategoriji (npr. Pen+boja za dots).

const canvas = document.getElementById('ex-canvas');
const ctx    = canvas.getContext('2d');

// Mijenjamo velicinu canvasa kada se promijeni velicina prozora - veci nego u glavnoj app
// jer Exercise nema Shapes listu sa strane (samo Pen/Eraser ili slidere, ovisno o kategoriji)
function resizeCanvas() {
  const wrap = canvas.parentElement;
  canvas.width  = Math.min(wrap.clientWidth  - 40, 1100);
  canvas.height = Math.min(wrap.clientHeight - 40, 760);
  redraw();
}
window.addEventListener('resize', resizeCanvas);

//ZVUCNI EFEKTI - reciklujemo iste fajlove kao u glavnoj aplikaciji
function playSound(sfx) {
  try {
    const audio = new Audio(`assets/audio/${sfx}.mp3`);
    audio.volume = 0.5;
    audio.play().catch(() => {});
  } catch (e) {}
}

//====================================================================================
// ZVUK - CITANJE TEKSTA NAGLAS (Web Speech API - ugradjeno u browser, radi bez interneta)
//====================================================================================
let ttsVoice = null;
function pickKidVoice() {
  if (!window.speechSynthesis) return;
  const voices = window.speechSynthesis.getVoices();
  const isFemale = v => /female/i.test(v.name);
  const isMale   = v => !isFemale(v) && /male|david|mark|guy|daniel|alex\b|fred\b|george|james|ryan|thomas/i.test(v.name);
  ttsVoice = voices.find(v => /en/i.test(v.lang) && isMale(v))
          || voices.find(v => /en/i.test(v.lang) && !isFemale(v))
          || voices.find(v => /en/i.test(v.lang))
          || voices[0] || null;
}
if (window.speechSynthesis) {
  pickKidVoice();
  window.speechSynthesis.onvoiceschanged = pickKidVoice;
}

let currentSpeakBtn = null;
let musicPausedForSpeech = false; // Pratimo da li smo MI pauzirali muziku (da je ne pokrenemo ako je dijete samo iskljucilo)

// Cita dati tekst naglas. btn (opciono) dobija '.speaking' klasu dok traje citanje.
function speakText(text, btn) {
  if (!window.speechSynthesis || !text) return;
  window.speechSynthesis.cancel();
  if (currentSpeakBtn) currentSpeakBtn.classList.remove('speaking');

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
  utter.rate  = 0.92;
  utter.pitch = 1.15;
  if (ttsVoice) utter.voice = ttsVoice;

  const clearBtn = () => { if (btn) btn.classList.remove('speaking'); if (currentSpeakBtn === btn) currentSpeakBtn = null; };
  utter.onend   = () => { clearBtn(); resumeMusicAfterSpeech(); };
  utter.onerror = () => { clearBtn(); resumeMusicAfterSpeech(); };
  if (btn) { currentSpeakBtn = btn; btn.classList.add('speaking'); }

  window.speechSynthesis.speak(utter);
}

// Koristi se na KLIK dugmadi: ako je BAS ovo dugme trenutno ono koje prica, klik ga
// PREKIDA (bez ponovnog pokretanja). Ako nije - ili se ponovo klikne kasnije - normalno
// pokrece citanje od pocetka.
function speakToggle(text, btn) {
  if (btn && currentSpeakBtn === btn && window.speechSynthesis && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    return;
  }
  speakText(text, btn);
}

// Delegirani klik za sva "🔊 procitaj naglas" dugmad pored ex-info-text blokova
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.ex-speak-btn');
  if (!btn) return;
  e.stopPropagation();
  playSound('basic');
  const textEl = btn.closest('.ex-info-box')?.querySelector('.ex-info-text');
  if (textEl) speakToggle(textEl.textContent, btn);
});

//POZADINSKA MUZIKA - ista logika kao u glavnoj aplikaciji (script.js): pokrece se
// na prvu interakciju korisnika sa stranicom (klik/tipka), sto efektivno znaci
// "cim se odabere vjezba" jer je exercise.html vec ucitan za taj mod.
const music    = document.getElementById('bg-music');
const musicBtn = document.getElementById('btn-music');
music.volume   = 0.35;
let musicOn = false;
let started = false;

function startMusic() {
  if (started) return;
  started = true;
  music.play().then(() => {
    musicOn = true;
    musicBtn.textContent = '🎵 Music';
  }).catch(() => {
    started = false; // Ako browser blokira, dozvoljavamo ponovni pokušaj
  });
}

['pointerdown', 'keydown'].forEach(evt => {
  document.addEventListener(evt, startMusic);
});

musicBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  playSound('basic');
  if (!started) {
    startMusic();
    return;
  }
  if (musicOn) {
    music.pause();
    musicOn = false;
    musicBtn.textContent = '🔇 Music';
  } else {
    music.play();
    musicOn = true;
    musicBtn.textContent = '🎵 Music';
  }
});

//RACUNANJE POZICIJE DODIRA/MISA NA CANVASU
function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  const src  = e.touches ? e.touches[0] : e;
  return { x: src.clientX - rect.left, y: src.clientY - rect.top };
}

// Ista paleta boja kao u glavnoj aplikaciji (Pen panel)
const SWATCHES = [
  '#ff6b6b','#ff8e53','#ffd93d','#6bcb77','#4d96ff',
  '#c77dff','#f72585','#3a86ff','#06d6a0','#000000',
];

//UCITAVANJE TIPA VJEZBE IZ URL-A
const exerciseType = new URLSearchParams(window.location.search).get('type') || 'dots';

// Meta-podaci po kategoriji - ikona, naziv, podrazumijevana instrukcija
const EXERCISE_META = {
  name:   { icon: '🔤', title: "What's My Name?",  instruction: 'Can you name the shape?' },
  dots:   { icon: '🔗', title: 'Follow the Trail',  instruction: 'Trace the dots in order to make the shape!' },
  bigger: { icon: '🔍', title: 'Tiny to Giant',     instruction: 'Click the shapes in size order!' },
  rotate: { icon: '🔄', title: 'Spin to Win',       instruction: 'Use the slider to match the shape\'s angle!' },
  resize: { icon: '📏', title: 'Perfect Fit',       instruction: 'Make the shape just the right size!' },
  flip:   { icon: '🪞', title: 'Flip It',           instruction: 'Spin the shape around to match!' },
  half:   { icon: '🧩', title: 'Mirror Magic',      instruction: 'Finish the other side to match!' },
};

const meta = EXERCISE_META[exerciseType] || EXERCISE_META.dots;
document.getElementById('exercise-title-badge').textContent = `${meta.icon} ${meta.title}`;

//STANJE TRENUTNE VJEZBE
let currentIndex    = 0;
let exerciseList    = [];
let hintsLeft       = 3;
let exerciseResults = [];
let autoAdvanceTimer = null; // Handle za clearTimeout ako korisnik brzo klikne Back

// ── ZAJEDNICKE KOMPONENTE DESNOG PANELA ──────────────────────────────────────
// Svaki exercise renderRightPanel poziva ovu funkciju na KRAJU da doda hint + progress u panel.
// opts.showCheck: true da doda "✅ Check" dugme ispod Hint dugmeta (koriste ga
// resize/rotate/half - vjezbe koje se ne zavrsavaju automatski, nego tek kad
// dijete samo potvrdi da je gotovo). opts.onCheck: funkcija koja se poziva na klik.
function renderPanelFooter(container, opts = {}) {
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="panel-divider"></div>
    <div class="prop-group" style="gap:8px;">
      <div class="ex-progress-dots" id="exercise-progress-steps"></div>
      <button class="cbtn cbtn-hint" id="btn-ex-hint" ${hintsLeft <= 0 ? 'disabled' : ''}>
        💡 Hint (${hintsLeft} left)
      </button>
      ${opts.showCheck ? `<button class="cbtn cbtn-check" id="btn-ex-check">✅ Check</button>` : ''}
    </div>
  `;
  container.appendChild(div);
  renderProgressSteps();
  document.getElementById('btn-ex-hint').addEventListener('click', () => {
    if (hintsLeft <= 0) return;
    playSound('basic');
    hintsLeft--;
    renderSidePanels(); // Refresh da se ažurira broj hintova
    const ex = exerciseList[currentIndex];
    if (ex && ex.triggerHint) ex.triggerHint();
    if (ex && ex.hint && opts.speakHint !== false) speakText(ex.hint, document.getElementById('btn-ex-hint')); // Cita hint naglas (osim ako je iskljuceno za ovu vjezbu)
  });
  if (opts.showCheck) {
    const checkBtn = document.getElementById('btn-ex-check');
    checkBtn.addEventListener('click', () => {
      if (autoAdvanceTimer) return;
      playSound('basic');
      checkBtn.disabled = true;
      document.getElementById('btn-ex-hint').disabled = true;
      opts.onCheck();
    });
  }
}

// ── PROGRESS DOTS ─────────────────────────────────────────────────────────────
function renderProgressSteps() {
  const wrap = document.getElementById('exercise-progress-steps');
  if (!wrap) return;
  wrap.innerHTML = '';
  exerciseList.forEach((_, i) => {
    const dot = document.createElement('div');
    dot.className = 'ex-progress-dot';
    if (i < currentIndex)  dot.classList.add(exerciseResults[i] ? 'done' : 'wrong');
    if (i === currentIndex) dot.classList.add('active');
    wrap.appendChild(dot);
  });
}

// ── NAVIGACIJA ────────────────────────────────────────────────────────────────
function goToExercise(i) {
  if (i >= exerciseList.length) { showDoneOverlay(); return; }
  if (autoAdvanceTimer) { clearTimeout(autoAdvanceTimer); autoAdvanceTimer = null; }
  currentIndex = i;
  exerciseList[currentIndex].setup();
  renderSidePanels();
  redraw();
  // Glasno cita zadatak cim se ucita nova vjezba (svaki novi task u nizu, ne samo prvi)
  const ex = exerciseList[currentIndex];
  const taskText = ex.instruction || meta.instruction;
  if (taskText) speakText(taskText, document.getElementById('btn-ex-task-info'));
}

// Poziva se kad je vjezba gotova (tacno ili netacno). Boji dot i ceka 3s.
function nextExercise(wasCorrect, delay = 2000) {
  exerciseResults[currentIndex] = wasCorrect;
  const wrap = document.getElementById('exercise-progress-steps');
  if (wrap) {
    const dotEl = wrap.children[currentIndex];
    if (dotEl) {
      dotEl.classList.remove('active');
      dotEl.classList.add(wasCorrect ? 'done' : 'wrong', 'pop');
    }
  }
  // Cistimo eventualni prethodni tajmer prije zakazivanja novog - sprjecava da vise
  // "stackovanih" poziva (npr. od vise pointermove eventova) preskoci vise vjezbi odjednom.
  if (autoAdvanceTimer) clearTimeout(autoAdvanceTimer);
  autoAdvanceTimer = setTimeout(() => goToExercise(currentIndex + 1), delay);
}

// ── DONE OVERLAY ──────────────────────────────────────────────────────────────
function showDoneOverlay() {
  const total   = exerciseList.length;
  const correct = exerciseResults.filter(r => r === true).length;
  const ratio   = total > 0 ? correct / total : 0;
  let emoji, title, level;
  if (ratio === 1)      { emoji = '🏆'; title = 'Perfect!';     level = "You're a Shape Master! 🌟"; }
  else if (ratio >= .7) { emoji = '🎉'; title = 'Great Job!';   level = "You're getting really good at this!"; }
  else if (ratio >= .4) { emoji = '👍'; title = 'Nice Try!';    level = "Keep practicing - you're on your way!"; }
  else                  { emoji = '💪'; title = 'Good Effort!'; level = 'Practice makes perfect - try again soon!'; }
  document.getElementById('exercise-done-emoji').textContent = emoji;
  document.getElementById('exercise-done-title').textContent = title;
  document.getElementById('exercise-done-score').textContent = `${correct}/${total}`;
  document.getElementById('exercise-done-sub').textContent   = level;
  document.getElementById('exercise-done-overlay').style.display = 'flex';
}

document.getElementById('btn-exercise-done-close').addEventListener('click', () => {
  window.location.href = 'exercise-select.html';
});


//GLAVNI REDRAW - delegira na trenutnu vjezbu njenu draw funkciju
function redraw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (exerciseList[currentIndex] && exerciseList[currentIndex].draw) {
    exerciseList[currentIndex].draw();
  }
}

//GLOBALNI POINTER EVENTI - registrovani SAMO JEDNOM, delegiraju na trenutno aktivnu vjezbu.
//(Ranije je svaka vjezba registrovala svoj listener na canvas, pa su svi ostajali aktivni
//istovremeno i mutirali pogresno stanje - ovo je ispravan, jedinstveni dispatcher.)
canvas.addEventListener('pointerdown', e => {
  const ex = exerciseList[currentIndex];
  if (ex && ex.onDown) ex.onDown(e);
});
canvas.addEventListener('pointermove', e => {
  const ex = exerciseList[currentIndex];
  if (ex && ex.onMove) ex.onMove(e);
});
window.addEventListener('pointerup', () => {
  const ex = exerciseList[currentIndex];
  if (ex && ex.onUp) ex.onUp();
});

// ── ZADATAK NA VRHU DESNOG PANELA ─────────────────────────────────────────────
// Kratak opis TRENUTNOG zadatka, uvijek na vrhu desnog panela, sa "?" dugmetom
// (isti prop-info-btn mehanizam kao ostali tooltipovi) koje na klik ponovo
// procita zadatak naglas i prikaze ga u malom oblacicu iznad dugmeta.
function renderTaskInfo(container, ex) {
  if (!ex) return;
  const text = ex.instruction || meta.instruction;
  if (!text) return;
  const div = document.createElement('div');
  div.className = 'prop-group ex-task-group';
  div.innerHTML = `
    <div class="prop-label">🎯 Your Task <span class="prop-info-wrap"><button class="prop-info-btn" id="btn-ex-task-info" data-tip="${text.replace(/"/g, '&quot;')}">?</button></span></div>
    <div class="ex-task-text">${text}</div>
  `;
  container.appendChild(div);
  const divider = document.createElement('div');
  divider.className = 'panel-divider';
  container.appendChild(divider);
}

//PANELI - svaka kategorija definise svoj renderLeftPanel/renderRightPanel (ili se ostave prazni)
function renderSidePanels() {
  const left  = document.getElementById('ex-left-panel');
  const right = document.getElementById('ex-right-panel');
  left.innerHTML  = '';
  right.innerHTML = '';
  const ex = exerciseList[currentIndex];
  renderTaskInfo(right, ex);
  if (ex && ex.renderLeftPanel)  ex.renderLeftPanel(left);
  if (ex && ex.renderRightPanel) ex.renderRightPanel(right);
}

//══════════════════════════════════════════════════════════════
// KATEGORIJA: CONNECT THE DOTS
//══════════════════════════════════════════════════════════════
// Dijete koristi PRAVU olovku (Pen alat, isti mehanizam kao u glavnoj aplikaciji) da
// povuce liniju kroz tacke pravim redom. Bira boju i debljinu olovke u desnom panelu.
// Mix vjezbi: neke su prepoznatljivi oblici, neke su slobodne putanje od ivice do ivice.

// Oblici (tacke u relativnim 0-1 koordinatama) - closed:true znaci da se linija mora vratiti na pocetnu tacku
const DOTS_SHAPES_LIST = [
  { name: 'Triangle',  icon: '🔺', closed: true,  hint: 'A triangle has 3 corners - connect them, then go back to dot 1!', points: [[0.5,0.15],[0.85,0.8],[0.15,0.8]] },
  { name: 'Square',    icon: '🟦', closed: true,  hint: 'A square has 4 equal corners - go around and back to dot 1!',    points: [[0.25,0.2],[0.75,0.2],[0.75,0.7],[0.25,0.7]] },
  { name: 'Star',      icon: '⭐', closed: true,  hint: 'Follow the numbers one by one - the star has lots of points!',  points: [[0.5,0.08],[0.61,0.38],[0.93,0.38],[0.67,0.58],[0.78,0.88],[0.5,0.7],[0.22,0.88],[0.33,0.58],[0.07,0.38],[0.39,0.38]] },
  { name: 'Diamond',   icon: '🔶', closed: true,  hint: 'A diamond is like a square standing on its corner!',            points: [[0.5,0.1],[0.85,0.5],[0.5,0.9],[0.15,0.5]] },
  { name: 'Pentagon',  icon: '🏠', closed: true,  hint: 'A pentagon has 5 sides - like a little house shape!',           points: [[0.5,0.08],[0.88,0.4],[0.72,0.88],[0.28,0.88],[0.12,0.4]] },
  { name: 'Hexagon',   icon: '🔷', closed: true,  hint: 'A hexagon has 6 equal sides, all the way around!',              points: [[0.5,0.08],[0.85,0.28],[0.85,0.7],[0.5,0.9],[0.15,0.7],[0.15,0.28]] },
  { name: 'Heart',     icon: '💖', closed: true,  hint: 'Trace the two bumps on top, then come down to a point!',        points: [[0.5,0.3],[0.7,0.1],[0.9,0.32],[0.5,0.85],[0.1,0.32],[0.3,0.1]] },
  { name: 'Cross',     icon: '➕', closed: true,  hint: 'A cross has lots of corners - go slow and follow each number!',  points: [[0.4,0.1],[0.6,0.1],[0.6,0.35],[0.85,0.35],[0.85,0.55],[0.6,0.55],[0.6,0.9],[0.4,0.9],[0.4,0.55],[0.15,0.55],[0.15,0.35],[0.4,0.35]] },
  { name: 'Arrow',     icon: '➡️', closed: true,  hint: 'The arrow points to the right - follow the tip and the tail!',  points: [[0.1,0.4],[0.55,0.4],[0.55,0.2],[0.9,0.5],[0.55,0.8],[0.55,0.6],[0.1,0.6]] },
  { name: 'Boat',      icon: '⛵', closed: true,  hint: 'Start at the top of the sail and go all the way around the boat!', points: [[0.5,0.08],[0.78,0.52],[0.85,0.75],[0.5,0.9],[0.15,0.75],[0.22,0.52]] },
  { name: 'Cloud',     icon: '☁️', closed: true,  hint: 'Follow the bumps over the top, then go straight across the bottom!', points: [[0.2,0.55],[0.15,0.4],[0.28,0.3],[0.35,0.35],[0.4,0.22],[0.6,0.22],[0.68,0.35],[0.8,0.3],[0.88,0.42],[0.82,0.55]] },
  { name: 'Lightning', icon: '⚡', closed: true,  hint: 'Zigzag down sharply, like a real bolt of lightning!', points: [[0.55,0.05],[0.25,0.5],[0.45,0.5],[0.35,0.95],[0.75,0.45],[0.55,0.45]] },
];
// Slobodne putanje "od ivice do ivice" - closed:false, ne treba se vracati na pocetak
const DOTS_PATHS_LIST = [
  { name: 'Zigzag Path',   icon: '⚡', closed: false, hint: 'Just hop from dot to dot in order - no need to close the path!', points: [[0.08,0.2],[0.32,0.75],[0.56,0.2],[0.8,0.75],[0.95,0.3]] },
  { name: 'Wavy Path',     icon: '🌊', closed: false, hint: 'Glide smoothly from one dot to the next, like a wave!',          points: [[0.06,0.5],[0.27,0.18],[0.5,0.5],[0.73,0.82],[0.95,0.5]] },
  { name: 'Staircase Path',icon: '🪜', closed: false, hint: 'Go straight across, then straight down, like stairs!',          points: [[0.08,0.85],[0.3,0.85],[0.3,0.6],[0.52,0.6],[0.52,0.35],[0.74,0.35],[0.74,0.1],[0.95,0.1]] },
  { name: 'Spiral Path',   icon: '🌀', closed: false, hint: 'Start in the middle and slowly curl your way outward!',         points: [[0.5,0.5],[0.5,0.3],[0.72,0.3],[0.72,0.65],[0.32,0.65],[0.32,0.18],[0.88,0.18]] },
  { name: 'Bridge Path',   icon: '🌉', closed: false, hint: 'Go from one side of the canvas all the way to the other!',      points: [[0.05,0.7],[0.25,0.3],[0.5,0.2],[0.75,0.3],[0.95,0.7]] },
  { name: 'Bouncy Path',    icon: '🏀', closed: false, hint: 'Bounce up and down like a ball as you move across!',           points: [[0.06,0.3],[0.22,0.8],[0.38,0.3],[0.54,0.8],[0.7,0.3],[0.86,0.8]] },
];

// Bira NASUMICAN podskup vjezbi za ovu rundu - mix oblika i slobodnih putanja, da se ne ponavlja isti redoslijed svaki put
function pickRandomDotsRound(count = 6) {
  function shuffle(arr) { return [...arr].sort(() => Math.random() - 0.5); }
  const shapes = shuffle(DOTS_SHAPES_LIST);
  const paths  = shuffle(DOTS_PATHS_LIST);
  // Garantujemo bar 2 slobodne putanje u rundi, ostatak popunjavamo oblicima
  const pathCount  = Math.min(2, paths.length);
  const shapeCount = count - pathCount;
  const picked = shuffle([...shapes.slice(0, shapeCount), ...paths.slice(0, pathCount)]);
  return picked;
}

function buildDotsExercises() {
  // Zajednicko stanje olovke (boja/debljina) - deli se izmedju svih dots vjezbi, kao u glavnoj app
  const penState = { color: SWATCHES[0], size: 8, tool: 'pen' };
  const round = pickRandomDotsRound(6); // Nasumicna runda - 6 vjezbi, drugaciji izbor/redoslijed svaki put

  return round.map(shapeData => {
    let traced      = [];      // Sve tacke koje je dijete povuklo (za crtanje stvarne linije olovkom)
    let confirmedPoints = [];  // RULER MOD - samo POTVRDJENE (pogodjene) tacke; live segment do prsta se dodaje svaki frame
    let hitNext     = 0;       // Index slijedece tacke koju treba pogoditi (redoslijed bitan)
    let drawing     = false;
    let showHintLine = false;  // Da li trenutno prikazujemo isprekidanu hint liniju do sljedece tacke
    let finished    = false;   // Sprjecava da se nextExercise pozove vise puta (npr. dok dijete
                                // i dalje vuce prst/mis preko zadnje tacke poslije zavrsetka)

    function dotPositions() {
      const pad = 70;
      return shapeData.points.map(([rx, ry]) => ({
        x: pad + rx * (canvas.width  - pad * 2),
        y: pad + ry * (canvas.height - pad * 2),
      }));
    }

    // Niz META koje dijete treba pogoditi redom. Za zatvorene oblike (trougao/kvadrat/zvijezda)
    // dodajemo JOS JEDNU metu na kraju - povratak na pocetnu tacku - da se oblik stvarno zatvori.
    function targetPositions() {
      const dots = dotPositions();
      return shapeData.closed ? [...dots, dots[0]] : dots;
    }

    function setup() {
      traced       = [];
      confirmedPoints = [];
      hitNext      = 0;
      drawing      = false;
      showHintLine = false;
      finished     = false;
    }

    function draw() {
      const dots    = dotPositions();
      const targets = targetPositions();
      // Prava olovka - linija koju je dijete povuklo, u njegovoj odabranoj boji/debljini
      if (traced.length > 1) {
        ctx.beginPath();
        ctx.strokeStyle = penState.color;
        ctx.lineWidth   = penState.size;
        ctx.lineCap     = 'round';
        ctx.lineJoin    = 'round';
        ctx.moveTo(traced[0].x, traced[0].y);
        for (let i = 1; i < traced.length; i++) ctx.lineTo(traced[i].x, traced[i].y);
        ctx.stroke();
      }
      // HINT - isprekidana narandzasta linija od PRETHODNE do SLJEDECE mete, da dijete samo
      // pronadje smjer. Ako jos nije pogodjena ni jedna tacka, nema "prethodne" pa umjesto
      // linije nacrtamo pulsirajuci krug oko prve tacke (jasno "pocni ovdje").
      // Na zadnjem koraku (zatvaranje oblika) hint linija ide od posljednje do prve tacke.
      if (showHintLine && hitNext < targets.length) {
        if (hitNext === 0) {
          const first = targets[0];
          ctx.save();
          ctx.beginPath();
          ctx.arc(first.x, first.y, 30, 0, Math.PI * 2);
          ctx.strokeStyle = '#ff8c42';
          ctx.lineWidth = 4;
          ctx.setLineDash([6, 6]);
          ctx.stroke();
          ctx.restore();
        } else {
          const from = targets[hitNext - 1];
          const to   = targets[hitNext];
          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([10, 8]);
          ctx.strokeStyle = '#ff8c42';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
          ctx.restore();
        }
      }
      // Tacke - brojevi u krugovima: zelene (pogodjene), narandzaste (sljedeca), bijele (buduce)
      dots.forEach((p, i) => {
        const isHit  = i < hitNext;
        // Tacka 1 na zatvorenom obliku ostaje "aktivna" (narandzasta) i nakon prvog pogotka,
        // dok se oblik stvarno ne zatvori (jer je i finalna meta)
        const isNext = (i === hitNext) || (shapeData.closed && i === 0 && hitNext === dots.length);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
        ctx.fillStyle = isHit && !isNext ? '#6bcb77' : (isNext ? '#ff8c42' : '#fff');
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = (isHit || isNext) ? '#fff' : '#ffd9a8';
        ctx.stroke();
        ctx.fillStyle = (isHit || isNext) ? '#fff' : '#ffb347';
        ctx.font = 'bold 19px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(i + 1, p.x, p.y);
      });
    }

    function tryHitDot(x, y) {
      const targets = targetPositions();
      if (hitNext >= targets.length) return;
      const target = targets[hitNext];
      if (Math.hypot(x - target.x, y - target.y) <= 34) {
        hitNext++;
        // Hint je bio SAMO za ovu jednu akciju - cim je odradjena, odmah se gasi (ne
        // ceka da istekne 3s tajmer, i ne "preskace" da pomogne i za sljedeci korak)
        showHintLine = false;
        // "Zalijepimo" liniju tacno na tacku za uredan izgled. Ruler mod cuva potvrdjene
        // tacke odvojeno (svaki segment izmedju njih ce biti savrseno prav), Pen mod
        // nastavlja da dodaje direktno u vec postojeci (drhtavi, rukom crtan) trag
        if (penState.tool === 'ruler') confirmedPoints.push({ x: target.x, y: target.y });
        else                           traced.push({ x: target.x, y: target.y });
      }
    }

    function onDown(e) {
      if (penState.tool !== 'pen' && penState.tool !== 'ruler') return; // Eraser ne crta
      drawing = true;
      const { x, y } = getPos(e);
      tryHitDot(x, y); // Provjeravamo odmah - ruler mod radi i na sam klik, bez povlacenja
      if (penState.tool === 'ruler') {
        // Anchor tacku postavljamo SAMO ako klik NIJE pogodio nijednu tacku i jos nista
        // nije potvrdjeno (prvi promasaj) - ako JESTE pogodio, tryHitDot je vec ubacio
        // tacnu poziciju tacke, pa ne treba dodatna "sirova" tacka klika
        if (confirmedPoints.length === 0) confirmedPoints = [{ x, y }];
        traced = [...confirmedPoints]; // Odmah prikazi liniju i bez pomjeranja/povlacenja
      }
      redraw();
    }
    function onMove(e) {
      if (!drawing) return;
      const { x, y } = getPos(e);
      if (penState.tool === 'ruler') {
        // UVIJEK prava linija: potvrdjene tacke + jedan prav segment do trenutne pozicije prsta/misa
        traced = [...confirmedPoints, { x, y }];
      } else {
        traced.push({ x, y });
      }
      tryHitDot(x, y);
      redraw();
    }
    function onUp() { drawing = false; }

    // LIJEVI PANEL - Pen i Eraser dugmici, identican vizuelni stil kao u glavnoj aplikaciji
    function renderLeftPanel(container) {
      container.innerHTML = `
        <div class="panel-title">Tools</div>
        <div class="ex-tools-row">
          <button class="tool-btn pen-btn ${penState.tool === 'pen' ? 'active' : ''}" id="ex-btn-pen">
            <div class="shape-icon">✏️</div>
            <div class="label">PEN</div>
          </button>
          <button class="tool-btn ruler-btn ${penState.tool === 'ruler' ? 'active' : ''}" id="ex-btn-ruler">
            <div class="shape-icon">📏</div>
            <div class="label">RULER PEN</div>
          </button>
          <button class="tool-btn eraser-btn" id="ex-btn-eraser">
            <div class="shape-icon">🧽</div>
            <div class="label">START OVER</div>
          </button>
        </div>
        <div class="ex-info-box">
          <div class="ex-info-visual ex-dots-demo">
            <svg viewBox="0 0 90 50">
              <path class="ex-dots-line" d="M10,40 L45,10 L80,40" stroke="#6bcb77" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              <circle cx="10" cy="40" r="5" fill="#ff8c42"/>
              <circle cx="45" cy="10" r="5" fill="#ff8c42"/>
              <circle cx="80" cy="40" r="5" fill="#ff8c42"/>
            </svg>
          </div>
                    <div class="ex-info-speak-wrap"><button class="ex-speak-btn" title="Read this out loud">🔊</button></div>
          <div class="ex-info-text">A little turtle 🐢  wants to visit her friends the ant 🐜, the bee 🐝 and the bird 🐦 — but she doesn't know the way! If you connect them with a line, in the correct order, the turtle finds her path... and surprise — the path she walked draws a whole shape! That's the big secret: every shape is just dots holding hands, one after another, like stepping stones across a river.</div>
        </div>
      `;
      document.getElementById('ex-btn-pen').addEventListener('click', () => {
        penState.tool = 'pen';
        renderSidePanels();
      });
      document.getElementById('ex-btn-ruler').addEventListener('click', () => {
        playSound('basic');
        penState.tool = 'ruler';
        renderSidePanels();
      });
      document.getElementById('ex-btn-eraser').addEventListener('click', () => {
        playSound('basic');
        // Eraser ovdje radi kao "Clear & Restart": odmah obrise sve poteze i vrati Pen aktivnim,
        // da dijete moze odmah ponovo crtati bez dodatnog klika
        traced = [];
        confirmedPoints = [];
        hitNext = 0;
        penState.tool = 'pen';
        redraw();
        renderSidePanels();
      });
    }

    // DESNI PANEL - boja i debljina olovke, isti vizuelni jezik kao Pen panel u glavnoj app
    function renderRightPanel(container) {
      container.innerHTML = `
        <div class="props-title">✏️ Pen Settings</div>
        <div class="prop-group">
          <div class="prop-label">Pen Color <span class="prop-info-wrap"><button class="prop-info-btn" data-tip="Pick the colour you want to draw with! 🎨">?</button></span></div>
          <div class="color-grid" id="ex-color-grid"></div>
        </div>
        <div class="prop-group">
          <div class="prop-label">Thickness <span class="prop-info-wrap"><button class="prop-info-btn" data-tip="Makes your line thicker or thinner — like swapping a big marker for a thin pencil! ✏️">?</button></span></div>
          <div class="slider-row">
            <input type="range" id="ex-size-slider" min="2" max="24" value="${penState.size}">
            <span class="slider-val" id="ex-size-val">${penState.size}px</span>
          </div>
        </div>
      `;
      const grid = document.getElementById('ex-color-grid');
      SWATCHES.forEach(hex => {
        const sw = document.createElement('div');
        sw.className = 'swatch' + (hex === penState.color ? ' active' : '');
        sw.style.background = hex;
        sw.addEventListener('click', () => {
          penState.color = hex;
          renderSidePanels();
        });
        grid.appendChild(sw);
      });
      document.getElementById('ex-size-slider').addEventListener('input', e => {
        penState.size = Number(e.target.value);
        document.getElementById('ex-size-val').textContent = penState.size + 'px';
      });
      renderPanelFooter(container, { speakHint: false });
    }

    function triggerHint() {
      showHintLine = true;
      redraw();
      setTimeout(() => { showHintLine = false; redraw(); }, 3000);
    }

    // Auto-advance: svaki put kad dijete pogodi tacku, provjeravamo je li gotovo.
    // "finished" osigurava da se ovo desi TACNO JEDNOM - inace bi svaki sljedeci
    // pointermove (dok dijete jos uvijek vuce liniju) ponovo zvao nextExercise() i
    // gomilao vise setTimeout poziva koji bi zaredom preskocili vise vjezbi.
    function checkAutoAdvance() {
      if (finished) return;
      if (hitNext >= targetPositions().length) {
        finished = true;
        playSound('correct');
        nextExercise(true);
      }
    }

    const _origOnDown = onDown;
    const _origOnMove = onMove;
    function onDownWrapped(e) { _origOnDown(e); checkAutoAdvance(); }
    function onMoveWrapped(e) { _origOnMove(e); checkAutoAdvance(); }

    return {
      icon: shapeData.icon,
      hint: shapeData.hint,
      instruction: shapeData.closed
        ? `Trace the dots, then go back to dot 1 to close the ${shapeData.name}!`
        : `Trace the dots in order to draw the ${shapeData.name}!`,
      setup, draw, renderLeftPanel, renderRightPanel, triggerHint,
      onDown: onDownWrapped, onMove: onMoveWrapped, onUp,
      check: () => hitNext >= targetPositions().length,
    };
  });
}

//══════════════════════════════════════════════════════════════
// KATEGORIJA: MATCH THE SPIN
//══════════════════════════════════════════════════════════════
// Dijete vidi svoj oblik (puna boja) i providnu isprekidanu siluetu pod ciljanim uglom.
// Koristi Rotation slider (isti kao u glavnoj app) da zarotira svoj oblik dok se ne poklopi.

// Crta putanju oblika u lokalnim koordinatama (centrirano na 0,0) - reciklirano iz glavne app
function drawShapePath(type, w, h) {
  const hw = w / 2, hh = h / 2;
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
      const outer = hw, inner = hw * 0.42;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outer : inner;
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
      ctx.closePath(); // Glatki spoj na donjem vrhu umjesto "butt" kraja (rjesava recku/zarez)
      break;
    case 'arrow':
      // Strelica koja "pocetno" pokazuje gore - jasna orijentacija, dobra za rotaciju
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw * 0.6, -hh * 0.15);
      ctx.lineTo(hw * 0.28, -hh * 0.15);
      ctx.lineTo(hw * 0.28, hh);
      ctx.lineTo(-hw * 0.28, hh);
      ctx.lineTo(-hw * 0.28, -hh * 0.15);
      ctx.lineTo(-hw * 0.6, -hh * 0.15);
      ctx.closePath();
      break;
    case 'pentagon':
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI / 5) - Math.PI / 2;
        i === 0 ? ctx.moveTo(Math.cos(a) * hw, Math.sin(a) * hh)
                : ctx.lineTo(Math.cos(a) * hw, Math.sin(a) * hh);
      }
      ctx.closePath();
      break;
    case 'hexagon':
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI / 3) - Math.PI / 6;
        i === 0 ? ctx.moveTo(Math.cos(a) * hw, Math.sin(a) * hh)
                : ctx.lineTo(Math.cos(a) * hw, Math.sin(a) * hh);
      }
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(0, -hh); ctx.lineTo(hw, 0); ctx.lineTo(0, hh); ctx.lineTo(-hw, 0);
      ctx.closePath();
      break;
    case 'cloud': {
      // Oblak - zaobljena verzija "bumpy" poligona (isto rjesenje kao u script.js) -
      // quadraticCurveTo kroz stvarne tacke poligona garantuje ispupcenje NA VAN,
      // bez rizika od konkavnog "krunastog" izgleda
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
      ctx.moveTo(hw * 0.15, -hh);
      ctx.lineTo(-hw * 0.5,  hh * 0.15);
      ctx.lineTo(-hw * 0.05, hh * 0.15);
      ctx.lineTo(-hw * 0.25, hh);
      ctx.lineTo(hw * 0.55, -hh * 0.15);
      ctx.lineTo(hw * 0.05, -hh * 0.15);
      ctx.closePath();
      break;
    default:
      ctx.rect(-hw, -hh, w, h);
  }
}

const ROTATE_SHAPES_LIST = [
  { name: 'Square',    icon: '🟦', type: 'square',   w: 160, h: 160, color: '#4d96ff', symmetry: 90 },
  { name: 'Rectangle', icon: '🟧', type: 'rect',      w: 220, h: 110, color: '#ff8c42', symmetry: 180 },
  { name: 'Heart',     icon: '💖', type: 'heart',     w: 170, h: 150, color: '#f72585', symmetry: 360 },
  { name: 'Triangle',  icon: '🔺', type: 'triangle',  w: 180, h: 170, color: '#6bcb77', symmetry: 360 },
  { name: 'Arrow',     icon: '➡️', type: 'arrow',     w: 150, h: 190, color: '#3a86ff', symmetry: 360 },
  { name: 'Pentagon',  icon: '🏠', type: 'pentagon',  w: 180, h: 180, color: '#c77dff', symmetry: 72 },
  { name: 'Diamond',   icon: '🔶', type: 'diamond',   w: 170, h: 200, color: '#06d6a0', symmetry: 180 },
  { name: 'Cloud',     icon: '☁️', type: 'cloud',     w: 220, h: 160, color: '#4ecdc4', symmetry: 360 },
  { name: 'Lightning', icon: '⚡', type: 'lightning', w: 150, h: 200, color: '#ffd93d', symmetry: 360 },
];
// Ciljni uglovi - izbjegavamo 0/360 (previse lako) i blizu njih
const ROTATE_TARGET_ANGLES = [45, 90, 135, 180, 225, 270, 315];

// Najkraca kruzna razlika izmedju dva ugla (npr. 350 i 10 su udaljeni samo 20, ne 340)
// Najkraca kruzna razlika izmedju dva ugla, uzimajuci u obzir rotacionu simetriju oblika.
// Npr. kvadrat (period=90) na 10° i na 100° izgleda IDENTICNO, pa se racuna kao razlika od samo 10°.
function angleDiff(a, b, period = 360) {
  const d = Math.abs(a - b) % period;
  return d > period / 2 ? period - d : d;
}

// Pronalazi NAJBLIZU ekvivalentnu poziciju cilja (target + k*period, za sve k) u odnosu na trenutni ugao.
// Npr. ako je target=90 i period=90 (kvadrat), ekvivalentne pozicije su 0,90,180,270 - vraca onu najblizu trenutnom uglu.
function findNearestEquivalentAngle(currentAngle, target, period = 360) {
  let best = target, bestDiff = angleDiff(currentAngle, target, 360);
  for (let k = -360 / period; k <= 360 / period; k++) {
    const candidate = ((target + k * period) % 360 + 360) % 360;
    const diff = angleDiff(currentAngle, candidate, 360);
    if (diff < bestDiff) { bestDiff = diff; best = candidate; }
  }
  return best;
}

function pickRandomRotateRound(count = 5) {
  function shuffle(arr) { return [...arr].sort(() => Math.random() - 0.5); }
  const shapes = shuffle(ROTATE_SHAPES_LIST);
  const angles = shuffle(ROTATE_TARGET_ANGLES);
  const picked = [];
  for (let i = 0; i < count; i++) {
    picked.push({ shape: shapes[i % shapes.length], target: angles[i % angles.length] });
  }
  return shuffle(picked);
}

function buildRotateExercises() {
  const TOLERANCE = 2; // Stepeni tolerancije - i za zutu ivicu i za Check, strogo da bude precizno
  const round = pickRandomRotateRound(5);

  return round.map(({ shape, target }) => {
    let angle = 0;          // Trenutni ugao oblika koji dijete kontrolise
    let showHintArrow = false; // Da li trenutno prikazujemo hint strelicu smjera
    let locked = false;     // true nakon sto dijete pritisne Check - slajder se zakljucava

    function setup() {
      angle = 0;
      showHintArrow = false;
      locked = false;
    }

    function cx() { return canvas.width / 2; }
    function cy() { return canvas.height / 2; }

    function draw() {
      const x = cx(), y = cy();

      // Ciljna silueta - isprekidana, providna, pod ciljanim uglom
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(target * Math.PI / 180);
      ctx.beginPath();
      drawShapePath(shape.type, shape.w, shape.h);
      ctx.setLineDash([10, 7]);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(120,120,120,0.45)';
      ctx.stroke();
      ctx.restore();

      // Dijetetov oblik - uvijek u svojoj boji, trenutni ugao
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle * Math.PI / 180);
      ctx.beginPath();
      drawShapePath(shape.type, shape.w, shape.h);
      ctx.fillStyle = shape.color;
      ctx.fill();
      // Zuta ivica SAMO kad je stvarno u dozvoljenoj toleranciji (+- 2 stepena) - ne prije
      if (angleDiff(angle, target, shape.symmetry) <= TOLERANCE) {
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#ffd93d';
        ctx.stroke();
      }
      ctx.restore();

      // HINT - mala strelica koja pokazuje u kom smjeru (CW/CCW) treba okretati slajder.
      // Racunamo prema NAJBLIZOJ ekvivalentnoj poziciji cilja (npr. za kvadrat su 90°,180°,270°
      // sve "ispravne" pozicije), ne samo prema originalnom target uglu.
      if (showHintArrow) {
        const nearestEquivalent = findNearestEquivalentAngle(angle, target, shape.symmetry);
        const diff = ((nearestEquivalent - angle + 540) % 360) - 180; // Razlika u rasponu -180..180
        const clockwise = diff > 0;
        ctx.save();
        ctx.translate(x, y - Math.max(shape.w, shape.h) / 2 - 50);
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ff8c42';
        ctx.fillText(clockwise ? '↻' : '↺', 0, 0);
        ctx.restore();
      }
    }

    // LIJEVI PANEL - vizuelno objasnjenje rotacije (kompas koji se stalno vrti u krug)
    function renderLeftPanel(container) {
      container.innerHTML = `
        <div class="ex-info-box">
          <div class="ex-info-visual"><span class="ex-spin-demo">🧭</span></div>
                    <div class="ex-info-speak-wrap"><button class="ex-speak-btn" title="Read this out loud">🔊</button></div>
          <div class="ex-info-text">Vrooom! A race car 🏎️ loves doing donuts on the track, spinning round and round in a circle! That's exactly what ROTATION is — turning something around, just like a steering wheel, or the hands of a clock ticking around the numbers. When you move the slider, YOU become the driver, steering the shape in a circle until it spins to match perfectly!</div>
        </div>
      `;
    }

    function handleCheck() {
      locked = true;
      const isCorrect = angleDiff(angle, target, shape.symmetry) <= TOLERANCE;
      redraw();
      playSound(isCorrect ? 'correct' : 'incorrect');
      nextExercise(isCorrect);
    }

    // DESNI PANEL - samo Rotation slider, isti vizuelni stil kao u glavnoj app
    function renderRightPanel(container) {
      container.innerHTML = `
        <div class="props-title">🔄 Rotation</div>
        <div class="prop-group">
          <div class="prop-label">Spin the Shape <span class="prop-info-wrap"><button class="prop-info-btn" data-tip="Move the slider to spin your shape around — like a spinning top! Get it as close as you can to the grey shadow, then press Check! 🌀">?</button></span></div>
          <div class="slider-row">
            <input type="range" id="ex-rotate-slider" min="0" max="360" value="${angle}" ${locked ? 'disabled' : ''}>
            <span class="slider-val" id="ex-rotate-val">${angle}°</span>
          </div>
        </div>
      `;
      document.getElementById('ex-rotate-slider').addEventListener('input', e => {
        angle = Number(e.target.value);
        document.getElementById('ex-rotate-val').textContent = angle + '°';
        redraw();
      });
      renderPanelFooter(container, { showCheck: true, onCheck: handleCheck });
    }

    function triggerHint() {
      showHintArrow = true;
      redraw();
      setTimeout(() => { showHintArrow = false; redraw(); }, 3000);
    }

    return {
      icon: shape.icon,
      hint: `Turn the slider until the ${shape.name.toLowerCase()} matches the grey outline!`,
      instruction: `Spin the ${shape.name.toLowerCase()} to match the grey outline, then press Check!`,
      setup, draw, renderLeftPanel, renderRightPanel, triggerHint,
      check: () => angleDiff(angle, target, shape.symmetry) <= TOLERANCE,
    };
  });
}

//══════════════════════════════════════════════════════════════
// KATEGORIJA: RESIZE TO FIT
//══════════════════════════════════════════════════════════════
// Dijete vidi svoj oblik (puna boja) i providan isprekidan okvir-cilj druge velicine.
// Koristi Scale slider (isti kao u glavnoj app) da uveca ili umanji oblik dok ne stane u okvir.

const RESIZE_SHAPES_LIST = [
  { name: 'Square',    icon: '🟦', type: 'square',   w: 140, h: 140, color: '#4d96ff' },
  { name: 'Rectangle', icon: '🟧', type: 'rect',      w: 190, h: 100, color: '#ff8c42' },
  { name: 'Circle',    icon: '⚪', type: 'circle',    w: 150, h: 150, color: '#00b4d8' },
  { name: 'Heart',     icon: '💖', type: 'heart',     w: 150, h: 135, color: '#f72585' },
  { name: 'Triangle',  icon: '🔺', type: 'triangle',  w: 160, h: 150, color: '#6bcb77' },
  { name: 'Arrow',     icon: '➡️', type: 'arrow',     w: 130, h: 165, color: '#3a86ff' },
  { name: 'Pentagon',  icon: '🏠', type: 'pentagon',  w: 155, h: 155, color: '#c77dff' },
  { name: 'Diamond',   icon: '🔶', type: 'diamond',   w: 150, h: 175, color: '#06d6a0' },
  { name: 'Star',      icon: '⭐', type: 'star',      w: 165, h: 165, color: '#ffd93d' },
  { name: 'Hexagon',   icon: '🔷', type: 'hexagon',   w: 155, h: 155, color: '#fb5607' },
  { name: 'Cloud',     icon: '☁️', type: 'cloud',     w: 200, h: 145, color: '#4ecdc4' },
  { name: 'Lightning', icon: '⚡', type: 'lightning', w: 130, h: 175, color: '#ffb347' },
];
// Ciljni faktori skale - dijete UVIJEK uvecava (cilj je veci od pocetne velicine 100%)
const RESIZE_TARGET_SCALES = [1.4, 1.6, 1.8, 2.0, 2.2, 2.4, 2.6];

function pickRandomResizeRound(count = 5) {
  function shuffle(arr) { return [...arr].sort(() => Math.random() - 0.5); }
  const shapes = shuffle(RESIZE_SHAPES_LIST);
  const scales = shuffle(RESIZE_TARGET_SCALES);
  const picked = [];
  for (let i = 0; i < count; i++) {
    picked.push({ shape: shapes[i % shapes.length], target: scales[i % scales.length] });
  }
  return shuffle(picked);
}

function buildResizeExercises() {
  const TOLERANCE = 0.12; // ±12% skale da se smatra "uklopljeno" kad dijete pritisne Check
  const round = pickRandomResizeRound(5);

  return round.map(({ shape, target }) => {
    let scale = 1;             // Trenutna skala oblika koju dijete kontrolise (1 = 100%)
    let showHintArrow = false; // Da li trenutno prikazujemo hint strelicu (uvecaj/umanji)
    let locked = false;        // true nakon sto dijete pritisne Check - slajder se zakljucava

    function setup() {
      scale = 1;
      showHintArrow = false;
      locked = false;
    }

    function cx() { return canvas.width / 2; }
    function cy() { return canvas.height / 2; }

    function draw() {
      const x = cx(), y = cy();

      // Ciljni okvir - isprekidana, providna silueta na CILJANOJ velicini
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(target, target);
      ctx.beginPath();
      drawShapePath(shape.type, shape.w, shape.h);
      ctx.setLineDash([10, 7]);
      ctx.lineWidth = 4 / target; // Kompenzujemo skalu da debljina linije izgleda konzistentno
      ctx.strokeStyle = 'rgba(120,120,120,0.45)';
      ctx.stroke();
      ctx.restore();

      // Dijetetov oblik - uvijek u svojoj boji, trenutna skala
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.beginPath();
      drawShapePath(shape.type, shape.w, shape.h);
      ctx.fillStyle = shape.color;
      ctx.fill();
      // Blagi "glow" rub kad je vrlo blizu cilja
      if (Math.abs(scale - target) <= TOLERANCE * 1.5) {
        ctx.lineWidth = 5 / scale;
        ctx.strokeStyle = '#ffd93d';
        ctx.stroke();
      }
      ctx.restore();
      // HINT - vise nema teksta "Try X%" na canvasu, hint se sada cuje kroz TTS
      // (spoken hint tekst definisan nize u 'hint:' polju), da ne bude "spojler" broj na ekranu
    }

    // LIJEVI PANEL - vizuelno objasnjenje velicine (balon koji se naduvava i smanjuje u krug)
    function renderLeftPanel(container) {
      container.innerHTML = `
        <div class="ex-info-box">
          <div class="ex-info-visual"><span class="ex-balloon-demo">🎈</span></div>
                    <div class="ex-info-speak-wrap"><button class="ex-speak-btn" title="Read this out loud">🔊</button></div>
          <div class="ex-info-text">Think about blowing up a balloon 🎈 at a birthday party! At first it's tiny and wrinkly... then you blow more air and it grows bigger and bigger! Shapes can do that too — it's called SCALING. When you slide the size bar, you are blowing air into the shape-balloon, making it shrink down small or grow up big, until it fits just right — just like finding the perfect size shoe for your foot!👟</div>
        </div>
      `;
    }

    function handleCheck() {
      locked = true;
      const isCorrect = Math.abs(scale - target) <= TOLERANCE;
      redraw();
      playSound(isCorrect ? 'correct' : 'incorrect');
      nextExercise(isCorrect);
    }

    // DESNI PANEL - samo Scale slider, isti vizuelni stil kao u glavnoj app
    function renderRightPanel(container) {
      container.innerHTML = `
        <div class="props-title">📏 Scale</div>
        <div class="prop-group">
          <div class="prop-label">Resize the Shape <span class="prop-info-wrap"><button class="prop-info-btn" data-tip="Drag the slider to make your shape bigger or smaller — try to make it fit perfectly inside the grey outline, then press Check! 📏">?</button></span></div>
          <div class="slider-row">
            <input type="range" id="ex-scale-slider" min="20" max="300" value="${Math.round(scale * 100)}" ${locked ? 'disabled' : ''}>
            <span class="slider-val" id="ex-scale-val">${Math.round(scale * 100)}%</span>
          </div>
        </div>
      `;
      document.getElementById('ex-scale-slider').addEventListener('input', e => {
        scale = Number(e.target.value) / 100;
        document.getElementById('ex-scale-val').textContent = Math.round(scale * 100) + '%';
        redraw();
      });
      renderPanelFooter(container, { showCheck: true, onCheck: handleCheck });
    }

    function triggerHint() {
      showHintArrow = true;
      redraw();
      setTimeout(() => { showHintArrow = false; redraw(); }, 3000);
    }

    return {
      icon: shape.icon,
      hint: `Move the slider until the ${shape.name.toLowerCase()} fills the grey outline!`,
      instruction: `Resize the ${shape.name.toLowerCase()} to fit the grey outline, then press Check!`,
      setup, draw, renderLeftPanel, renderRightPanel, triggerHint,
      check: () => Math.abs(scale - target) <= TOLERANCE,
    };
  });
}

//══════════════════════════════════════════════════════════════
// PLACEHOLDER KATEGORIJA (half) - dolazi u sljedecem koraku
//══════════════════════════════════════════════════════════════
//══════════════════════════════════════════════════════════════
// KATEGORIJA: COMPLETE THE HALF
//══════════════════════════════════════════════════════════════
// Dijete vidi GOTOVU polovinu oblika (puna boja, fiksna) sa jedne strane ose simetrije
// (X ili Y, naizmjenicno kroz rundu, isti vizuelni "krstina" prikaz kao u Flip It) i mora
// PRAVOM olovkom (isti Pen mehanizam kao Connect the Dots) povuci nedostajucu, OGLEDALNU
// polovinu prateci numerisane tacke pravim redom - tako da se na kraju dobije cijeli,
// simetrican oblik. Ucenje: "ono sto nedostaje je tacno ogledalo onoga sto vec postoji".

//══════════════════════════════════════════════════════════════
// KATEGORIJA: COMPLETE THE HALF  (pixel-grid verzija)
//══════════════════════════════════════════════════════════════
// Grid od 10×10 celija. Lijeva (ili gornja) polovina je vec popunjena bojom - fiksna,
// ne moze se mijenjati. Desna (ili donja) polovina je prazna i dijete je popunjava klik/drag-om.
// Svaka celija desne polovine ima tacno jedan ogledalni pandan na fiksnoj strani.
// Vježba je gotova kad dijete klikne tacno odgovarajuce celije (i samo te) - svaki visak
// se broji kao gresna celija. 'Hint' privremeno osjeniti celiju koja nedostaje.
//
// Razlika od Flip It: Flip It = dijete transformise cijeli gotovi oblik dugmadima.
//                    Complete the Half = dijete KLIKA celije jednu po jednu, uci simetriju
//                    na razini pojedinacnih celija, a ne globalnom pritiskom dugmeta.

const GRID_N  = 10;  // broj celija po stranici
const GRID_COLORS = ['#ff6b6b','#4d96ff','#ffd93d','#c77dff','#06d6a0','#ff8c42'];

// Svaki pattern je definisan kao skup [row, col] celija koje su popunjene u LIJEVOJ (ili gornjoj)
// polovini (cols 0..4 za v osu, rows 0..4 za h osu). Grid je 10x10, osa je izmedju stupca/reda 4 i 5.
const HALF_PATTERNS = [
  { name: 'Heart',   icon: '❤️', colorIdx: 0, axis: 'v', cells: [
    [1,3],[1,4],[2,1],[2,2],[2,3],[2,4],[3,0],[3,1],[3,2],[3,3],[3,4],
    [4,0],[4,1],[4,2],[4,3],[4,4],[5,0],[5,1],[5,2],[5,3],[5,4],
    [6,1],[6,2],[6,3],[6,4],[7,2],[7,3],[7,4],[8,3],[8,4],
  ]},
  { name: 'Diamond', icon: '🔷', colorIdx: 1, axis: 'v', cells: [
    [1,4],[2,3],[2,4],[3,2],[3,3],[3,4],[4,1],[4,2],[4,3],[4,4],
    [5,1],[5,2],[5,3],[5,4],[6,2],[6,3],[6,4],[7,3],[7,4],[8,4],
  ]},
  { name: 'Tree',    icon: '🌳', colorIdx: 4, axis: 'v', cells: [
    [0,4],[1,3],[1,4],[2,2],[2,3],[2,4],[3,1],[3,2],[3,3],[3,4],
    [4,2],[4,3],[4,4],[5,3],[5,4],[6,3],[6,4],[7,3],[7,4],
    [8,3],[8,4],[9,3],[9,4],
  ]},
  { name: 'House',   icon: '🏠', colorIdx: 1, axis: 'h', cells: [
    [0,3],[0,4],[0,5],[0,6],[1,2],[1,3],[1,4],[1,5],[1,6],[1,7],
    [2,1],[2,2],[2,3],[2,4],[2,5],[2,6],[2,7],[2,8],
    [3,0],[3,1],[3,2],[3,3],[3,4],[3,5],[3,6],[3,7],[3,8],[3,9],
    [4,0],[4,1],[4,2],[4,3],[4,4],[4,5],[4,6],[4,7],[4,8],[4,9],
  ]},
  { name: 'Rocket',  icon: '🚀', colorIdx: 5, axis: 'h', cells: [
    [0,3],[0,4],[0,5],[0,6],[1,2],[1,3],[1,4],[1,5],[1,6],[1,7],
    [2,2],[2,3],[2,4],[2,5],[2,6],[2,7],
    [3,1],[3,2],[3,3],[3,4],[3,5],[3,6],[3,7],[3,8],
    [4,0],[4,1],[4,2],[4,3],[4,4],[4,5],[4,6],[4,7],[4,8],[4,9],
  ]},
];

function buildHalfExercises() {
  function shuffle(arr) { return [...arr].sort(() => Math.random() - 0.5); }
  const patterns = shuffle(HALF_PATTERNS);
  // Bira 5 rundi - koristi sve dostupne patterne (ima ih 5) u randomizovanom redoslijedu
  const round = patterns.slice(0, 5);

  return round.map((pattern) => {
    const color = GRID_COLORS[pattern.colorIdx];
    const axis  = pattern.axis; // 'v' = Y-osa (lijevo/desno), 'h' = X-osa (gore/dole)

    // Set fiksnih celija (gotova polovina) i set koji dijete treba popuniti (ogledalo)
    const givenSet  = new Set(pattern.cells.map(([r, c]) => `${r},${c}`));

    // Ogledalo: za 'v' osu - stupac se reflektuje (c -> 9-c), red ostaje isti
    //           za 'h' osu - red se reflektuje (r -> 9-r), stupac ostaje isti
    function mirrorKey(r, c) {
      return axis === 'v' ? `${r},${9 - c}` : `${9 - r},${c}`;
    }
    const targetSet = new Set(
      pattern.cells.map(([r, c]) => mirrorKey(r, c)).filter(k => !givenSet.has(k))
    );

    let filledSet  = new Set();  // celije koje je dijete popunilo
    let hintKey    = null;       // privremeno istaknuta celija (hint)
    let isDragging = false;
    let locked     = false;      // true nakon Check-a - dalje klikanje se ignorise
    let revealed   = false;      // true nakon Check-a - prikazujemo i propustene celije

    function setup() {
      filledSet  = new Set();
      hintKey    = null;
      isDragging = false;
      locked     = false;
      revealed   = false;
    }

    // Pretvori pixel-koordinate u [row, col] celiju grida
    function pixelToCell(px, py) {
      const { ox, oy, cellW, cellH } = gridMetrics();
      const c = Math.floor((px - ox) / cellW);
      const r = Math.floor((py - oy) / cellH);
      if (r < 0 || r >= GRID_N || c < 0 || c >= GRID_N) return null;
      return [r, c];
    }

    // Dimenzije i pozicija grida unutar canvasa - uvijek kvadratan, centriran sa padom
    function gridMetrics() {
      const pad   = 42;
      const size  = Math.min(canvas.width, canvas.height) - pad * 2;
      const ox    = (canvas.width  - size) / 2;
      const oy    = (canvas.height - size) / 2;
      const cellW = size / GRID_N;
      const cellH = size / GRID_N;
      return { ox, oy, cellW, cellH, size };
    }

    function draw() {
      const { ox, oy, cellW, cellH } = gridMetrics();

      // GRID POZADINA - lagano osjenjena mreza, da djeca vide granice celija
      for (let r = 0; r < GRID_N; r++) {
        for (let c = 0; c < GRID_N; c++) {
          const x = ox + c * cellW, y = oy + r * cellH;
          ctx.fillStyle = 'rgba(230,230,230,0.5)';
          ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
        }
      }

      // GOTOVA POLOVINA - fiksna, ne moze se kliknuti
      pattern.cells.forEach(([r, c]) => {
        const x = ox + c * cellW, y = oy + r * cellH;
        ctx.fillStyle = color;
        ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
      });

      // OGLEDALNA POLOVINA - ono sto je dijete popunilo. PRIJE Check-a sve izgleda isto
      // (samo boja oblika), da dijete ne vidi da li grijesi dok jos radi. Zeleno/crveno i
      // kvacica/krizic se pokazuju TEK kad se pritisne Check (revealed = true)
      filledSet.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        const x = ox + c * cellW, y = oy + r * cellH;
        const correct = targetSet.has(key);
        ctx.fillStyle = revealed ? (correct ? color : 'rgba(255,80,80,0.55)') : color;
        ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
        if (revealed) {
          // Bijela kvacica/krizic kao feedback - djeca tek SAD vide da li su pogodili
          ctx.fillStyle = '#fff';
          ctx.font = `bold ${Math.floor(cellH * 0.55)}px Nunito, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(correct ? '✓' : '✗', x + cellW / 2, y + cellH / 2);
        }
      });

      // Nakon Check-a: oznacimo i celije koje su OSTALE PRAZNE a trebale su biti popunjene
      if (revealed) {
        [...targetSet].forEach(key => {
          if (filledSet.has(key)) return;
          const [r, c] = key.split(',').map(Number);
          const x = ox + c * cellW, y = oy + r * cellH;
          ctx.fillStyle = 'rgba(255,80,80,0.28)';
          ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
          ctx.strokeStyle = 'rgba(255,60,60,0.85)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 3, y + 3, cellW - 6, cellH - 6);
        });
      }

      // HINT - narandzasto bljesne jedna nasumicna nepopunjena ispravna celija
      if (hintKey) {
        const [r, c] = hintKey.split(',').map(Number);
        const x = ox + c * cellW, y = oy + r * cellH;
        ctx.fillStyle = 'rgba(255,180,50,0.75)';
        ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.floor(cellH * 0.55)}px Nunito, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', x + cellW / 2, y + cellH / 2);
      }

      // OSA SIMETRIJE - ista ljubicasta isprekidana linija kao u Flip It (vizuelna konzistentnost)
      ctx.save();
      ctx.setLineDash([10, 7]);
      ctx.lineWidth   = 4;
      ctx.strokeStyle = '#c77dff';
      ctx.beginPath();
      if (axis === 'v') {
        // Vertikalna osa (Y): izmedju stupca 4 i 5
        const axX = ox + cellW * (GRID_N / 2);
        ctx.moveTo(axX, oy - 18); ctx.lineTo(axX, oy + cellH * GRID_N + 18);
      } else {
        // Horizontalna osa (X): izmedju reda 4 i 5
        const axY = oy + cellH * (GRID_N / 2);
        ctx.moveTo(ox - 18, axY); ctx.lineTo(ox + cellW * GRID_N + 18, axY);
      }
      ctx.stroke();
      // Oznake osa
      ctx.setLineDash([]);
      ctx.font = 'bold 20px "Fredoka One", cursive';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#c77dff';
      if (axis === 'v') {
        const axX = ox + cellW * (GRID_N / 2);
        ctx.fillText('Y', axX, oy - 26);
      } else {
        const axY = oy + cellH * (GRID_N / 2);
        ctx.fillText('X', ox + cellW * GRID_N + 26, axY);
      }
      ctx.restore();
    }

    function handleCell(px, py) {
      if (locked) return;
      const cell = pixelToCell(px, py);
      if (!cell) return;
      const [r, c] = cell;
      const key = `${r},${c}`;
      if (givenSet.has(key)) return;
      const inMirrorZone = axis === 'v' ? c >= GRID_N / 2 : r >= GRID_N / 2;
      if (!inMirrorZone) return;
      if (filledSet.has(key)) filledSet.delete(key);
      else filledSet.add(key);
      redraw();
      renderSidePanels();
    }

    function onDown(e) { if (locked) return; isDragging = true; const { x, y } = getPos(e); handleCell(x, y); }
    function onMove(e) {
      if (locked || !isDragging) return;
      const { x, y } = getPos(e);
      const cell = pixelToCell(x, y);
      if (!cell) return;
      const [r, c] = cell;
      const key = `${r},${c}`;
      if (!givenSet.has(key)) {
        const inMirrorZone = axis === 'v' ? c >= GRID_N / 2 : r >= GRID_N / 2;
        if (inMirrorZone && !filledSet.has(key)) { filledSet.add(key); redraw(); }
      }
    }
    function onUp() { isDragging = false; }

    function renderLeftPanel(container) {
      container.innerHTML = `
        <div class="panel-title">Tools</div>
        <div class="ex-tools-row">
          <button class="tool-btn eraser-btn" id="ex-half-clear" ${locked ? 'disabled' : ''}>
            <div class="shape-icon">🧽</div>
            <div class="label">START OVER</div>
          </button>
        </div>
        <div class="ex-info-box">
          <div class="ex-info-visual ex-butterfly-demo"><span>🦋</span></div>
                    <div class="ex-info-speak-wrap"><button class="ex-speak-btn" title="Read this out loud">🔊</button></div>
          <div class="ex-info-text">Look at a butterfly 🦋 — one wing is an exact flipped copy of the other, and that's called SYMMETRY! ${axis === 'v'
            ? 'Right now the mirror stands up tall between LEFT and RIGHT, like your two hands 🧍 — that\u2019s the Y-AXIS.'
            : 'Right now the mirror lies flat between TOP and BOTTOM, like a reflection in water 🌊 — that\u2019s the X-AXIS.'
          } One side is already drawn, so become the mirror and finish the missing twin to match!</div>
          <div class="ex-info-visual ex-mirror-demo"><span>🧩</span><span class="ex-mirror-line"></span><span class="ex-mirror-flip">🧩</span></div>
        </div>
      `;
      document.getElementById('ex-half-clear').addEventListener('click', () => {
        if (locked) return;
        playSound('basic');
        filledSet.clear();
        redraw();
      });
    }

    function handleCheck() {
      locked   = true;
      revealed = true;
      const allCorrectFilled = [...targetSet].every(k => filledSet.has(k));
      const noWrong          = [...filledSet].every(k => targetSet.has(k));
      const correct = allCorrectFilled && noWrong;
      redraw();
      playSound(correct ? 'correct' : 'incorrect');
      nextExercise(correct, 2000);
    }

    function renderRightPanel(container) {
      container.innerHTML = `
        <div class="props-title">🧩 Mirror It!</div>
        <div class="prop-group">
          <div class="prop-label">How to play <span class="prop-info-wrap"><button class="prop-info-btn" data-tip="Click or drag squares on the empty side to fill them in, then press Check! Green ✓ means correct, red ✗ means wrong spot! 🟩">?</button></span></div>
        </div>
      `;
      renderPanelFooter(container, { showCheck: true, onCheck: handleCheck });
    }

    function triggerHint() {
      if (locked) return;
      const missing = [...targetSet].filter(k => !filledSet.has(k));
      if (missing.length === 0) return;
      hintKey = missing[Math.floor(Math.random() * missing.length)];
      redraw();
      setTimeout(() => { hintKey = null; redraw(); }, 2000);
    }

    function check() {
      const allCorrectFilled = [...targetSet].every(k => filledSet.has(k));
      const noWrong          = [...filledSet].every(k => targetSet.has(k));
      return allCorrectFilled && noWrong;
    }

    return {
      icon: pattern.icon,
      hint: `One cell will glow to show you where to click!`,
      instruction: `Fill in the missing half of the ${pattern.name.toLowerCase()} to make it symmetrical, then press Check!`,
      setup, draw, renderLeftPanel, renderRightPanel, triggerHint,
      onDown, onMove, onUp,
      check,
    };
  });
}




//══════════════════════════════════════════════════════════════
// KATEGORIJA: NAME THAT SHAPE
//══════════════════════════════════════════════════════════════
// Prikaže se oblik na canvasu (puna boja, centriran). U desnom panelu su 4 dugmeta s imenima
// oblika — jedno tacno, tri nasumicna distraktora. Dijete klikne koje misli da je ispravno.
// Odmah dobije feedback (zeleno = tacno, crveno = pogresno), pa automatski sljedeci oblik.
// Educira: geometrijsku terminologiju direktno vezanu za sve oblike u aplikaciji.

// Mapa "ovaj oblik u stvarnom svijetu" - koristi se u lijevom panelu da dijete odmah poveze
// apstraktan oblik sa poznatim predmetima oko sebe
const REAL_WORLD_EXAMPLES = {
  Circle:    ['⚽', '🌕', '🍕'],
  Square:    ['🪟', '🧇', '🎁'],
  Triangle:  ['🍕', '⛰️', '🚩'],
  Rectangle: ['📱', '🚪', '📺'],
  Pentagon:  ['🏠', '⚾', '🔷'],
  Hexagon:   ['🍯', '⚙️', '❄️'],
  Diamond:   ['💎', '🃏', '🔶'],
  Star:      ['⭐', '🌟', '✨'],
  Oval:      ['🥚', '🏉', '👁️'],
  Arrow:     ['➡️', '🧭', '🎯'],
  Cloud:     ['☁️', '⛅', '🌥️'],
  Lightning: ['⚡', '🌩️', '🔋'],
};

const NAME_SHAPES = [
  { name: 'Circle',    label: 'Circle',    color: '#4d96ff', draw: (ctx, hw, hh) => { ctx.arc(0, 0, Math.min(hw, hh) * 0.85, 0, Math.PI * 2); } },
  { name: 'Square',    label: 'Square',    color: '#ff6b6b', draw: (ctx, hw, hh) => { const s = Math.min(hw, hh) * 0.8; ctx.rect(-s, -s, s*2, s*2); } },
  { name: 'Triangle',  label: 'Triangle',  color: '#6bcb77', draw: (ctx, hw, hh) => { ctx.moveTo(0, -hh*.85); ctx.lineTo(hw*.85, hh*.75); ctx.lineTo(-hw*.85, hh*.75); ctx.closePath(); } },
  { name: 'Rectangle', label: 'Rectangle', color: '#ff8c42', draw: (ctx, hw, hh) => { ctx.rect(-hw*.9, -hh*.55, hw*1.8, hh*1.1); } },
  { name: 'Pentagon',  label: 'Pentagon',  color: '#c77dff', draw: (ctx, hw, hh) => { for(let i=0;i<5;i++){const a=(i*2*Math.PI/5)-Math.PI/2; i===0?ctx.moveTo(Math.cos(a)*hw*.85,Math.sin(a)*hh*.85):ctx.lineTo(Math.cos(a)*hw*.85,Math.sin(a)*hh*.85);} ctx.closePath(); } },
  { name: 'Hexagon',   label: 'Hexagon',   color: '#ffd93d', draw: (ctx, hw, hh) => { for(let i=0;i<6;i++){const a=i*Math.PI/3; i===0?ctx.moveTo(Math.cos(a)*hw*.82,Math.sin(a)*hh*.82):ctx.lineTo(Math.cos(a)*hw*.82,Math.sin(a)*hh*.82);} ctx.closePath(); } },
  { name: 'Diamond',   label: 'Diamond',   color: '#f72585', draw: (ctx, hw, hh) => { ctx.moveTo(0,-hh*.9); ctx.lineTo(hw*.82,0); ctx.lineTo(0,hh*.9); ctx.lineTo(-hw*.82,0); ctx.closePath(); } },
  { name: 'Star',      label: 'Star',      color: '#ffb347', draw: (ctx, hw, hh) => {
    for(let i=0;i<10;i++){
      const a = (i*Math.PI/5)-Math.PI/2;
      const r = i%2===0 ? Math.min(hw,hh)*.85 : Math.min(hw,hh)*.38;
      i===0?ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r):ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    ctx.closePath();
  }},
  { name: 'Arrow',     label: 'Arrow',     color: '#3a86ff', draw: (ctx, hw, hh) => {
    ctx.moveTo(0,-hh*.85); ctx.lineTo(hw*.55,-hh*.13); ctx.lineTo(hw*.25,-hh*.13); ctx.lineTo(hw*.25,hh*.85);
    ctx.lineTo(-hw*.25,hh*.85); ctx.lineTo(-hw*.25,-hh*.13); ctx.lineTo(-hw*.55,-hh*.13); ctx.closePath();
  } },
  { name: 'Cloud',     label: 'Cloud',     color: '#4ecdc4', draw: (ctx, hw, hh) => {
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
  } },
  { name: 'Lightning', label: 'Lightning', color: '#ffb347', draw: (ctx, hw, hh) => {
    ctx.moveTo(hw*.13,-hh*.85); ctx.lineTo(-hw*.42,hh*.13); ctx.lineTo(-hw*.04,hh*.13); ctx.lineTo(-hw*.21,hh*.85);
    ctx.lineTo(hw*.47,-hh*.13); ctx.lineTo(hw*.04,-hh*.13); ctx.closePath();
  } },
];

// Bira 5 oblika za rundu i za svaki generiše 4 opcije (1 tacna + 3 nasumicna distraktora)
function buildNameExercises() {
  function shuffle(arr) { return [...arr].sort(() => Math.random() - 0.5); }
  const picked = shuffle(NAME_SHAPES).slice(0, 5);

  return picked.map(shape => {
    let answered   = false;
    let lastResult = null; // 'correct' | 'wrong'

    // 3 nasumicna distraktora koji nisu ovaj oblik
    function makeOptions() {
      const others = shuffle(NAME_SHAPES.filter(s => s.name !== shape.name));
      return shuffle([shape, ...others.slice(0, 3)]);
    }
    const options = makeOptions();

    function setup() { answered = false; lastResult = null; }

    function draw() {
      const cx = canvas.width / 2, cy = canvas.height / 2;
      const hw = canvas.width  * 0.28;
      const hh = canvas.height * 0.28;

      // Oblik
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      shape.draw(ctx, hw, hh);
      ctx.fillStyle = shape.color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.stroke();
      ctx.restore();
    }

    // LIJEVI PANEL - JEDAN emoji koji najjednostavnije oslikava TRENUTNI oblik
    function renderLeftPanel(container) {
      const example = (REAL_WORLD_EXAMPLES[shape.name] || ['✨'])[0];
      container.innerHTML = `
        <div class="ex-info-box">
          <div class="ex-info-visual ex-gallery-demo">
            <span>${example}</span>
          </div>
                    <div class="ex-info-speak-wrap"><button class="ex-speak-btn" title="Read this out loud">🔊</button></div>
          <div class="ex-info-text">Curious little Momo the monkey 🐵 loves going on shape hunts through the jungle! A big round sun, a spider's web, a slice of watermelon — shapes are hiding everywhere if you know how to look for them. Right now, Momo just spotted something shaped like a ${shape.name.toLowerCase()} nearby! Look closely at the one on your screen — can you call it by its real name before Momo does?🔍</div>
        </div>
      `;
      
    }

    function renderRightPanel(container) {
      container.innerHTML = `
        <div class="props-title">🔤 What shape is this?</div>
        <div class="prop-group">
          <div class="prop-label">Tap the right name! <span class="prop-info-wrap"><button class="prop-info-btn" data-tip="Look at the shape on the screen and pick its name! Don't worry if you're not sure — give it a try! 😊">?</button></span></div>
          <div style="display:flex;flex-direction:column;gap:9px;margin-top:6px;" id="name-answers"></div>
        </div>
      `;
      const wrap = document.getElementById('name-answers');
      options.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'abtn name-answer-btn';
        btn.textContent = opt.label;
        if (answered) {
          btn.disabled = true;
          if (opt.name === shape.name)       btn.classList.add('correct');
          else if (opt.name === lastResult)  btn.classList.add('wrong');
        }
        btn.addEventListener('click', () => {
          if (answered || autoAdvanceTimer) return;
          answered   = true;
          lastResult = opt.name;
          const correct = opt.name === shape.name;
          playSound(correct ? 'correct' : 'incorrect');
          // Glasovni fidbek: NIKAD ne izgovaramo sta je dijete kliknulo - ako je pogodilo,
          // cutimo (nema potrebe ponavljati ono sto vec zna), ako je promasilo, izgovorimo
          // TACAN odgovor da odmah cuje ispravno ime
          if (!correct) speakText(shape.name);
          // Prikaži sve dugmice s feedback bojama, zatim auto-advance
          renderSidePanels();
          nextExercise(correct);
        });
        // ZVUK - hover preko opcije (nakon kratke pauze) izgovara njeno ime naglas -
        // SAMO dok se jos nije odgovorilo (sprecava da browser slucajno "hoveruje" nad
        // upravo kliknutim/preobojenim dugmetom kad se panel ponovo iscrta nakon klika)
        let hoverTimer = null;
        btn.addEventListener('mouseenter', () => {
          if (answered) return;
          hoverTimer = setTimeout(() => speakText(opt.label, btn), 250);
        });
        btn.addEventListener('mouseleave', () => { if (hoverTimer) clearTimeout(hoverTimer); });
        wrap.appendChild(btn);
      });
      setupMicButton(wrap);
      renderPanelFooter(container, { speakHint: false });
    }

    // GLASOVNA KONTROLA - mikrofon dugme ispod opcija. Dijete izgovori ime oblika,
    // prepoznati tekst se poredi sa 4 ponudjene opcije, i ako se poklopi, "kliknemo"
    // bas TO dugme programski - tako se reciklira SVA postojeca logika (zvuk, boje,
    // auto-advance) bez ikakvog dupliranja koda.
    function setupMicButton(wrap) {
      const micRow = document.createElement('div');
      micRow.className = 'mic-row';
      const micBtn = document.createElement('button');
      micBtn.className = 'mic-btn';
      micBtn.id = 'name-mic-btn';
      micBtn.title = 'Tap and say the shape name!';
      micBtn.innerHTML = `🎤`;
      micRow.appendChild(micBtn);
      wrap.appendChild(micRow);

      const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognitionCtor) {
        // Browser ne podrzava prepoznavanje govora - sakrivamo dugme umjesto da ga
        // ostavimo da izgleda kao da radi pa ne uradi nista
        micBtn.disabled = true;
        micBtn.title = 'Voice input is not supported in this browser';
        micBtn.style.opacity = '.4';
        return;
      }

      micBtn.addEventListener('click', () => {
        if (answered || autoAdvanceTimer || micBtn.classList.contains('listening')) return;
        playSound('basic');
        const recognition = new SpeechRecognitionCtor();
        recognition.lang            = 'en-US';
        recognition.interimResults  = false;
        recognition.maxAlternatives = 3;

        micBtn.classList.add('listening');

        recognition.onresult = (e) => {
          // Provjeravamo SVE alternativne interpretacije, ne samo prvu - vise sanse da
          // pogodi kad dijete izgovori ime malo nejasno
          const alternatives = Array.from(e.results[0]).map(r => r.transcript.toLowerCase());
          const matchedOpt = options.find(o =>
            alternatives.some(said => said.includes(o.name.toLowerCase()))
          );
          if (matchedOpt) {
            const targetBtn = Array.from(document.querySelectorAll('.name-answer-btn'))
              .find(b => b.textContent === matchedOpt.label);
            if (targetBtn) targetBtn.click(); // Reciklira postojecu click logiku u potpunosti
          } else {
            playSound('incorrect');
          }
        };
        recognition.onend = () => { micBtn.classList.remove('listening'); };
        recognition.start();
      });
    }

    function triggerHint() {
      if (answered) return;
      const btns = document.querySelectorAll('.name-answer-btn');
      btns.forEach(b => {
        if (b.textContent === shape.label) {
          b.style.boxShadow = '0 0 0 4px #ffd93d';
          setTimeout(() => { b.style.boxShadow = ''; }, 2500);
        }
      });
    }

    return {
      icon: '🔤',
      hint: `The answer starts with "${shape.name[0]}"!`,
      instruction: `What shape is this? Tap the right name!`,
      setup, draw, renderLeftPanel, renderRightPanel, triggerHint,
      check: () => answered && lastResult === shape.name,
    };
  });
}

//══════════════════════════════════════════════════════════════
// KATEGORIJA: BIGGER OR SMALLER?
//══════════════════════════════════════════════════════════════
// Tri oblika iste vrste, ali tri razlicite velicine, rasporedena nasumicno po canvasu.
// Instrukcija kaže "Click from SMALLEST to BIGGEST" ili obrnuto (naizmjenicno).
// Dijete klikće oblike jednim redom — svaki klik broji se i prikazuje redni broj.
// Kad klikne sve 3 u tacnom redoslijedu, vjezba je gotova.
// Educira: pojmove velicine (big/small/medium), vizuelno poređenje, redoslijed.

const BIGGER_SHAPES = [
  { name: 'circle',    color: '#4d96ff', draw: (ctx,r) => { ctx.arc(0,0,r,0,Math.PI*2); } },
  { name: 'square',    color: '#ff6b6b', draw: (ctx,r) => { ctx.rect(-r,-r,r*2,r*2); } },
  { name: 'triangle',  color: '#6bcb77', draw: (ctx,r) => { ctx.moveTo(0,-r*1.1); ctx.lineTo(r*.95,r*.75); ctx.lineTo(-r*.95,r*.75); ctx.closePath(); } },
  { name: 'star',      color: '#ffd93d', draw: (ctx,r) => {
    for(let i=0;i<10;i++){
      const a=(i*Math.PI/5)-Math.PI/2, ro=i%2===0?r:r*.4;
      i===0?ctx.moveTo(Math.cos(a)*ro,Math.sin(a)*ro):ctx.lineTo(Math.cos(a)*ro,Math.sin(a)*ro);
    }
    ctx.closePath();
  }},
  { name: 'diamond',   color: '#f72585', draw: (ctx,r) => { ctx.moveTo(0,-r*1.1); ctx.lineTo(r*.9,0); ctx.lineTo(0,r*1.1); ctx.lineTo(-r*.9,0); ctx.closePath(); } },
  { name: 'pentagon',  color: '#c77dff', draw: (ctx,r) => { for(let i=0;i<5;i++){const a=(i*2*Math.PI/5)-Math.PI/2; i===0?ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r):ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);} ctx.closePath(); } },
  { name: 'arrow',     color: '#3a86ff', draw: (ctx,r) => {
    ctx.moveTo(0,-r*1.05); ctx.lineTo(r*.63,-r*.15); ctx.lineTo(r*.3,-r*.15); ctx.lineTo(r*.3,r*1.0);
    ctx.lineTo(-r*.3,r*1.0); ctx.lineTo(-r*.3,-r*.15); ctx.lineTo(-r*.63,-r*.15); ctx.closePath();
  } },
  { name: 'cloud',     color: '#4ecdc4', draw: (ctx,r) => {
    const pts = [
      [-0.60,  0.10], [-0.70, -0.20], [-0.44, -0.40], [-0.30, -0.30],
      [-0.20, -0.56], [ 0.20, -0.56], [ 0.36, -0.30], [ 0.60, -0.40],
      [ 0.76, -0.16], [ 0.64,  0.10],
    ].map(([px, py]) => ({ x: px * r, y: py * r }));
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const start = mid(pts[pts.length - 1], pts[0]);
    ctx.moveTo(start.x, start.y);
    for (let i = 0; i < pts.length; i++) {
      const next = pts[(i + 1) % pts.length];
      const m = mid(pts[i], next);
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
    }
    ctx.closePath();
  } },
  { name: 'lightning', color: '#ffd93d', draw: (ctx,r) => {
    ctx.moveTo(r*.15,-r*1.05); ctx.lineTo(-r*.5,r*.15); ctx.lineTo(-r*.05,r*.15); ctx.lineTo(-r*.25,r*1.05);
    ctx.lineTo(r*.58,-r*.15); ctx.lineTo(r*.05,-r*.15); ctx.closePath();
  } },
];

function buildBiggerExercises() {
  function shuffle(arr) { return [...arr].sort(() => Math.random() - 0.5); }
  const shapePicks = shuffle(BIGGER_SHAPES).slice(0, 5);

  return shapePicks.map((shapeType, roundIdx) => {
    // Naizmjenicno: parni rundi traže smallest→biggest, neparni biggest→smallest
    const direction = roundIdx % 2 === 0 ? 'asc' : 'desc'; // asc = smallest first

    // Tri radijusa: mali, srednji, veliki — dovoljno razliciti da budu jasni
    const RADII = [28, 52, 80];

    // Nasumicne pozicije (ne preklapaju se), fiksne za svaku rundu
    let positions = [];
    let clickOrder = []; // redoslijed kojim je dijete kliknulo (indeksi 0-2), bilo koji redoslijed dozvoljen
    let revealed  = false; // true kad je dijete kliknulo sva 3 - tad se otkriva tacan redoslijed i boje

    function genPositions(w, h) {
      const margin = 100;
      const tries  = 200;
      const placed = [];
      for (let i = 0; i < 3; i++) {
        let ok = false;
        for (let t = 0; t < tries && !ok; t++) {
          const x = margin + Math.random() * (w - margin * 2);
          const y = margin + Math.random() * (h - margin * 2);
          if (placed.every(p => Math.hypot(x - p.x, y - p.y) > 170)) {
            placed.push({ x, y }); ok = true;
          }
        }
        if (!ok) placed.push({ x: (w/4)*(i+1), y: h/2 }); // fallback
      }
      return placed;
    }

    // Tacni redoslijed klikanja (indeksi prema radijusu)
    function correctOrder() {
      const indexed = RADII.map((r, i) => ({ r, i }));
      return direction === 'asc'
        ? indexed.sort((a, b) => a.r - b.r).map(x => x.i)
        : indexed.sort((a, b) => b.r - a.r).map(x => x.i);
    }

    function setup() {
      clickOrder = [];
      revealed   = false;
      positions  = []; // regenerisat će se u prvom draw pozivu
    }

    function draw() {
      if (positions.length === 0) positions = genPositions(canvas.width, canvas.height);
      const correct = correctOrder();

      RADII.forEach((r, i) => {
        const { x, y } = positions[i];
        const clickIdx   = clickOrder.indexOf(i);
        const isClicked  = clickIdx !== -1;
        const correctPos = correct.indexOf(i); // gdje ovaj oblik ZAISTA spada u redoslijedu
        const isRight    = revealed && clickIdx === correctPos;

        // Oblik
        ctx.save();
        ctx.translate(x, y);
        ctx.beginPath();
        shapeType.draw(ctx, r);
        ctx.fillStyle = revealed
          ? (isRight ? '#6bcb77' : '#ff4444')
          : (isClicked ? '#4d96ff' : shapeType.color);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.stroke();
        ctx.restore();

        // Redni broj: dok se ne otkrije - redoslijed klikanja; nakon otkrivanja - PRAVI redoslijed
        if (isClicked || revealed) {
          ctx.save();
          ctx.translate(x, y);
          ctx.fillStyle = '#fff';
          ctx.font = `bold ${Math.max(16, r*0.5)}px Fredoka One, cursive`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText((revealed ? correctPos : clickIdx) + 1, 0, 0);
          ctx.restore();
        }
      });
    }

    function hitTest(px, py) {
      // Vraca indeks oblika kojeg je korisnik kliknuo (ili -1)
      for (let i = RADII.length - 1; i >= 0; i--) {
        const { x, y } = positions[i];
        const r = RADII[i] * 1.15; // malo veci hit-area
        if (Math.hypot(px - x, py - y) <= r) return i;
      }
      return -1;
    }

    function onDown(e) {
      if (revealed || clickOrder.length >= 3 || autoAdvanceTimer) return;
      const { x, y } = getPos(e);
      const idx = hitTest(x, y);
      if (idx === -1) return;
      if (clickOrder.includes(idx)) return;

      clickOrder.push(idx);
      playSound('basic');
      redraw();
      renderSidePanels();

      // Kad su sva 3 klika odradjena - otkrijemo tacan redoslijed i obojimo tacno/netacno,
      // pa nastavljamo na sljedeci zadatak (bez obzira je li dijete pogodilo redoslijed ili ne)
      if (clickOrder.length === 3) {
        revealed = true;
        const correct = correctOrder();
        const allCorrect = clickOrder.every((shapeIdx, pos) => shapeIdx === correct[pos]);
        playSound(allCorrect ? 'correct' : 'incorrect');
        redraw();
        renderSidePanels();
        nextExercise(allCorrect);
      }
    }

    // LIJEVI PANEL - vizuelno objasnjenje redoslijeda velicina (stubici koji rastu kao stepenice)
    function renderLeftPanel(container) {
      container.innerHTML = `
        <div class="ex-info-box">
          <div class="ex-info-visual ex-bars-demo"><span></span><span></span><span></span><span></span></div>
                    <div class="ex-info-speak-wrap"><button class="ex-speak-btn" title="Read this out loud">🔊</button></div>
          <div class="ex-info-text">An elephant 🐘 and an ant 🐜 are best friends, but they are NOT the same size! When you look at shapes and put them in order — from the tiniest ant-shape all the way up to the giant elephant-shape — you're learning something super important: some things are small, some are big, and some are in between, just like a family has a baby, your older brother/sister and your mom and dad!</div>
        </div>
      `;
    }

    function renderRightPanel(container) {
      const dirLabel = direction === 'asc' ? '⬆️ Smallest → Biggest' : '⬇️ Biggest → Smallest';
      container.innerHTML = `
        <div class="props-title">🔍 Size Order</div>
        <div class="prop-group">
          <div class="prop-label">Order <span class="prop-info-wrap"><button class="prop-info-btn" data-tip="${direction === 'asc'
            ? 'Click the SMALLEST shape first, then the medium one, then the BIGGEST! 📏'
            : 'Click the BIGGEST shape first, then the medium one, then the SMALLEST! 📏'}">?</button></span></div>
          <div id="bigger-dir-label" style="font-family:'Fredoka One',cursive;font-size:1.05rem;color:#7b2fbf;margin-top:4px;padding:8px 10px;background:#f3e9ff;border-radius:10px;text-align:center;cursor:pointer;">
            ${dirLabel}
          </div>
        </div>
      `;
      // ZVUK - hover preko redoslijeda (nakon kratke pauze) izgovara ga naglas
      const dirEl = document.getElementById('bigger-dir-label');
      let hoverTimer = null;
      dirEl.addEventListener('mouseenter', () => {
        hoverTimer = setTimeout(() => speakText(dirLabel, dirEl), 250);
      });
      dirEl.addEventListener('mouseleave', () => { if (hoverTimer) clearTimeout(hoverTimer); });
      renderPanelFooter(container);
    }

    function triggerHint() {
      if (revealed || clickOrder.length >= 3) return;
      // Pokazi jedan od jos neklikutih oblika koji nedostaje - najbolji kandidat je sljedeci u
      // tacnom redoslijedu koji dijete jos nije kliknulo
      const correct = correctOrder();
      const nextIdx = correct.find(i => !clickOrder.includes(i));
      const pos = positions[nextIdx];
      if (!pos) return;
      const startTime = Date.now();
      const r = RADII[nextIdx];
      function pulse() {
        if (Date.now() - startTime > 2000) { redraw(); return; }
        redraw();
        const alpha = 0.4 + 0.4 * Math.sin((Date.now() - startTime) / 150);
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.beginPath();
        ctx.arc(0, 0, r + 18, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,180,50,${alpha})`;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.restore();
        requestAnimationFrame(pulse);
      }
      pulse();
    }

    return {
      icon: '🔍',
      hint: direction === 'asc' ? 'Find the SMALLEST shape and click it first!' : 'Find the BIGGEST shape and click it first!',
      instruction: direction === 'asc'
        ? `Click the ${shapeType.name}s from SMALLEST to BIGGEST!`
        : `Click the ${shapeType.name}s from BIGGEST to SMALLEST!`,
      setup, draw, renderLeftPanel, renderRightPanel, triggerHint,
      onDown,
      check: () => clickOrder.length === 3,
    };
  });
}

//INICIJALIZACIJA - bira odgovarajuci niz vjezbi prema URL parametru
function buildExerciseList() {
  if (exerciseType === 'name')   return buildNameExercises();
  if (exerciseType === 'dots')   return buildDotsExercises();
  if (exerciseType === 'bigger') return buildBiggerExercises();
  if (exerciseType === 'resize') return buildResizeExercises();
  if (exerciseType === 'rotate') return buildRotateExercises();
  if (exerciseType === 'half')   return buildHalfExercises();
  return buildDotsExercises();
}

exerciseList = buildExerciseList();
resizeCanvas();
goToExercise(0);

// ── PROP-INFO TOOLTIPS (isti mehanizam kao u script.js) ─────────────────────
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
    tip.style.visibility = 'hidden';
    document.body.appendChild(tip);

    void tip.offsetWidth;

    const btnR  = btn.getBoundingClientRect();
    const tipW  = tip.offsetWidth  || 190;
    const tipH  = tip.offsetHeight || 70;
    const margin = 8;

    const btnValid = btnR.width > 0 || btnR.height > 0;
    let left = btnValid ? btnR.left + btnR.width / 2 - tipW / 2 : window.innerWidth / 2 - tipW / 2;
    let top  = btnValid ? btnR.top - tipH - 10 : window.innerHeight / 2 - tipH / 2;

    if (left + tipW + margin > window.innerWidth) left = window.innerWidth - tipW - margin;
    if (left < margin) left = margin;

    if (top < margin) {
      top = btnValid ? btnR.bottom + 10 : margin;
      tip.classList.add('prop-tooltip--below');
    }

    tip.style.left       = left + 'px';
    tip.style.top        = top  + 'px';
    tip.style.visibility = 'visible';

    activeTooltip = tip;
    activeTooltipTimer = setTimeout(closeTooltip, 5500);
  } else {
    closeTooltip();
  }
});
