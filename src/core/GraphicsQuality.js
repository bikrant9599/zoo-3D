// Adaptive Graphics Quality Manager (Low / Medium / High / Auto)
// Dynamically tunes DPR and shadow update cadence based on real frame times
// while persisting the user's chosen preset safely across reloads.

import { SafeStorage } from './SafeStorage.js';

const QUALITY_KEY = 'wildpark_graphics_quality_v1';

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: 'Low',
    maxDprCap: 1.0,
    minDprCap: 0.75,
    shadowInterval: 8,
    shadowsEnabled: true,
    shadowSize: 1024,
    usePostFX: false,
    envIntensity: 0.45,
    particleScale: 0.3
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    maxDprCap: 1.45,
    minDprCap: 1.0,
    shadowInterval: 4,
    shadowsEnabled: true,
    shadowSize: 1024,
    usePostFX: false,
    envIntensity: 0.62,
    particleScale: 0.6
  },
  high: {
    id: 'high',
    label: 'High',
    maxDprCap: 2.0,
    minDprCap: 1.15,
    shadowInterval: 3,
    shadowsEnabled: true,
    shadowSize: 1536,
    usePostFX: true,
    envIntensity: 0.78,
    particleScale: 1.0
  }
};

export class GraphicsQualityManager {
  constructor(deviceProfile) {
    this.deviceProfile = deviceProfile || { isMobile: false, isLowEnd: false };
    this.nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const saved = SafeStorage.getItem(QUALITY_KEY);
    this.mode = ['low', 'medium', 'high'].includes(saved) ? saved : this._detectInitialPreset();
    this.dpr = 1;
    this.maxDpr = 1;
    this.minDpr = 1;
    this.shadowInterval = 4;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._recomputeBounds();
  }

  _detectInitialPreset() {
    if (this.deviceProfile.isLowEnd) return 'low';
    if (this.deviceProfile.isMobile) return 'medium';
    return 'high';
  }

  _recomputeBounds() {
    const p = QUALITY_PRESETS[this.mode] || QUALITY_PRESETS.medium;
    this.maxDpr = Math.min(this.nativeDpr, p.maxDprCap);
    this.minDpr = Math.min(this.maxDpr, p.minDprCap);
    this.dpr = this.maxDpr;
    this.shadowInterval = p.shadowInterval;
  }

  getPreset() {
    return QUALITY_PRESETS[this.mode] || QUALITY_PRESETS.medium;
  }

  cyclePreset(renderer) {
    const order = ['high', 'medium', 'low'];
    const next = order[(order.indexOf(this.mode) + 1) % order.length];
    this.setPreset(next, renderer);
    return this.getPreset();
  }

  setPreset(mode, renderer) {
    if (!QUALITY_PRESETS[mode]) return;
    this.mode = mode;
    SafeStorage.setItem(QUALITY_KEY, mode);
    this._recomputeBounds();
    this.applyToRenderer(renderer);
  }

  applyToRenderer(renderer) {
    if (!renderer) return;
    const p = this.getPreset();
    renderer.setPixelRatio(this.dpr);
    renderer.shadowMap.enabled = p.shadowsEnabled;
    renderer.shadowMap.needsUpdate = true;
  }

  // Called once per rendered frame; gently adjusts DPR inside chosen preset bounds
  tick(rawDt, renderer) {
    this._fpsAccum += rawDt;
    this._fpsFrames++;
    if (this._fpsFrames < 45) return false;
    const avgMs = (this._fpsAccum / this._fpsFrames) * 1000;
    this._fpsAccum = 0;
    this._fpsFrames = 0;

    let changed = false;
    if (avgMs > 34 && this.dpr > this.minDpr) {
      this.dpr = Math.max(this.minDpr, +(this.dpr - 0.15).toFixed(2));
      changed = true;
    } else if (avgMs < 18 && this.dpr < this.maxDpr) {
      this.dpr = Math.min(this.maxDpr, +(this.dpr + 0.1).toFixed(2));
      changed = true;
    }
    if (changed && renderer) {
      renderer.setPixelRatio(this.dpr);
    }
    return changed;
  }
}
