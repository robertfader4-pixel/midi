'use strict';
/* MidiLib — lector y escritor de archivos MIDI estándar (SMF 0/1).
   Posiciones y duraciones en pulsos (beats). Proyecto multicanal:
   parse() devuelve una pista por canal; write() escribe formato 1. */
const MidiLib = (() => {
  const PPQ_DEFAULT = 480;

  function vlqRead(d, pos) {
    let value = 0;
    for (;;) {
      const b = d[pos++];
      value = (value << 7) | (b & 0x7F);
      if (!(b & 0x80)) break;
    }
    return { value, pos };
  }

  function vlqWrite(value) {
    if (!Number.isFinite(value) || value < 0) value = 0;
    value = Math.round(value);
    const bytes = [value & 0x7F];
    value >>= 7;
    while (value > 0) {
      bytes.unshift((value & 0x7F) | 0x80);
      value >>= 7;
    }
    return bytes;
  }

  function decodeName(d, from, len) {
    try {
      const slice = d.subarray(from, from + len);
      return new TextDecoder('utf-8', { fatal: false }).decode(slice).trim();
    } catch (_) {
      return '';
    }
  }

  /* parse(ArrayBuffer) -> { ppq, bpm, tracks: [{name, ch, program, notes:[{p,s,d,v}]}] } */
  function parse(buffer) {
    const d = new Uint8Array(buffer);
    if (d.length < 14) throw new Error('El archivo es demasiado corto.');
    if (String.fromCharCode(d[0], d[1], d[2], d[3]) !== 'MThd') {
      throw new Error('No parece un archivo MIDI válido.');
    }
    const u32 = (p) => ((d[p] << 24) | (d[p + 1] << 16) | (d[p + 2] << 8) | d[p + 3]) >>> 0;
    const u16 = (p) => (d[p] << 8) | d[p + 1];
    const headerLen = u32(4);
    const ntrk = u16(10);
    const division = u16(12);
    if (division & 0x8000) throw new Error('MIDI con base SMPTE no soportado todavía.');
    const ppq = division || PPQ_DEFAULT;

    let bpm = 120;
    let tempoFound = false;
    const byCh = Object.create(null);
    const chNames = new Array(16).fill(null);
    const programs = new Array(16).fill(0);

    let pos = 8 + headerLen;
    for (let t = 0; t < ntrk && pos + 8 <= d.length; t++) {
      let trackLen = 0;
      let found = false;
      while (pos + 8 <= d.length) {
        const id = String.fromCharCode(d[pos], d[pos + 1], d[pos + 2], d[pos + 3]);
        trackLen = u32(pos + 4);
        pos += 8;
        if (id === 'MTrk') { found = true; break; }
        pos += trackLen;
      }
      if (!found) break;
      const trackEnd = Math.min(pos + trackLen, d.length);

      let tick = 0;
      let running = 0;
      let pendingName = null;
      const open = Object.create(null);
      const closeOpen = (key, endTick) => {
        const on = open[key];
        if (!on) return;
        const arr = byCh[on.ch] || (byCh[on.ch] = []);
        arr.push({ p: on.p, s: on.s / ppq, d: Math.max(1, endTick - on.s) / ppq, v: on.v });
        delete open[key];
      };

      while (pos < trackEnd) {
        const dl = vlqRead(d, pos);
        pos = dl.pos;
        tick += dl.value;
        if (pos >= trackEnd) break;
        let status = d[pos];
        if (status < 0x80) {
          if (!running) break;
          status = running;
        } else {
          pos++;
          if (status < 0xF0) running = status;
        }

        if (status === 0xFF) {
          if (pos >= trackEnd) break;
          const type = d[pos++];
          const ml = vlqRead(d, pos);
          pos = ml.pos;
          if (type === 0x51 && ml.value === 3) {
            const us = (d[pos] << 16) | (d[pos + 1] << 8) | d[pos + 2];
            if (!tempoFound && us > 0) { bpm = 60000000 / us; tempoFound = true; }
          } else if (type === 0x03 && ml.value > 0) {
            pendingName = decodeName(d, pos, ml.value);
          }
          pos += ml.value;
        } else if (status === 0xF0 || status === 0xF7) {
          const sl = vlqRead(d, pos);
          pos = sl.pos;
          pos += sl.value;
        } else {
          const hi = status & 0xF0;
          const ch = status & 0x0F;
          if (hi === 0x90) {
            const p = d[pos++];
            const v = d[pos++];
            const key = ch * 128 + p;
            if (v > 0) {
              open[key] = { p, s: tick, v, ch };
              if (!chNames[ch] && pendingName) chNames[ch] = pendingName;
            } else closeOpen(key, tick);
          } else if (hi === 0x80) {
            const p = d[pos++];
            pos++;
            closeOpen(ch * 128 + p, tick);
          } else if (hi === 0xC0) {
            programs[ch] = d[pos++];
          } else if (hi === 0xD0) {
            pos += 1;
          } else {
            pos += 2;
          }
        }
      }
      for (const key of Object.keys(open)) closeOpen(key, tick);
      pos = trackEnd;
    }

    const tracks = [];
    for (let c = 0; c < 16; c++) {
      const arr = byCh[c];
      if (!arr || !arr.length) continue;
      const isDrum = c === 9;
      tracks.push({
        name: chNames[c] || (isDrum ? 'Percusión' : 'Canal ' + (c + 1)),
        ch: c,
        program: isDrum ? 0 : programs[c],
        notes: arr.sort((a, b) => a.s - b.s),
      });
    }
    if (!tracks.length) throw new Error('No se encontraron notas en el archivo.');
    return { ppq, bpm: Math.round(bpm * 10) / 10, tracks };
  }

  /* write({bpm, name, tracks}) -> Uint8Array (SMF formato 1: conductor + una pista por canal) */
  function write(project) {
    const ppq = project.ppq || PPQ_DEFAULT;
    const bpm = project.bpm && project.bpm > 0 ? project.bpm : 120;
    const tracks = (project.tracks || []).filter((tr) => tr.notes && tr.notes.length);

    const chunkBytes = [];
    // pista 0: conductor
    const cond = [];
    const projName = new TextEncoder().encode(project.name || 'Editor MIDI');
    cond.push(0x00, 0xFF, 0x03, ...vlqWrite(projName.length), ...projName);
    cond.push(0x00, 0xFF, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08);
    const us = Math.max(1, Math.round(60000000 / bpm));
    cond.push(0x00, 0xFF, 0x51, 0x03, (us >> 16) & 0xFF, (us >> 8) & 0xFF, us & 0xFF);
    cond.push(0x00, 0xFF, 0x2F, 0x00);
    chunkBytes.push(cond);

    for (const tr of tracks) {
      const ch = Math.max(0, Math.min(15, Math.round(tr.ch || 0)));
      const evs = [];
      if (ch !== 9) {
        evs.push({ t: 0, order: -1, status: 0xC0 | ch, a: Math.max(0, Math.min(127, Math.round(tr.program || 0))), b: 0 });
      }
      for (const n of tr.notes) {
        const p = Math.max(0, Math.min(127, Math.round(n.p)));
        const vel = Math.max(1, Math.min(127, Math.round(n.v == null ? 100 : n.v)));
        const s = Math.max(0, Math.round(n.s * ppq));
        const e = Math.max(s + 1, Math.round((n.s + n.d) * ppq));
        evs.push({ t: e, order: 0, status: 0x80 | ch, a: p, b: 0 });
        evs.push({ t: s, order: 1, status: 0x90 | ch, a: p, b: vel });
      }
      evs.sort((x, y) => x.t - y.t || x.order - y.order || x.a - y.a);

      const data = [];
      const tName = new TextEncoder().encode(tr.name || 'Pista');
      data.push(0x00, 0xFF, 0x03, ...vlqWrite(tName.length), ...tName);
      let prev = 0;
      for (const ev of evs) {
        data.push(...vlqWrite(ev.t - prev), ev.status, ev.a);
        if ((ev.status & 0xF0) !== 0xC0) data.push(ev.b); // program change: un solo byte
        prev = ev.t;
      }
      data.push(0x00, 0xFF, 0x2F, 0x00);
      chunkBytes.push(data);
    }

    const out = [];
    const push32 = (v) => out.push((v >> 24) & 0xFF, (v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF);
    out.push(0x4D, 0x54, 0x68, 0x64); // MThd
    push32(6);
    out.push(0x00, 0x01); // fmt 1
    out.push(0x00, chunkBytes.length); // cantidad de pistas
    out.push((ppq >> 8) & 0xFF, ppq & 0xFF);
    for (const data of chunkBytes) {
      out.push(0x4D, 0x54, 0x72, 0x6B); // MTrk
      push32(data.length);
      out.push(...data);
    }
    return new Uint8Array(out);
  }

  return { parse, write, PPQ_DEFAULT };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MidiLib;
