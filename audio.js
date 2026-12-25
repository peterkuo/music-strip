'use strict';

// Procedural WebAudio brass music-box comb synthesizer with gentle wooden box resonance.
// Strictly user-gesture initialized. Zero silent audio keep-alive; suspends when hidden.
(function (root) {
  let ctx = null;
  let masterGain = null;
  let dryGain = null;
  let wetGain = null;
  let convolver = null;
  let noiseBuffer = null;
  let muted = false;

  function buildWoodenBoxIR(audioCtx) {
    const duration = 0.85;
    const rate = audioCtx.sampleRate;
    const length = Math.max(1, Math.floor(rate * duration));
    const buffer = audioCtx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      // Deterministic tiny PRNG so impulse sounds identical and warm every time.
      let seed = ch === 0 ? 0x13579bdf : 0x2468ace1;
      for (let i = 0; i < length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        const t = i / length;
        const env = Math.pow(1 - t, 2.8) * (1 - Math.exp(-i / (rate * 0.004)));
        lp = lp * 0.68 + white * 0.32;
        data[i] = lp * env * 0.6;
      }
    }
    return buffer;
  }

  function buildPluckNoise(audioCtx) {
    const length = Math.max(1, Math.floor(audioCtx.sampleRate * 0.02));
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x51a7f3c9;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      const env = Math.pow(1 - i / length, 3);
      data[i] = white * env;
    }
    return buffer;
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
      } catch {
        return null;
      }
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.14;

      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.value = 4800;
      warmFilter.Q.value = 0.6;

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.72;

      dryGain = ctx.createGain();
      dryGain.gain.value = 0.86;

      wetGain = ctx.createGain();
      wetGain.gain.value = 0.22;

      convolver = ctx.createConvolver();
      convolver.buffer = buildWoodenBoxIR(ctx);

      dryGain.connect(warmFilter);
      wetGain.connect(convolver);
      convolver.connect(warmFilter);
      warmFilter.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      noiseBuffer = buildPluckNoise(ctx);
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume().catch(() => {}); } catch {}
    }
    return ctx;
  }

  function setMuted(next) {
    muted = Boolean(next);
    if (muted) suspendAudio();
  }

  function isMuted() {
    return muted;
  }

  function suspendAudio() {
    if (!ctx) return;
    if (ctx.state === 'running') {
      try { ctx.suspend().catch(() => {}); } catch {}
    }
  }

  function closeAudio() {
    if (!ctx) return;
    const target = ctx;
    ctx = null;
    masterGain = null;
    dryGain = null;
    wetGain = null;
    convolver = null;
    noiseBuffer = null;
    try { target.close().catch(() => {}); } catch {}
  }

  function playNote(freq, velocity = 0.72) {
    if (muted || !Number.isFinite(freq) || freq <= 0) return;
    const audio = ensureContext();
    if (!audio || !dryGain || !wetGain) return;

    const now = audio.currentTime + 0.002;
    const vel = Math.max(0.1, Math.min(1, velocity));
    // Lower brass tines ring longer; higher tines decay slightly crisper.
    const registerRatio = Math.max(0.5, Math.min(1.4, 440 / freq));
    const decay = Math.min(3.3, Math.max(1.5, 2.25 * Math.pow(registerRatio, 0.42)));

    const voiceGain = audio.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(0.24 * vel, now + 0.0025);
    voiceGain.gain.exponentialRampToValueAtTime(0.065 * vel, now + 0.16);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    // Subtle stereo spread based on pitch so comb tines feel physically laid out.
    let outputNode = voiceGain;
    if (typeof audio.createStereoPanner === 'function') {
      const panner = audio.createStereoPanner();
      const norm = Math.max(-1, Math.min(1, (Math.log2(freq / 440)) * 0.42));
      panner.pan.value = norm;
      voiceGain.connect(panner);
      outputNode = panner;
    }
    outputNode.connect(dryGain);
    outputNode.connect(wetGain);

    // 1. Fundamental brass tone
    const osc1 = audio.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc1.connect(voiceGain);
    osc1.start(now);
    osc1.stop(now + decay + 0.05);

    // 2. Warm 2nd harmonic
    const osc2Gain = audio.createGain();
    osc2Gain.gain.setValueAtTime(0.0001, now);
    osc2Gain.gain.linearRampToValueAtTime(0.16 * vel, now + 0.002);
    osc2Gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(1.05, decay * 0.42));
    const osc2 = audio.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);
    osc2.connect(osc2Gain);
    osc2Gain.connect(outputNode);
    osc2.start(now);
    osc2.stop(now + Math.min(1.1, decay * 0.45) + 0.03);

    // 3. Characteristic inharmonic metal-tine shimmer (~2.76x clamped beam mode)
    const shimmerGain = audio.createGain();
    shimmerGain.gain.setValueAtTime(0.0001, now);
    shimmerGain.gain.linearRampToValueAtTime(0.068 * vel, now + 0.0015);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    const osc3 = audio.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 2.756, now);
    osc3.connect(shimmerGain);
    shimmerGain.connect(outputNode);
    osc3.start(now);
    osc3.stop(now + 0.32);

    // 4. Tiny mechanical pin-pluck transient
    if (noiseBuffer) {
      const noiseNode = audio.createBufferSource();
      noiseNode.buffer = noiseBuffer;
      const bp = audio.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.min(4200, Math.max(1400, freq * 3.6)), now);
      bp.Q.value = 2.4;
      const ng = audio.createGain();
      ng.gain.setValueAtTime(0.042 * vel, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
      noiseNode.connect(bp);
      bp.connect(ng);
      ng.connect(dryGain);
      noiseNode.start(now);
    }
  }

  function playChord(freqs) {
    if (!Array.isArray(freqs) || !freqs.length) return;
    // Scale gently when multiple tines ring simultaneously for natural warmth.
    const vel = freqs.length >= 3 ? 0.56 : freqs.length === 2 ? 0.66 : 0.78;
    for (let i = 0; i < freqs.length; i++) {
      playNote(freqs[i], vel);
    }
  }

  // Quiet wooden crank ratchet tick between beats.
  function playTick() {
    if (muted) return;
    const audio = ensureContext();
    if (!audio || !dryGain) return;
    const now = audio.currentTime + 0.001;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.016);
    g.gain.setValueAtTime(0.018, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    osc.connect(g);
    g.connect(dryGain);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  // Release audio resources automatically when tab goes hidden or closes.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspendAudio();
  });
  window.addEventListener('pagehide', () => {
    closeAudio();
  });

  root.MusicStripAudio = {
    unlock: ensureContext,
    playNote,
    playChord,
    playTick,
    setMuted,
    isMuted,
    suspend: suspendAudio,
    close: closeAudio
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
