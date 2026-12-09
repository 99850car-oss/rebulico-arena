// Core/Stage — WebGL renderer, scene, lighting and graphics quality presets.
import * as THREE from 'three';

export const QUALITY = {
  low: { dprCap: 1.25, shadowSize: 512, particles: 160 },
  medium: { dprCap: 1.5, shadowSize: 1024, particles: 320 },
  high: { dprCap: 2, shadowSize: 2048, particles: 520 },
};

export class Stage {
  constructor(canvas, { antialias = true } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x9fdcff);

    // Warm sun + cool sky fill: soft, friendly toy lighting.
    this.hemi = new THREE.HemisphereLight(0xdff3ff, 0x6a8f4a, 1.35);

    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
    this.sunOffset = new THREE.Vector3(-7, 16, 9);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 50;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;

    this.quality = 'medium';
    this.resolution = 1;
  }

  /** Lights are shared and moved into whichever scene is active (menu or match). */
  attachLights(scene) {
    scene.add(this.hemi, this.sun, this.sun.target);
    this.resetLights();
  }

  resetLights() {
    this.hemi.color.set(0xdff3ff); this.hemi.groundColor.set(0x6a8f4a); this.hemi.intensity = 1.35;
    this.sun.intensity = 2.1;
  }

  applyQuality(q, shadows, resolution, scene = null) {
    const preset = QUALITY[q];
    if (!preset) throw new Error(`Unknown quality "${q}"`);
    this.quality = q;
    this.resolution = resolution;
    const dpr = Math.min(window.devicePixelRatio || 1, preset.dprCap) * resolution;
    this.renderer.setPixelRatio(dpr);
    const shadowChanged = this.renderer.shadowMap.enabled !== shadows;
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    if (this.sun.shadow.mapSize.x !== preset.shadowSize) {
      this.sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (shadowChanged && scene) scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    this.resize();
    return preset;
  }

  followSun(target) {
    // Snap to shadow texels to avoid shimmering while the camera moves.
    const texel = 32 / this.sun.shadow.mapSize.x;
    const x = Math.round(target.x / texel) * texel, z = Math.round(target.z / texel) * texel;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + this.sunOffset.x, this.sunOffset.y, z + this.sunOffset.z);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    return { w, h };
  }
}
