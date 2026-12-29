// PlatformSDK: Thin unified publishing adapter for Web (default), Poki, CrazyGames, and itch.io.
// Build-time target is injected via Vite env var VITE_PLATFORM ('web' | 'poki' | 'crazygames' | 'itch').
// Every call is fully guarded for sandboxed iframes, offline testing, and blocked SDK scripts.

const RAW_PLATFORM =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_PLATFORM) || 'web';

export const PLATFORM_ID = ['poki', 'crazygames', 'itch'].includes(RAW_PLATFORM)
  ? RAW_PLATFORM
  : 'web';

export const IS_PORTAL_BUILD = PLATFORM_ID !== 'web';

export class PlatformSDK {
  constructor() {
    this.platform = PLATFORM_ID;
    this.isPortal = IS_PORTAL_BUILD;
    this.initialized = false;
    this.gameplayActive = false;
    this.loadingFinished = false;
    this.mutedByPlatform = false;
    this._sdk = null;
  }

  getPlatformName() {
    if (this.platform === 'poki') return 'Poki';
    if (this.platform === 'crazygames') return 'CrazyGames';
    if (this.platform === 'itch') return 'itch.io';
    return 'Web';
  }

  isInIframe() {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  }

  async init() {
    if (this.initialized) return this.platform;
    this.initialized = true;

    try {
      if (this.platform === 'poki' && typeof window !== 'undefined' && window.PokiSDK) {
        this._sdk = window.PokiSDK;
        await this._sdk.init();
      } else if (
        this.platform === 'crazygames' &&
        typeof window !== 'undefined' &&
        window.CrazyGames &&
        window.CrazyGames.SDK
      ) {
        this._sdk = window.CrazyGames.SDK;
        if (typeof this._sdk.init === 'function') {
          await this._sdk.init();
        }
      }
    } catch {
      // Never block game launch if an adblocker or offline iframe prevents SDK init
      this._sdk = null;
    }

    // Apply portal body class so CSS automatically hides outbound links on portal builds
    try {
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('is-portal', this.isPortal);
        document.body.dataset.platform = this.platform;
      }
    } catch {}

    return this.platform;
  }

  gameLoadingStart() {
    try {
      if (this.platform === 'crazygames' && this._sdk?.game?.sdkGameLoadingStart) {
        this._sdk.game.sdkGameLoadingStart();
      }
    } catch {}
  }

  gameLoadingFinished() {
    if (this.loadingFinished) return;
    this.loadingFinished = true;
    try {
      if (this.platform === 'poki' && this._sdk?.gameLoadingFinished) {
        this._sdk.gameLoadingFinished();
      } else if (this.platform === 'crazygames' && this._sdk?.game?.sdkGameLoadingStop) {
        this._sdk.game.sdkGameLoadingStop();
      }
    } catch {}
  }

  gameplayStart() {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      if (this.platform === 'poki' && this._sdk?.gameplayStart) {
        this._sdk.gameplayStart();
      } else if (this.platform === 'crazygames' && this._sdk?.game?.gameplayStart) {
        this._sdk.game.gameplayStart();
      }
    } catch {}
  }

  gameplayStop() {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      if (this.platform === 'poki' && this._sdk?.gameplayStop) {
        this._sdk.gameplayStop();
      } else if (this.platform === 'crazygames' && this._sdk?.game?.gameplayStop) {
        this._sdk.game.gameplayStop();
      }
    } catch {}
  }

  happyTime(intensity = 0.7) {
    try {
      if (this.platform === 'crazygames' && this._sdk?.game?.happytime) {
        this._sdk.game.happytime();
      } else if (this.platform === 'poki' && typeof this._sdk?.happyTime === 'function') {
        this._sdk.happyTime(intensity);
      }
    } catch {}
  }

  // Optional non-blocking commercial break hook (safe no-op if unavailable)
  async requestCommercialBreak(onPause = null, onResume = null) {
    try {
      if (this.platform === 'poki' && typeof this._sdk?.commercialBreak === 'function') {
        this.gameplayStop();
        if (onPause) onPause();
        await this._sdk.commercialBreak();
        if (onResume) onResume();
        this.gameplayStart();
        return true;
      }
    } catch {
      if (onResume) onResume();
    }
    return false;
  }

  // Optional rewarded ad hook (resolves false if platform doesn't serve a reward)
  async requestRewardedBreak(onPause = null, onResume = null) {
    try {
      if (this.platform === 'poki' && typeof this._sdk?.rewardedBreak === 'function') {
        this.gameplayStop();
        if (onPause) onPause();
        const rewarded = await this._sdk.rewardedBreak();
        if (onResume) onResume();
        this.gameplayStart();
        return Boolean(rewarded);
      }
    } catch {
      if (onResume) onResume();
    }
    return false;
  }
}

export const platformSDK = new PlatformSDK();
