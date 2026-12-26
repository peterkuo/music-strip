'use strict';

(() => {
  const APP_SLUG = 'music-strip';
  const BETA_TAG = 'Beta';
  const STORAGE_LANG = APP_SLUG + '.language';
  const STORAGE_DRAFT = APP_SLUG + '.draft';
  const STORAGE_PREFS = APP_SLUG + '.prefs';
  const PUBLIC_BASE = 'https://peterkuo.github.io/' + APP_SLUG + '/';
  const BEATS_PER_REV = 8; // 1 full crank turn = 8 beats (2 turns for 16 beats)
  const RAD_PER_BEAT = (Math.PI * 2) / BEATS_PER_REV;
  const CRANK_CIRCUMFERENCE = 2 * Math.PI * 76; // r=76 in SVG viewBox

  const core = window.MusicStripCore;
  const audio = window.MusicStripAudio;

  const el = id => document.getElementById(id);

  // Error recovery escape hatch
  const errorBanner = el('errorBanner');
  function showFatalError() {
    if (errorBanner) errorBanner.hidden = false;
  }
  window.addEventListener('error', showFatalError);
  window.addEventListener('unhandledrejection', showFatalError);

  const reloadBtn = el('reloadBtn');
  if (reloadBtn) {
    reloadBtn.addEventListener('click', () => {
      try { localStorage.removeItem(STORAGE_DRAFT); } catch {}
      try { localStorage.removeItem(STORAGE_PREFS); } catch {}
      try { localStorage.removeItem(STORAGE_LANG); } catch {}
      stopTurning();
      state.mode = 'compose';
      state.presetId = defaultPreset.id;
      state.beats = defaultPreset.beats;
      state.tempoIndex = defaultPreset.tempoIndex;
      state.grid = core.cloneGrid(defaultPreset.grid, defaultPreset.beats);
      state.note = t(defaultPreset.noteKey);
      state.dirty = false;
      openedFromSharedLink = false;
      undoSnapshot = null;
      noteInput.value = state.note;
      resetPlayhead();
      renderStrip();
      updateControls();
      if (errorBanner) errorBanner.hidden = true;
    });
  }

  // Language state
  const languageSelect = el('language');
  let langChoice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { langChoice ||= matchLanguage(localStorage.getItem(STORAGE_LANG)); } catch {}
  languageSelect.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    languageSelect.add(new Option(text.name, code));
  }

  function currentLang() {
    return langChoice || detectLanguage(navigator.languages, navigator.language);
  }

  function t(key) {
    const code = currentLang();
    return (messages[code] && messages[code][key]) || messages.en[key] || '';
  }

  function renderBold(node, text) {
    node.textContent = '';
    const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        node.append(strong);
      } else if (part) {
        node.append(document.createTextNode(part));
      }
    }
  }

  // State
  const defaultPreset = core.PRESETS[0];
  let state = {
    mode: 'compose', // 'compose' | 'receive'
    presetId: defaultPreset.id,
    beats: defaultPreset.beats,
    tempoIndex: defaultPreset.tempoIndex,
    grid: core.cloneGrid(defaultPreset.grid, defaultPreset.beats),
    note: '',
    dirty: false
  };

  let openedFromSharedLink = false;
  let undoSnapshot = null;
  let clearArmedTimer = null;
  let toastTimer = null;

  // Crank / playback state
  let playPos = 0; // float 0..beats
  let lastTriggeredBeat = -1;
  let lastTickBucket = -1;
  let crankAngleRad = 0;
  let rafId = null;
  let lastFrameTime = 0;
  let holdActive = false;
  let autoActive = false;
  let dragPointerId = null;
  let lastDragAngle = 0;
  let rampStart = 0;
  let pluckTimers = new Set();

  // Cached DOM references
  const versionEl = el('version');
  const appTitleEl = el('appTitle');
  const muteBtn = el('muteBtn');
  const helpBtn = el('help');
  const helpDialog = el('helpDialog');
  const shareDialog = el('shareDialog');
  const presetRow = el('presetRow');
  const noteInput = el('noteInput');
  const listenerCard = el('listenerCard');
  const listenerNote = el('listenerNote');
  const listenerBeats = el('listenerBeats');
  const stripHint = el('stripHint');
  const beatCounter = el('beatCounter');
  const composeViewport = el('composeViewport');
  const stripGrid = el('stripGrid');
  const cellsLayer = el('cellsLayer');
  const playheadEl = el('playhead');
  const receiveViewport = el('receiveViewport');
  const combTeethEl = el('combTeeth');
  const receivePaperEl = el('receivePaper');
  const receiveHolesEl = el('receiveHoles');
  const statusLine = el('statusLine');
  const crankWheel = el('crankWheel');
  const crankArm = el('crankArm');
  const crankProgress = el('crankProgress');
  const holdBtn = el('holdBtn');
  const autoBtn = el('autoBtn');
  const rewindBtn = el('rewindBtn');
  const shareBtn = el('shareBtn');
  const modeToggleBtn = el('modeToggleBtn');
  const undoBtn = el('undoBtn');
  const clearBtn = el('clearBtn');
  const tempoSelect = el('tempoSelect');
  const shareUrlInput = el('shareUrl');
  const copyShareBtn = el('copyShareBtn');
  const nativeShareBtn = el('nativeShareBtn');
  const previewGiftBtn = el('previewGiftBtn');
  const shareStatus = el('shareStatus');
  const toastEl = el('toast');
  const beatBtns = [el('beats8'), el('beats12'), el('beats16')];

  versionEl.textContent = RELEASE + (BETA_TAG ? ' · ' + BETA_TAG : '');

  function showToast(msg) {
    toastEl.textContent = msg;
    if (typeof toastEl.showPopover === 'function') {
      try { toastEl.showPopover(); } catch {}
    }
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
      if (typeof toastEl.hidePopover === 'function') {
        setTimeout(() => {
          if (!toastEl.classList.contains('show')) {
            try { toastEl.hidePopover(); } catch {}
          }
        }, 220);
      }
    }, 2000);
  }

  function loadDraftAndPrefs() {
    let savedPrefs = null;
    try {
      const raw = localStorage.getItem(STORAGE_PREFS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.schemaVersion === 1) savedPrefs = parsed;
      }
    } catch {}
    if (savedPrefs && typeof savedPrefs.muted === 'boolean') {
      audio.setMuted(savedPrefs.muted);
    }

    try {
      const raw = localStorage.getItem(STORAGE_DRAFT);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.schemaVersion === 1 &&
            core.BEAT_OPTIONS.includes(parsed.beats) &&
            Array.isArray(parsed.grid) &&
            parsed.grid.length === parsed.beats) {
          state.beats = parsed.beats;
          state.tempoIndex = Number.isInteger(parsed.tempoIndex) &&
            parsed.tempoIndex >= 0 && parsed.tempoIndex < core.TEMPOS.length
            ? parsed.tempoIndex : 0;
          state.grid = core.cloneGrid(parsed.grid, parsed.beats);
          state.note = core.clampNote(parsed.note || '');
          state.presetId = typeof parsed.presetId === 'string' && core.findPreset(parsed.presetId)
            ? parsed.presetId : null;
          return true;
        }
      }
    } catch {}
    return false;
  }

  function saveDraft() {
    if (openedFromSharedLink && state.mode === 'receive') return;
    try {
      localStorage.setItem(STORAGE_DRAFT, JSON.stringify({
        schemaVersion: 1,
        presetId: state.presetId,
        beats: state.beats,
        tempoIndex: state.tempoIndex,
        grid: state.grid,
        note: state.note
      }));
      state.dirty = false;
    } catch {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_PREFS, JSON.stringify({
        schemaVersion: 1,
        muted: audio.isMuted()
      }));
    } catch {}
  }

  function applyHashIfPresent() {
    const rawHash = location.hash;
    if (!rawHash || rawHash === '#') return false;
    const parsed = core.parseHash(rawHash);
    if (!parsed) {
      if (rawHash.includes('s=')) {
        statusLine.textContent = t('invalidLink');
      }
      return false;
    }
    if (parsed.type === 'strip') {
      openedFromSharedLink = true;
      state.mode = 'receive';
      state.presetId = null;
      state.beats = parsed.data.beats;
      state.tempoIndex = parsed.data.tempoIndex;
      state.grid = core.cloneGrid(parsed.data.grid, parsed.data.beats);
      state.note = parsed.data.note;
      return true;
    }
    if (parsed.type === 'preset') {
      const p = parsed.preset;
      state.mode = 'compose';
      state.presetId = p.id;
      state.beats = p.beats;
      state.tempoIndex = p.tempoIndex;
      state.grid = core.cloneGrid(p.grid, p.beats);
      state.note = t(p.noteKey);
      return true;
    }
    return false;
  }

  // Geometry helpers synced to CSS variables
  function readCssPx(name, fallback) {
    const val = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return Number.isFinite(val) && val > 0 ? val : fallback;
  }

  function getCellWidth() {
    return readCssPx('--cell-w', 42);
  }

  function getCombLineX() {
    return window.matchMedia('(max-width: 520px)').matches ? 28 : 38;
  }

  // Build sprocket rows (with subtle 1, 5, 9, 13 beat ruler on top compose strip)
  function fillSprocketRows(container, beats, includePad) {
    const top = container.querySelector('.sprocket-top');
    const bottom = container.querySelector('.sprocket-bottom');
    for (const row of [top, bottom]) {
      const isComposeTop = includePad && row === top;
      row.textContent = '';
      if (includePad) {
        const pad = document.createElement('div');
        pad.className = 'sprocket-pad';
        row.append(pad);
      }
      for (let c = 0; c < beats; c++) {
        const cell = document.createElement('div');
        cell.className = 'sprocket-hole-cell';
        if (isComposeTop && c % 4 === 0) {
          const num = document.createElement('span');
          num.className = 'sprocket-beat-num';
          num.textContent = String(c + 1);
          cell.append(num);
        } else {
          const hole = document.createElement('span');
          hole.className = 'sprocket-hole';
          cell.append(hole);
        }
        row.append(cell);
      }
    }
  }

  // Build preset chips
  function buildPresetButtons() {
    presetRow.textContent = '';
    for (const preset of core.PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.dataset.preset = preset.id;
      btn.textContent = t(preset.labelKey);
      btn.setAttribute('aria-pressed', String(state.presetId === preset.id));
      btn.addEventListener('click', () => loadPreset(preset));
      presetRow.append(btn);
    }
  }

  function updatePresetHighlight() {
    for (const btn of presetRow.querySelectorAll('.preset-btn')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === state.presetId));
    }
  }

  function loadPreset(preset) {
    stopTurning();
    undoSnapshot = {
      presetId: state.presetId,
      beats: state.beats,
      tempoIndex: state.tempoIndex,
      grid: core.cloneGrid(state.grid, state.beats),
      note: state.note
    };
    undoBtn.hidden = false;
    state.presetId = preset.id;
    state.beats = preset.beats;
    state.tempoIndex = preset.tempoIndex;
    state.grid = core.cloneGrid(preset.grid, preset.beats);
    state.note = t(preset.noteKey);
    state.dirty = true;
    openedFromSharedLink = false;
    resetPlayhead();
    noteInput.value = state.note;
    tempoSelect.value = String(state.tempoIndex);
    renderStrip();
    updateControls();
    saveDraft();
    disarmClear();
    statusLine.textContent = '';
  }

  function setBeats(newBeats) {
    if (!core.BEAT_OPTIONS.includes(newBeats) || newBeats === state.beats) return;
    stopTurning();
    undoSnapshot = {
      presetId: state.presetId,
      beats: state.beats,
      tempoIndex: state.tempoIndex,
      grid: core.cloneGrid(state.grid, state.beats),
      note: state.note
    };
    state.beats = newBeats;
    state.grid = core.cloneGrid(state.grid, newBeats);
    state.presetId = null;
    state.dirty = true;
    openedFromSharedLink = false;
    resetPlayhead();
    renderStrip();
    updateControls();
    saveDraft();
    disarmClear();
  }

  // Render Compose grid + Receive sliding paper + brass comb teeth
  let composeCells = []; // [col][row] -> button
  let receiveHoleNodes = []; // [col] -> [el, ...]
  let combTineNodes = []; // [row] -> el
  let pitchRowNodes = []; // [row] -> el
  let rovingCol = 0;
  let rovingRow = 0;

  function setRovingFocus(col, row, focusEl) {
    const nextCol = Math.max(0, Math.min(state.beats - 1, col));
    const nextRow = Math.max(0, Math.min(core.PITCH_COUNT - 1, row));
    const prevBtn = composeCells[rovingCol]?.[rovingRow];
    if (prevBtn) prevBtn.tabIndex = -1;
    rovingCol = nextCol;
    rovingRow = nextRow;
    const nextBtn = composeCells[rovingCol]?.[rovingRow];
    if (nextBtn) {
      nextBtn.tabIndex = 0;
      if (focusEl) nextBtn.focus();
    }
  }

  function renderStrip() {
    const beats = state.beats;
    const cellW = getCellWidth();

    // Compose grid
    fillSprocketRows(stripGrid, beats, true);
    cellsLayer.textContent = '';
    composeCells = Array.from({ length: beats }, () => new Array(core.PITCH_COUNT));
    pitchRowNodes = [];

    rovingCol = Math.min(rovingCol, beats - 1);
    rovingRow = Math.min(rovingRow, core.PITCH_COUNT - 1);

    for (let r = 0; r < core.PITCH_COUNT; r++) {
      const pitch = core.PITCHES[r];
      const row = document.createElement('div');
      row.className = 'pitch-row' + (pitch.name.startsWith('C') ? ' tonic' : '');
      const label = document.createElement('span');
      label.className = 'pitch-label';
      label.textContent = pitch.name;
      row.append(label);

      for (let c = 0; c < beats; c++) {
        const punched = Boolean((state.grid[c] >> r) & 1);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'punch-cell' + (c > 0 && c % 4 === 0 ? ' beat-major' : '');
        btn.tabIndex = (c === rovingCol && r === rovingRow) ? 0 : -1;
        btn.setAttribute('aria-pressed', String(punched));
        btn.setAttribute('aria-label', pitch.name + ' · ' + t('stepLabel') + ' ' + (c + 1));
        const dot = document.createElement('span');
        dot.className = 'punch-dot';
        btn.append(dot);
        btn.addEventListener('click', () => {
          setRovingFocus(c, r, false);
          toggleCell(c, r);
        });
        btn.addEventListener('keydown', e => {
          if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); setRovingFocus(c + 1, r, true); }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); setRovingFocus(c - 1, r, true); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setRovingFocus(c, r + 1, true); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setRovingFocus(c, r - 1, true); }
        });
        row.append(btn);
        composeCells[c][r] = btn;
      }
      cellsLayer.append(row);
      pitchRowNodes.push(row);
    }

    // Receive comb teeth (high at top = shortest tine, low at bottom = longest tine)
    combTeethEl.textContent = '';
    combTineNodes = [];
    for (let r = 0; r < core.PITCH_COUNT; r++) {
      const tineWrap = document.createElement('div');
      tineWrap.className = 'comb-tine';
      const bar = document.createElement('div');
      bar.className = 'comb-tine-bar';
      const frac = r / (core.PITCH_COUNT - 1);
      bar.style.width = (20 + frac * 28).toFixed(1) + 'px';
      tineWrap.append(bar);
      combTeethEl.append(tineWrap);
      combTineNodes.push(tineWrap);
    }

    // Receive sliding paper strip
    const totalPaperW = beats * cellW;
    receivePaperEl.style.width = totalPaperW + 'px';
    fillSprocketRows(receivePaperEl, beats, false);

    receiveHolesEl.textContent = '';
    receiveHoleNodes = Array.from({ length: beats }, () => []);

    for (let c = 0; c < beats; c++) {
      const line = document.createElement('div');
      line.className = 'receive-beat-line';
      line.style.left = (c * cellW) + 'px';
      if (c > 0 && c % 4 === 0) line.style.background = '#cbc0a8';
      receiveHolesEl.append(line);
    }

    for (let r = 0; r < core.PITCH_COUNT; r++) {
      const row = document.createElement('div');
      row.className = 'receive-row';
      for (let c = 0; c < beats; c++) {
        if ((state.grid[c] >> r) & 1) {
          const hole = document.createElement('span');
          hole.className = 'receive-hole';
          hole.style.left = (c * cellW + cellW * 0.5) + 'px';
          hole.dataset.row = String(r);
          row.append(hole);
          receiveHoleNodes[c].push(hole);
        }
      }
      receiveHolesEl.append(row);
    }

    updatePlayVisuals();
  }

  function toggleCell(col, row) {
    const bit = 1 << row;
    const nextPunched = !((state.grid[col] & bit) !== 0);
    if (nextPunched) state.grid[col] |= bit;
    else state.grid[col] &= ~bit;
    state.presetId = null;
    state.dirty = true;
    openedFromSharedLink = false;

    const btn = composeCells[col]?.[row];
    if (btn) {
      btn.setAttribute('aria-pressed', String(nextPunched));
      if (nextPunched) {
        btn.classList.add('plucked');
        const id = setTimeout(() => {
          btn.classList.remove('plucked');
          pluckTimers.delete(id);
        }, 240);
        pluckTimers.add(id);
      }
    }

    if (nextPunched) {
      audio.playNote(core.PITCHES[row].freq, 0.72);
    }
    syncReceiveHolesOnly();
    updatePresetHighlight();
    saveDraft();
    disarmClear();
  }

  function syncReceiveHolesOnly() {
    const beats = state.beats;
    const cellW = getCellWidth();
    receiveHolesEl.textContent = '';
    receiveHoleNodes = Array.from({ length: beats }, () => []);
    for (let c = 0; c < beats; c++) {
      const line = document.createElement('div');
      line.className = 'receive-beat-line';
      line.style.left = (c * cellW) + 'px';
      if (c > 0 && c % 4 === 0) line.style.background = '#cbc0a8';
      receiveHolesEl.append(line);
    }
    for (let r = 0; r < core.PITCH_COUNT; r++) {
      const row = document.createElement('div');
      row.className = 'receive-row';
      for (let c = 0; c < beats; c++) {
        if ((state.grid[c] >> r) & 1) {
          const hole = document.createElement('span');
          hole.className = 'receive-hole';
          hole.style.left = (c * cellW + cellW * 0.5) + 'px';
          hole.dataset.row = String(r);
          row.append(hole);
          receiveHoleNodes[c].push(hole);
        }
      }
      receiveHolesEl.append(row);
    }
  }

  function updateControls() {
    const isReceive = state.mode === 'receive';
    document.body.dataset.mode = state.mode;
    listenerCard.hidden = !isReceive;
    composeViewport.hidden = isReceive;
    receiveViewport.hidden = !isReceive;
    clearBtn.hidden = isReceive;
    undoBtn.hidden = isReceive || !undoSnapshot;
    modeToggleBtn.hidden = !isReceive;

    const noteText = state.note.trim();
    listenerNote.textContent = noteText || t('noteEmpty');
    listenerBeats.textContent = String(state.beats) + ' ' + t('stepLabel');
    stripHint.textContent = isReceive ? t('crankLabel') : t('punchHint');
    modeToggleBtn.textContent = t('editStrip');

    for (const btn of beatBtns) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.beats) === state.beats));
    }
    tempoSelect.value = String(state.tempoIndex);
    muteBtn.setAttribute('aria-pressed', String(audio.isMuted()));
    muteBtn.setAttribute('aria-label', audio.isMuted() ? t('unmute') : t('mute'));
    autoBtn.setAttribute('aria-pressed', String(autoActive));
    autoBtn.textContent = autoActive ? t('stopTurn') : t('autoTurn');
    holdBtn.classList.toggle('turning', holdActive);
    updatePresetHighlight();
  }

  function updateBeatCounter() {
    const clamped = Math.min(state.beats, Math.max(1, Math.floor(playPos) + 1));
    beatCounter.textContent = String(clamped).padStart(2, '0') + ' / ' + String(state.beats).padStart(2, '0');
  }

  function updatePlayVisuals() {
    const cellW = getCellWidth();
    const frac = Math.max(0, Math.min(1, playPos / state.beats));
    // Crank rotation and progress ring
    const deg = (crankAngleRad * 180) / Math.PI;
    crankArm.setAttribute('transform', 'rotate(' + deg.toFixed(1) + ' 90 90)');
    crankProgress.style.strokeDashoffset = (CRANK_CIRCUMFERENCE * (1 - frac)).toFixed(2);

    // Compose gliding playhead line
    const playheadX = Math.min(state.beats * cellW - 2, playPos * cellW + cellW * 0.5);
    playheadEl.style.transform = 'translate3d(' + playheadX.toFixed(1) + 'px, 0, 0)';

    // Receive sliding paper strip (beat c aligns at combLineX)
    const combX = getCombLineX();
    const paperShift = combX - (playPos * cellW + cellW * 0.5);
    receivePaperEl.style.transform = 'translate3d(' + paperShift.toFixed(1) + 'px, 0, 0)';

    // Highlight active beat column in compose mode
    const activeCol = Math.floor(playPos);
    for (let c = 0; c < composeCells.length; c++) {
      const isCur = c === activeCol && playPos > 0 && playPos < state.beats;
      for (let r = 0; r < composeCells[c].length; r++) {
        composeCells[c][r].classList.toggle('current-col', isCur);
      }
    }

    updateBeatCounter();
  }

  function triggerBeat(col) {
    if (col < 0 || col >= state.beats) return;
    const mask = state.grid[col];
    const freqs = [];
    for (let r = 0; r < core.PITCH_COUNT; r++) {
      if ((mask >> r) & 1) {
        freqs.push(core.PITCHES[r].freq);
        const btn = composeCells[col]?.[r];
        if (btn) {
          btn.classList.add('plucked');
          const id = setTimeout(() => {
            btn.classList.remove('plucked');
            pluckTimers.delete(id);
          }, 300);
          pluckTimers.add(id);
        }
        const rowNode = pitchRowNodes[r];
        if (rowNode) {
          rowNode.classList.add('active-pluck');
          const id = setTimeout(() => {
            rowNode.classList.remove('active-pluck');
            pluckTimers.delete(id);
          }, 260);
          pluckTimers.add(id);
        }
        const tine = combTineNodes[r];
        if (tine) {
          tine.classList.add('ringing');
          const id = setTimeout(() => {
            tine.classList.remove('ringing');
            pluckTimers.delete(id);
          }, 320);
          pluckTimers.add(id);
        }
      }
    }
    const holes = receiveHoleNodes[col] || [];
    for (const hole of holes) {
      hole.classList.add('ringing');
      const id = setTimeout(() => {
        hole.classList.remove('ringing');
        pluckTimers.delete(id);
      }, 320);
      pluckTimers.add(id);
    }
    if (freqs.length) audio.playChord(freqs);

    // Keep active column comfortably visible when composing on narrow screens
    if (state.mode === 'compose' && composeViewport.scrollWidth > composeViewport.clientWidth + 4) {
      const cellW = getCellWidth();
      const targetX = col * cellW - composeViewport.clientWidth * 0.35;
      composeViewport.scrollLeft = Math.max(0, targetX);
    }
  }

  function advancePosition(deltaBeats, fromManualCrank) {
    if (deltaBeats === 0) return;
    const prev = playPos;
    let next = prev + deltaBeats;
    if (next < 0) next = 0;
    if (next >= state.beats) {
      if (deltaBeats > 0) {
        const startIdx = Math.floor(prev);
        if (prev === 0 && lastTriggeredBeat < 0) {
          lastTriggeredBeat = 0;
          triggerBeat(0);
        }
        for (let b = Math.max(lastTriggeredBeat + 1, startIdx + 1); b < state.beats; b++) {
          lastTriggeredBeat = b;
          triggerBeat(b);
        }
      }
      next = state.beats;
      playPos = next;
      crankAngleRad += (next - prev) * RAD_PER_BEAT;
      updatePlayVisuals();
      if (autoActive || holdActive) {
        stopTurning();
      }
      statusLine.textContent = t('doneTurn');
      return;
    }

    playPos = next;
    crankAngleRad += (next - prev) * RAD_PER_BEAT;

    if (deltaBeats > 0) {
      // Trigger beat 0 immediately when leaving position 0
      const startIdx = Math.floor(prev);
      const endIdx = Math.floor(next);
      if (prev === 0 && lastTriggeredBeat < 0) {
        lastTriggeredBeat = 0;
        triggerBeat(0);
      }
      for (let b = Math.max(lastTriggeredBeat + 1, startIdx + 1); b <= endIdx; b++) {
        if (b < state.beats) {
          lastTriggeredBeat = b;
          triggerBeat(b);
        }
      }
      if (fromManualCrank) {
        const bucket = Math.floor(next * 4);
        if (bucket !== lastTickBucket) {
          lastTickBucket = bucket;
          audio.playTick();
        }
      }
    } else {
      lastTriggeredBeat = next <= 0 ? -1 : Math.floor(next);
      lastTickBucket = next <= 0 ? -1 : Math.floor(next * 4);
    }

    if (statusLine.textContent === t('doneTurn')) statusLine.textContent = '';
    updatePlayVisuals();
  }

  function resetPlayhead() {
    playPos = 0;
    lastTriggeredBeat = -1;
    lastTickBucket = -1;
    crankAngleRad = 0;
    statusLine.textContent = '';
    if (composeViewport) composeViewport.scrollLeft = 0;
    updatePlayVisuals();
  }

  function startLoop() {
    if (rafId !== null) return;
    lastFrameTime = performance.now();
    rampStart = lastFrameTime;
    const tick = now => {
      if (!holdActive && !autoActive) {
        rafId = null;
        return;
      }
      const dt = Math.min(80, Math.max(0, now - lastFrameTime));
      lastFrameTime = now;
      const stepMs = core.TEMPOS[state.tempoIndex].stepMs;
      const ramp = Math.min(1, 0.45 + ((now - rampStart) / 140) * 0.55);
      const deltaBeats = (dt / stepMs) * ramp;
      advancePosition(deltaBeats, false);
      if (holdActive || autoActive) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopTurning() {
    holdActive = false;
    autoActive = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    updateControls();
  }

  function beginTurning(kind) {
    audio.unlock();
    if (playPos >= state.beats - 0.01) {
      resetPlayhead();
    }
    if (kind === 'hold') {
      holdActive = true;
      autoActive = false;
    } else {
      autoActive = true;
      holdActive = false;
    }
    updateControls();
    startLoop();
  }

  // Hand crank circular pointer dragging
  function angleOfPointer(e) {
    const rect = crankWheel.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    return Math.atan2(e.clientY - cy, e.clientX - cx);
  }

  crankWheel.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    stopTurning();
    audio.unlock();
    if (playPos >= state.beats - 0.01) resetPlayhead();
    dragPointerId = e.pointerId;
    lastDragAngle = angleOfPointer(e);
    try { crankWheel.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  });

  crankWheel.addEventListener('pointermove', e => {
    if (dragPointerId !== e.pointerId) return;
    const angle = angleOfPointer(e);
    let delta = angle - lastDragAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    lastDragAngle = angle;
    // Clamp sudden spikes so dragging across center never leaps wildly
    const capped = Math.max(-0.6, Math.min(0.6, delta));
    const deltaBeats = capped / RAD_PER_BEAT;
    if (Math.abs(deltaBeats) > 0.002) {
      advancePosition(deltaBeats, true);
    }
  });

  function endDrag(e) {
    if (dragPointerId !== e.pointerId) return;
    dragPointerId = null;
  }
  crankWheel.addEventListener('pointerup', endDrag);
  crankWheel.addEventListener('pointercancel', endDrag);

  // Also allow clicking crank button with Enter/Space for keyboard accessibility
  crankWheel.addEventListener('click', e => {
    if (e.detail === 0) {
      if (autoActive) stopTurning();
      else beginTurning('auto');
    }
  });

  // Hold to turn button
  holdBtn.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    beginTurning('hold');
  });
  for (const evt of ['pointerup', 'pointercancel', 'pointerleave']) {
    holdBtn.addEventListener(evt, () => {
      if (holdActive) stopTurning();
    });
  }
  holdBtn.addEventListener('click', e => {
    // Keyboard activation fallback toggles gentle auto turn
    if (e.detail === 0) {
      if (autoActive) stopTurning();
      else beginTurning('auto');
    }
  });

  // Auto turn & Rewind
  autoBtn.addEventListener('click', () => {
    if (autoActive) stopTurning();
    else beginTurning('auto');
  });

  rewindBtn.addEventListener('click', () => {
    stopTurning();
    resetPlayhead();
  });

  // Beat length toggles
  for (const btn of beatBtns) {
    btn.addEventListener('click', () => setBeats(Number(btn.dataset.beats)));
  }

  // Dedication note input
  noteInput.addEventListener('input', () => {
    state.note = core.clampNote(noteInput.value);
    state.dirty = true;
    openedFromSharedLink = false;
    listenerNote.textContent = state.note.trim() || t('noteEmpty');
    saveDraft();
  });

  // Tempo preference
  tempoSelect.addEventListener('change', () => {
    const idx = Number(tempoSelect.value);
    if (Number.isInteger(idx) && idx >= 0 && idx < core.TEMPOS.length) {
      state.tempoIndex = idx;
      state.dirty = true;
      openedFromSharedLink = false;
      saveDraft();
    }
  });

  // Mute toggle
  muteBtn.addEventListener('click', () => {
    const next = !audio.isMuted();
    audio.setMuted(next);
    if (next) stopTurning();
    savePrefs();
    updateControls();
  });

  // Mode toggle (Listener -> Compose) & Share-dialog preview (Compose -> Listener)
  modeToggleBtn.addEventListener('click', () => {
    stopTurning();
    state.mode = 'compose';
    resetPlayhead();
    updateControls();
  });

  if (previewGiftBtn) {
    previewGiftBtn.addEventListener('click', () => {
      if (shareDialog.open) shareDialog.close();
      stopTurning();
      state.mode = 'receive';
      resetPlayhead();
      updateControls();
    });
  }

  // Clear with two-tap confirm + Undo
  function disarmClear() {
    if (clearArmedTimer) {
      clearTimeout(clearArmedTimer);
      clearArmedTimer = null;
    }
    clearBtn.classList.remove('armed');
    clearBtn.textContent = t('clear');
  }

  clearBtn.addEventListener('click', () => {
    if (!clearArmedTimer) {
      clearBtn.classList.add('armed');
      clearBtn.textContent = t('clearConfirm');
      clearArmedTimer = setTimeout(disarmClear, 3500);
      return;
    }
    disarmClear();
    stopTurning();
    undoSnapshot = {
      presetId: state.presetId,
      beats: state.beats,
      tempoIndex: state.tempoIndex,
      grid: core.cloneGrid(state.grid, state.beats),
      note: state.note
    };
    state.presetId = null;
    state.grid = core.createEmptyGrid(state.beats);
    state.note = '';
    state.dirty = true;
    openedFromSharedLink = false;
    noteInput.value = '';
    resetPlayhead();
    renderStrip();
    updateControls();
    saveDraft();
    showToast(t('cleared'));
  });

  undoBtn.addEventListener('click', () => {
    if (!undoSnapshot) return;
    stopTurning();
    state.presetId = undoSnapshot.presetId;
    state.beats = undoSnapshot.beats;
    state.tempoIndex = undoSnapshot.tempoIndex;
    state.grid = core.cloneGrid(undoSnapshot.grid, undoSnapshot.beats);
    state.note = undoSnapshot.note;
    noteInput.value = state.note;
    undoSnapshot = null;
    resetPlayhead();
    renderStrip();
    updateControls();
    saveDraft();
    showToast(t('restored'));
  });

  // Share link compression
  function buildShareUrl() {
    const token = core.encodeStrip({
      beats: state.beats,
      tempoIndex: state.tempoIndex,
      grid: state.grid,
      note: state.note
    });
    const base = /^https?:$/.test(location.protocol)
      ? location.origin + location.pathname
      : PUBLIC_BASE;
    return base + '#s=' + token;
  }

  shareBtn.addEventListener('click', () => {
    if (core.countPunches(state.grid) === 0) {
      showToast(t('emptyStripShare'));
      return;
    }
    const url = buildShareUrl();
    shareUrlInput.value = url;
    shareStatus.textContent = '';
    nativeShareBtn.hidden = typeof navigator.share !== 'function';
    if (previewGiftBtn) previewGiftBtn.hidden = state.mode === 'receive';
    shareDialog.showModal();
  });

  copyShareBtn.addEventListener('click', async () => {
    const url = shareUrlInput.value;
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
        ok = true;
      }
    } catch {}
    if (!ok) {
      shareUrlInput.focus();
      shareUrlInput.select();
      try { ok = document.execCommand('copy'); } catch {}
    }
    shareStatus.textContent = ok ? t('copied') : t('copyFailed');
    if (ok) showToast(t('copied'));
  });

  nativeShareBtn.addEventListener('click', async () => {
    if (typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: t('title'),
        text: state.note.trim() || t('noteEmpty'),
        url: shareUrlInput.value
      });
    } catch {
      // Cancel / AbortError is silent.
    }
  });

  // Help dialog
  helpBtn.addEventListener('click', () => helpDialog.showModal());

  // Global keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (typing || helpDialog.open || shareDialog.open) return;

    if (e.key === '?') {
      e.preventDefault();
      helpDialog.showModal();
    } else if (e.key === ' ') {
      if (tag === 'button') return;
      e.preventDefault();
      if (autoActive) stopTurning();
      else beginTurning('auto');
    } else if (e.key.toLowerCase() === 'r') {
      e.preventDefault();
      stopTurning();
      resetPlayhead();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stopTurning();
      audio.unlock();
      if (playPos >= state.beats - 0.01) resetPlayhead();
      else advancePosition(1, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stopTurning();
      advancePosition(-1, false);
    } else if (e.key === 'Escape' && (autoActive || holdActive)) {
      stopTurning();
    }
  });

  // Stop background loops when tab goes hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTurning();
  });
  window.addEventListener('pagehide', () => {
    stopTurning();
    for (const id of pluckTimers) clearTimeout(id);
    pluckTimers.clear();
  });
  window.addEventListener('resize', () => {
    updatePlayVisuals();
  });

  // React to live hash navigation (opening another link in the same tab)
  window.addEventListener('hashchange', () => {
    stopTurning();
    if (applyHashIfPresent()) {
      noteInput.value = state.note;
      resetPlayhead();
      renderStrip();
      updateControls();
    }
  });

  // Language translation
  function translate() {
    const code = currentLang();
    const dict = messages[code];
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = dict.title;
    appTitleEl.textContent = dict.title;
    languageSelect.options[0].textContent = dict.auto;
    languageSelect.value = langChoice || 'auto';
    languageSelect.setAttribute('aria-label', dict.language);
    helpBtn.setAttribute('aria-label', dict.help);
    el('close').setAttribute('aria-label', dict.close);
    el('closeShare').setAttribute('aria-label', dict.close);
    crankWheel.setAttribute('aria-label', dict.crankLabel);
    noteInput.placeholder = dict.notePlaceholder;
    noteInput.setAttribute('aria-label', dict.noteAria);
    tempoSelect.setAttribute('aria-label', dict.tempoLabel);
    composeViewport.setAttribute('aria-label', dict.stripAria);
    shareUrlInput.setAttribute('aria-label', dict.shareTitle);

    // Sync unedited default preset note to the newly selected language
    if (state.presetId) {
      const activePreset = core.findPreset(state.presetId);
      if (activePreset) {
        const matchesDefault = Object.values(messages).some(m => m[activePreset.noteKey] === state.note);
        if (matchesDefault) {
          state.note = dict[activePreset.noteKey] || state.note;
          noteInput.value = state.note;
        }
      }
    }

    for (const node of document.querySelectorAll('[data-text]')) {
      const k = node.dataset.text;
      if (dict[k]) node.textContent = dict[k];
    }

    renderBold(el('helpPlayBody'), dict.helpPlayBody);
    renderBold(el('helpComposeBody'), dict.helpComposeBody);
    renderBold(el('helpShareBody'), dict.helpShareBody);
    renderBold(el('helpAudioBody'), dict.helpAudioBody);

    const otherApps = el('otherApps');
    if (otherApps) otherApps.setAttribute('aria-label', dict.otherAppsAria);

    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: APP_SLUG, v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }

    buildPresetButtons();
    disarmClear();
    updateControls();
  }

  languageSelect.addEventListener('change', () => {
    langChoice = matchLanguage(languageSelect.value);
    try {
      if (langChoice) localStorage.setItem(STORAGE_LANG, langChoice);
      else localStorage.removeItem(STORAGE_LANG);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
    renderStrip();
  });

  window.addEventListener('languagechange', () => {
    if (!langChoice) {
      translate();
      renderStrip();
    }
  });

  // Expose safe busy guard for manual Service Worker update reload check
  window.isMusicStripBusy = () => holdActive || autoActive || dragPointerId !== null || state.dirty || document.activeElement === noteInput;

  // Boot sequence
  const loadedDraft = loadDraftAndPrefs();
  if (!applyHashIfPresent() && !loadedDraft) {
    // Load serene Goodnight default note for immediate 1-second playability
    state.note = t(defaultPreset.noteKey);
  }
  noteInput.value = state.note;
  translate();
  renderStrip();
})();
