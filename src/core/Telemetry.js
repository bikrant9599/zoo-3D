// Telemetry: Compact Playgama-compliant progression & performance_sample adapter.
// Follows Playgama game telemetry guide v1.2.0:
// - Stable snake_case event names, bounded dimensions, zero PII / URLs / stack traces.
// - Aggregates performance_sample locally over ~30s of active visible gameplay (never per-frame).
// - Routes through a single transport adapter (platformSDK.sendAnalytics -> bridge.analytics.send).

import { platformSDK, GAME_VERSION } from './PlatformSDK.js';

const SAMPLE_INTERVAL_MS = 30000;
const MAX_FRAME_SAMPLES = 4000;

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return Number(sorted[idx].toFixed(2));
}

export class Telemetry {
  constructor() {
    this.startedAtMs = 0;
    this.activeMs = 0;
    this.frameTimesMs = [];
    this.fpsSamples = [];
    this.framesOver50 = 0;
    this.framesOver100 = 0;
    this.framesOver250 = 0;
    this.framesOver500 = 0;
    this.framesOver1000 = 0;
    this.jsErrorCount = 0;
    this.unhandledRejectionCount = 0;
    this.webglContextLossCount = 0;
    this._sentFailedIds = new Set();
    this._sentCompletedIds = new Set();
    this._firstCollectionSent = false;
    this._errorListenersAttached = false;
    this.resetWindow();
    this._attachErrorCounters();
  }

  _attachErrorCounters() {
    if (this._errorListenersAttached || typeof window === 'undefined') return;
    this._errorListenersAttached = true;
    try {
      window.addEventListener('error', () => {
        this.jsErrorCount++;
      });
      window.addEventListener('unhandledrejection', () => {
        this.unhandledRejectionCount++;
      });
    } catch {}
  }

  recordWebGLContextLoss() {
    this.webglContextLossCount++;
  }

  resetWindow() {
    this.startedAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.activeMs = 0;
    this.frameTimesMs.length = 0;
    this.fpsSamples.length = 0;
    this.framesOver50 = 0;
    this.framesOver100 = 0;
    this.framesOver250 = 0;
    this.framesOver500 = 0;
    this.framesOver1000 = 0;
    this.jsErrorCount = 0;
    this.unhandledRejectionCount = 0;
    this.webglContextLossCount = 0;
  }

  // Call every active visible gameplay frame (NEVER while paused, hidden, loading, or ad open).
  recordFrame(dtSeconds) {
    if (!(dtSeconds > 0)) return;
    const ms = dtSeconds * 1000;
    this.activeMs += ms;
    if (this.frameTimesMs.length < MAX_FRAME_SAMPLES) {
      this.frameTimesMs.push(ms);
      this.fpsSamples.push(Math.min(120, 1000 / Math.max(1, ms)));
    }
    if (ms > 50) this.framesOver50++;
    if (ms > 100) this.framesOver100++;
    if (ms > 250) this.framesOver250++;
    if (ms > 500) this.framesOver500++;
    if (ms > 1000) this.framesOver1000++;

    if (this.activeMs >= SAMPLE_INTERVAL_MS) {
      this.flushPerformanceSample();
    }
  }

  flushPerformanceSample() {
    const count = this.frameTimesMs.length;
    if (count < 10 || this.activeMs < 5000) {
      this.resetWindow();
      return false;
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const windowMs = Math.max(Math.round(this.activeMs), Math.round(nowMs - this.startedAtMs));
    const sortedFt = [...this.frameTimesMs].sort((a, b) => a - b);
    const sortedFps = [...this.fpsSamples].sort((a, b) => a - b);
    const fpsAvg = Number(((count * 1000) / Math.max(1, this.activeMs)).toFixed(2));

    const payload = {
      target_fps: 60,
      window_ms: windowMs,
      active_ms: Math.round(this.activeMs),
      frame_count: count,
      fps_avg: fpsAvg,
      fps_p10: percentile(sortedFps, 0.1),
      frame_time_p50_ms: percentile(sortedFt, 0.5),
      frame_time_p95_ms: percentile(sortedFt, 0.95),
      frame_time_p99_ms: percentile(sortedFt, 0.99),
      frame_time_max_ms: Number(sortedFt[sortedFt.length - 1].toFixed(2)),
      frames_over_50ms: this.framesOver50,
      frames_over_100ms: this.framesOver100,
      frames_over_250ms: this.framesOver250,
      frames_over_500ms: this.framesOver500,
      frames_over_1000ms: this.framesOver1000,
      js_error_count: this.jsErrorCount,
      unhandled_rejection_count: this.unhandledRejectionCount,
      webgl_context_loss_count: this.webglContextLossCount,
      game_version: GAME_VERSION
    };

    try {
      const mem = typeof performance !== 'undefined' ? performance.memory : null;
      if (mem && typeof mem.usedJSHeapSize === 'number') {
        payload.memory_used_mb = Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(1));
        payload.memory_measurement_supported = true;
        payload.memory_measurement_type = 'js_heap';
      } else {
        payload.memory_measurement_supported = false;
      }
    } catch {
      payload.memory_measurement_supported = false;
    }

    this.resetWindow();
    return platformSDK.sendAnalytics('performance_sample', payload);
  }

  trackProgressionStarted(stepId, stepIndex = 0, category = 'zoo') {
    if (!stepId) return false;
    return platformSDK.sendAnalytics('progression_started', {
      step_id: String(stepId),
      step_index: Number(stepIndex) || 0,
      category: String(category)
    });
  }

  trackProgressionCompleted(stepId, stepIndex = 0, category = 'zoo', itemId = '') {
    if (!stepId) return false;
    const dedupKey = `${stepId}:${itemId}`;
    if (this._sentCompletedIds.has(dedupKey)) return false;
    this._sentCompletedIds.add(dedupKey);
    const data = {
      step_id: String(stepId),
      step_index: Number(stepIndex) || 0,
      category: String(category)
    };
    if (itemId) data.item_id = String(itemId);
    return platformSDK.sendAnalytics('progression_completed', data);
  }

  trackFirstCollection() {
    if (this._firstCollectionSent) return false;
    this._firstCollectionSent = true;
    return this.trackProgressionCompleted('first_collection', 1, 'economy');
  }

  trackProgressionFailed(stepId, stepIndex = 0, category = 'unlock', itemId = '') {
    if (!stepId) return false;
    const dedupKey = `${stepId}:${category}:${itemId}`;
    if (this._sentFailedIds.has(dedupKey)) return false;
    this._sentFailedIds.add(dedupKey);
    const data = {
      step_id: String(stepId),
      step_index: Number(stepIndex) || 0,
      category: String(category)
    };
    if (itemId) data.item_id = String(itemId);
    return platformSDK.sendAnalytics('progression_failed', data);
  }
}
