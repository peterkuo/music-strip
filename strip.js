'use strict';

// Music Strip core data, built-in quiet melodies, and compact URL hash codec.
// Zero network calls, zero external dependencies, safe for browser and offline.html.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MusicStripCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Ordered high (top row) -> low (bottom row) like a music box strip / piano roll.
  const PITCHES = Object.freeze([
    { name: 'G5', freq: 783.99 },
    { name: 'F5', freq: 698.46 },
    { name: 'E5', freq: 659.25 },
    { name: 'D5', freq: 587.33 },
    { name: 'C5', freq: 523.25 },
    { name: 'B4', freq: 493.88 },
    { name: 'A4', freq: 440.00 },
    { name: 'G4', freq: 392.00 },
    { name: 'F4', freq: 349.23 },
    { name: 'E4', freq: 329.63 },
    { name: 'D4', freq: 293.66 },
    { name: 'C4', freq: 261.63 }
  ]);

  const PITCH_COUNT = PITCHES.length; // 12
  const BEAT_OPTIONS = Object.freeze([8, 12, 16]);
  // Slow (~0.88s/beat -> ~14s for 16 beats), Calm (~0.68s -> ~11s), Brisk (~0.50s -> ~8s).
  const TEMPOS = Object.freeze([
    { key: 'tempoSlow', stepMs: 880 },
    { key: 'tempoCalm', stepMs: 680 },
    { key: 'tempoBrisk', stepMs: 500 }
  ]);
  const MAX_NOTE_CHARS = 60;
  const MAX_NOTE_BYTES = 240;

  const PITCH_INDEX = Object.create(null);
  for (let i = 0; i < PITCHES.length; i++) PITCH_INDEX[PITCHES[i].name] = i;

  function createEmptyGrid(beats) {
    const n = BEAT_OPTIONS.includes(beats) ? beats : 16;
    const grid = [];
    for (let c = 0; c < n; c++) grid.push(0);
    return grid;
  }

  function compilePattern(steps) {
    return steps.map(chord => {
      let mask = 0;
      for (const note of chord) {
        const idx = PITCH_INDEX[note];
        if (typeof idx === 'number') mask |= (1 << idx);
      }
      return mask;
    });
  }

  // Five original serene compositions tailored for a brass music box comb.
  const PRESETS = Object.freeze([
    {
      id: 'goodnight',
      labelKey: 'presetGoodnight',
      noteKey: 'presetGoodnightNote',
      beats: 16,
      tempoIndex: 0,
      grid: Object.freeze(compilePattern([
        ['C4', 'E5'],
        ['G4'],
        ['C5'],
        ['G4', 'D5'],
        ['A4', 'C5'],
        ['E4'],
        ['G4', 'E5'],
        [],
        ['F4', 'A4'],
        ['C5'],
        ['F4', 'D5'],
        ['E5'],
        ['G4', 'B4'],
        ['D5'],
        ['C4', 'G4', 'C5'],
        []
      ]))
    },
    {
      id: 'rain',
      labelKey: 'presetRain',
      noteKey: 'presetRainNote',
      beats: 16,
      tempoIndex: 1,
      grid: Object.freeze(compilePattern([
        ['G4', 'E5'],
        ['C5'],
        ['F4', 'D5'],
        ['B4'],
        ['E4', 'C5'],
        ['G4'],
        ['F4', 'A4'],
        ['E5'],
        ['G5'],
        ['C4', 'E5'],
        ['G4', 'D5'],
        ['C5'],
        ['G4', 'B4'],
        ['A4'],
        ['G4', 'C5'],
        ['C4', 'E4']
      ]))
    },
    {
      id: 'walk',
      labelKey: 'presetWalk',
      noteKey: 'presetWalkNote',
      beats: 12,
      tempoIndex: 1,
      grid: Object.freeze(compilePattern([
        ['C4', 'E5'],
        ['G4'],
        ['C5'],
        ['D4', 'F5'],
        ['A4'],
        ['D5'],
        ['E4', 'G5'],
        ['B4'],
        ['E5'],
        ['F4', 'C5'],
        ['G4', 'D5'],
        ['C4', 'G4', 'E5']
      ]))
    },
    {
      id: 'light',
      labelKey: 'presetLight',
      noteKey: 'presetLightNote',
      beats: 16,
      tempoIndex: 0,
      grid: Object.freeze(compilePattern([
        ['C4'],
        ['G4'],
        ['D5'],
        [],
        ['E4'],
        ['B4'],
        ['E5'],
        [],
        ['F4', 'C5'],
        ['G4'],
        ['A4', 'E5'],
        ['G5'],
        ['A4', 'F5'],
        ['G4', 'E5'],
        ['B4', 'D5'],
        ['C4', 'G4', 'C5']
      ]))
    },
    {
      id: 'window',
      labelKey: 'presetWindow',
      noteKey: 'presetWindowNote',
      beats: 8,
      tempoIndex: 0,
      grid: Object.freeze(compilePattern([
        ['G4', 'E5'],
        ['C5'],
        ['A4', 'F5'],
        ['E5'],
        ['F4', 'D5'],
        ['B4'],
        ['G4', 'D5'],
        ['C4', 'G4', 'C5']
      ]))
    }
  ]);

  function findPreset(id) {
    return PRESETS.find(p => p.id === id) || null;
  }

  function cloneGrid(grid, beats) {
    const target = BEAT_OPTIONS.includes(beats) ? beats : (Array.isArray(grid) && BEAT_OPTIONS.includes(grid.length) ? grid.length : 16);
    const out = [];
    for (let c = 0; c < target; c++) {
      const val = Array.isArray(grid) ? (Number(grid[c]) | 0) : 0;
      out.push(val & ((1 << PITCH_COUNT) - 1));
    }
    return out;
  }

  function countPunches(grid) {
    let total = 0;
    for (let c = 0; c < grid.length; c++) {
      let m = grid[c] & ((1 << PITCH_COUNT) - 1);
      while (m) {
        total += m & 1;
        m >>= 1;
      }
    }
    return total;
  }

  function clampNote(text) {
    if (typeof text !== 'string') return '';
    // Normalize line breaks to single spaces, trim control chars.
    const clean = text.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
    const chars = Array.from(clean);
    if (chars.length <= MAX_NOTE_CHARS) return clean;
    return chars.slice(0, MAX_NOTE_CHARS).join('').trim();
  }

  function utf8Encode(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    const escaped = unescape(encodeURIComponent(str));
    const out = new Uint8Array(escaped.length);
    for (let i = 0; i < escaped.length; i++) out[i] = escaped.charCodeAt(i);
    return out;
  }

  function utf8Decode(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        return '';
      }
    }
    try {
      let s = '';
      for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return decodeURIComponent(escape(s));
    } catch {
      return '';
    }
  }

  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  function base64UrlEncode(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      out += B64[b0 >> 2];
      out += B64[((b0 & 3) << 4) | (b1 >> 4)];
      if (i + 1 < bytes.length) out += B64[((b1 & 15) << 2) | (b2 >> 6)];
      if (i + 2 < bytes.length) out += B64[b2 & 63];
    }
    return out;
  }

  function base64UrlDecode(str) {
    if (typeof str !== 'string' || !str || !/^[A-Za-z0-9\-_]+$/.test(str)) return null;
    if (str.length % 4 === 1) return null;
    const len = Math.floor((str.length * 3) / 4);
    const out = new Uint8Array(len);
    let p = 0;
    for (let i = 0; i < str.length; i += 4) {
      const c0 = B64.indexOf(str[i]);
      const c1 = B64.indexOf(str[i + 1]);
      const c2 = i + 2 < str.length ? B64.indexOf(str[i + 2]) : 0;
      const c3 = i + 3 < str.length ? B64.indexOf(str[i + 3]) : 0;
      if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return null;
      out[p++] = (c0 << 2) | (c1 >> 4);
      if (i + 2 < str.length) out[p++] = ((c1 & 15) << 4) | (c2 >> 2);
      if (i + 3 < str.length) out[p++] = ((c2 & 3) << 6) | c3;
    }
    return out;
  }

  // Binary format v1:
  //   Byte 0: (version=1 << 4) | (beatsCode << 2) | tempoIndex
  //     beatsCode: 0 -> 8, 1 -> 12, 2 -> 16
  //     tempoIndex: 0 -> slow, 1 -> calm, 2 -> brisk
  //   Bytes 1..gridBytes: column-major packed 12-bit masks (12, 18, or 24 bytes)
  //   Bytes remaining: optional UTF-8 dedication text (<= 240 bytes)
  function encodeStrip(state) {
    const beats = BEAT_OPTIONS.includes(state?.beats) ? state.beats : 16;
    const beatsCode = BEAT_OPTIONS.indexOf(beats);
    const tempoIndex = Number.isInteger(state?.tempoIndex) && state.tempoIndex >= 0 && state.tempoIndex < TEMPOS.length
      ? state.tempoIndex : 0;
    const grid = cloneGrid(state?.grid, beats);
    const gridBytes = Math.ceil((beats * PITCH_COUNT) / 8);
    const noteClean = clampNote(state?.note || '');
    let noteBytes = noteClean ? utf8Encode(noteClean) : new Uint8Array(0);
    if (noteBytes.length > MAX_NOTE_BYTES) {
      noteBytes = noteBytes.slice(0, MAX_NOTE_BYTES);
    }

    const total = 1 + gridBytes + noteBytes.length;
    const buf = new Uint8Array(total);
    buf[0] = (1 << 4) | (beatsCode << 2) | tempoIndex;

    let bitPos = 0;
    for (let c = 0; c < beats; c++) {
      const mask = grid[c];
      for (let r = 0; r < PITCH_COUNT; r++) {
        if ((mask >> r) & 1) {
          const byteIdx = 1 + (bitPos >> 3);
          const bitOffset = 7 - (bitPos & 7);
          buf[byteIdx] |= (1 << bitOffset);
        }
        bitPos++;
      }
    }
    if (noteBytes.length) buf.set(noteBytes, 1 + gridBytes);
    return base64UrlEncode(buf);
  }

  function decodeStrip(token) {
    const bytes = base64UrlDecode(token);
    if (!bytes || bytes.length < 13) return null;
    const header = bytes[0];
    const version = (header >> 4) & 0x0f;
    const beatsCode = (header >> 2) & 0x03;
    const tempoIndex = header & 0x03;
    if (version !== 1 || beatsCode >= BEAT_OPTIONS.length || tempoIndex >= TEMPOS.length) return null;
    const beats = BEAT_OPTIONS[beatsCode];
    const gridBytes = Math.ceil((beats * PITCH_COUNT) / 8);
    if (bytes.length < 1 + gridBytes || bytes.length > 1 + gridBytes + MAX_NOTE_BYTES) return null;

    const grid = [];
    let bitPos = 0;
    for (let c = 0; c < beats; c++) {
      let mask = 0;
      for (let r = 0; r < PITCH_COUNT; r++) {
        const byteIdx = 1 + (bitPos >> 3);
        const bitOffset = 7 - (bitPos & 7);
        if ((bytes[byteIdx] >> bitOffset) & 1) mask |= (1 << r);
        bitPos++;
      }
      grid.push(mask);
    }

    let note = '';
    if (bytes.length > 1 + gridBytes) {
      const rawNote = utf8Decode(bytes.slice(1 + gridBytes));
      note = clampNote(rawNote);
    }
    return { beats, tempoIndex, grid, note };
  }

  function parseHash(hashStr) {
    const raw = typeof hashStr === 'string' ? hashStr.replace(/^#/, '') : '';
    if (!raw) return null;
    let params;
    try {
      params = new URLSearchParams(raw);
    } catch {
      return null;
    }
    const stripToken = params.get('s');
    if (stripToken) {
      const decoded = decodeStrip(stripToken);
      if (decoded) return { type: 'strip', data: decoded };
      return null;
    }
    const presetId = params.get('preset');
    if (presetId) {
      const preset = findPreset(presetId);
      if (preset) return { type: 'preset', preset };
    }
    return null;
  }

  return {
    PITCHES,
    PITCH_COUNT,
    BEAT_OPTIONS,
    TEMPOS,
    MAX_NOTE_CHARS,
    PRESETS,
    findPreset,
    createEmptyGrid,
    cloneGrid,
    countPunches,
    clampNote,
    encodeStrip,
    decodeStrip,
    parseHash
  };
});
