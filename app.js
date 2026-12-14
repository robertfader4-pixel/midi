'use strict';
/* Editor MIDI — piano roll, reproducción y archivos .mid.
   Depende de MidiLib (midi.js). */

(() => {
const KEYS_W = 76;
const ROW_H = 18;
const LOW_P = 21;   // A0
const HIGH_P = 108; // C8
const N_ROWS = HIGH_P - LOW_P + 1;
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BLACK = new Set([1, 3, 6, 8, 10]);
const CH_COLORS = ['#8f6bff', '#35e0d8', '#ff7ab6', '#ffd166', '#8ef07a', '#ff9d5c', '#6ec3ff', '#c79bff', '#f2f2f2', '#7ad9a0'];
const PPQ = 480;

const wrap = document.getElementById('roll-wrap');
const roll = document.getElementById('roll');
const keys = document.getElementById('keys');
const overlay = document.getElementById('overlay');
const fileIn = document.getElementById('file-in');
const statusEl = document.getElementById('status');
const btnPlay = document.getElementById('btn-play');
const btnOpen = document.getElementById('btn-open');
const btnExport = document.getElementById('btn-export');
const btnUndo = document.getElementById('btn-undo');
const btnClear = document.getElementById('btn-clear');
const inBpm = document.getElementById('in-bpm');
const inSnap = document.getElementById('in-snap');
const inZoom = document.getElementById('in-zoom');

const rollCtx = roll.getContext('2d');
const keysCtx = keys.getContext('2d');
const ovlCtx = overlay.getContext('2d');

let notes = [];
let bpm = 120;
let snap = 4;        // subdivisiones por pulso
let zoom = 48;       // px por pulso
let totalBeats = 64;
let selected = null;
let undoStack = [];

let audioCtx = null;
let playing = false;
let playQueue = [];
let playIdx = 0;
let playStartAt = 0;
let playStartBeat = 0;
let playTimer = 0;
let activePitches = new Set();
let voices = [];

let drag = null; // { mode, note, grabOff, grabPitch, startX, startY, undoPushed }

const snapBeat = () => 1 / snap;
const q = (v) => Math.round(v * snap) / snap;

function status(msg) { statusEl.textContent = msg; }

function maxEnd() {
  let m = 0;
  for (const n of notes) m = Math.max(m, n.s + n.d);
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
  undoStack.push(JSON.stringify(notes));
  if (undoStack.length > 100) undoStack.shift();
  btnUndo.disabled = false;
}

function undo() {
  const snapText = undoStack.pop();
  if (snapText == null) { status('Nada para deshacer.'); return; }
  notes = JSON.parse(snapText);
  selected = null;
  ensureLength(maxEnd());
  renderRoll();
  status('Deshecho.');
  btnUndo.disabled = undoStack.length === 0;
}

/* ---------- coordenadas ---------- */
const pitchToY = (p) => (HIGH_P - p) * ROW_H;
const pitchAt = (y) => Math.min(HIGH_P, Math.max(LOW_P, HIGH_P - Math.floor(y / ROW_H)));
const noteX = (n) => KEYS_W + n.s * zoom;
const noteW = (n) => Math.max(6, n.d * zoom - 1);

function hitTest(x, y) {
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i];
    const nx = noteX(n), ny = pitchToY(n.p), nw = noteW(n);
    if (x >= nx - 1 && x <= nx + nw + 1 && y >= ny && y <= ny + ROW_H - 1) return n;
  }
  return null;
}

/* ---------- dibujo ---------- */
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

  // filas
  for (let row = 0; row < N_ROWS; row++) {
    const p = HIGH_P - row;
    const black = BLACK.has(p % 12);
    rollCtx.fillStyle = black ? 'rgba(255,255,255,0.012)' : 'rgba(255,255,255,0.03)';
    rollCtx.fillRect(KEYS_W, row * ROW_H, w - KEYS_W, ROW_H);
    if (p % 12 === 0) {
      rollCtx.fillStyle = 'rgba(255,255,255,0.07)';
      rollCtx.fillRect(KEYS_W, row * ROW_H + ROW_H - 1, w - KEYS_W, 1);
    }
  }

  // rejilla temporal
  const subBeat = snapBeat();
  const drawSub = zoom / snap >= 13;
  for (let b = 0; b <= totalBeats; b += subBeat) {
    const x = KEYS_W + b * zoom;
    let color, width = 1;
    if (b % 4 === 0) { color = 'rgba(255,255,255,0.13)'; }
    else if (b % 1 === 0) { color = 'rgba(255,255,255,0.055)'; }
    else if (drawSub) { color = 'rgba(255,255,255,0.028)'; }
    else continue;
    if (Number.isInteger(b * 4) && zoom * subBeat < 7 && b % 4 !== 0) continue;
    rollCtx.fillStyle = color;
    rollCtx.fillRect(x - width / 2, 0, width, h);
  }

  // números de compás
  rollCtx.font = '10px Inter, sans-serif';
  rollCtx.fillStyle = 'rgba(157,147,184,0.8)';
  for (let bar = 0; bar * 4 < totalBeats; bar++) {
    rollCtx.fillText(String(bar + 1), KEYS_W + bar * 4 * zoom + 5, 12);
  }
  rollCtx.fillStyle = 'rgba(255,255,255,0.25)';
  rollCtx.fillRect(KEYS_W - 1, 0, 1, h);

  // notas
  for (const n of notes) {
    const x = noteX(n), y = pitchToY(n.p), nw = noteW(n), nh = ROW_H - 2;
    const col = CH_COLORS[(n.ch || 0) % CH_COLORS.length];
    rollCtx.fillStyle = col;
    rollCtx.globalAlpha = n === selected ? 1 : 0.82;
    roundRect(rollCtx, x, y + 1, nw, nh, 3);
    rollCtx.fill();
    rollCtx.globalAlpha = 1;
    if (n === selected) {
      rollCtx.strokeStyle = '#ffffff';
      rollCtx.lineWidth = 1.5;
      roundRect(rollCtx, x, y + 1, nw, nh, 3);
      rollCtx.stroke();
    }
    rollCtx.fillStyle = 'rgba(0,0,0,0.35)';
    rollCtx.fillRect(x, y + 1, Math.min(4, nw), nh);
  }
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
    const black = BLACK.has(p % 12);
    keysCtx.fillStyle = black ? '#171123' : '#e9e6f2';
    keysCtx.fillRect(0, y, w, ROW_H - 1);
    if (black) {
      keysCtx.fillStyle = 'rgba(255,255,255,0.06)';
      keysCtx.fillRect(0, y + ROW_H - 1, w, 1);
    }
    if (p % 12 === 0) {
      keysCtx.fillStyle = black ? '#9d93b8' : '#4a4260';
      keysCtx.fillText('C' + (p / 12 - 1), w - 30, y + ROW_H - 5);
      keysCtx.fillStyle = 'rgba(255,255,255,0.18)';
      keysCtx.fillRect(0, y + ROW_H - 1, w, 1);
    }
  }
  // filas fuera de rango
  if (wrap.scrollTop > N_ROWS * ROW_H) {
    keysCtx.fillStyle = '#0d0818';
    keysCtx.fillRect(0, 0, w, h);
  }
  // filas activas durante la reproducción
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
  if (x < KEYS_W - 2 || x > w) return;
  ovlCtx.fillStyle = 'rgba(53,224,216,0.9)';
  ovlCtx.fillRect(x, 0, 1.5, h);
  ovlCtx.fillStyle = 'rgba(53,224,216,0.12)';
  ovlCtx.fillRect(x - 14, 0, 14, h);
  ovlCtx.beginPath();
  ovlCtx.moveTo(x, 0);
  ovlCtx.lineTo(x - 6, -4);
  ovlCtx.lineTo(x + 2, -4);
  ovlCtx.fill();
}

function playFrame() {
  if (!playing) return;
  // notas activas ahora
  const cb = currentBeat();
  activePitches = new Set(
    playQueue.filter((n) => n.s <= cb && cb < n.s + n.d).map((n) => n.p)
  );
  drawKeys();
  drawOverlay();
  requestAnimationFrame(playFrame);
}

/* ---------- entrada ---------- */
function beatFromX(x) { return (x - KEYS_W) / zoom; }

roll.addEventListener('pointerdown', (e) => {
  if (playing) return;
  if (e.button === 2) return;
  const x = e.offsetX, y = e.offsetY;
  const beat = beatFromX(x);
  if (beat < 0) return;
  const pitch = pitchAt(y);
  const hit = hitTest(x, y);
  roll.setPointerCapture(e.pointerId);
  if (hit) {
    selected = hit;
    const edge = noteX(hit) + noteW(hit) - x <= 7;
    drag = {
      mode: edge ? 'resize' : 'move',
      note: hit,
      grabOff: beat - hit.s,
      grabPitch: hit.p,
      startX: e.clientX,
      startY: e.clientY,
      offX: e.offsetX,
      offY: e.offsetY,
    };
    pushUndo();
  } else {
    const n = { p: pitch, s: Math.floor(beat * snap) / snap, d: snapBeat(), v: 100, ch: 0 };
    notes.push(n);
    selected = n;
    pushUndo();
    drag = { mode: 'create', note: n, startX: e.clientX, startY: e.clientY, offX: e.offsetX, offY: e.offsetY };
  }
  renderRoll();
});

roll.addEventListener('pointermove', (e) => {
  if (!drag) {
    // cursor
    const x = e.offsetX, y = e.offsetY;
    const hit = hitTest(x, y);
    if (!hit) roll.style.cursor = 'default';
    else roll.style.cursor = (noteX(hit) + noteW(hit) - x <= 7) ? 'ew-resize' : 'grab';
    return;
  }
  const beat = beatFromX(e.offsetX);
  const n = drag.note;
  if (drag.mode === 'move') {
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    n.s = Math.max(0, q(beat - drag.grabOff));
    n.p = Math.min(HIGH_P, Math.max(0, drag.grabPitch + Math.round(dy / ROW_H)));
  } else { // create | resize
    n.d = Math.max(snapBeat(), q(beat - n.s));
  }
  ensureLength(n.s + n.d);
  renderRoll();
});

function endDrag() { drag = null; }
roll.addEventListener('pointerup', endDrag);
roll.addEventListener('pointercancel', endDrag);

roll.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const hit = hitTest(e.offsetX, e.offsetY);
  if (hit) {
    pushUndo();
    notes.splice(notes.indexOf(hit), 1);
    if (selected === hit) selected = null;
    renderRoll();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (selected) {
      pushUndo();
      notes.splice(notes.indexOf(selected), 1);
      selected = null;
      renderRoll();
    }
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  }
});

/* ---------- reproducción ---------- */
function currentBeat() {
  return playStartBeat + (audioCtx.currentTime - playStartAt) * bpm / 60;
}

function togglePlay() { playing ? stopPlayback() : startPlayback(); }

function updatePlayBtn() {
  btnPlay.textContent = playing ? '■ Detener' : '▶ Reproducir';
}

function startPlayback() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  playQueue = notes.slice().sort((a, b) => a.s - b.s);
  if (!playQueue.length) { status('No hay notas que reproducir.'); return; }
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
  clearInterval(playTimer);
  const now = audioCtx ? audioCtx.currentTime : 0;
  for (const v of voices) {
    try {
      v.g.gain.cancelScheduledValues(now);
      v.g.gain.setValueAtTime(Math.max(v.g.gain.value, 0.0001), now);
      v.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      v.o.stop(now + 0.08);
    } catch (_) { /* ya detenido */ }
  }
  voices = [];
  activePitches = new Set();
  drawKeys();
  drawOverlay();
  updatePlayBtn();
}

function schedulerTick() {
  if (!playing) return;
  const ahead = audioCtx.currentTime + 0.12;
  while (playIdx < playQueue.length && beatToTime(playQueue[playIdx].s) < ahead) {
    const n = playQueue[playIdx++];
    const tOn = Math.max(audioCtx.currentTime, beatToTime(n.s));
    const tOff = beatToTime(n.s + n.d);
    if (tOff > audioCtx.currentTime) playNote(n, tOn, tOff);
  }
  if (playIdx >= playQueue.length && audioCtx.currentTime > beatToTime(maxEnd()) + 0.4) {
    stopPlayback();
  }
}

function beatToTime(beat) {
  return playStartAt + (beat - playStartBeat) * 60 / bpm;
}

function playNote(n, tOn, tOff) {
  const vol = ((n.v == null ? 100 : n.v) / 127) * 0.22;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  const f = audioCtx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 4200;
  o.type = 'triangle';
  o.frequency.value = 440 * Math.pow(2, (n.p - 69) / 12);
  const attackEnd = Math.min(tOn + 0.012, tOff);
  g.gain.setValueAtTime(0.0001, tOn);
  g.gain.linearRampToValueAtTime(vol, attackEnd);
  if (tOff > attackEnd) g.gain.setValueAtTime(vol, tOff);
  g.gain.exponentialRampToValueAtTime(0.0001, tOff + 0.09);
  o.connect(f);
  f.connect(g);
  g.connect(audioCtx.destination);
  o.start(tOn);
  o.stop(tOff + 0.15);
  voices.push({ o, g });
  if (voices.length > 200) voices.splice(0, voices.length - 200);
}

/* ---------- archivos ---------- */
function exportMidi() {
  const bytes = MidiLib.write({ bpm, notes, ppq: PPQ, name: 'Editor MIDI — Fader' });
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
    notes = parsed.notes.map((n) => ({ p: n.p, s: n.s, d: n.d, v: n.v, ch: n.ch || 0 }));
    bpm = parsed.bpm;
    inBpm.value = bpm;
    selected = null;
    ensureLength(maxEnd());
    wrap.scrollTo({ left: 0, top: pitchToY(72) - wrap.clientHeight / 2 + ROW_H });
    renderRoll();
    status(`Abierto: ${file.name} — ${notes.length} notas, ${Math.round(bpm)} BPM.`);
  }).catch((err) => status('No se pudo abrir: ' + err.message));
}

btnOpen.addEventListener('click', () => fileIn.click());
fileIn.addEventListener('change', () => {
  if (fileIn.files.length) importMidi(fileIn.files[0]);
  fileIn.value = '';
});
btnExport.addEventListener('click', exportMidi);
btnUndo.addEventListener('click', undo);
btnClear.addEventListener('click', () => {
  if (!notes.length) return;
  pushUndo();
  notes = [];
  selected = null;
  renderRoll();
  status('Pista vacía.');
});
btnPlay.addEventListener('click', togglePlay);

inBpm.addEventListener('change', () => {
  bpm = Math.min(300, Math.max(20, Number(inBpm.value) || 120));
  inBpm.value = bpm;
});
inSnap.addEventListener('change', () => { snap = Number(inSnap.value); renderRoll(); });
inZoom.addEventListener('change', () => {
  zoom = 48 * Number(inZoom.value);
  sizeRoll();
  renderRoll();
});

wrap.addEventListener('scroll', drawKeys);
window.addEventListener('resize', sizeOverlays);

/* ---------- demo ---------- */
const DEMO = [
  { p: 69, s: 0, d: 0.5, ch: 0 }, { p: 72, s: 0.5, d: 0.5, ch: 0 }, { p: 76, s: 1, d: 1, ch: 0 },
  { p: 74, s: 2, d: 0.5, ch: 0 }, { p: 72, s: 2.5, d: 0.5, ch: 0 }, { p: 71, s: 3, d: 1, ch: 0 },
  { p: 69, s: 4, d: 0.5, ch: 0 }, { p: 72, s: 4.5, d: 0.5, ch: 0 }, { p: 76, s: 5, d: 1, ch: 0 },
  { p: 77, s: 6, d: 0.5, ch: 0 }, { p: 76, s: 6.5, d: 0.5, ch: 0 }, { p: 74, s: 7, d: 1, ch: 0 },
  { p: 74, s: 8, d: 0.5, ch: 0 }, { p: 77, s: 8.5, d: 0.5, ch: 0 }, { p: 81, s: 9, d: 1, ch: 0 },
  { p: 79, s: 10, d: 0.5, ch: 0 }, { p: 77, s: 10.5, d: 0.5, ch: 0 }, { p: 76, s: 11, d: 1, ch: 0 },
  { p: 79, s: 12, d: 0.5, ch: 0 }, { p: 76, s: 12.5, d: 0.5, ch: 0 }, { p: 74, s: 13, d: 0.5, ch: 0 },
  { p: 72, s: 13.5, d: 0.5, ch: 0 }, { p: 71, s: 14, d: 2, ch: 0 },
  { p: 45, s: 0, d: 2, ch: 1 }, { p: 52, s: 0, d: 2, ch: 1 }, { p: 45, s: 2, d: 2, ch: 1 }, { p: 52, s: 2, d: 2, ch: 1 },
  { p: 45, s: 4, d: 2, ch: 1 }, { p: 52, s: 4, d: 2, ch: 1 }, { p: 45, s: 6, d: 2, ch: 1 }, { p: 52, s: 6, d: 2, ch: 1 },
  { p: 41, s: 8, d: 2, ch: 1 }, { p: 48, s: 8, d: 2, ch: 1 }, { p: 41, s: 10, d: 2, ch: 1 }, { p: 48, s: 10, d: 2, ch: 1 },
  { p: 43, s: 12, d: 2, ch: 1 }, { p: 50, s: 12, d: 2, ch: 1 }, { p: 43, s: 14, d: 2, ch: 1 }, { p: 50, s: 14, d: 2, ch: 1 },
];

function loadDemo() {
  notes = DEMO.map((n) => ({ ...n }));
  totalBeats = 32;
  sizeRoll();
  renderRoll();
}

/* ---------- arranque ---------- */
sizeRoll();
sizeOverlays();
loadDemo();
renderRoll();
drawKeys();
status('Preludio de ejemplo cargado. Tocá o abrí tu .mid.');
})();
