// PlatformSDK: Thin unified publishing adapter for Web, Poki, CrazyGames, itch.io & GameMonetize.
// Build-time target is injected via Vite env var VITE_PLATFORM ('web' | 'poki' | 'crazygames' | 'itch' | 'gamemonetize').
// Every call is fully guarded for sandboxed iframes, offline testing, and blocked SDK scripts.

const RAW_PLATFORM =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_PLATFORM) || 'web';

export const PLATFORM_ID = ['poki', 'crazygames', 'itch', 'gamemonetize'].includes(RAW_PLATFORM)
  ? RAW_PLATFORM
  : 'web';

export const IS_PORTAL_BUILD = PLATFORM_ID !== 'web';

const BANNER_COOLDOWN_MS = 120000;

export class PlatformSDK {
  constructor() {
    this.platform = PLATFORM_ID;
    this.isPortal = IS_PORTAL_BUILD;
    this.initialized = false;
    this.gameplayActive = false;
    this.loadingFinished = false;
    this.mutedByPlatform = false;
    this.gmReady = false;
    this._sdk = null;
    this._lastBannerAt = 0;
    this._rewardPending = false;
    this._rewardHandledForCurrent = false;
    this._callbacks = {
      onPause: null,
      onResume: null,
      onReady: null,
      onRewardGranted: null,
      onRewardSkipped: null
    };

    if (typeof window !== 'undefined') {
      window.__wpGameMonetizeEvent = (ev) => this.handleGameMonetizeEvent(ev);
    }
  }

  setAdLifecycleCallbacks(cbs = {}) {
    this._callbacks = { ...this._callbacks, ...cbs };
  }

  getPlatformName() {
    if (this.platform === 'poki') return 'Poki';
    if (this.platform === 'crazygames') return 'CrazyGames';
    if (this.platform === 'itch') return 'itch.io';
    if (this.platform === 'gamemonetize') return 'GameMonetize';
    return 'Web';
  }

  isInIframe() {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  }

  isGameMonetizeConfigured() {
    if (typeof window === 'undefined') return false;
    const id = window.SDK_OPTIONS?.gameId;
    return typeof id === 'string' && id.trim().length > 0 && id !== 'your_game_id_here';
  }

  hasGameMonetizeSDK() {
    return typeof window !== 'undefined' && typeof window.sdk !== 'undefined' && window.sdk !== null;
  }

  handleGameMonetizeEvent(a) {
    const name = a?.name;
    if (!name) return;
    try {
      switch (name) {
        case 'SDK_READY':
          this.gmReady = true;
          this._callbacks.onReady?.();
          break;
        case 'SDK_GAME_PAUSE':
          this.mutedByPlatform = true;
          this.gameplayStop();
          this._callbacks.onPause?.();
          break;
        case 'SDK_GAME_START':
          this.mutedByPlatform = false;
          this._callbacks.onResume?.();
          this.gameplayStart();
          break;
        case 'SDK_REWARDED_GRANTED':
          this._dispatchRewardGrantedOnce();
          break;
        case 'SDK_REWARDED_SKIPPED':
          this._dispatchRewardSkippedOnce(a?.reason || 'skipped');
          break;
        default:
          break;
      }
    } catch {}
  }

  _dispatchRewardGrantedOnce() {
    if (this._rewardHandledForCurrent) return;
    this._rewardHandledForCurrent = true;
    this._rewardPending = false;
    this._callbacks.onRewardGranted?.();
  }

  _dispatchRewardSkippedOnce(reason = 'skipped') {
    if (this._rewardHandledForCurrent) return;
    this._rewardHandledForCurrent = true;
    this._rewardPending = false;
    this._callbacks.onRewardSkipped?.(reason);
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
      } else if (typeof window !== 'undefined' && Array.isArray(window.__wpGMEvents)) {
        // Replay any GameMonetize events queued before module initialization finished
        const queued = window.__wpGMEvents.splice(0, window.__wpGMEvents.length);
        for (const ev of queued) this.handleGameMonetizeEvent(ev);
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

  // GameMonetize interstitial / banner ad call (cooldown-gated and strictly guarded)
  showBanner({ ignoreCooldown = false } = {}) {
    if (!this.isGameMonetizeConfigured()) return false;
    if (!this.hasGameMonetizeSDK() || typeof window.sdk.showBanner !== 'function') return false;
    const now = Date.now();
    if (!ignoreCooldown && now - this._lastBannerAt < BANNER_COOLDOWN_MS) return false;
    this._lastBannerAt = now;
    try {
      window.sdk.showBanner();
      return true;
    } catch {
      return false;
    }
  }

  isRewardedReady() {
    try {
      if (
        this.isGameMonetizeConfigured() &&
        this.hasGameMonetizeSDK() &&
        typeof window.sdk.rewardedReady === 'function'
      ) {
        return Boolean(window.sdk.rewardedReady());
      }
    } catch {}
    return false;
  }

  // Optional non-blocking commercial break hook (Poki or GameMonetize; safe no-op otherwise)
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
      if (this.isGameMonetizeConfigured() && this.hasGameMonetizeSDK() && typeof window.sdk.showBanner === 'function') {
        return this.showBanner();
      }
    } catch {
      if (onResume) onResume();
    }
    return false;
  }

  // Must ONLY be called directly inside a player click / tap / key press handler!
  async showRewarded() {
    if (this._rewardPending) return { rewarded: false, reason: 'busy' };
    if (!this.isGameMonetizeConfigured()) return { rewarded: false, reason: 'not_ready' };
    if (!this.hasGameMonetizeSDK() || typeof window.sdk.showRewarded !== 'function') {
      return { rewarded: false, reason: 'not_ready' };
    }
    this._rewardPending = true;
    this._rewardHandledForCurrent = false;
    try {
      const result = await window.sdk.showRewarded();
      if (result && result.rewarded) {
        this._dispatchRewardGrantedOnce();
        return { rewarded: true, reason: result.reason || 'completed' };
      }
      const reason = result?.reason || 'skipped';
      this._dispatchRewardSkippedOnce(reason);
      return { rewarded: false, reason };
    } catch {
      this._dispatchRewardSkippedOnce('error');
      return { rewarded: false, reason: 'error' };
    }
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
      if (this.isRewardedReady()) {
        const res = await this.showRewarded();
        return Boolean(res.rewarded);
      }
    } catch {
      if (onResume) onResume();
    }
    return false;
  }
}

export const platformSDK = new PlatformSDK();
