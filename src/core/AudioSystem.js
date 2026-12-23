// Procedural 3D Spatial Environmental & Zoo Ambience Audio System

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.leafGain = null;
    this.crowdGain = null;
    this.muted = false;
    this.initialized = false;

    this.chirpTimer = 1.8;
    this.leafRustleTimer = 2.5;
    this.crowdVoiceTimer = 3.2;
    this.childLaughTimer = 6.0;
    this.rabbitSoundTimer = 2.4;
    this.bubbleTimer = 1.8;
    this.trainChugTimer = 0.25;
    this.trainClackTimer = 0.55;
    this.trainChatterTimer = 2.8;
  }

  init() {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.44;
    this.masterGain.connect(this.ctx.destination);

    // Reusable 3-second pink noise buffer for wind, leaves & crowd air
    const bufferSize = this.ctx.sampleRate * 3;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    // 1. Gentle Outdoor Wind Bed
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 0.7;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.075;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // 2. Trees & Leaves Rustling Layer (higher-frequency airy rustle)
    const leafSrc = this.ctx.createBufferSource();
    leafSrc.buffer = noiseBuffer;
    leafSrc.loop = true;
    const leafFilter = this.ctx.createBiquadFilter();
    leafFilter.type = 'bandpass';
    leafFilter.frequency.value = 1850;
    leafFilter.Q.value = 1.2;
    this.leafGain = this.ctx.createGain();
    this.leafGain.gain.value = 0.015;
    leafSrc.connect(leafFilter);
    leafFilter.connect(this.leafGain);
    this.leafGain.connect(this.masterGain);
    leafSrc.start();

    // 3. Soft Distant Crowd / Visitor Chatter Ambience (modulated by nearby visitors)
    const crowdSrc = this.ctx.createBufferSource();
    crowdSrc.buffer = noiseBuffer;
    crowdSrc.loop = true;
    const crowdFilter = this.ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 620;
    crowdFilter.Q.value = 1.8;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.0;
    crowdSrc.connect(crowdFilter);
    crowdFilter.connect(this.crowdGain);
    this.crowdGain.connect(this.masterGain);
    crowdSrc.start();

    this.noiseBuffer = noiseBuffer;
    this.initialized = true;
  }

  resume() {
    if (!this.initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.44, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  // Spatial environmental update using Manager's 3D position & nearby entities
  update(dt, context = {}) {
    if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const nearbyVisitors = context.nearbyVisitors || 0;
    const happyChildNear = Boolean(context.happyChildNear);
    const rabbitDist = context.rabbitDist ?? 999;

    // Gentle wind + leaf rustle breeze swell
    const breeze = 0.055 + 0.045 * (Math.sin(now * 0.35) * 0.5 + 0.5);
    this.windGain.gain.setTargetAtTime(breeze, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(270 + breeze * 1400, now, 0.25);

    const leafVolume = 0.012 + Math.max(0, Math.sin(now * 0.65 + 1.2)) * 0.025;
    this.leafGain.gain.setTargetAtTime(leafVolume, now, 0.35);

    // Smooth crowd murmur scaled by nearby visitors (capped softly)
    const crowdTarget = Math.min(0.055, nearbyVisitors * 0.008);
    this.crowdGain.gain.setTargetAtTime(crowdTarget, now, 0.5);

    // 1. Birds chirping naturally (never overlapping)
    this.chirpTimer -= dt;
    if (this.chirpTimer <= 0) {
      this.playBirdChirp();
      this.chirpTimer = 3.2 + Math.random() * 5.8;
    }

    // 2. Soft conversational vocal cadence when visitors are nearby
    if (nearbyVisitors >= 2) {
      this.crowdVoiceTimer -= dt;
      if (this.crowdVoiceTimer <= 0) {
        this.playSoftTalkCadence(Math.min(1, nearbyVisitors / 6));
        this.crowdVoiceTimer = 3.6 + Math.random() * 4.5;
      }
    }

    // 3. Cheerful child laugh when happy kids are near
    if (happyChildNear) {
      this.childLaughTimer -= dt;
      if (this.childLaughTimer <= 0) {
        this.playChildGiggle();
        this.childLaughTimer = 7.5 + Math.random() * 7.5;
      }
    }

    // 4. Rabbit nibbling / soft hop rustle when near Fluffy Rabbit Meadow
    if (rabbitDist < 15) {
      this.rabbitSoundTimer -= dt;
      if (this.rabbitSoundTimer <= 0) {
        const atten = Math.max(0.15, 1 - rabbitDist / 15);
        this.playRabbitSound(atten);
        this.rabbitSoundTimer = 2.8 + Math.random() * 3.5;
      }
    }

    // 5. Gentle underwater bubbles when near the Oceanarium Aquarium Pavilion
    const aquariumDist = context.aquariumDist ?? 999;
    if (aquariumDist < 19) {
      this.bubbleTimer -= dt;
      if (this.bubbleTimer <= 0) {
        const atten = Math.max(0.15, 1 - aquariumDist / 19);
        this.playUnderwaterBubbles(atten);
        this.bubbleTimer = 1.4 + Math.random() * 2.1;
      }
    }
  }

  playUnderwaterBubbles(atten = 0.6) {
    const now = this.ctx.currentTime;
    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const f = 320 + Math.random() * 280;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.09);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.032 * atten, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  playBirdChirp() {
    const now = this.ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 3);
    const baseFreq = 2050 + Math.random() * 1100;
    const pan = (Math.random() - 0.5) * 1.4;
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = pan;
      panner.connect(this.masterGain);
    }
    const dest = panner || this.masterGain;

    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.095;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.16 + Math.random() * 0.28), t + 0.055);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.026, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.085);
    }
  }

  playSoftTalkCadence(strength) {
    const now = this.ctx.currentTime;
    const syllables = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < syllables; i++) {
      const t = now + i * 0.16;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 + Math.random() * 90, t);
      filter.type = 'bandpass';
      filter.frequency.value = 520 + Math.random() * 260;
      filter.Q.value = 3.0;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.016 * strength, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
    }
  }

  playChildGiggle() {
    const now = this.ctx.currentTime;
    const pitches = [490, 560, 620];
    pitches.forEach((f, i) => {
      const t = now + i * 0.095;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.06);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.022, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  playRabbitSound(atten) {
    const now = this.ctx.currentTime;
    if (Math.random() < 0.55 && this.noiseBuffer) {
      // Soft carrot/grass nibble crunch
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.14;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1400;
        filter.Q.value = 2.2;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.03 * atten, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        src.start(t);
        src.stop(t + 0.1);
      }
    } else {
      // Soft grass hop thump
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.07);
      gain.gain.setValueAtTime(0.028 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.085);
    }
  }

  playFootstep(running = false, surface = 'stone') {
    if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (surface === 'grass' && this.noiseBuffer) {
      // Soft grass/soil rustle step
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(running ? 0.045 : 0.028, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.08);
      return;
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = surface === 'wood' ? 'triangle' : 'sine';
    const startFreq = surface === 'wood' ? (running ? 145 : 115) : (running ? 120 : 94);
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.055);
    gain.gain.setValueAtTime(running ? 0.06 : 0.038, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  // Pure Money-Theme Collection Sound: cash-drawer latch + crisp bill rustle + classic "Cha-Ching!" bell + cascading coin clinks!
  playCashCollect() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Crisp mechanical cash-register drawer snap
    if (this.noiseBuffer) {
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const snapFilter = this.ctx.createBiquadFilter();
      snapFilter.type = 'bandpass';
      snapFilter.frequency.value = 2600;
      snapFilter.Q.value = 3.2;
      const snapGain = this.ctx.createGain();
      snapGain.gain.setValueAtTime(0.001, now);
      snapGain.gain.linearRampToValueAtTime(0.22, now + 0.008);
      snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      snap.connect(snapFilter);
      snapFilter.connect(snapGain);
      snapGain.connect(this.masterGain);
      snap.start(now);
      snap.stop(now + 0.06);

      // 2. Crisp paper banknote count/flutter rustle
      const rustle = this.ctx.createBufferSource();
      rustle.buffer = this.noiseBuffer;
      const rFilter = this.ctx.createBiquadFilter();
      rFilter.type = 'highpass';
      rFilter.frequency.value = 3400;
      const rGain = this.ctx.createGain();
      rGain.gain.setValueAtTime(0.001, now + 0.03);
      rGain.gain.linearRampToValueAtTime(0.085, now + 0.065);
      rGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      rustle.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(this.masterGain);
      rustle.start(now + 0.03);
      rustle.stop(now + 0.17);
    }

    // 3. Classic bright brass cash-register bell "CHA-CHING!" (metallic overtones)
    const bellTime = now + 0.045;
    const bellPartials = [
      { freq: 1396.9, amp: 0.14, decay: 0.42 }, // bright brass fundamental
      { freq: 2793.8, amp: 0.09, decay: 0.34 }, // octave ring
      { freq: 4186.0, amp: 0.06, decay: 0.25 }, // crisp shimmer
      { freq: 5274.0, amp: 0.035, decay: 0.18 } // metallic strike sparkle
    ];
    for (const p of bellPartials) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, bellTime);
      gain.gain.setValueAtTime(0.001, bellTime);
      gain.gain.linearRampToValueAtTime(p.amp, bellTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, bellTime + p.decay);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(bellTime);
      osc.stop(bellTime + p.decay + 0.02);
    }

    // 4. Sparkling metallic coin clinks cascading into the till
    const coinTimes = [0.11, 0.155, 0.195, 0.24, 0.295];
    const coinFreqs = [3520, 4186, 3951, 4698, 5274];
    coinTimes.forEach((off, idx) => {
      const t = now + off;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const f = coinFreqs[idx];
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + 0.06);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.065 - idx * 0.007, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  playActionChime(type = 'feed') {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = type === 'water' ? [523, 659, 784] : type === 'clean' ? [440, 587] : [659, 880];
    freqs.forEach((f, i) => {
      const t = now + i * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  // --- 3D Spatial Safari Train Audio ---
  _trainAtten(dist, maxDist = 78) {
    if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return 0;
    if (dist >= maxDist) return 0;
    const t = 1 - dist / maxDist;
    return t * t;
  }

  updateTrainAudio(dt, { dist = 999, speed = 0, onboard = 0 } = {}) {
    const atten = this._trainAtten(dist, 72);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;

    // 1. Rhythmic steam/diesel heritage locomotive chug synced to speed!
    if (speed > 0.35 && this.noiseBuffer) {
      this.trainChugTimer -= dt;
      if (this.trainChugTimer <= 0) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 180 + speed * 26;
        filt.Q.value = 1.6;
        const g = this.ctx.createGain();
        const amp = (0.045 + Math.min(0.07, speed * 0.007)) * atten;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.16);
        this.trainChugTimer = Math.max(0.14, 0.42 - speed * 0.025);
      }

      // 2. Classic double rail-joint click-clack
      this.trainClackTimer -= dt;
      if (this.trainClackTimer <= 0) {
        for (const off of [0, 0.11]) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(210, now + off);
          osc.frequency.exponentialRampToValueAtTime(68, now + off + 0.04);
          g.gain.setValueAtTime(0.04 * atten, now + off);
          g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.045);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(now + off);
          osc.stop(now + off + 0.05);
        }
        this.trainClackTimer = Math.max(0.42, 1.35 - speed * 0.085);
      }
    }

    // 3. Soft onboard passenger excitement murmur
    if (onboard > 0 && dist < 24) {
      this.trainChatterTimer -= dt;
      if (this.trainChatterTimer <= 0) {
        this.playSoftTalkCadence(Math.min(1, onboard / 10) * atten * 0.9);
        this.trainChatterTimer = 2.6 + Math.random() * 2.2;
      }
    }
  }

  playTrainHorn(dist = 10) {
    const atten = this._trainAtten(dist, 95);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;
    // Warm classic two-tone locomotive whistle chord
    for (const [f1, f2, start, dur] of [
      [392, 494, 0, 0.42],
      [392, 494, 0.52, 0.62]
    ]) {
      for (const f of [f1, f2]) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + start);
        filt.type = 'lowpass';
        filt.frequency.value = 1150;
        g.gain.setValueAtTime(0.001, now + start);
        g.gain.linearRampToValueAtTime(0.055 * atten, now + start + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.03);
      }
    }
  }

  playTrainBrake(dist = 10) {
    const atten = this._trainAtten(dist, 65);
    if (atten <= 0.01 || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.05 * atten, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.9);
  }

  playTrainDoors(dist = 10, opening = true) {
    const atten = this._trainAtten(dist, 48);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;
    const freqs = opening ? [587.3, 784.0] : [784.0, 523.3];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.14);
      g.gain.setValueAtTime(0.05 * atten, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.22);
    });
  }

  playStationChime(dist = 10) {
    const atten = this._trainAtten(dist, 68);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const t = now + i * 0.18;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.065 * atten, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  playCrossingBell(dist = 10) {
    const atten = this._trainAtten(dist, 42);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(1420, now);
    osc2.frequency.setValueAtTime(2110, now);
    g.gain.setValueAtTime(0.048 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(g);
    osc2.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.36);
    osc2.stop(now + 0.36);
  }
}
