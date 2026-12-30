// PlatformSDK: Unified publishing adapter for Web, Playgama, Poki, CrazyGames, itch.io & GameMonetize.
// Build-time target is injected via Vite env var VITE_PLATFORM.
// Every call is fully guarded for sandboxed iframes, offline testing, and blocked SDK scripts.

import { SafeStorage } from './SafeStorage.js';

export const GAME_VERSION = '1.1.0';

const RAW_PLATFORM =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_PLATFORM) || 'web';

export const PLATFORM_ID = ['playgama', 'poki', 'crazygames', 'itch', 'gamemonetize'].includes(RAW_PLATFORM)
  ? RAW_PLATFORM
  : 'web';

export const IS_PORTAL_BUILD = PLATFORM_ID !== 'web';

const BANNER_COOLDOWN_MS = 120000;

export const BRIDGE_STORAGE_KEYS = [
  'wildhorizon_zoo_save_v1',
  'wildpark_tutorial_done_v1',
  'wildpark_graphics_quality_v1'
];

export class PlatformSDK {
  constructor() {
    this.platform = PLATFORM_ID;
    this.isPortal = IS_PORTAL_BUILD;
    this.initialized = false;
    this.gameplayActive = false;
    this.loadingFinished = false;
    this.mutedByPlatform = false;
    this.language = 'en';
    this.gmReady = false;
    this._sdk = null;
    this._bridge = null;
    this._lastBannerAt = 0;
    this._rewardPending = false;
    this._rewardHandledForCurrent = false;
    this._bridgeEventsBound = false;
    this._callbacks = {
      onPause: null,
      onResume: null,
      onAudioChange: null,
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
    if (this.platform === 'playgama') return 'Playgama';
    if (this.platform === 'poki') return 'Poki';
    if (this.platform === 'crazygames') return 'CrazyGames';
    if (this.platform === 'itch') return 'itch.io';
    if (this.platform === 'gamemonetize') return 'GameMonetize';
    return 'Web';
  }

  getLanguage() {
    return this.language || 'en';
  }

  getDeviceType() {
    try {
      if (this._bridge?.device?.type) {
        return this._bridge.device.type;
      }
    } catch {}
    return null;
  }

  isAudioEnabled() {
    try {
      if (this._bridge?.platform && typeof this._bridge.platform.isAudioEnabled === 'boolean') {
        return this._bridge.platform.isAudioEnabled;
      }
    } catch {}
    return true;
  }

  isExternalLinksAllowed() {
    if (this.platform === 'playgama') {
      try {
        return Boolean(this._bridge?.platform?.isExternalLinksAllowed);
      } catch {
        return false;
      }
    }
    return !this.isPortal;
  }

  isInIframe() {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  }

  isGameMonetizeConfigured() {
    if (this.platform === 'playgama') return false;
    if (typeof window === 'undefined') return false;
    const id = window.SDK_OPTIONS?.gameId;
    return typeof id === 'string' && id.trim().length > 0 && id !== 'your_game_id_here';
  }

  hasGameMonetizeSDK() {
    if (this.platform === 'playgama') return false;
    return typeof window !== 'undefined' && typeof window.sdk !== 'undefined' && window.sdk !== null;
  }

  handleGameMonetizeEvent(a) {
    if (this.platform === 'playgama') return;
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

  _bindBridgeEvents(bridge) {
    if (this._bridgeEventsBound || !bridge) return;
    this._bridgeEventsBound = true;
    try {
      const EV = bridge.EVENT_NAME || {};
      if (bridge.platform?.on) {
        if (EV.AUDIO_STATE_CHANGED) {
          bridge.platform.on(EV.AUDIO_STATE_CHANGED, (isEnabled) => {
            this.mutedByPlatform = !isEnabled;
            this._callbacks.onAudioChange?.(Boolean(isEnabled));
          });
        }
        if (EV.PAUSE_STATE_CHANGED) {
          bridge.platform.on(EV.PAUSE_STATE_CHANGED, (isPaused) => {
            if (isPaused) {
              this.gameplayStop();
              this._callbacks.onPause?.();
            } else {
              this._callbacks.onResume?.();
              this.gameplayStart();
            }
          });
        }
      }
      if (bridge.advertisement?.on && EV.REWARDED_STATE_CHANGED) {
        bridge.advertisement.on(EV.REWARDED_STATE_CHANGED, (state) => {
          if (state === 'rewarded') {
            this._dispatchRewardGrantedOnce();
          } else if (state === 'failed') {
            this._dispatchRewardSkippedOnce('no_ad');
          } else if (state === 'closed') {
            this._dispatchRewardSkippedOnce('skipped');
          }
        });
      }
    } catch {}
  }

  async init() {
    if (this.initialized) return this.platform;
    this.initialized = true;

    try {
      if (this.platform === 'playgama' && typeof window !== 'undefined' && window.bridge) {
        const bridge = window.bridge;
        this._bridge = bridge;
        // Set gameVersion BEFORE initialize() so Bridge v2.4.4+ attaches version to all error reports!
        try {
          bridge.gameVersion = GAME_VERSION;
        } catch {}
        await bridge.initialize();
        try {
          const lang = bridge.platform.language;
          this.language = typeof lang === 'string' && lang.trim() ? lang.trim().toLowerCase() : 'en';
        } catch {
          this.language = 'en';
        }
        this.mutedByPlatform = !this.isAudioEnabled();
        this._bindBridgeEvents(bridge);

        // If an interstitial is already open at startup, pause & mute immediately!
        if (bridge.advertisement?.interstitialState === 'opened') {
          this.mutedByPlatform = true;
          this._callbacks.onPause?.();
        }
        if (this.mutedByPlatform) {
          this._callbacks.onAudioChange?.(false);
        }

        // Preload ALL saved keys in ONE single Bridge Storage call before WorldState initializes
        if (bridge.storage) {
          await SafeStorage.preloadFromBridge(bridge, BRIDGE_STORAGE_KEYS);
        }
      } else if (this.platform === 'poki' && typeof window !== 'undefined' && window.PokiSDK) {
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
        const queued = window.__wpGMEvents.splice(0, window.__wpGMEvents.length);
        for (const ev of queued) this.handleGameMonetizeEvent(ev);
      }
    } catch {
      // Never block game launch if an adblocker or offline iframe prevents SDK init
      this._sdk = null;
    }

    try {
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('is-portal', this.isPortal);
        document.body.dataset.platform = this.platform;
      }
    } catch {}

    return this.platform;
  }

  setLoadingProgress(percent) {
    const p = Math.max(0, Math.min(100, Math.round(percent)));
    try {
      if (this._bridge && typeof this._bridge.setGameLoadingProgress === 'function') {
        this._bridge.setGameLoadingProgress(p);
      }
    } catch {}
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
      if (this._bridge?.platform?.sendMessage) {
        this._bridge.platform.sendMessage('game_ready');
      } else if (this.platform === 'poki' && this._sdk?.gameLoadingFinished) {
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
      if (this._bridge?.platform?.sendMessage) {
        this._bridge.platform.sendMessage('player_got_achievement');
      } else if (this.platform === 'crazygames' && this._sdk?.game?.happytime) {
        this._sdk.game.happytime();
      } else if (this.platform === 'poki' && typeof this._sdk?.happyTime === 'function') {
        this._sdk.happyTime(intensity);
      }
    } catch {}
  }

  sendAnalytics(eventName, data = undefined) {
    if (!eventName || typeof eventName !== 'string') return false;
    try {
      if (this._bridge?.analytics && typeof this._bridge.analytics.send === 'function') {
        if (data && typeof data === 'object') this._bridge.analytics.send(eventName, data);
        else this._bridge.analytics.send(eventName);
        return true;
      }
    } catch {}
    return false;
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
      if (this.platform === 'playgama') {
        return Boolean(this._bridge?.advertisement?.isRewardedSupported);
      }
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

  // Natural-pause interstitial ad: on Playgama, NO custom timer — Bridge manages frequency!
  async requestCommercialBreak(placement = undefined, onPause = null, onResume = null) {
    try {
      if (this.platform === 'playgama' && this._bridge?.advertisement) {
        if (!this._bridge.advertisement.isInterstitialSupported) return false;
        this._bridge.advertisement.showInterstitial(placement);
        return true;
      }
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
  async showRewarded(placement = 'bonus_cash') {
    if (this._rewardPending) return { rewarded: false, reason: 'busy' };
    if (this.platform === 'playgama' && this._bridge?.advertisement) {
      if (!this._bridge.advertisement.isRewardedSupported) {
        return { rewarded: false, reason: 'not_ready' };
      }
      this._rewardPending = true;
      this._rewardHandledForCurrent = false;
      try {
        this._bridge.advertisement.showRewarded(placement);
        return { rewarded: false, reason: 'pending_event' };
      } catch {
        this._dispatchRewardSkippedOnce('error');
        return { rewarded: false, reason: 'error' };
      }
    }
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
