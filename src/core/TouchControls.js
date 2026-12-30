// Lightweight Mobile & Touch Device Controls Helper
// Provides virtual bottom-left analog joystick, right-side zoom buttons,
// safe-area-aware landscape hint, and clean touch/desktop separation.

export function detectMobileProfile(bridgeDeviceType = null) {
  if (typeof window === 'undefined') {
    return { isTouch: false, isMobile: false, isTablet: false, isLowEnd: false };
  }
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const hasTouch = coarse || ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const ua = navigator.userAgent || '';
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const isAppleMobile = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && hasTouch);
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) <= 920;
  const maxSide = Math.max(window.innerWidth, window.innerHeight);

  let isTablet = false;
  let isMobile = false;
  let effectiveTouch = hasTouch;

  if (bridgeDeviceType === 'desktop' || bridgeDeviceType === 'tv') {
    isTablet = false;
    isMobile = false;
    effectiveTouch = false;
  } else if (bridgeDeviceType === 'tablet') {
    isTablet = true;
    isMobile = false;
    effectiveTouch = true;
  } else if (bridgeDeviceType === 'mobile') {
    isTablet = false;
    isMobile = true;
    effectiveTouch = true;
  } else {
    isTablet = hasTouch && (
      /iPad|Tablet/i.test(ua) ||
      (/Macintosh/i.test(ua) && hasTouch) ||
      (Math.min(window.innerWidth, window.innerHeight) >= 600 && maxSide >= 820 && maxSide <= 1380)
    );
    isMobile = (uaMobile && !isTablet) || (hasTouch && smallScreen && !isTablet);
  }

  // iOS Safari intentionally caps hardwareConcurrency & omits deviceMemory — never downgrade Apple Silicon phones/iPads!
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory;
  const isLowEnd = isMobile && !isAppleMobile && typeof mem === 'number' && mem <= 2 && cores <= 2;
  return { isTouch: effectiveTouch, isMobile, isTablet, isLowEnd, isAppleMobile };
}

export class TouchControls {
  constructor(player, cameraCtrl, audioSystem, bridgeDeviceType = null) {
    this.player = player;
    this.cameraCtrl = cameraCtrl;
    this.audio = audioSystem;
    this.profile = detectMobileProfile(bridgeDeviceType);

    this.root = document.getElementById('mobile-controls');
    this.joyZone = document.getElementById('joy-base');
    this.joyKnob = document.getElementById('joy-knob');
    this.zoomInBtn = document.getElementById('btn-zoom-in');
    this.zoomOutBtn = document.getElementById('btn-zoom-out');
    this.rotateHint = document.getElementById('rotate-hint');
    this.rotateDismissBtn = document.getElementById('btn-rotate-dismiss');

    this.joyPointerId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.joyMaxRadius = 42;
    this.rotateDismissed = false;

    this.syncVisibility();
    this.bindEvents();
  }

  syncVisibility() {
    const showTouch = this.profile.isTouch || window.matchMedia?.('(pointer: coarse)').matches;
    document.body.classList.toggle('is-touch', Boolean(showTouch));
    document.body.classList.toggle('is-mobile', Boolean(this.profile.isMobile));
    document.body.classList.toggle('is-tablet', Boolean(this.profile.isTablet));

    if (this.root) {
      this.root.classList.toggle('hidden', !showTouch);
    }
    this.syncRotateHint();
  }

  syncRotateHint() {
    if (!this.rotateHint) return;
    const isNarrowPortrait =
      this.profile.isMobile &&
      window.innerHeight > window.innerWidth &&
      window.innerWidth <= 560 &&
      !this.rotateDismissed;
    this.rotateHint.classList.toggle('hidden', !isNarrowPortrait);
  }

  bindEvents() {
    // 1. Virtual Bottom-Left Analog Joystick (isolated by pointerId so right thumb orbits camera simultaneously!)
    if (this.joyZone && this.joyKnob) {
      const updateStick = (clientX, clientY) => {
        const dx = clientX - this.joyCenter.x;
        const dy = clientY - this.joyCenter.y;
        const dist = Math.hypot(dx, dy);
        const maxR = this.joyMaxRadius;
        const clamped = Math.min(maxR, dist);
        const ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;

        this.joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
        // Screen +Y is down; map to manager forward = -dy / maxR, right = dx / maxR
        const nx = clamped > 3 ? kx / maxR : 0;
        const ny = clamped > 3 ? -ky / maxR : 0;
        this.player.setTouchMove(nx, ny);
      };

      const resetStick = () => {
        this.joyPointerId = null;
        this.joyZone.classList.remove('active');
        this.joyKnob.style.transform = 'translate(0px, 0px)';
        this.player.setTouchMove(0, 0);
      };

      this.joyZone.addEventListener('pointerdown', (e) => {
        if (this.joyPointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        this.audio?.resume();
        const rect = this.joyZone.getBoundingClientRect();
        this.joyCenter = {
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.5
        };
        this.joyMaxRadius = Math.max(28, rect.width * 0.36);
        this.joyPointerId = e.pointerId;
        this.joyZone.classList.add('active');
        try { this.joyZone.setPointerCapture(e.pointerId); } catch {}
        updateStick(e.clientX, e.clientY);
      });

      this.joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateStick(e.clientX, e.clientY);
      });

      const onEnd = (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.stopPropagation();
        resetStick();
      };
      this.joyZone.addEventListener('pointerup', onEnd);
      this.joyZone.addEventListener('pointercancel', onEnd);
      this.joyZone.addEventListener('lostpointercapture', () => {
        if (this.joyPointerId !== null) resetStick();
      });

      // Clear joystick safely if user switches apps or rotates screen mid-drag
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.joyPointerId !== null) resetStick();
      });
      window.addEventListener('blur', () => {
        if (this.joyPointerId !== null) resetStick();
      });
    }

    // 2. Touch-Friendly Zoom Buttons (+ / -)
    const stopProp = (e) => {
      e.stopPropagation();
      this.audio?.resume();
    };
    if (this.zoomInBtn) {
      this.zoomInBtn.addEventListener('pointerdown', stopProp);
      this.zoomInBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cameraCtrl.zoomBy(0.8);
      });
    }
    if (this.zoomOutBtn) {
      this.zoomOutBtn.addEventListener('pointerdown', stopProp);
      this.zoomOutBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cameraCtrl.zoomBy(1.25);
      });
    }

    // 3. Optional Dismissible Portrait Orientation Hint
    if (this.rotateDismissBtn) {
      this.rotateDismissBtn.addEventListener('click', () => {
        this.rotateDismissed = true;
        this.syncRotateHint();
      });
    }

    // Re-evaluate layout on resize / orientation change / first touch detection
    window.addEventListener('resize', () => this.syncVisibility());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.syncVisibility(), 180);
    });
    window.addEventListener('touchstart', () => {
      if (!this.profile.isTouch) {
        this.profile.isTouch = true;
        this.syncVisibility();
      }
    }, { passive: true, once: true });
  }
}
