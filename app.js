'use strict';
/* Editor MIDI v2 — multipista con piano roll, instrumentos GM,
   percusión (canal 10), velocity, cuantizar, loop, autoguardado
   y piano tocable abajo con grabación en tiempo real.
   Depende de MidiLib (midi.js). */

(() => {
const KEYS_W = 76;
const ROW_H = 18;
const LOW_P = 21;   // A0
const HIGH_P = 108; // C8
const N_ROWS = HIGH_P - LOW_P + 1;
const BLACK = new Set([1, 3, 6, 8, 10]);
const TR_COLORS = ['#8f6bff', '#35e0d8', '#ff7ab6', '#ffd166', '#8ef07a', '#ff9d5c', '#6ec3ff', '#c79bff', '#f2f2f2', '#7ad9a0', '#ff8fd0', '#9fe8ff'];
const DRUM_CH = 9;
const PPQ = 480;
const STORE_KEY = 'midi-editor-project-v2';
const PIANO_RANGE = 36; // 3 octavas visibles

const GM_PROGRAMS = [
  'Acoustic Grand Piano','Bright Acoustic Piano','Electric Grand Piano','Honky-tonk Piano','Electric Piano 1','Electric Piano 2','Harpsichord','Clavinet',
  'Celesta','Glockenspiel','Music Box','Vibraphone','Marimba','Xylophone','Tubular Bells','Dulcimer',
  'Drawbar Organ','Percussive Organ','Rock Organ','Church Organ','Reed Organ','Accordion','Harmonica','Tango Accordion',
  'Acoustic Guitar (nylon)','Acoustic Guitar (steel)','Electric Guitar (jazz)','Electric Guitar (clean)','Electric Guitar (muted)','Overdriven Guitar','Distortion Guitar','Guitar harmonics',
  'Acoustic Bass','Electric Bass (finger)','Electric Bass (pick)','Fretless Bass','Slap Bass 1','Slap Bass 2','Synth Bass 1','Synth Bass 2',
  'Violin','Viola','Cello','Contrabass','Tremolo Strings','Pizzicato Strings','Orchestral Harp','Timpani',
  'String Ensemble 1','String Ensemble 2','SynthStrings 1','SynthStrings 2','Choir Aahs','Voice Oohs','Synth Voice','Orchestra Hit',
  'Trumpet','Trombone','Tuba','Muted Trumpet','French Horn','Brass Section','SynthBrass 1','SynthBrass 2',
  'Soprano Sax','Alto Sax','Tenor Sax','Baritone Sax','Oboe','English Horn','Bassoon','Clarinet',
  'Piccolo','Flute','Recorder','Pan Flute','Blown Bottle','Shakuhachi','Whistle','Ocarina',
  'Lead 1 (square)','Lead 2 (sawtooth)','Lead 3 (calliope)','Lead 4 (chiff)','Lead 5 (charang)','Lead 6 (voice)','Lead 7 (fifths)','Lead 8 (bass+lead)',
  'Pad 1 (new age)','Pad 2 (warm)','Pad 3 (polysynth)','Pad 4 (choir)','Pad 5 (bowed)','Pad 6 (metallic)','Pad 7 (halo)','Pad 8 (sweep)',
  'FX 1 (rain)','FX 2 (soundtrack)','FX 3 (crystal)','FX 4 (atmosphere)','FX 5 (brightness)','FX 6 (goblins)','FX 7 (echoes)','FX 8 (sci-fi)',
  'Sitar','Banjo','Shamisen','Koto','Kalimba','Bag pipe','Fiddle','Shanai',
  'Tinkle Bell','Agogo','Steel Drums','Woodblock','Taiko Drum','Melodic Tom','Synth Drum','Reverse Cymbal',
  'Guitar Fret Noise','Breath Noise','Seashore','Bird Tweet','Telephone Ring','Helicopter','Applause','Gunshot'
];

/* банко de sonidos: пресеты por familia GM (program >> 4) */
/* t = tipo de onda, m = multiplicador de frecuencia, d = desafinación en cents,
   g = ganancia; adsr: ataque, caída, sostenimiento, liberación;
   flt: envolvente del filtro paso-bajo (from -> to en t segundos) */
const PRESETS = [
  { // 0 pianos y teclas
    oscs: [{ t: 'triangle', g: 1 }, { t: 'sine', m: 2, g: 0.4 }, { t: 'sine', d: -5, g: 0.18 }],
    adsr: { a: 0.003, d: 1.6, s: 0.1, r: 0.35 },
    flt: { from: 5000, to: 800, t: 1.5, q: 0.8 },
  },
  { // 1 percusión cromática (campanas, cajas de música)
    oscs: [{ t: 'sine', g: 1 }, { t: 'sine', m: 2, g: 0.7 }, { t: 'sine', m: 3, g: 0.25 }],
    adsr: { a: 0.002, d: 0.9, s: 0, r: 0.6 },
    flt: { from: 6000, to: 2500, t: 0.8, q: 0.7 },
  },
  { // 2 órganos (aditivo)
    oscs: [{ t: 'sine', g: 0.9 }, { t: 'sine', m: 2, g: 0.45 }, { t: 'sine', m: 3, g: 0.2 }, { t: 'square', g: 0.14 }],
    adsr: { a: 0.015, d: 0.2, s: 1, r: 0.12 },
    flt: { from: 2800, to: 2800, t: 0, q: 0.5 },
  },
  { // 3 guitarras (punteado)
    oscs: [{ t: 'sawtooth', g: 0.8 }, { t: 'sawtooth', d: 7, g: 0.55 }, { t: 'sine', m: 2, g: 0.12 }],
    adsr: { a: 0.004, d: 1.1, s: 0, r: 0.3 },
    flt: { from: 3800, to: 750, t: 0.9, q: 1.1 },
  },
  { // 4 bajos
    oscs: [{ t: 'sawtooth', g: 0.75 }, { t: 'sine', m: 0.5, g: 0.9 }, { t: 'sine', g: 0.4 }],
    adsr: { a: 0.008, d: 0.4, s: 0.7, r: 0.15 },
    flt: { from: 1200, to: 500, t: 0.3, q: 0.9 },
  },
  { // 5 cuerdas (ensemble)
    oscs: [{ t: 'sawtooth', g: 0.5 }, { t: 'sawtooth', d: -8, g: 0.45 }, { t: 'sawtooth', d: 8, g: 0.45 }],
    adsr: { a: 0.16, d: 0.4, s: 0.85, r: 0.5 },
    flt: { from: 2400, to: 2400, t: 0, q: 0.6 },
    vib: 5.2,
  },
  { // 6 bronces
    oscs: [{ t: 'sawtooth', g: 0.85 }, { t: 'square', g: 0.3 }],
    adsr: { a: 0.05, d: 0.25, s: 0.8, r: 0.2 },
    flt: { from: 700, to: 2600, t: 0.12, q: 1.2 },
  },
  { // 7 maderas y cañas
    oscs: [{ t: 'square', g: 0.55 }, { t: 'sawtooth', g: 0.4 }, { t: 'sine', m: 2, g: 0.12 }],
    adsr: { a: 0.035, d: 0.2, s: 0.8, r: 0.16 },
    flt: { from: 2200, to: 1800, t: 0.4, q: 0.7 },
  },
  { // 8 leads
    oscs: [{ t: 'sawtooth', g: 0.8 }, { t: 'sawtooth', d: 9, g: 0.4 }],
    adsr: { a: 0.01, d: 0.3, s: 0.75, r: 0.14 },
    flt: { from: 1400, to: 3600, t: 0.25, q: 1.4 },
    vib: 5.6,
  },
  { // 9 pads
    oscs: [{ t: 'sawtooth', g: 0.45 }, { t: 'sawtooth', d: -11, g: 0.4 }, { t: 'sawtooth', d: 11, g: 0.4 }, { t: 'sine', g: 0.3 }],
    adsr: { a: 0.5, d: 0.5, s: 0.85, r: 1.1 },
    flt: { from: 1900, to: 1900, t: 0, q: 0.5 },
  },
  { // 10 efectos
    oscs: [{ t: 'sine', g: 0.9 }, { t: 'square', d: 12, g: 0.25 }, { t: 'sawtooth', m: 1.01, g: 0.2 }],
    adsr: { a: 0.04, d: 0.4, s: 0.6, r: 0.5 },
    flt: { from: 3000, to: 3000, t: 0, q: 0.7 },
  },
  { // 11 étnicos y punteados
    oscs: [{ t: 'triangle', g: 0.9 }, { t: 'sawtooth', g: 0.3 }],
    adsr: { a: 0.002, d: 1.0, s: 0, r: 0.28 },
    flt: { from: 3500, to: 650, t: 0.5, q: 1.0 },
  },
  { // 12 sfx y percusión melódica
    oscs: [{ t: 'sine', m: 2, g: 0.9 }, { t: 'sine', g: 0.5 }, { t: 'square', g: 0.1 }],
    adsr: { a: 0.002, d: 0.5, s: 0, r: 0.3 },
    flt: { from: 4500, to: 1500, t: 0.4, q: 0.8 },
  },
];
const presetFor = (program) => PRESETS[(program >> 4) % PRESETS.length] || PRESETS[0];

/* ---------- DOM ---------- */
const wrap = document.getElementById('roll-wrap');
const roll = document.getElementById('roll');
const keys = document.getElementById('keys');
const overlay = document.getElementById('overlay');
const fileIn = document.getElementById('file-in');
const statusEl = document.getElementById('status');
const btnPlay = document.getElementById('btn-play');
const btnLoop = document.getElementById('btn-loop');
const btnRec = document.getElementById('btn-rec');
const btnOpen = document.getElementById('btn-open');
const btnExport = document.getElementById('btn-export');
const btnQuantize = document.getElementById('btn-quantize');
const btnUndo = document.getElementById('btn-undo');
const btnAddTrack = document.getElementById('btn-add-track');
const btnAddDrums = document.getElementById('btn-add-drums');
const inBpm = document.getElementById('in-bpm');
const inSnap = document.getElementById('in-snap');
const inZoom = document.getElementById('in-zoom');
const trackList = document.getElementById('track-list');
const piano = document.getElementById('piano');
const octLabel = document.getElementById('oct-label');
const octUp = document.getElementById('oct-up');
const octDown = document.getElementById('oct-down');

const rollCtx = roll.getContext('2d');
const keysCtx = keys.getContext('2d');
const ovlCtx = overlay.getContext('2d');
const pianoCtx = piano.getContext('2d');

/* ---------- estado ---------- */
let project = { bpm: 120, tracks: [] };
let active = 0;
let snap = 4;
let zoom = 48;
let totalBeats = 64;
let selected = null;
let undoStack = [];

let audioCtx = null;
let masterIn = null;
let noiseBuf = null;
let playing = false;
let loop = false;
let recording = false;
let playQueue = [];
let playIdx = 0;
let playStartAt = 0;
let playStartBeat = 0;
let playTimer = 0;
let activePitches = new Set();
let voices = [];

let drag = null;
let tool = 'pencil';
let saveTimer = 0;

/* piano tocable */
let octBase = 60; // C4
let pressed = new Map(); // p -> {vel}
let held = new Map();    // p -> {oscs, og, tr, A, r}
let pianoRects = [];
const KEYMAP = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7,
  KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11, Comma: 12, KeyL: 13, Period: 14,
  Semicolon: 15, Slash: 16,
};

const snapBeat = () => 1 / snap;
const q = (v) => Math.round(v * snap) / snap;

function status(msg) { statusEl.textContent = msg; }
function activeTrack() { return project.tracks[active]; }

function maxEnd() {
  let m = 0;
  for (const tr of project.tracks) for (const n of tr.notes) m = Math.max(m, n.s + n.d);
  return m;
}

function ensureLength(endBeat) {
  if (endBeat > totalBeats - 8) {
    totalBeats = Math.max(64, Math.ceil(endBeat + 8));
    sizeRoll();
    renderRoll();
    return true;
  }
  return false;
}

function pushUndo() {
  undoStack.push(JSON.stringify({ bpm: project.bpm, tracks: project.tracks, active }));
  if (undoStack.length > 100) undoStack.shift();
  btnUndo.disabled = false;
}

function undo() {
  const snapText = undoStack.pop();
  if (snapText == null) { status('Nada para deshacer.'); return; }
  const st = JSON.parse(snapText);
  project = { bpm: st.bpm, tracks: st.tracks };
  active = Math.min(st.active, project.tracks.length - 1);
  selected = null;
  inBpm.value = project.bpm;
  ensureLength(maxEnd());
  renderRoll();
  renderTracks();
  touch();
  status('Deshecho.');
  btnUndo.disabled = undoStack.length === 0;
}

/* ---------- guardado local ---------- */
function serialize() {
  return JSON.stringify({ v: 2, bpm: project.bpm, tracks: project.tracks, active });
}

function touch() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORE_KEY, serialize()); } catch (_) {}
  }, 600);
}

/* ---------- pistas ---------- */
function colorFor(i) { return TR_COLORS[i % TR_COLORS.length]; }

function renderTracks() {
  trackList.innerHTML = '';
  project.tracks.forEach((t, i) => {
    const item = document.createElement('div');
    item.className = 'track-item' + (i === active ? ' active' : '');
    item.addEventListener('click', () => { active = i; selected = null; renderTracks(); renderRoll(); });

    const row1 = document.createElement('div');
    row1.className = 'track-row';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = colorFor(i);
    const nm = document.createElement('span');
    nm.className = 't-name';
    nm.textContent = t.name;
    nm.title = 'Doble clic para renombrar';
    nm.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const v = prompt('Nombre de la pista:', t.name);
      if (v != null && v.trim()) { pushUndo(); t.name = v.trim().slice(0, 40); renderTracks(); touch(); }
    });
    const del = document.createElement('button');
    del.className = 't-btn del';
    del.textContent = '×';
    del.title = 'Eliminar pista';
    del.addEventListener('click', (e) => { e.stopPropagation(); removeTrack(i); });
    row1.append(dot, nm, del);

    const row2 = document.createElement('div');
    row2.className = 'track-row';
    let inst;
    if (t.ch === DRUM_CH) {
      inst = document.createElement('div');
      inst.textContent = 'Percusión · canal 10';
      inst.style.cssText = 'font-size:11px;color:var(--muted);flex:1;margin-top:6px;';
    } else {
      inst = document.createElement('select');
      inst.className = 't-inst';
      GM_PROGRAMS.forEach((nm2, gi) => {
        const o = document.createElement('option');
        o.value = gi;
        o.textContent = nm2;
        if (gi === (t.program || 0)) o.selected = true;
        inst.appendChild(o);
      });
      inst.addEventListener('click', (e) => e.stopPropagation());
      inst.addEventListener('change', (e) => {
        e.stopPropagation();
        pushUndo();
        t.program = Number(e.target.value);
        touch();
      });
    }
    const bm = document.createElement('button');
    bm.className = 't-btn' + (t.mute ? ' on' : '');
    bm.textContent = 'M';
    bm.title = 'Silenciar';
    bm.addEventListener('click', (e) => { e.stopPropagation(); pushUndo(); t.mute = !t.mute; renderTracks(); touch(); });
    const bs = document.createElement('button');
    bs.className = 't-btn' + (t.solo ? ' on' : '');
    bs.textContent = 'S';
    bs.title = 'Solo';
    bs.addEventListener('click', (e) => { e.stopPropagation(); pushUndo(); t.solo = !t.solo; renderTracks(); touch(); });
    row2.append(inst, bm, bs);

    const vol = document.createElement('input');
    vol.type = 'range';
    vol.className = 't-vol';
    vol.min = 0; vol.max = 100; vol.value = t.volume == null ? 80 : t.volume;
    vol.title = 'Volumen';
    vol.addEventListener('click', (e) => e.stopPropagation());
    vol.addEventListener('input', () => { t.volume = Number(vol.value); touch(); });
    vol.addEventListener('change', () => { pushUndo(); t.volume = Number(vol.value); touch(); });

    item.append(row1, row2, vol);
    trackList.appendChild(item);
  });
}

function freeChannel() {
  const used = new Set(project.tracks.map((t) => t.ch));
  for (let c = 0; c < 16; c++) if (c !== DRUM_CH && !used.has(c)) return c;
  return 0;
}

function addTrack(kind) {
  pushUndo();
  const tr = kind === 'drums'
    ? { name: 'Percusión', ch: DRUM_CH, program: 0, volume: 80, mute: false, solo: false, notes: [] }
    : { name: 'Pista ' + (project.tracks.length + 1), ch: freeChannel(), program: 0, volume: 80, mute: false, solo: false, notes: [] };
  if (kind === 'drums' && project.tracks.some((t) => t.ch === DRUM_CH)) {
    undoStack.pop();
    status('Ya hay una pista de percusión.');
    return;
  }
  project.tracks.push(tr);
  active = project.tracks.length - 1;
  selected = null;
  renderTracks();
  renderRoll();
  touch();
  status(kind === 'drums' ? 'Pista de percusión creada (canal 10).' : 'Pista creada: ' + tr.name);
}

function removeTrack(i) {
  if (project.tracks.length <= 1) { status('Tiene que quedar al menos una pista.'); return; }
  pushUndo();
  project.tracks.splice(i, 1);
  active = Math.min(active, project.tracks.length - 1);
  selected = null;
  renderTracks();
  renderRoll();
  touch();
  status('Pista eliminada.');
}

function quantize() {
  const tr = activeTrack();
  if (!tr || !tr.notes.length) { status('La pista activa está vacía.'); return; }
  pushUndo();
  for (const n of tr.notes) {
    n.s = q(n.s);
    n.d = Math.max(snapBeat(), q(n.d));
  }
  tr.notes.sort((a, b) => a.s - b.s);
  ensureLength(maxEnd());
  renderRoll();
  touch();
  status('Cuantizada: ' + tr.name);
}

/* ---------- dibujo del roll ---------- */
const pitchToY = (p) => (HIGH_P - p) * ROW_H;
const pitchAt = (y) => Math.min(HIGH_P, Math.max(LOW_P, HIGH_P - Math.floor(y / ROW_H)));

function sizeRoll() {
  const w = KEYS_W + totalBeats * zoom;
  const h = N_ROWS * ROW_H;
  const dpr = window.devicePixelRatio || 1;
  roll.width = Math.round(w * dpr);
  roll.height = Math.round(h * dpr);
  roll.style.width = w + 'px';
  roll.style.height = h + 'px';
  rollCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function sizeOverlays() {
  const dpr = window.devicePixelRatio || 1;
  const w = wrap.clientWidth, h = wrap.clientHeight;
  for (const [c, ctx] of [[keys, keysCtx], [overlay, ovlCtx]]) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  drawKeys();
}

function renderRoll() {
  const w = KEYS_W + totalBeats * zoom;
  const h = N_ROWS * ROW_H;
  rollCtx.clearRect(0, 0, w, h);

  for (let row = 0; row < N_ROWS; row++) {
    const p = HIGH_P - row;
    rollCtx.fillStyle = BLACK.has(p % 12) ? 'rgba(255,255,255,0.012)' : 'rgba(255,255,255,0.03)';
    rollCtx.fillRect(KEYS_W, row * ROW_H, w - KEYS_W, ROW_H);
    if (p % 12 === 0) {
      rollCtx.fillStyle = 'rgba(255,255,255,0.07)';
      rollCtx.fillRect(KEYS_W, row * ROW_H + ROW_H - 1, w - KEYS_W, 1);
    }
  }

  const subBeat = snapBeat();
  const drawSub = zoom / snap >= 13;
  for (let b = 0; b <= totalBeats; b += subBeat) {
    const x = KEYS_W + b * zoom;
    let color;
    if (b % 4 === 0) color = 'rgba(255,255,255,0.13)';
    else if (b % 1 === 0) color = 'rgba(255,255,255,0.055)';
    else if (drawSub) color = 'rgba(255,255,255,0.028)';
    else continue;
    rollCtx.fillStyle = color;
    rollCtx.fillRect(x - 0.5, 0, 1, h);
  }

  rollCtx.font = '10px Inter, sans-serif';
  for (let bar = 0; bar * 4 < totalBeats; bar++) {
    rollCtx.fillStyle = 'rgba(157,147,184,0.8)';
    rollCtx.fillText(String(bar + 1), KEYS_W + bar * 4 * zoom + 5, 12);
  }
  rollCtx.fillStyle = 'rgba(255,255,255,0.25)';
  rollCtx.fillRect(KEYS_W - 1, 0, 1, h);

  project.tracks.forEach((tr, ti) => {
    const isCur = ti === active;
    rollCtx.globalAlpha = isCur ? 1 : 0.22;
    for (const n of tr.notes) {
      const x = KEYS_W + n.s * zoom;
      const y = pitchToY(n.p);
      const nw = Math.max(6, n.d * zoom - 1);
      const nh = ROW_H - 2;
      rollCtx.fillStyle = colorFor(ti);
      roundRect(rollCtx, x, y + 1, nw, nh, 3);
      rollCtx.fill();
      rollCtx.fillStyle = 'rgba(255,255,255,' + (0.12 + 0.4 * ((n.v == null ? 100 : n.v) / 127)) + ')';
      roundRect(rollCtx, x, y + 1, nw, 3, 2);
      rollCtx.fill();
      if (isCur && selected && selected.note === n) {
        rollCtx.strokeStyle = '#ffffff';
        rollCtx.lineWidth = 1.5;
        roundRect(rollCtx, x, y + 1, nw, nh, 3);
        rollCtx.stroke();
      }
    }
    rollCtx.globalAlpha = 1;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawKeys() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  keysCtx.clearRect(0, 0, w, h);
  const st = Math.max(0, Math.floor(wrap.scrollTop / ROW_H) - 1);
  const en = Math.min(N_ROWS - 1, st + Math.ceil(h / ROW_H) + 2);
  keysCtx.font = '10px Inter, sans-serif';
  for (let row = st; row <= en; row++) {
    const p = HIGH_P - row;
    const y = row * ROW_H - wrap.scrollTop;
    keysCtx.fillStyle = BLACK.has(p % 12) ? '#171123' : '#e9e6f2';
    keysCtx.fillRect(0, y, w, ROW_H - 1);
    if (BLACK.has(p % 12)) {
      keysCtx.fillStyle = 'rgba(255,255,255,0.06)';
      keysCtx.fillRect(0, y + ROW_H - 1, w, 1);
    }
    if (p % 12 === 0) {
      keysCtx.fillStyle = BLACK.has(p % 12) ? '#9d93b8' : '#4a4260';
      keysCtx.fillText('C' + (p / 12 - 1), w - 30, y + ROW_H - 5);
      keysCtx.fillStyle = 'rgba(255,255,255,0.18)';
      keysCtx.fillRect(0, y + ROW_H - 1, w, 1);
    }
  }
  for (const p of activePitches) {
    const row = HIGH_P - p;
    if (row < st || row > en) continue;
    keysCtx.fillStyle = 'rgba(53,224,216,0.5)';
    keysCtx.fillRect(0, row * ROW_H - wrap.scrollTop, w, ROW_H - 1);
  }
  keysCtx.fillStyle = 'rgba(255,255,255,0.14)';
  keysCtx.fillRect(w - 1, 0, 1, h);
}

function drawOverlay() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  ovlCtx.clearRect(0, 0, w, h);
  if (!playing) return;
  const beat = currentBeat();
  const x = KEYS_W + beat * zoom - wrap.scrollLeft;
  if (x < KEYS_W - 2 || x > w + 40) return;
  ovlCtx.fillStyle = 'rgba(53,224,216,0.9)';
  ovlCtx.fillRect(x, 0, 1.5, h);
  ovlCtx.fillStyle = 'rgba(53,224,216,0.1)';
  ovlCtx.fillRect(x - 14, 0, 14, h);
}

function playFrame() {
  if (!playing) return;
  const cb = currentBeat();
  const anySolo = project.tracks.some((t) => t.solo);
  activePitches = new Set(
    playQueue
      .filter((it) => !it.tr.mute && (!anySolo || it.tr.solo))
      .filter((it) => it.n.s <= cb && cb < it.n.s + it.n.d)
      .map((it) => it.n.p)
  );
  drawKeys();
  drawOverlay();
  drawPiano();
  const x = KEYS_W + cb * zoom;
  if (x > wrap.scrollLeft + wrap.clientWidth - 60) wrap.scrollLeft = x - wrap.clientWidth + 120;
  requestAnimationFrame(playFrame);
}

/* ---------- piano tocable ---------- */
function sizePiano() {
  const dpr = window.devicePixelRatio || 1;
  const w = piano.clientWidth || 600, h = piano.clientHeight || 92;
  piano.width = Math.round(w * dpr);
  piano.height = Math.round(h * dpr);
  pianoCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawPiano();
}

function drawPiano() {
  const w = piano.clientWidth || 600, h = piano.clientHeight || 92;
  pianoCtx.clearRect(0, 0, w, h);
  pianoRects = [];

  const whites = [];
  for (let i = 0; i < PIANO_RANGE; i++) {
    const p = octBase + i;
    if (!BLACK.has(p % 12)) whites.push(p);
  }
  const whiteW = w / whites.length;
  const blackW = whiteW * 0.6;
  const blackH = h * 0.62;

  let wi = 0;
  for (let i = 0; i < PIANO_RANGE; i++) {
    const p = octBase + i;
    if (!BLACK.has(p % 12)) {
      pianoCtx.fillStyle = '#f2eff8';
      pianoCtx.fillRect(wi * whiteW, 0, whiteW - 1, h - 2);
      pianoCtx.fillStyle = 'rgba(0,0,0,0.25)';
      pianoCtx.fillRect(wi * whiteW, h - 3, whiteW - 1, 3);
      pianoRects.push({ p, x: wi * whiteW, y: 0, w: whiteW - 1, h: h - 2, black: false });
      if (p % 12 === 0) {
        pianoCtx.fillStyle = '#4a4260';
        pianoCtx.font = '10px Inter, sans-serif';
        pianoCtx.fillText('C' + (p / 12 - 1), wi * whiteW + 3, h - 8);
      }
      wi++;
    } else {
      const x = wi * whiteW - blackW / 2;
      pianoCtx.fillStyle = '#171123';
      pianoCtx.fillRect(x, 0, blackW - 1, blackH);
      pianoRects.push({ p, x, y: 0, w: blackW - 1, h: blackH, black: true });
    }
  }

  // iluminación: apretadas (violeta) y reproduciendo (cian)
  for (const r of pianoRects) {
    let c = null;
    if (pressed.has(r.p)) c = 'rgba(124,92,255,0.6)';
    else if (playing && activePitches.has(r.p)) c = 'rgba(53,224,216,0.5)';
    if (c) {
      pianoCtx.fillStyle = c;
      pianoCtx.fillRect(r.x, r.y, r.w, r.h);
    }
  }
}

function pianoHit(x, y) {
  for (const r of pianoRects)
    if (r.black && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.p;
  for (const r of pianoRects)
    if (!r.black && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.p;
  return null;
}

const pointers = new Map();
piano.addEventListener('pointerdown', (e) => {
  piano.setPointerCapture(e.pointerId);
  const p = pianoHit(e.offsetX, e.offsetY);
  if (p == null) return;
  pointers.set(e.pointerId, p);
  pressNote(p, 100);
});
function pianoUp(e) {
  const p = pointers.get(e.pointerId);
  if (p == null) return;
  pointers.delete(e.pointerId);
  releaseNote(p);
}
piano.addEventListener('pointerup', pianoUp);
piano.addEventListener('pointercancel', pianoUp);

function octShift(d) {
  octBase = Math.min(96, Math.max(12, octBase + d * 12));
  octLabel.textContent = 'C' + (octBase / 12 - 1);
  drawPiano();
}
octUp.addEventListener('click', () => octShift(1));
octDown.addEventListener('click', () => octShift(-1));

/* teclado de la computadora */
document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const off = KEYMAP[e.code];
  if (off != null && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    pressNote(octBase + off, 100);
  }
});
document.addEventListener('keyup', (e) => {
  const off = KEYMAP[e.code];
  if (off != null) releaseNote(octBase + off);
});

function pressNote(p, vel) {
  if (pressed.has(p)) return;
  const tr = activeTrack();
  if (!tr) return;
  pressed.set(p, vel);

  if (playing && recording) {
    pushUndo();
    const s = Math.max(0, q(currentBeat()));
    const n = { p, s, d: snapBeat(), v: vel };
    tr.notes.push(n);
    selected = { track: tr, note: n };
    ensureLength(s + snapBeat() * 2);
    renderRoll();
    touch();
    startHold(p, vel, tr, n);
  } else {
    startHold(p, vel, tr, null);
  }
  drawPiano();
}

function releaseNote(p) {
  if (!pressed.has(p)) return;
  pressed.delete(p);
  drawPiano();
  const h = held.get(p);
  if (h) {
    const now = audioCtx.currentTime;
    if (h.oscs) {
      const r = h.r;
      const cur = Math.max(h.og.gain.value, 0.0001);
      h.og.gain.cancelScheduledValues(now);
      h.og.gain.setValueAtTime(cur, now);
      h.og.gain.exponentialRampToValueAtTime(0.0001, now + r);
      for (const o of h.oscs) { try { o.stop(now + r + 0.06); } catch (_) {} }
      if (h.lfo) { try { h.lfo.stop(now + r + 0.06); } catch (_) {} }
    }
    if (h.n) {
      const end = Math.max(h.n.s + snapBeat(), q(currentBeat()));
      h.n.d = end - h.n.s;
      renderRoll();
      touch();
    }
    held.delete(p);
  }
}

function startHold(p, vel, tr, recNote) {
  ensureAudio();
  const now = audioCtx.currentTime;
  if (tr.ch === DRUM_CH) {
    const tg = audioCtx.createGain();
    tg.gain.value = (tr.volume == null ? 80 : tr.volume) / 100;
    tg.connect(audioCtx.destination);
    playDrum(p, (vel / 127) * 0.9, now, tg);
    return;
  }
  const preset = presetFor(tr.program || 0);
  const freq = 440 * Math.pow(2, (p - 69) / 12);
  const A = Math.max(0.002, preset.adsr.a);
  const vol = (vel / 127) * 0.2 * preset.g * (tr.volume == null ? 80 : tr.volume) / 100;

  const og = audioCtx.createGain();
  const f = audioCtx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(preset.flt.from, now);
  if (preset.flt.t > 0) f.frequency.exponentialRampToValueAtTime(preset.flt.to, now + preset.flt.t);
  else f.frequency.value = preset.flt.from;
  f.Q.value = preset.flt.q;
  og.connect(f);
  f.connect(masterIn);

  const oscs = [];
  for (const spec of preset.oscs) {
    const o = audioCtx.createOscillator();
    o.type = spec.t;
    o.frequency.value = freq * (spec.m || 1);
    if (spec.d) o.detune.value = spec.d;
    const og2 = audioCtx.createGain();
    og2.gain.value = spec.g;
    o.connect(og2);
    og2.connect(og);
    oscs.push(o);
  }

  let lfo = null;
  if (preset.vib) {
    lfo = audioCtx.createOscillator();
    lfo.frequency.value = preset.vib;
    const lg = audioCtx.createGain();
    lg.gain.value = 6;
    lfo.connect(lg);
    for (const o of oscs) lg.connect(o.detune);
  }

  og.gain.setValueAtTime(0.0001, now);
  og.gain.linearRampToValueAtTime(vol, now + A);
  if (preset.adsr.d > 0) {
    og.gain.exponentialRampToValueAtTime(Math.max(vol * preset.adsr.s, 0.0001), now + A + preset.adsr.d);
  }
  for (const o of oscs) o.start(now);
  if (lfo) lfo.start(now);

  held.set(p, { oscs, og, tr, r: preset.adsr.r, n: recNote, lfo });
  voices.push({ o: oscs[0], g: og });
  if (voices.length > 400) voices.splice(0, voices.length - 400);
}

/* ---------- entrada en el roll ---------- */
function beatFromX(x) { return (x - KEYS_W) / zoom; }

function hitActive(x, y) {
  const tr = activeTrack();
  if (!tr) return null;
  for (let i = tr.notes.length - 1; i >= 0; i--) {
    const n = tr.notes[i];
    const nx = KEYS_W + n.s * zoom, ny = pitchToY(n.p), nw = Math.max(6, n.d * zoom - 1);
    if (x >= nx - 1 && x <= nx + nw + 1 && y >= ny && y <= ny + ROW_H - 1) return n;
  }
  return null;
}

function hitAny(x, y) {
  for (let ti = project.tracks.length - 1; ti >= 0; ti--) {
    const tr = project.tracks[ti];
    for (let i = tr.notes.length - 1; i >= 0; i--) {
      const n = tr.notes[i];
      const nx = KEYS_W + n.s * zoom, ny = pitchToY(n.p), nw = Math.max(6, n.d * zoom - 1);
      if (x >= nx - 1 && x <= nx + nw + 1 && y >= ny && y <= ny + ROW_H - 1) return { tr, n, ti };
    }
  }
  return null;
}

roll.addEventListener('pointerdown', (e) => {
  if (e.button === 2) return;
  if (tool === 'hand') {
    roll.setPointerCapture(e.pointerId);
    drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, sl: wrap.scrollLeft, st: wrap.scrollTop };
    return;
  }
  if (playing) return;
  const x = e.offsetX, y = e.offsetY;
  const beat = beatFromX(x);
  if (beat < 0) return;
  const pitch = pitchAt(y);
  if (tool === 'eraser') {
    const tr0 = activeTrack();
    const hit0 = hitActive(x, y);
    if (hit0) {
      pushUndo();
      tr0.notes.splice(tr0.notes.indexOf(hit0), 1);
      if (selected && selected.note === hit0) selected = null;
      renderRoll();
      touch();
    }
    drag = { mode: 'erase' };
    return;
  }
  roll.setPointerCapture(e.pointerId);

  const any = hitAny(x, y);
  if (any && any.ti !== active) {
    active = any.ti;
    selected = null;
    renderTracks();
    renderRoll();
    status('Pista activa: ' + any.tr.name);
    return;
  }

  const tr = activeTrack();
  const hit = hitActive(x, y);
  if (hit) {
    selected = { track: tr, note: hit };
    const edge = KEYS_W + hit.s * zoom + Math.max(6, hit.d * zoom - 1) - x <= 7;
    drag = {
      mode: edge ? 'resize' : 'move',
      note: hit,
      grabOff: beat - hit.s,
      grabPitch: hit.p,
      startX: e.clientX,
      startY: e.clientY,
    };
    pushUndo();
  } else {
    const n = { p: pitch, s: Math.floor(beat * snap) / snap, d: snapBeat(), v: 100 };
    tr.notes.push(n);
    selected = { track: tr, note: n };
    pushUndo();
    drag = { mode: 'create', note: n, startX: e.clientX, startY: e.clientY };
  }
  renderRoll();
  touch();
});

roll.addEventListener('pointermove', (e) => {
  if (drag && drag.mode === 'pan') {
    wrap.scrollLeft = drag.sl - (e.clientX - drag.sx);
    wrap.scrollTop = drag.st - (e.clientY - drag.sy);
    return;
  }
  if (drag && drag.mode === 'erase') {
    const tr0 = activeTrack();
    const hit0 = hitActive(e.offsetX, e.offsetY);
    if (hit0) {
      tr0.notes.splice(tr0.notes.indexOf(hit0), 1);
      if (selected && selected.note === hit0) selected = null;
      renderRoll();
      touch();
    }
    return;
  }
  if (!drag) {
    if (tool !== 'pencil') return;
    const x = e.offsetX, y = e.offsetY;
    const hit = hitActive(x, y);
    if (!hit) roll.style.cursor = 'crosshair';
    else roll.style.cursor = (KEYS_W + hit.s * zoom + Math.max(6, hit.d * zoom - 1) - x <= 7) ? 'ew-resize' : 'grab';
    return;
  }
  const beat = beatFromX(e.offsetX);
  const n = drag.note;
  if (drag.mode === 'move') {
    const dy = e.clientY - drag.startY;
    n.s = Math.max(0, q(beat - drag.grabOff));
    n.p = Math.min(HIGH_P, Math.max(0, drag.grabPitch + Math.round(dy / ROW_H)));
  } else {
    n.d = Math.max(snapBeat(), q(beat - n.s));
  }
  ensureLength(n.s + n.d);
  renderRoll();
  touch();
});

function endDrag() { drag = null; }
roll.addEventListener('pointerup', endDrag);
roll.addEventListener('pointercancel', endDrag);

roll.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const tr = activeTrack();
  const hit = hitActive(e.offsetX, e.offsetY);
  if (hit) {
    pushUndo();
    tr.notes.splice(tr.notes.indexOf(hit), 1);
    if (selected && selected.note === hit) selected = null;
    renderRoll();
    touch();
  }
});

roll.addEventListener('wheel', (e) => {
  if (playing) return;
  const hit = hitActive(e.offsetX, e.offsetY);
  if (!hit) return;
  e.preventDefault();
  const dir = e.deltaY < 0 ? 4 : -4;
  if (!hit._velUndo) {
    pushUndo();
    hit._velUndo = true;
    clearTimeout(hit._velT);
    hit._velT = setTimeout(() => { delete hit._velUndo; }, 800);
  }
  hit.v = Math.min(127, Math.max(1, (hit.v == null ? 100 : hit.v) + dir));
  renderRoll();
  touch();
  status('Velocidad: ' + hit.v);
}, { passive: false });

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    const tr = activeTrack();
    if (selected && selected.note && tr.notes.includes(selected.note)) {
      pushUndo();
      tr.notes.splice(tr.notes.indexOf(selected.note), 1);
      selected = null;
      renderRoll();
      touch();
    }
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  }
});

/* ---------- reproducción ---------- */
function currentBeat() {
  return playStartBeat + (audioCtx.currentTime - playStartAt) * project.bpm / 60;
}

function beatToTime(beat) {
  return playStartAt + (beat - playStartBeat) * 60 / project.bpm;
}

function togglePlay() { playing ? stopPlayback() : startPlayback(); }

function updatePlayBtn() { btnPlay.textContent = playing ? '■ Detener' : '▶ Reproducir'; }

function updateRecBtn() {
  btnRec.textContent = recording ? '■ Grabando' : '● Grabar';
  btnRec.classList.toggle('on', recording);
}

function audible(tr) {
  const anySolo = project.tracks.some((t) => t.solo);
  return !tr.mute && (!anySolo || tr.solo);
}

function startPlayback() {
  ensureAudio();
  playQueue = [];
  for (const tr of project.tracks) {
    if (!audible(tr)) continue;
    for (const n of tr.notes) playQueue.push({ n, tr });
  }
  if (!playQueue.length) { status('No hay notas audibles (¿silenciadas?).'); return; }
  playQueue.sort((a, b) => a.n.s - b.n.s);
  playIdx = 0;
  playStartBeat = 0;
  playStartAt = audioCtx.currentTime + 0.1;
  playing = true;
  voices = [];
  playTimer = setInterval(schedulerTick, 25);
  updatePlayBtn();
  schedulerTick();
  requestAnimationFrame(playFrame);
}

function stopPlayback() {
  playing = false;
  if (recording) { recording = false; updateRecBtn(); status('Grabación terminada. ' + (activeTrack() ? activeTrack().notes.length + ' notas en la pista activa.' : '')); }
  clearInterval(playTimer);
  const now = audioCtx ? audioCtx.currentTime : 0;
  for (const v of voices) {
    try {
      v.g.gain.cancelScheduledValues(now);
      v.g.gain.setValueAtTime(Math.max(v.g.gain.value, 0.0001), now);
      v.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      v.o.stop(now + 0.08);
    } catch (_) {}
  }
  for (const [p, h] of held) {
    try {
      const cur = Math.max(h.og.gain.value, 0.0001);
      h.og.gain.cancelScheduledValues(now);
      h.og.gain.setValueAtTime(cur, now);
      h.og.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      for (const o of h.oscs) o.stop(now + 0.08);
    } catch (_) {}
  }
  held.clear();
  pressed.clear();
  voices = [];
  activePitches = new Set();
  drawKeys();
  drawOverlay();
  drawPiano();
  updatePlayBtn();
  touch();
}

function schedulerTick() {
  if (!playing) return;
  const ahead = audioCtx.currentTime + 0.12;
  while (playIdx < playQueue.length && beatToTime(playQueue[playIdx].n.s) < ahead) {
    const it = playQueue[playIdx++];
    const tOn = Math.max(audioCtx.currentTime, beatToTime(it.n.s));
    const tOff = beatToTime(it.n.s + it.n.d);
    if (tOff > audioCtx.currentTime) playNote(it.n, it.tr, tOn, tOff);
  }
  const endT = beatToTime(maxEnd()) + 0.4;
  if (playIdx >= playQueue.length && audioCtx.currentTime > endT) {
    if (loop && !recording) {
      playStartBeat = 0;
      playStartAt = audioCtx.currentTime + 0.05;
      playIdx = 0;
    } else {
      stopPlayback();
    }
  }
}

function playNote(n, tr, tOn, tOff) {
  const vel = ((n.v == null ? 100 : n.v) / 127) * 0.9;
  const trackVol = (tr.volume == null ? 80 : tr.volume) / 100;
  const tg = audioCtx.createGain();
  tg.gain.value = trackVol;
  tg.connect(audioCtx.destination);

  if (tr.ch === DRUM_CH) { playDrum(n.p, vel, tOn, tg); return; }

  const preset = presetFor(tr.program || 0);
  const freq = 440 * Math.pow(2, (n.p - 69) / 12);
  const vol = vel * 0.2 * preset.g;
  playOscs(preset, freq, vol, tOn, tOff, tg);
  if (voices.length > 400) voices.splice(0, voices.length - 400);
}

/* construye osciladores + filtro + envolvente ADSR; devuelve el tiempo de parada */
function playOscs(preset, freq, vol, tOn, tOff, dest) {
  const { a, d, s, r } = preset.adsr;
  const og = audioCtx.createGain();
  const f = audioCtx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(preset.flt.from, tOn);
  if (preset.flt.t > 0) f.frequency.exponentialRampToValueAtTime(preset.flt.to, tOn + preset.flt.t);
  else f.frequency.value = preset.flt.from;
  f.Q.value = preset.flt.q;
  og.connect(f);
  f.connect(dest);

  const oscs = [];
  for (const spec of preset.oscs) {
    const o = audioCtx.createOscillator();
    o.type = spec.t;
    o.frequency.value = freq * (spec.m || 1);
    if (spec.d) o.detune.value = spec.d;
    const og2 = audioCtx.createGain();
    og2.gain.value = spec.g;
    o.connect(og2);
    og2.connect(og);
    oscs.push(o);
  }

  let lfo = null;
  if (preset.vib) {
    lfo = audioCtx.createOscillator();
    lfo.frequency.value = preset.vib;
    const lg = audioCtx.createGain();
    lg.gain.value = 6;
    lfo.connect(lg);
    for (const o of oscs) lg.connect(o.detune);
  }

  og.gain.setValueAtTime(0.0001, tOn);
  og.gain.linearRampToValueAtTime(vol, tOn + a);
  const dEnd = tOn + a + d;
  const sus = Math.max(vol * s, 0.0001);
  if (d > 0) og.gain.exponentialRampToValueAtTime(sus, dEnd);
  else og.gain.setValueAtTime(Math.max(vol, 0.0001), Math.min(dEnd, tOff));
  const relStart = Math.max(dEnd, tOff);
  og.gain.setValueAtTime(Math.max(vol * (s || 1), 0.0001), relStart);
  og.gain.exponentialRampToValueAtTime(0.0001, relStart + r);
  const stopT = relStart + r + 0.06;
  for (const o of oscs) { o.start(tOn); o.stop(stopT); voices.push({ o, g: og }); }
  if (lfo) { lfo.start(tOn); lfo.stop(stopT); }
  return stopT;
}

function makeImpulse(ctx, dur, decay) {
  const sr = ctx.sampleRate, len = Math.floor(sr * dur);
  const buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

/* cadena maestra: mezcla seca + reverb por convolución + compresor */
function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterIn = audioCtx.createGain();
    masterIn.gain.value = 0.9;
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 22;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    const dry = audioCtx.createGain();
    dry.gain.value = 0.82;
    const send = audioCtx.createGain();
    send.gain.value = 0.17;
    const conv = audioCtx.createConvolver();
    conv.buffer = makeImpulse(audioCtx, 1.9, 2.4);
    const wet = audioCtx.createGain();
    wet.gain.value = 0.9;
    masterIn.connect(dry);
    dry.connect(comp);
    masterIn.connect(send);
    send.connect(conv);
    conv.connect(wet);
    wet.connect(comp);
    comp.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function getNoise(ctx) {
  if (!noiseBuf) {
    const sr = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, sr, sr);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function playDrum(p, vel, t, dest) {
  const noiseHit = (dur, freq, type, gain) => {
    const src = audioCtx.createBufferSource();
    src.buffer = getNoise(audioCtx);
    const f = audioCtx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(vel * gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5, dur + 0.05);
    voices.push({ o: src, g });
  };

  const toneDrop = (f0, f1, dur, gain) => {
    const o = audioCtx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(vel * gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.03);
    voices.push({ o, g });
  };

  if (p === 35 || p === 36) { toneDrop(130, 42, 0.16, 1.1); noiseHit(0.02, 4000, 'highpass', 0.45); }
  else if (p === 38 || p === 37 || p === 39) { toneDrop(210, 160, 0.06, 0.4); noiseHit(0.14, 2200, 'bandpass', 0.9); }
  else if (p === 42 || p === 44) noiseHit(0.045, 8000, 'highpass', 0.5);
  else if (p === 46) noiseHit(0.35, 7500, 'highpass', 0.45);
  else if (p === 49 || p === 57) noiseHit(1.3, 6000, 'highpass', 0.5);
  else if (p === 51 || p === 59) noiseHit(0.9, 5500, 'bandpass', 0.35);
  else if (p >= 41 && p <= 48) toneDrop(340 - (p - 41) * 12, 130, 0.22, 0.8);
  else if (p === 62 || p === 63) noiseHit(0.09, 9000, 'highpass', 0.4);
  else if (p === 70 || p === 75) noiseHit(0.03, 3000, 'bandpass', 0.4);
  else noiseHit(0.05, 2500, 'bandpass', 0.4);
  if (voices.length > 400) voices.splice(0, voices.length - 400);
}

/* ---------- archivos ---------- */
function exportMidi() {
  const bytes = MidiLib.write({ bpm: project.bpm, name: 'Editor MIDI — Fader', tracks: project.tracks, ppq: PPQ });
  const blob = new Blob([bytes], { type: 'audio/midi' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cancion.mid';
  a.click();
  URL.revokeObjectURL(a.href);
  status('Exportado: cancion.mid');
}

function importMidi(file) {
  file.arrayBuffer().then((buf) => {
    const parsed = MidiLib.parse(buf);
    pushUndo();
    project = {
      bpm: parsed.bpm,
      tracks: parsed.tracks.map((t) => ({
        name: (t.name || 'Canal').slice(0, 40),
        ch: t.ch,
        program: t.program,
        volume: 80,
        mute: false,
        solo: false,
        notes: t.notes.map((n) => ({ p: n.p, s: n.s, d: n.d, v: n.v })),
      })),
    };
    active = 0;
    inBpm.value = project.bpm;
    ensureLength(maxEnd());
    renderRoll();
    renderTracks();
    touch();
    status(`Abierto: ${file.name} — ${project.tracks.length} pista(s), ${Math.round(project.bpm)} BPM.`);
  }).catch((err) => status('No se pudo abrir: ' + err.message));
}

btnOpen.addEventListener('click', () => fileIn.click());
fileIn.addEventListener('change', () => {
  if (fileIn.files.length) importMidi(fileIn.files[0]);
  fileIn.value = '';
});
btnExport.addEventListener('click', exportMidi);
btnUndo.addEventListener('click', undo);
btnQuantize.addEventListener('click', quantize);
btnAddTrack.addEventListener('click', () => addTrack('normal'));
btnAddDrums.addEventListener('click', () => addTrack('drums'));
btnPlay.addEventListener('click', togglePlay);
btnRec.addEventListener('click', () => {
  if (recording) { recording = false; stopPlayback(); }
  else {
    recording = true;
    updateRecBtn();
    if (!playing) startPlayback();
    status('Grabando en: ' + (activeTrack() ? activeTrack().name : '—') + '. Tocá el piano abajo.');
  }
});
btnLoop.addEventListener('click', () => { loop = !loop; btnLoop.classList.toggle('on', loop); status(loop ? 'Repetición activada.' : 'Repetición desactivada.'); });

/* herramientas: lápiz, borrador, mano */
function setTool(t) {
  tool = t;
  roll.className = 'tool-' + t;
  document.getElementById('tool-pencil').classList.toggle('on', t === 'pencil');
  document.getElementById('tool-eraser').classList.toggle('on', t === 'eraser');
  document.getElementById('tool-hand').classList.toggle('on', t === 'hand');
}
document.getElementById('tool-pencil').addEventListener('click', () => { setTool('pencil'); status('Lápiz: clic crea, arrastre estira.'); });
document.getElementById('tool-eraser').addEventListener('click', () => { setTool('eraser'); status('Borrador: clic o arrastre sobre la nota la borra.'); });
document.getElementById('tool-hand').addEventListener('click', () => { setTool('hand'); status('Mano: arrastrá para mover la vista.'); });

inBpm.addEventListener('change', () => {
  project.bpm = Math.min(300, Math.max(20, Number(inBpm.value) || 120));
  inBpm.value = project.bpm;
  touch();
});
inSnap.addEventListener('change', () => { snap = Number(inSnap.value); renderRoll(); });
inZoom.addEventListener('change', () => {
  zoom = 48 * Number(inZoom.value);
  sizeRoll();
  renderRoll();
});

wrap.addEventListener('scroll', drawKeys);
window.addEventListener('resize', () => { sizeOverlays(); sizePiano(); });

/* ---------- demo inicial ---------- */
function demoProject() {
  return {
    bpm: 120,
    tracks: [
      { name: 'Piano', ch: 0, program: 0, volume: 80, mute: false, solo: false, notes: [
        { p: 69, s: 0, d: 0.5, v: 96 }, { p: 72, s: 0.5, d: 0.5, v: 84 }, { p: 76, s: 1, d: 1, v: 104 },
        { p: 74, s: 2, d: 0.5, v: 92 }, { p: 72, s: 2.5, d: 0.5, v: 84 }, { p: 71, s: 3, d: 1, v: 96 },
        { p: 69, s: 4, d: 0.5, v: 96 }, { p: 72, s: 4.5, d: 0.5, v: 84 }, { p: 76, s: 5, d: 1, v: 104 },
        { p: 77, s: 6, d: 0.5, v: 92 }, { p: 76, s: 6.5, d: 0.5, v: 84 }, { p: 74, s: 7, d: 1, v: 96 },
        { p: 74, s: 8, d: 0.5, v: 96 }, { p: 77, s: 8.5, d: 0.5, v: 88 }, { p: 81, s: 9, d: 1, v: 110 },
        { p: 79, s: 10, d: 0.5, v: 92 }, { p: 77, s: 10.5, d: 0.5, v: 84 }, { p: 76, s: 11, d: 1, v: 96 },
        { p: 79, s: 12, d: 0.5, v: 92 }, { p: 76, s: 12.5, d: 0.5, v: 84 }, { p: 74, s: 13, d: 0.5, v: 80 },
        { p: 72, s: 13.5, d: 0.5, v: 84 }, { p: 71, s: 14, d: 2, v: 100 },
      ] },
      { name: 'Cuerdas', ch: 1, program: 48, volume: 70, mute: false, solo: false, notes: [
        { p: 57, s: 0, d: 2, v: 72 }, { p: 60, s: 0, d: 2, v: 68 }, { p: 64, s: 0, d: 2, v: 68 },
        { p: 57, s: 2, d: 2, v: 64 }, { p: 60, s: 2, d: 2, v: 60 }, { p: 64, s: 2, d: 2, v: 60 },
        { p: 57, s: 4, d: 2, v: 72 }, { p: 60, s: 4, d: 2, v: 68 }, { p: 64, s: 4, d: 2, v: 68 },
        { p: 57, s: 6, d: 2, v: 64 }, { p: 60, s: 6, d: 2, v: 60 }, { p: 64, s: 6, d: 2, v: 60 },
        { p: 53, s: 8, d: 2, v: 72 }, { p: 57, s: 8, d: 2, v: 68 }, { p: 60, s: 8, d: 2, v: 68 },
        { p: 53, s: 10, d: 2, v: 64 }, { p: 57, s: 10, d: 2, v: 60 }, { p: 60, s: 10, d: 2, v: 60 },
        { p: 55, s: 12, d: 2, v: 72 }, { p: 59, s: 12, d: 2, v: 68 }, { p: 62, s: 12, d: 2, v: 68 },
        { p: 55, s: 14, d: 2, v: 64 }, { p: 59, s: 14, d: 2, v: 60 }, { p: 62, s: 14, d: 2, v: 60 },
      ] },
      { name: 'Bajo', ch: 2, program: 33, volume: 85, mute: false, solo: false, notes: [
        { p: 45, s: 0, d: 1, v: 100 }, { p: 45, s: 1, d: 1, v: 88 }, { p: 45, s: 2, d: 1, v: 100 }, { p: 52, s: 3, d: 1, v: 90 },
        { p: 45, s: 4, d: 1, v: 100 }, { p: 45, s: 5, d: 1, v: 88 }, { p: 45, s: 6, d: 1, v: 100 }, { p: 52, s: 7, d: 1, v: 90 },
        { p: 41, s: 8, d: 1, v: 100 }, { p: 41, s: 9, d: 1, v: 88 }, { p: 41, s: 10, d: 1, v: 100 }, { p: 48, s: 11, d: 1, v: 90 },
        { p: 43, s: 12, d: 1, v: 100 }, { p: 43, s: 13, d: 1, v: 88 }, { p: 43, s: 14, d: 1, v: 100 }, { p: 50, s: 15, d: 1, v: 90 },
      ] },
      { name: 'Percusión', ch: DRUM_CH, program: 0, volume: 70, mute: false, solo: false, notes: [
        { p: 36, s: 0, d: 0.25, v: 110 }, { p: 42, s: 0.5, d: 0.25, v: 70 }, { p: 38, s: 1, d: 0.25, v: 96 },
        { p: 42, s: 1.5, d: 0.25, v: 70 }, { p: 36, s: 2, d: 0.25, v: 110 }, { p: 42, s: 2.5, d: 0.25, v: 70 },
        { p: 38, s: 3, d: 0.25, v: 96 }, { p: 42, s: 3.5, d: 0.25, v: 70 },
        { p: 36, s: 4, d: 0.25, v: 110 }, { p: 42, s: 4.5, d: 0.25, v: 70 }, { p: 38, s: 5, d: 0.25, v: 96 },
        { p: 42, s: 5.5, d: 0.25, v: 70 }, { p: 36, s: 6, d: 0.25, v: 110 }, { p: 42, s: 6.5, d: 0.25, v: 70 },
        { p: 38, s: 7, d: 0.25, v: 96 }, { p: 46, s: 7.5, d: 0.5, v: 80 },
        { p: 36, s: 8, d: 0.25, v: 110 }, { p: 42, s: 8.5, d: 0.25, v: 70 }, { p: 38, s: 9, d: 0.25, v: 96 },
        { p: 42, s: 9.5, d: 0.25, v: 70 }, { p: 36, s: 10, d: 0.25, v: 110 }, { p: 42, s: 10.5, d: 0.25, v: 70 },
        { p: 38, s: 11, d: 0.25, v: 96 }, { p: 42, s: 11.5, d: 0.25, v: 70 },
        { p: 36, s: 12, d: 0.25, v: 110 }, { p: 42, s: 12.5, d: 0.25, v: 70 }, { p: 38, s: 13, d: 0.25, v: 96 },
        { p: 42, s: 13.5, d: 0.25, v: 70 }, { p: 38, s: 14, d: 0.5, v: 100 }, { p: 42, s: 14.5, d: 0.25, v: 80 },
        { p: 46, s: 15, d: 0.5, v: 85 }, { p: 49, s: 15.5, d: 1, v: 100 },
      ] },
    ],
  };
}

function loadProject(p, scrollOnLoad) {
  project = p;
  active = 0;
  selected = null;
  totalBeats = 64;
  ensureLength(maxEnd());
  inBpm.value = project.bpm;
  renderTracks();
  renderRoll();
  if (scrollOnLoad) {
    // vista inicial: C4 en el centro, compás 1 a la izquierda
    wrap.scrollLeft = 0;
    wrap.scrollTop = Math.max(0, pitchToY(72) - wrap.clientHeight / 2 + ROW_H);
    drawKeys();
  }
}

/* ---------- arranque ---------- */
sizeRoll();
sizeOverlays();
sizePiano();
octLabel.textContent = 'C' + (octBase / 12 - 1);
let restored = false;
try {
  const saved = localStorage.getItem(STORE_KEY);
  if (saved) {
    const st = JSON.parse(saved);
    if (st && st.v === 2 && Array.isArray(st.tracks) && st.tracks.length) {
      loadProject({ bpm: st.bpm || 120, tracks: st.tracks }, true);
      restored = true;
    }
  }
} catch (_) {}
if (!restored) loadProject(demoProject(), true);
touch();
status(restored ? 'Proyecto restaurado. El piano está abajo: tocá con el mouse o con Z S X D C…' : 'Preludio de ejemplo. El piano está abajo: tocá con el mouse o con Z S X D C…');
})();
