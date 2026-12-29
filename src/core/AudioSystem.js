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
    this.forceMuted = false;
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
    this.vanHornCooldown = 0;
    this.vanReverseTimer = 0.4;
    this.vanEngineOsc = null;
    this.vanEngineGain = null;
    this.vanEngineFilter = null;

    // Uploaded cash-collection clip (trimmed to initial 4.0s + hard 4.0s stop!)
    this.cashSoundUrl = './sounds/cash-collect.mp3';
    this.cashMaxDuration = 4.0;
    this.cashBuffer = null;
    this.cashLoadPromise = null;
    this.activeCashSrc = null;
    this.activeCashAudio = null;
    this.activeCashTimer = null;

    // Uploaded Bengal Tiger proximity roar/growl (plays when unlocked & customer or organizer is near cage)
    this.tigerSoundUrl = './sounds/tiger-roar.mp3';
    this.tigerBuffer = null;
    this.tigerLoadPromise = null;
    this.activeTigerSrc = null;
    this.activeTigerGain = null;
    this.activeTigerAudio = null;
    this.tigerSoundTimer = 0.25;
    this.tigerWasNear = false;

    // Uploaded African Lion proximity roar (plays when unlocked & customer or organizer is near cage)
    this.lionSoundUrl = './sounds/lion-roar.mp3';
    this.lionBuffer = null;
    this.lionLoadPromise = null;
    this.activeLionSrc = null;
    this.activeLionGain = null;
    this.activeLionAudio = null;
    this.lionSoundTimer = 0.25;
    this.lionWasNear = false;

    // Uploaded African Savanna Elephant proximity trumpet (plays when unlocked & customer or organizer is near cage)
    this.elephantSoundUrl = './sounds/elephant-trumpet.mp3';
    this.elephantBuffer = null;
    this.elephantLoadPromise = null;
    this.activeElephantSrc = null;
    this.activeElephantGain = null;
    this.activeElephantAudio = null;
    this.elephantSoundTimer = 0.25;
    this.elephantWasNear = false;

    // Uploaded Reticulated Giraffe proximity vocalization (plays when unlocked & customer or organizer is near cage)
    this.giraffeSoundUrl = './sounds/giraffe-sound.mp3';
    this.giraffeBuffer = null;
    this.giraffeLoadPromise = null;
    this.activeGiraffeSrc = null;
    this.activeGiraffeGain = null;
    this.activeGiraffeAudio = null;
    this.giraffeSoundTimer = 0.25;
    this.giraffeWasNear = false;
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
    this.loadCashCollectSound();
    this.loadTigerSound();
    this.loadLionSound();
    this.loadElephantSound();
    this.loadGiraffeSound();
  }

  loadGiraffeSound() {
    if (this.giraffeBuffer || this.giraffeLoadPromise || !this.ctx) return this.giraffeLoadPromise;
    this.giraffeLoadPromise = fetch(this.giraffeSoundUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.giraffeBuffer = buf;
        return buf;
      })
      .catch(() => null);
    return this.giraffeLoadPromise;
  }

  stopActiveGiraffeSound() {
    if (this.activeGiraffeSrc) {
      try { this.activeGiraffeSrc.stop(); } catch {}
      try { this.activeGiraffeSrc.disconnect(); } catch {}
      this.activeGiraffeSrc = null;
    }
    this.activeGiraffeGain = null;
    if (this.activeGiraffeAudio) {
      try {
        this.activeGiraffeAudio.pause();
        this.activeGiraffeAudio.currentTime = 0;
      } catch {}
      this.activeGiraffeAudio = null;
    }
  }

  loadElephantSound() {
    if (this.elephantBuffer || this.elephantLoadPromise || !this.ctx) return this.elephantLoadPromise;
    this.elephantLoadPromise = fetch(this.elephantSoundUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.elephantBuffer = buf;
        return buf;
      })
      .catch(() => null);
    return this.elephantLoadPromise;
  }

  stopActiveElephantSound() {
    if (this.activeElephantSrc) {
      try { this.activeElephantSrc.stop(); } catch {}
      try { this.activeElephantSrc.disconnect(); } catch {}
      this.activeElephantSrc = null;
    }
    this.activeElephantGain = null;
    if (this.activeElephantAudio) {
      try {
        this.activeElephantAudio.pause();
        this.activeElephantAudio.currentTime = 0;
      } catch {}
      this.activeElephantAudio = null;
    }
  }

  loadLionSound() {
    if (this.lionBuffer || this.lionLoadPromise || !this.ctx) return this.lionLoadPromise;
    this.lionLoadPromise = fetch(this.lionSoundUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.lionBuffer = buf;
        return buf;
      })
      .catch(() => null);
    return this.lionLoadPromise;
  }

  stopActiveLionSound() {
    if (this.activeLionSrc) {
      try { this.activeLionSrc.stop(); } catch {}
      try { this.activeLionSrc.disconnect(); } catch {}
      this.activeLionSrc = null;
    }
    this.activeLionGain = null;
    if (this.activeLionAudio) {
      try {
        this.activeLionAudio.pause();
        this.activeLionAudio.currentTime = 0;
      } catch {}
      this.activeLionAudio = null;
    }
  }

  loadTigerSound() {
    if (this.tigerBuffer || this.tigerLoadPromise || !this.ctx) return this.tigerLoadPromise;
    this.tigerLoadPromise = fetch(this.tigerSoundUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.tigerBuffer = buf;
        return buf;
      })
      .catch(() => null);
    return this.tigerLoadPromise;
  }

  stopActiveTigerSound() {
    if (this.activeTigerSrc) {
      try { this.activeTigerSrc.stop(); } catch {}
      try { this.activeTigerSrc.disconnect(); } catch {}
      this.activeTigerSrc = null;
    }
    this.activeTigerGain = null;
    if (this.activeTigerAudio) {
      try {
        this.activeTigerAudio.pause();
        this.activeTigerAudio.currentTime = 0;
      } catch {}
      this.activeTigerAudio = null;
    }
  }

  loadCashCollectSound() {
    if (this.cashBuffer || this.cashLoadPromise || !this.ctx) return this.cashLoadPromise;
    this.cashLoadPromise = fetch(this.cashSoundUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.cashBuffer = buf;
        return buf;
      })
      .catch(() => null);
    return this.cashLoadPromise;
  }

  stopActiveCashSound() {
    if (this.activeCashTimer) {
      clearTimeout(this.activeCashTimer);
      this.activeCashTimer = null;
    }
    if (this.activeCashSrc) {
      try { this.activeCashSrc.stop(); } catch {}
      try { this.activeCashSrc.disconnect(); } catch {}
      this.activeCashSrc = null;
    }
    if (this.activeCashAudio) {
      try {
        this.activeCashAudio.pause();
        this.activeCashAudio.currentTime = 0;
      } catch {}
      this.activeCashAudio = null;
    }
  }

  resume() {
    if (this.forceMuted) return;
    if (!this.initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Used by ad SDK pause/resume hooks so background audio stops completely during ads
  // without overwriting the player's own mute preference.
  setForceMuted(force) {
    this.forceMuted = Boolean(force);
    const effectiveMuted = this.muted || this.forceMuted;
    if (effectiveMuted) {
      this.stopActiveCashSound();
      this.stopActiveTigerSound();
      this.stopActiveLionSound();
      this.stopActiveElephantSound();
      this.stopActiveGiraffeSound();
      if (this.vanEngineGain && this.ctx) {
        this.vanEngineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(effectiveMuted ? 0 : 0.44, this.ctx.currentTime, 0.04);
    }
    if (this.ctx) {
      try {
        if (this.forceMuted && this.ctx.state === 'running') {
          this.ctx.suspend();
        } else if (!this.forceMuted && !this.muted && this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
      } catch {}
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    const effectiveMuted = this.muted || this.forceMuted;
    if (effectiveMuted) {
      this.stopActiveCashSound();
      this.stopActiveTigerSound();
      this.stopActiveLionSound();
      this.stopActiveElephantSound();
      this.stopActiveGiraffeSound();
      if (this.vanEngineGain && this.ctx) {
        this.vanEngineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(effectiveMuted ? 0 : 0.44, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  // Spatial environmental update using Manager's 3D position & nearby entities
  update(dt, context = {}) {
    if (!this.initialized || this.muted || this.forceMuted || !this.ctx || this.ctx.state !== 'running') return;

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

    // 6. Bengal Tiger cage proximity roar/growl (when unlocked & customer OR organizer is around cage)
    const tigerUnlocked = Boolean(context.tigerUnlocked);
    const tigerDist = context.tigerDist ?? 999;
    const tigerVisitorNear = Boolean(context.tigerVisitorNear);
    const tigerNear = tigerUnlocked && (tigerVisitorNear || tigerDist < 34);

    // Real-time spatial attenuation for organizer distance (soft distant volume if only a customer is near!)
    const targetTigerVol = !tigerUnlocked
      ? 0
      : tigerDist <= 22
        ? 0.78
        : tigerDist < 52
          ? Math.max(0.2, 0.78 * (1 - (tigerDist - 22) / 30))
          : tigerVisitorNear
            ? 0.18
            : 0;

    if (this.activeTigerGain && this.ctx) {
      this.activeTigerGain.gain.setTargetAtTime(targetTigerVol, now, 0.2);
    } else if (this.activeTigerAudio) {
      this.activeTigerAudio.volume = targetTigerVol;
    }

    if (tigerNear) {
      if (!this.tigerWasNear) {
        this.tigerWasNear = true;
        // Play promptly when organizer or a customer enters Tiger cage area (if not already roaring!)
        if (!this.activeTigerSrc && !this.activeTigerAudio) {
          this.tigerSoundTimer = Math.min(this.tigerSoundTimer, 0.35);
        }
      }
      this.tigerSoundTimer -= dt;
      if (this.tigerSoundTimer <= 0 && !this.activeTigerSrc && !this.activeTigerAudio) {
        this.playTigerRoar(targetTigerVol);
        this.tigerSoundTimer = 14 + Math.random() * 8;
      }
    } else {
      this.tigerWasNear = false;
      this.tigerSoundTimer = 0.35;
    }

    // 7. African Lion cage proximity roar (when unlocked & customer OR organizer is around cage)
    const lionUnlocked = Boolean(context.lionUnlocked);
    const lionDist = context.lionDist ?? 999;
    const lionVisitorNear = Boolean(context.lionVisitorNear);
    const lionNear = lionUnlocked && (lionVisitorNear || lionDist < 34);

    const targetLionVol = !lionUnlocked
      ? 0
      : lionDist <= 22
        ? 0.78
        : lionDist < 52
          ? Math.max(0.2, 0.78 * (1 - (lionDist - 22) / 30))
          : lionVisitorNear
            ? 0.18
            : 0;

    if (this.activeLionGain && this.ctx) {
      this.activeLionGain.gain.setTargetAtTime(targetLionVol, now, 0.2);
    } else if (this.activeLionAudio) {
      this.activeLionAudio.volume = targetLionVol;
    }

    if (lionNear) {
      if (!this.lionWasNear) {
        this.lionWasNear = true;
        if (!this.activeLionSrc && !this.activeLionAudio) {
          this.lionSoundTimer = Math.min(this.lionSoundTimer, 0.35);
        }
      }
      this.lionSoundTimer -= dt;
      if (this.lionSoundTimer <= 0 && !this.activeLionSrc && !this.activeLionAudio) {
        this.playLionRoar(targetLionVol);
        this.lionSoundTimer = 16 + Math.random() * 8;
      }
    } else {
      this.lionWasNear = false;
      this.lionSoundTimer = 0.35;
    }

    // 8. Elephant Savanna proximity trumpet (wide rx:27.5 enclosure; unlocked & customer OR organizer near)
    const elephantUnlocked = Boolean(context.elephantUnlocked);
    const elephantDist = context.elephantDist ?? 999;
    const elephantVisitorNear = Boolean(context.elephantVisitorNear);
    const elephantNear = elephantUnlocked && (elephantVisitorNear || elephantDist < 40);

    const targetElephantVol = !elephantUnlocked
      ? 0
      : elephantDist <= 29
        ? 0.78
        : elephantDist < 60
          ? Math.max(0.2, 0.78 * (1 - (elephantDist - 29) / 31))
          : elephantVisitorNear
            ? 0.18
            : 0;

    if (this.activeElephantGain && this.ctx) {
      this.activeElephantGain.gain.setTargetAtTime(targetElephantVol, now, 0.2);
    } else if (this.activeElephantAudio) {
      this.activeElephantAudio.volume = targetElephantVol;
    }

    if (elephantNear) {
      if (!this.elephantWasNear) {
        this.elephantWasNear = true;
        if (!this.activeElephantSrc && !this.activeElephantAudio) {
          this.elephantSoundTimer = Math.min(this.elephantSoundTimer, 0.35);
        }
      }
      this.elephantSoundTimer -= dt;
      if (this.elephantSoundTimer <= 0 && !this.activeElephantSrc && !this.activeElephantAudio) {
        this.playElephantTrumpet(targetElephantVol);
        this.elephantSoundTimer = 16 + Math.random() * 8;
      }
    } else {
      this.elephantWasNear = false;
      this.elephantSoundTimer = 0.35;
    }

    // 9. Acacia Giraffe Reserve proximity sound (unlocked & customer OR organizer near cage)
    const giraffeUnlocked = Boolean(context.giraffeUnlocked);
    const giraffeDist = context.giraffeDist ?? 999;
    const giraffeVisitorNear = Boolean(context.giraffeVisitorNear);
    const giraffeNear = giraffeUnlocked && (giraffeVisitorNear || giraffeDist < 32);

    const targetGiraffeVol = !giraffeUnlocked
      ? 0
      : giraffeDist <= 21
        ? 0.72
        : giraffeDist < 50
          ? Math.max(0.18, 0.72 * (1 - (giraffeDist - 21) / 29))
          : giraffeVisitorNear
            ? 0.16
            : 0;

    if (this.activeGiraffeGain && this.ctx) {
      this.activeGiraffeGain.gain.setTargetAtTime(targetGiraffeVol, now, 0.2);
    } else if (this.activeGiraffeAudio) {
      this.activeGiraffeAudio.volume = targetGiraffeVol;
    }

    if (giraffeNear) {
      if (!this.giraffeWasNear) {
        this.giraffeWasNear = true;
        if (!this.activeGiraffeSrc && !this.activeGiraffeAudio) {
          this.giraffeSoundTimer = Math.min(this.giraffeSoundTimer, 0.35);
        }
      }
      this.giraffeSoundTimer -= dt;
      if (this.giraffeSoundTimer <= 0 && !this.activeGiraffeSrc && !this.activeGiraffeAudio) {
        this.playGiraffeSound(targetGiraffeVol);
        this.giraffeSoundTimer = 16 + Math.random() * 8;
      }
    } else {
      this.giraffeWasNear = false;
      this.giraffeSoundTimer = 0.35;
    }
  }

  playGiraffeSound(volume = 0.65) {
    if (this.muted || volume <= 0.01) return;
    if (!this.initialized) this.init();
    if (this.activeGiraffeSrc || this.activeGiraffeAudio) return;

    if (this.ctx && this.giraffeBuffer && this.masterGain) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.giraffeBuffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      src.connect(gain);
      gain.connect(this.masterGain);
      this.activeGiraffeSrc = src;
      this.activeGiraffeGain = gain;
      src.onended = () => {
        if (this.activeGiraffeSrc === src) {
          this.activeGiraffeSrc = null;
          this.activeGiraffeGain = null;
        }
      };
      src.start(now, 0);
      return;
    }

    this.loadGiraffeSound();
    if (typeof Audio !== 'undefined') {
      const el = new Audio(this.giraffeSoundUrl);
      el.currentTime = 0;
      el.volume = Math.min(1, Math.max(0.05, volume));
      this.activeGiraffeAudio = el;
      el.onended = () => {
        if (this.activeGiraffeAudio === el) this.activeGiraffeAudio = null;
      };
      el.play().catch(() => {
        if (this.activeGiraffeAudio === el) this.activeGiraffeAudio = null;
      });
    }
  }

  playElephantTrumpet(volume = 0.7) {
    if (this.muted || volume <= 0.01) return;
    if (!this.initialized) this.init();
    if (this.activeElephantSrc || this.activeElephantAudio) return;

    if (this.ctx && this.elephantBuffer && this.masterGain) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.elephantBuffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      src.connect(gain);
      gain.connect(this.masterGain);
      this.activeElephantSrc = src;
      this.activeElephantGain = gain;
      src.onended = () => {
        if (this.activeElephantSrc === src) {
          this.activeElephantSrc = null;
          this.activeElephantGain = null;
        }
      };
      src.start(now, 0);
      return;
    }

    this.loadElephantSound();
    if (typeof Audio !== 'undefined') {
      const el = new Audio(this.elephantSoundUrl);
      el.currentTime = 0;
      el.volume = Math.min(1, Math.max(0.05, volume));
      this.activeElephantAudio = el;
      el.onended = () => {
        if (this.activeElephantAudio === el) this.activeElephantAudio = null;
      };
      el.play().catch(() => {
        if (this.activeElephantAudio === el) this.activeElephantAudio = null;
      });
    }
  }

  playLionRoar(volume = 0.7) {
    if (this.muted || volume <= 0.01) return;
    if (!this.initialized) this.init();
    if (this.activeLionSrc || this.activeLionAudio) return;

    if (this.ctx && this.lionBuffer && this.masterGain) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.lionBuffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      src.connect(gain);
      gain.connect(this.masterGain);
      this.activeLionSrc = src;
      this.activeLionGain = gain;
      src.onended = () => {
        if (this.activeLionSrc === src) {
          this.activeLionSrc = null;
          this.activeLionGain = null;
        }
      };
      src.start(now, 0);
      return;
    }

    this.loadLionSound();
    if (typeof Audio !== 'undefined') {
      const el = new Audio(this.lionSoundUrl);
      el.currentTime = 0;
      el.volume = Math.min(1, Math.max(0.05, volume));
      this.activeLionAudio = el;
      el.onended = () => {
        if (this.activeLionAudio === el) this.activeLionAudio = null;
      };
      el.play().catch(() => {
        if (this.activeLionAudio === el) this.activeLionAudio = null;
      });
    }
  }

  playTigerRoar(volume = 0.7) {
    if (this.muted || volume <= 0.01) return;
    if (!this.initialized) this.init();
    if (this.activeTigerSrc || this.activeTigerAudio) return;

    if (this.ctx && this.tigerBuffer && this.masterGain) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.tigerBuffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      src.connect(gain);
      gain.connect(this.masterGain);
      this.activeTigerSrc = src;
      this.activeTigerGain = gain;
      src.onended = () => {
        if (this.activeTigerSrc === src) {
          this.activeTigerSrc = null;
          this.activeTigerGain = null;
        }
      };
      src.start(now, 0);
      return;
    }

    this.loadTigerSound();
    if (typeof Audio !== 'undefined') {
      const el = new Audio(this.tigerSoundUrl);
      el.currentTime = 0;
      el.volume = Math.min(1, Math.max(0.05, volume));
      this.activeTigerAudio = el;
      el.onended = () => {
        if (this.activeTigerAudio === el) this.activeTigerAudio = null;
      };
      el.play().catch(() => {
        if (this.activeTigerAudio === el) this.activeTigerAudio = null;
      });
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

  // Plays the user-uploaded cash-collection sound for ONLY the initial 4.0 seconds (money collect ONLY!)
  playCashCollect() {
    if (this.muted) return;
    if (!this.initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      try { this.ctx.resume(); } catch {}
    }

    this.stopActiveCashSound();
    const maxSec = this.cashMaxDuration;

    // Preferred path: sample-accurate Web Audio buffer routed through masterGain (mute-safe, mobile-safe)
    if (this.ctx && this.cashBuffer && this.masterGain) {
      const now = this.ctx.currentTime;
      const playDur = Math.min(maxSec, this.cashBuffer.duration || maxSec);
      const src = this.ctx.createBufferSource();
      src.buffer = this.cashBuffer;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1.0, now);
      if (playDur > 0.16) {
        gain.gain.setValueAtTime(1.0, now + playDur - 0.14);
        gain.gain.linearRampToValueAtTime(0.0001, now + playDur);
      }

      src.connect(gain);
      gain.connect(this.masterGain);
      this.activeCashSrc = src;
      src.onended = () => {
        if (this.activeCashSrc === src) this.activeCashSrc = null;
      };
      src.start(now, 0, playDur);
      return;
    }

    // Fallback while buffer decodes (strictly stopped after 4000ms!)
    this.loadCashCollectSound();
    if (typeof Audio !== 'undefined') {
      const el = new Audio(this.cashSoundUrl);
      el.currentTime = 0;
      el.volume = 0.8;
      this.activeCashAudio = el;
      el.play().catch(() => {});
      this.activeCashTimer = setTimeout(() => {
        if (this.activeCashAudio === el) this.stopActiveCashSound();
      }, maxSec * 1000);
    }
  }

  playActionChime(type = 'feed') {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = type === 'unlock'
      ? [523, 659, 784, 1046]
      : type === 'water'
        ? [523, 659, 784]
        : type === 'clean'
          ? [440, 587]
          : [659, 880];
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

  // --- 3D Spatial Money Delivery Van Audio (Engine, Brake, Short Horn, Doors, Money Bag) ---
  _vanAtten(dist, maxDist = 58) {
    if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return 0;
    if (dist >= maxDist) return 0;
    const t = 1 - dist / maxDist;
    return t * t;
  }

  updateVanEngineAudio(dt, { dist = 999, speed = 0, reversing = false, active = false } = {}) {
    if (this.vanHornCooldown > 0) this.vanHornCooldown = Math.max(0, this.vanHornCooldown - dt);
    const atten = active ? this._vanAtten(dist, 54) : 0;

    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (active && atten > 0.01 && !this.muted && this.ctx.state === 'running') {
      if (!this.vanEngineOsc) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 54;
        filt.type = 'lowpass';
        filt.frequency.value = 185;
        gain.gain.value = 0;
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        this.vanEngineOsc = osc;
        this.vanEngineFilter = filt;
        this.vanEngineGain = gain;
      }
      const targetFreq = 50 + Math.min(62, Math.abs(speed) * 8.5);
      const targetCut = 165 + Math.min(260, Math.abs(speed) * 32);
      const targetVol = (0.022 + Math.min(0.036, Math.abs(speed) * 0.0045)) * atten;
      this.vanEngineOsc.frequency.setTargetAtTime(targetFreq, now, 0.14);
      this.vanEngineFilter.frequency.setTargetAtTime(targetCut, now, 0.14);
      this.vanEngineGain.gain.setTargetAtTime(targetVol, now, 0.18);

      // Rhythmic reversing safety beep when backing up
      if (reversing && Math.abs(speed) > 0.25) {
        this.vanReverseTimer -= dt;
        if (this.vanReverseTimer <= 0) {
          this.playVanReverseBeep(dist);
          this.vanReverseTimer = 0.72;
        }
      } else {
        this.vanReverseTimer = 0.25;
      }
    } else if (this.vanEngineGain) {
      this.vanEngineGain.gain.setTargetAtTime(0, now, 0.22);
    }
  }

  playVanEngineStart(dist = 10) {
    const atten = this._vanAtten(dist, 56);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(34, now);
    osc.frequency.linearRampToValueAtTime(86, now + 0.34);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.72);
    filt.type = 'lowpass';
    filt.frequency.value = 240;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.068 * atten, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  // Short crisp dual-tone realistic vehicle horn (strict cooldown: NEVER continuous!)
  playVanHorn(dist = 10) {
    if (this.vanHornCooldown > 0) return false;
    const atten = this._vanAtten(dist, 68);
    if (atten <= 0.01) return false;
    this.vanHornCooldown = 2.8;
    const now = this.ctx.currentTime;
    const pulses = Math.random() < 0.45 ? [[0, 0.22], [0.29, 0.22]] : [[0, 0.34]];
    for (const [start, dur] of pulses) {
      for (const f of [395, 498]) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + start);
        filt.type = 'bandpass';
        filt.frequency.value = 880;
        filt.Q.value = 1.1;
        g.gain.setValueAtTime(0.001, now + start);
        g.gain.linearRampToValueAtTime(0.062 * atten, now + start + 0.025);
        g.gain.setValueAtTime(0.056 * atten, now + start + dur - 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.03);
      }
    }
    return true;
  }

  // Friendly short double-beep horn when the Money Car reaches the Organizer to hand over cash
  playOrganizerHorn(dist = 5) {
    if (this.vanHornCooldown > 0) return false;
    const atten = this._vanAtten(dist, 64);
    if (atten <= 0.01) return false;
    this.vanHornCooldown = 3.2;
    const now = this.ctx.currentTime;
    for (const [start, dur] of [[0, 0.16], [0.22, 0.18]]) {
      for (const f of [415, 523]) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + start);
        filt.type = 'bandpass';
        filt.frequency.value = 960;
        filt.Q.value = 1.15;
        g.gain.setValueAtTime(0.001, now + start);
        g.gain.linearRampToValueAtTime(0.058 * atten, now + start + 0.02);
        g.gain.setValueAtTime(0.052 * atten, now + start + dur - 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.03);
      }
    }
    return true;
  }

  playVanBrake(dist = 10) {
    const atten = this._vanAtten(dist, 44);
    if (atten <= 0.01 || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = 2100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.032 * atten, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.38);
  }

  playVanReverseBeep(dist = 10) {
    const atten = this._vanAtten(dist, 46);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1020, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.034 * atten, now + 0.015);
    g.gain.setValueAtTime(0.032 * atten, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playVanDoor(dist = 10, isOpen = true) {
    const atten = this._vanAtten(dist, 42);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOpen ? 190 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(isOpen ? 92 : 52, now + 0.14);
    g.gain.setValueAtTime(0.052 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playMoneyBag(dist = 10) {
    const atten = this._vanAtten(dist, 40);
    if (atten <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.12);
    g.gain.setValueAtTime(0.044 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // Distance-attenuated natural procedural wild bird calls (peaceful outdoor ambience!)
  playWildBirdCall(species = 'sparrow', dist = 20) {
    if (!this.initialized || this.muted || !this.ctx || !this.masterGain) return;
    const atten = Math.max(0, 1 - dist / 76);
    if (atten <= 0.04) return;
    const vol = atten * atten * 0.065;
    const now = this.ctx.currentTime;

    if (species === 'crow') {
      // Occasional raspy filtered "caw... caw"
      for (const off of [0, 0.42]) {
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(540 + Math.random() * 60, now + off);
        osc.frequency.exponentialRampToValueAtTime(360, now + off + 0.28);
        flt.type = 'bandpass';
        flt.frequency.value = 920;
        flt.Q.value = 2.4;
        g.gain.setValueAtTime(0.0001, now + off);
        g.gain.linearRampToValueAtTime(vol * 0.72, now + off + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.3);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.masterGain);
        osc.start(now + off);
        osc.stop(now + off + 0.32);
      }
      return;
    }

    if (species === 'pigeon' || species === 'dove') {
      // Soft descending coo
      for (const off of [0, 0.48]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const base = species === 'dove' ? 460 : 390;
        osc.frequency.setValueAtTime(base, now + off);
        osc.frequency.exponentialRampToValueAtTime(base * 0.82, now + off + 0.36);
        g.gain.setValueAtTime(0.0001, now + off);
        g.gain.linearRampToValueAtTime(vol * 0.9, now + off + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.4);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + off);
        osc.stop(now + off + 0.42);
      }
      return;
    }

    // Crisp melodic chirps for sparrow, parakeet, myna, songbird
    const notes = species === 'parakeet' ? [0, 0.13, 0.28] : [0, 0.14];
    const baseF = species === 'parakeet' ? 2450 : species === 'myna' ? 1480 : 3100;
    for (let i = 0; i < notes.length; i++) {
      const t0 = now + notes[i];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseF + i * 260 + Math.random() * 240, t0);
      osc.frequency.exponentialRampToValueAtTime(baseF * (species === 'parakeet' ? 1.32 : 0.86), t0 + 0.09);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    }
  }
}
