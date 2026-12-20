// ============================================================
// SYSTEM CELLS — Procedural Web Audio Engine (Zero external assets)
// ============================================================

window.SoundFX = (() => {
  let ctx = null;
  let muted = false;
  let ambientTimer = null;
  let ambientStep = 0;
  let musicRoot = 110;
  let musicActive = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function isMuted() { return muted; }

  function toggleMute() {
    muted = !muted;
    if (muted && ambientTimer) {
      clearInterval(ambientTimer);
      ambientTimer = null;
    } else if (!muted && musicActive) {
      startMusic(musicRoot);
    }
    return muted;
  }

  function tone(freq, endFreq, dur, type = 'triangle', vol = 0.14, delay = 0) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol = 0.12, filterFreq = 1200, filterType = 'bandpass', delay = 0) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const bufSize = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t);
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  // Dark Dead Cells-style ambient dungeon pulse
  function startMusic(rootFreq = 110) {
    musicRoot = rootFreq;
    musicActive = true;
    if (muted) return;
    if (ambientTimer) clearInterval(ambientTimer);
    const scale = [1, 1.189, 1.335, 1.498, 1.587, 2]; // minor-ish dark intervals
    const bassPattern = [0, 0, 3, 2, 0, 0, 4, 3];
    ambientTimer = setInterval(() => {
      if (muted || !musicActive) return;
      const c = ensure();
      if (!c || c.state !== 'running') return;
      const step = ambientStep % 8;
      const root = musicRoot * (bassPattern[step] === 0 ? 1 : bassPattern[step] === 2 ? 0.89 : bassPattern[step] === 3 ? 0.75 : 1.12);
      // Soft sub bass pulse
      tone(root, root * 0.99, 0.38, 'sine', 0.045);
      // Subtle plucky arpeggio every other beat
      if (step % 2 === 0 || Math.random() < 0.45) {
        const note = musicRoot * 2 * scale[Math.floor(Math.random() * scale.length)];
        tone(note, note, 0.22, 'triangle', 0.022, 0.08);
      }
      if (step === 0) {
        // Low atmospheric metallic ping
        tone(musicRoot * 4, musicRoot * 3.98, 0.55, 'sine', 0.015, 0.02);
      }
      ambientStep++;
    }, 360);
  }

  function stopMusic() {
    musicActive = false;
    if (ambientTimer) {
      clearInterval(ambientTimer);
      ambientTimer = null;
    }
  }

  return {
    unlock: ensure,
    isMuted,
    toggleMute,
    startMusic,
    stopMusic,

    slash: (combo = 1) => {
      const base = combo === 3 ? 620 : combo === 2 ? 480 : 380;
      noise(0.11, 0.14, 1500 + combo * 450, 'bandpass');
      tone(base, base * 0.32, 0.12, 'sawtooth', 0.07);
    },
    hit: (crit = false) => {
      noise(crit ? 0.14 : 0.08, crit ? 0.22 : 0.14, crit ? 2200 : 900, 'lowpass');
      tone(crit ? 190 : 130, 48, crit ? 0.14 : 0.09, 'square', crit ? 0.16 : 0.11);
      if (crit) tone(780, 1180, 0.11, 'triangle', 0.09, 0.02);
    },
    kill: () => {
      noise(0.22, 0.18, 700, 'lowpass');
      tone(220, 55, 0.24, 'sawtooth', 0.11);
      tone(440, 660, 0.16, 'triangle', 0.07, 0.04);
    },
    hurt: () => {
      noise(0.18, 0.22, 520, 'lowpass');
      tone(150, 58, 0.2, 'sawtooth', 0.16);
    },
    jump: (double = false) => {
      tone(double ? 290 : 185, double ? 520 : 340, 0.11, 'triangle', 0.08);
    },
    land: () => {
      noise(0.06, 0.07, 320, 'lowpass');
    },
    slam: () => {
      noise(0.26, 0.25, 420, 'lowpass');
      tone(140, 34, 0.28, 'square', 0.18);
    },
    dodge: () => {
      noise(0.14, 0.1, 2100, 'highpass');
      tone(320, 140, 0.12, 'sine', 0.06);
    },
    parry: () => {
      tone(1100, 1520, 0.22, 'square', 0.14);
      tone(1680, 2100, 0.26, 'triangle', 0.11, 0.015);
      noise(0.08, 0.15, 3600, 'highpass');
    },
    shield: () => {
      tone(420, 540, 0.1, 'triangle', 0.08);
    },
    explode: () => {
      noise(0.35, 0.28, 380, 'lowpass');
      tone(120, 28, 0.36, 'sawtooth', 0.19);
    },
    shoot: () => {
      tone(720, 260, 0.12, 'sawtooth', 0.08);
    },
    cell: (pitchIdx = 0) => {
      const f = 540 * Math.pow(1.06, Math.min(10, pitchIdx));
      tone(f, f * 1.25, 0.09, 'sine', 0.06);
    },
    heal: () => {
      tone(392, 392, 0.12, 'sine', 0.1, 0);
      tone(523.25, 523.25, 0.14, 'sine', 0.1, 0.09);
      tone(659.25, 783.99, 0.24, 'triangle', 0.11, 0.18);
    },
    telegraph: () => {
      tone(980, 1280, 0.08, 'square', 0.065);
    },
    scrollOpen: () => {
      tone(330, 440, 0.16, 'triangle', 0.09, 0);
      tone(494, 659, 0.24, 'sine', 0.09, 0.09);
    },
    correct: () => {
      tone(523.25, 523.25, 0.12, 'triangle', 0.12, 0);
      tone(659.25, 659.25, 0.12, 'triangle', 0.12, 0.08);
      tone(783.99, 1046.5, 0.28, 'triangle', 0.13, 0.16);
    },
    wrong: () => {
      tone(220, 180, 0.18, 'sawtooth', 0.11, 0);
      tone(165, 110, 0.28, 'sawtooth', 0.11, 0.12);
    },
    portal: () => {
      tone(196, 587, 0.48, 'sine', 0.12, 0);
      tone(293, 880, 0.52, 'triangle', 0.08, 0.06);
    },
    bossRoar: () => {
      noise(0.55, 0.22, 260, 'lowpass');
      tone(110, 42, 0.55, 'sawtooth', 0.16);
      tone(82, 36, 0.55, 'square', 0.11, 0.06);
    }
  };
})();
