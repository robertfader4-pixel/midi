'use strict';
/* MidiLib — lector y escritor de archivos MIDI estándar (SMF formato 0/1).
   Las posiciones y duraciones se manejan en pulsos (beats). */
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

  /* parse(ArrayBuffer) -> { ppq, bpm, notes: [{p, s, d, v, ch}] } */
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
    const notes = [];

    let pos = 8 + headerLen;
    for (let t = 0; t < ntrk && pos + 8 <= d.length; t++) {
      // localizar el chunk MTrk (saltando los desconocidos)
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
      const open = Object.create(null);
      const closeOpen = (key, endTick) => {
        const on = open[key];
        if (!on) return;
        notes.push({ p: on.p, s: on.s / ppq, d: Math.max(1, endTick - on.s) / ppq, v: on.v, ch: on.ch });
        delete open[key];
      };

      while (pos < trackEnd) {
        const dl = vlqRead(d, pos);
        pos = dl.pos;
        tick += dl.value;
        if (pos >= trackEnd) break;
        let status = d[pos];
        if (status < 0x80) {
          if (!running) break; // flujo dañado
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
            if (v > 0) open[key] = { p, s: tick, v, ch };
            else closeOpen(key, tick);
          } else if (hi === 0x80) {
            const p = d[pos++];
            pos++;
            closeOpen(ch * 128 + p, tick);
          } else if (hi === 0xC0 || hi === 0xD0) {
            pos += 1;
          } else {
            pos += 2;
          }
        }
      }
      // notas sin cerrar: cerrarlas al final del compás actual
      for (const key of Object.keys(open)) closeOpen(key, tick);
      pos = trackEnd;
    }

    return { ppq, bpm: Math.round(bpm * 10) / 10, notes };
  }

  /* write({bpm, notes}) -> Uint8Array (SMF formato 0) */
  function write(project) {
    const ppq = project.ppq || PPQ_DEFAULT;
    const bpm = project.bpm && project.bpm > 0 ? project.bpm : 120;
    const trackName = project.name || 'Editor MIDI';
    const nameBytes = new TextEncoder().encode(trackName);
    const us = Math.max(1, Math.round(60000000 / bpm));

    const events = [];
    for (const n of project.notes || []) {
      const p = Math.max(0, Math.min(127, Math.round(n.p)));
      const ch = Math.max(0, Math.min(15, Math.round(n.ch || 0)));
      const vel = Math.max(1, Math.min(127, Math.round(n.v == null ? 100 : n.v)));
      const s = Math.max(0, Math.round(n.s * ppq));
      const e = Math.max(s + 1, Math.round((n.s + n.d) * ppq));
      events.push({ t: e, order: 0, status: 0x80 | ch, a: p, b: 0 });
      events.push({ t: s, order: 1, status: 0x90 | ch, a: p, b: vel });
    }
    events.sort((x, y) => x.t - y.t || x.order - y.order || x.a - y.a);

    const data = [];
    // nombre de pista
    data.push(0x00, 0xFF, 0x03, ...vlqWrite(nameBytes.length), ...nameBytes);
    // compás 4/4
    data.push(0x00, 0xFF, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08);
    // tempo
    const tempoBytes = [(us >> 16) & 0xFF, (us >> 8) & 0xFF, us & 0xFF];
    data.push(0x00, 0xFF, 0x51, 0x03, ...tempoBytes);
    // notas
    let prev = 0;
    for (const ev of events) {
      data.push(...vlqWrite(ev.t - prev), ev.status, ev.a, ev.b);
      prev = ev.t;
    }
    data.push(0x00, 0xFF, 0x2F, 0x00);

    const out = [];
    const push32 = (v) => out.push((v >> 24) & 0xFF, (v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF);
    out.push(0x4D, 0x54, 0x68, 0x64); // MThd
    push32(6);
    out.push(0x00, 0x00); // fmt 0
    out.push(0x00, 0x01); // 1 pista
    out.push((ppq >> 8) & 0xFF, ppq & 0xFF);
    out.push(0x4D, 0x54, 0x72, 0x6B); // MTrk
    push32(data.length);
    out.push(...data);

    return new Uint8Array(out);
  }

  return { parse, write, PPQ_DEFAULT };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MidiLib;
