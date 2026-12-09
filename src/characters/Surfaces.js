// Characters/Surfaces — procedural "textures" for the characters, drawn by the toon shader itself
// (no image files, no UVs needed). Every body vertex carries: pattern id, pattern scale, gloss,
// pattern strength and a second colour. Patterns are evaluated in bind-pose space so they stick
// to the body while it animates. Also adds a toon specular highlight, a rim light and soft
// ground contact shading.
import * as THREE from 'three';

export const PATTERN = { none: 0, stripes: 1, dots: 2, checker: 3, scales: 4, fabric: 5, stars: 6, panels: 7, lava: 8, frost: 9, blotch: 10, gradient: 11, strands: 12 };

// Look shared by every character: cloth has a weave, hair has strands, metal and armour shine.
const BASE = {
  top: { p: 'fabric', s: 34, k: 0.1 }, top2: { p: 'fabric', s: 34, k: 0.1 }, sleeve: { p: 'fabric', s: 34, k: 0.1 },
  bottom: { p: 'fabric', s: 30, k: 0.12 }, suit: { p: 'fabric', s: 34, k: 0.1 }, hood: { p: 'fabric', s: 30, k: 0.1 }, cape: { p: 'fabric', s: 30, k: 0.1 },
  belt: { gloss: 0.35 }, strap: { gloss: 0.3 },
  hair: { p: 'strands', s: 40, k: 0.16, gloss: 0.12 }, hair2: { p: 'strands', s: 40, k: 0.16, gloss: 0.12 },
  skin: { gloss: 0.12 }, cheek: {},
  armor: { gloss: 0.85 }, armorDark: { gloss: 0.7 }, metal: { gloss: 1 }, metalDark: { gloss: 0.9 }, gold: { gloss: 1 },
  glove: { gloss: 0.35 }, boots: { gloss: 0.45 }, sole: {}, shades: { gloss: 1 }, phones: { gloss: 0.8 },
  rock: { p: 'blotch', s: 6, k: 0.35, c2: 'darker' }, crystal: { gloss: 1 }, horn: { p: 'stripes', s: 18, k: 0.18, c2: 'darker' },
  mask: { gloss: 0.5 }, eyeWhite: { gloss: 0.6 }, teeth: { gloss: 0.4 }, bow: { gloss: 0.6 },
  leaf: { p: 'gradient', s: 1.2, k: 0.35, c2: 'darker' }, petal: { gloss: 0.2 }, petal2: { gloss: 0.2 },
  wing: { p: 'gradient', s: 1, k: 0.5, c2: 'lighter' }, straw: { p: 'fabric', s: 60, k: 0.2 },
  body: { gloss: 0.6 }, dark: { gloss: 0.4 }, accent: { gloss: 0.5 },
};

const _c = new THREE.Color();
function resolveColor(spec, base) {
  if (spec === 'darker') return _c.copy(base).multiplyScalar(0.62).clone();
  if (spec === 'lighter') return _c.copy(base).lerp(new THREE.Color(0xffffff), 0.45).clone();
  return new THREE.Color(spec ?? base);
}

/** Returns a lookup: material name + its base colour → surface parameters for the shader. */
export function surfaceLookup(skin = {}) {
  const over = skin.surface ?? {};
  return (name, baseColor) => {
    const s = { ...(BASE[name] ?? {}), ...(over[name] ?? {}) };
    return {
      pattern: PATTERN[s.p ?? 'none'] ?? 0,
      scale: s.s ?? 10,
      gloss: s.gloss ?? 0,
      strength: s.k ?? 0,
      glow: s.glow ? 1 : 0,
      color2: resolveColor(s.c2 ?? 'darker', baseColor),
    };
  };
}

const NOISE = /* glsl */`
float sfHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sfNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sfHash(i), sfHash(i + vec3(1,0,0)), f.x), mix(sfHash(i + vec3(0,1,0)), sfHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sfHash(i + vec3(0,0,1)), sfHash(i + vec3(1,0,1)), f.x), mix(sfHash(i + vec3(0,1,1)), sfHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// returns x: colour-2 mix amount, y: glow amount, z: brightness offset
vec3 sfPattern(float id, vec3 b, float sc) {
  vec3 p = b * sc;
  if (id < 0.5) return vec3(0.0);
  if (id < 1.5) return vec3(step(0.5, fract(p.y)), 0.0, 0.0);                                   // stripes
  if (id < 2.5) return vec3(1.0 - smoothstep(0.2, 0.26, length(fract(p) - 0.5)), 0.0, 0.0);    // dots
  if (id < 3.5) return vec3(mod(floor(p.x) + floor(p.y) + floor(p.z), 2.0), 0.0, 0.0);          // checker
  if (id < 4.5) { vec3 q = fract(vec3(p.x + 0.5 * floor(p.y), p.y, p.z + 0.5 * floor(p.y))) - 0.5;  // scales
    return vec3(smoothstep(0.32, 0.46, length(q.xz) + max(q.y, 0.0) * 0.6), 0.0, 0.0); }
  if (id < 5.5) { float w = sin(p.x * 3.1) * sin(p.y * 3.1) + sin(p.z * 3.1) * 0.5;            // fabric weave
    return vec3(0.0, 0.0, w * 0.5 - 0.15 * sfNoise(p * 0.3)); }
  if (id < 6.5) { float h = sfHash(floor(p)); float d = length(fract(p) - 0.5);               // stars
    float star = step(0.74, h) * (1.0 - smoothstep(0.08, 0.2, d));
    return vec3(0.25 * sfNoise(p * 0.25), star, 0.0); }
  if (id < 7.5) { vec3 f = abs(fract(p) - 0.5); float e = max(f.x, max(f.y, f.z));            // panel lines
    float line = smoothstep(0.44, 0.48, e); return vec3(line * 0.5, line, 0.0); }
  if (id < 8.5) { float n = sfNoise(p) * 0.65 + sfNoise(p * 2.3) * 0.35;                       // lava cracks
    float crack = 1.0 - smoothstep(0.03, 0.08, abs(n - 0.5)); return vec3(crack * 0.6, crack, 0.0); }
  if (id < 9.5) { float n = sfNoise(p * 1.7); float spark = step(0.93, sfHash(floor(p * 2.0)));   // frost
    return vec3(smoothstep(0.55, 0.85, n), spark * 0.8, 0.0); }
  if (id < 10.5) { float n = sfNoise(p) * 0.7 + sfNoise(p * 2.7) * 0.3;                         // blotches / camo
    return vec3(smoothstep(0.48, 0.56, n), 0.0, 0.0); }
  if (id < 11.5) return vec3(clamp((b.y - 0.9) * sc, 0.0, 1.0), 0.0, 0.0);                     // vertical gradient
  return vec3(0.0, 0.0, sin((b.x * 0.7 + b.z) * sc * 2.0 + sin(b.y * sc * 0.6) * 1.5) * 0.5);   // hair strands
}
`;

/** Patches a skinned MeshToonMaterial (vertex colours) to read the surface attributes. */
export function applySurfaceShader(material, { rim = 0xffffff, rimStrength = 0.35 } = {}) {
  material.userData.rimColor = { value: new THREE.Color(rim) };
  material.userData.rimStrength = { value: rimStrength };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = material.userData.rimColor;
    shader.uniforms.uRimStrength = material.userData.rimStrength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aSurf; attribute vec4 aSurf2;
varying vec4 vSurf; varying vec4 vSurf2; varying vec3 vBind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSurf = aSurf; vSurf2 = aSurf2; vBind = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vSurf; varying vec4 vSurf2; varying vec3 vBind;
uniform vec3 uRimColor; uniform float uRimStrength;
${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 sfP = sfPattern(vSurf.x, vBind, vSurf.y);
float sfK = vSurf.w;
diffuseColor.rgb = mix(diffuseColor.rgb, vSurf2.rgb, clamp(sfP.x * sfK, 0.0, 1.0));
diffuseColor.rgb *= 1.0 + sfP.z * sfK;
diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.0, 0.35, vBind.y));   // contact shade near the feet`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vSurf2.rgb * sfP.y * vSurf2.a * 1.4;`)
      .replace('#include <opaque_fragment>', `
{
  vec3 sfV = normalize(vViewPosition);
  float sfRim = pow(1.0 - clamp(dot(normal, sfV), 0.0, 1.0), 3.0);
  outgoingLight += uRimColor * smoothstep(0.45, 0.62, sfRim) * uRimStrength * (0.6 + 0.4 * diffuseColor.r);
  #if NUM_DIR_LIGHTS > 0
    vec3 sfH = normalize(directionalLights[0].direction + sfV);
    float sfSpec = smoothstep(0.955, 0.975, dot(normal, sfH)) * vSurf.z;
    outgoingLight += directionalLights[0].color * sfSpec * 0.32;
  #endif
}
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'toon-surface-v1';
  return material;
}
