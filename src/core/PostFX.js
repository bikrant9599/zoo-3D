// PostFX: Natural cinematic colour grading & showcase Depth of Field pipeline.
// Active on PC High preset; gracefully bypasses to direct renderer.render on Mobile/Low
// so gameplay stays ultra-smooth with zero battery waste.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uContrast: { value: 1.045 },
    uSaturation: { value: 1.08 },
    uWarmth: { value: 0.015 },
    uVignette: { value: 0.16 },
    uDofStrength: { value: 0.0 } // 0.0 sharp during gameplay; gently active on Title showcase orbit
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uWarmth;
    uniform float uVignette;
    uniform float uDofStrength;
    varying vec2 vUv;

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;

      // Subtle tilt-shift cinematic Depth of Field (only active on Title/showcase views!)
      if (uDofStrength > 0.01) {
        float distFromCenter = smoothstep(0.24, 0.56, abs(vUv.y - 0.52));
        float blurAmt = distFromCenter * uDofStrength;
        if (blurAmt > 0.005) {
          vec2 px = vec2(1.0) / max(uResolution, vec2(1.0));
          float r = blurAmt * 3.2;
          vec3 acc = col * 0.28;
          acc += texture2D(tDiffuse, vUv + vec2( r,  0.0) * px).rgb * 0.12;
          acc += texture2D(tDiffuse, vUv + vec2(-r,  0.0) * px).rgb * 0.12;
          acc += texture2D(tDiffuse, vUv + vec2( 0.0,  r) * px).rgb * 0.12;
          acc += texture2D(tDiffuse, vUv + vec2( 0.0, -r) * px).rgb * 0.12;
          acc += texture2D(tDiffuse, vUv + vec2( r,  r) * px * 0.7).rgb * 0.06;
          acc += texture2D(tDiffuse, vUv + vec2(-r,  r) * px * 0.7).rgb * 0.06;
          acc += texture2D(tDiffuse, vUv + vec2( r, -r) * px * 0.7).rgb * 0.06;
          acc += texture2D(tDiffuse, vUv + vec2(-r, -r) * px * 0.7).rgb * 0.06;
          col = acc;
        }
      }

      // Natural daytime colour grading in perceptual space (preserves lush greens & warm skin tones!)
      vec3 g = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
      g = (g - 0.5) * uContrast + 0.5;
      float luma = dot(g, vec3(0.2126, 0.7152, 0.0722));
      g = mix(vec3(luma), g, uSaturation);
      g.r += uWarmth * (0.35 + 0.65 * luma);
      g.b -= uWarmth * 0.4 * (0.35 + 0.65 * luma);

      // Ultra-subtle optical edge vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uVignette * 1.85;
      g *= clamp(vig, 0.86, 1.0);
      col = pow(max(g, vec3(0.0)), vec3(2.2));

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export class PostFXPipeline {
  constructor(renderer, scene, camera, enabled = true) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = Boolean(enabled);
    this.composer = null;
    this.gradePass = null;
    this._dofCurrent = 0.0;

    if (this.enabled) {
      this._initComposer();
    }
  }

  _initComposer() {
    try {
      const size = this.renderer.getSize(new THREE.Vector2());
      const w = Math.max(1, size.x || window.innerWidth);
      const h = Math.max(1, size.y || window.innerHeight);

      this.composer = new EffectComposer(this.renderer);
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.gradePass = new ShaderPass(CinematicGradeShader);
      this.gradePass.uniforms.uResolution.value.set(w, h);
      this.composer.addPass(this.gradePass);

      this.composer.addPass(new OutputPass());
    } catch {
      this.composer = null;
      this.gradePass = null;
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled && !this.composer) {
      this._initComposer();
    }
  }

  setSize(w, h, dpr = 1) {
    if (!this.composer) return;
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    if (this.gradePass) {
      this.gradePass.uniforms.uResolution.value.set(w * dpr, h * dpr);
    }
  }

  render(dt, isShowcase = false) {
    if (!this.enabled || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const targetDof = isShowcase ? 0.55 : 0.0;
    this._dofCurrent += (targetDof - this._dofCurrent) * Math.min(1, dt * 4.5);
    if (this.gradePass) {
      this.gradePass.uniforms.uDofStrength.value = this._dofCurrent;
    }
    this.composer.render();
  }
}
