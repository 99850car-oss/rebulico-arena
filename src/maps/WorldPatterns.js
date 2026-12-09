// Maps/WorldPatterns — procedural surface detail for scenery (walls, crates, border), drawn by the toon
// shader in world space so instanced blocks line up into continuous masonry. No textures to download.
//   kinds: 'blocks' (sandstone / stone masonry), 'mossy' (stone with moss on top), 'panels' (metal
//   panels with bolts and a glowing seam), 'ice' (cracked translucent ice), 'wood' (planks with grain)
import * as THREE from 'three';

const KIND = { blocks: 1, mossy: 2, panels: 3, ice: 4, wood: 5 };

const GLSL = /* glsl */`
float wpHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wpNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wpHash(i), wpHash(i + vec2(1, 0)), f.x), mix(wpHash(i + vec2(0, 1)), wpHash(i + vec2(1, 1)), f.x), f.y);
}
// returns: x = brightness multiplier, y = mix to accent colour, z = glow
vec3 wpSurface(float kind, vec3 w, vec3 n) {
  vec3 an = abs(n);
  // pick the plane the face lies in: top faces use xz, side faces use (x or z, y)
  vec2 uv = an.y > 0.6 ? w.xz : (an.x > an.z ? w.zy : w.xy);
  bool top = an.y > 0.6;
  if (kind < 1.5) {                                         // sandstone blocks
    vec2 b = uv * vec2(2.0, 3.0); b.x += step(1.0, mod(floor(b.y), 2.0)) * 0.5;
    vec2 f = fract(b); float edge = min(min(f.x, 1.0 - f.x) * 1.6, min(f.y, 1.0 - f.y));
    float mortar = 1.0 - smoothstep(0.03, 0.08, edge);
    float v = 0.92 + 0.16 * wpHash(floor(b)) + 0.08 * wpNoise(uv * 9.0);
    return vec3(v * (1.0 - mortar * 0.32), 0.0, 0.0);
  }
  if (kind < 2.5) {                                         // stone with moss
    vec2 b = uv * vec2(1.6, 2.4); b.x += step(1.0, mod(floor(b.y), 2.0)) * 0.5;
    vec2 f = fract(b); float edge = min(min(f.x, 1.0 - f.x) * 1.5, min(f.y, 1.0 - f.y));
    float mortar = 1.0 - smoothstep(0.03, 0.09, edge);
    float moss = top ? 1.0 : smoothstep(0.55, 0.75, wpNoise(uv * 3.0) + (w.y - 0.9) * 0.9);
    float v = 0.9 + 0.18 * wpHash(floor(b)) + 0.1 * wpNoise(uv * 8.0);
    return vec3(v * (1.0 - mortar * 0.35), moss * 0.85, 0.0);
  }
  if (kind < 3.5) {                                         // metal panels
    vec2 f = fract(uv * vec2(1.0, 2.0)); float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float seam = 1.0 - smoothstep(0.02, 0.05, edge);
    vec2 bc = abs(f - 0.5) - 0.4; float bolt = 1.0 - smoothstep(0.02, 0.045, length(max(bc, 0.0)) + 0.0);
    bolt *= step(0.0, bc.x) * step(0.0, bc.y);
    float glowLine = (1.0 - smoothstep(0.0, 0.03, abs(fract(w.y * 1.0 + 0.5) - 0.5))) * step(0.6, an.x + an.z);
    return vec3(0.95 + 0.1 * wpNoise(uv * 14.0) - seam * 0.35 + bolt * 0.35, 0.0, glowLine);
  }
  if (kind < 4.5) {                                         // cracked ice
    float n1 = wpNoise(uv * 3.0), n2 = wpNoise(uv * 7.0 + 3.1);
    float crack = 1.0 - smoothstep(0.015, 0.05, abs(n1 - 0.5) * (0.6 + n2));
    float frost = smoothstep(0.4, 1.0, wpNoise(uv * 5.0));
    return vec3(1.0 + frost * 0.08 - crack * 0.22, crack * 0.6, 0.0);
  }
  // wooden planks
  vec2 p = uv * vec2(1.0, 4.0);
  float plank = floor(p.y); vec2 f = fract(p);
  float gap = 1.0 - smoothstep(0.04, 0.1, min(f.y, 1.0 - f.y));
  float grain = sin((uv.x + wpHash(vec2(plank, 3.0)) * 4.0) * 26.0 + wpNoise(uv * vec2(3.0, 30.0)) * 4.0) * 0.5 + 0.5;
  return vec3((0.9 + 0.12 * wpHash(vec2(plank, 1.0))) * (1.0 - gap * 0.4) * (0.94 + grain * 0.08), 0.0, 0.0);
}
`;

/**
 * Adds a world-space surface pattern to a MeshToonMaterial (works with InstancedMesh).
 * @param {THREE.MeshToonMaterial} material
 * @param {'blocks'|'mossy'|'panels'|'ice'|'wood'} kind
 * @param {{accent?: number, glow?: number}} [o] accent: moss/crack colour; glow: seam glow colour
 */
export function applyWorldPattern(material, kind, { accent = 0x4f8a2a, glow = 0x52f3ff } = {}) {
  const id = KIND[kind];
  if (!id) throw new Error(`Unknown world pattern ${kind}`);
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uWpAccent = { value: new THREE.Color(accent) };
    sh.uniforms.uWpGlow = { value: new THREE.Color(glow) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWpPos; varying vec3 vWpNrm;')
      .replace('#include <project_vertex>', `#include <project_vertex>
#ifdef USE_INSTANCING
  vWpPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  vWpNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
  vWpPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vWpNrm = normalize(mat3(modelMatrix) * objectNormal);
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWpPos; varying vec3 vWpNrm; uniform vec3 uWpAccent; uniform vec3 uWpGlow;
${GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 wpS = wpSurface(${id.toFixed(1)}, vWpPos, normalize(vWpNrm));
diffuseColor.rgb = mix(diffuseColor.rgb * wpS.x, uWpAccent, clamp(wpS.y, 0.0, 1.0));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += uWpGlow * wpS.z * 0.9;`);
  };
  material.customProgramCacheKey = () => `world-pattern-${kind}`;
  return material;
}
