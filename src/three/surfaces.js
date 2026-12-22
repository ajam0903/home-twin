import * as THREE from 'three'
import { SHADOW_NUDGE } from './leaves.js'

// Real-looking surfaces on desktop: grain, granules, weave, blades and stains
// computed in the shader from the position in space, so there is nothing to
// download and nothing tiles. Phones keep the plain materials (their graphics
// chips have crashed on less, see bakeBump.js).

const NOISE = /* glsl */ `
varying vec3 vDetP;
varying vec3 vDetN;
varying float vDetH;
float dHeight; float dRough; float dFade;
float dh3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float dn3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(dh3(i), dh3(i + vec3(1,0,0)), f.x), mix(dh3(i + vec3(0,1,0)), dh3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(dh3(i + vec3(0,0,1)), dh3(i + vec3(1,0,1)), f.x), mix(dh3(i + vec3(0,1,1)), dh3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float dfbm(vec3 p) { return 0.5333 * dn3(p) + 0.2667 * dn3(p * 2.03 + 11.3) + 0.1333 * dn3(p * 4.1 + 5.7) + 0.0667 * dn3(p * 8.3 + 2.1); }
// 1 while a pattern of this size (in feet) is larger than a pixel, 0 once it is not
float dSee(float size) { return 1.0 - smoothstep(0.35, 1.1, dFade / size); }
`

// Each: changes diffuseColor.rgb, dHeight (feet) and dRough
const KINDS = {
  grass: `
    vec3 q = vec3(vDetP.x, 0.0, vDetP.z);
    float big = dfbm(q * 0.055), mid = dfbm(q * 0.6 + 7.0);
    float tuft = dn3(q * 7.0), blade = dn3(vec3(q.x * 46.0, 0.0, q.z * 30.0));
    float s1 = dSee(0.14), s2 = dSee(0.03);
    vec3 g = mix(vec3(0.050, 0.092, 0.018), vec3(0.120, 0.165, 0.040), smoothstep(0.25, 0.75, big * 0.55 + mid * 0.45));
    g = mix(g, vec3(0.185, 0.170, 0.062), 0.55 * smoothstep(0.56, 0.80, mid) * smoothstep(0.35, 0.7, big));
    g *= mix(1.0, 0.55 + 0.9 * tuft, s1 * 0.75) * mix(1.0, 0.45 + 1.1 * blade, s2 * 0.8);
    diffuseColor.rgb = g;
    dHeight = 0.05 * tuft * s1 + 0.018 * blade * s2;`,
  // the land beyond the modeled lawn
  meadow: `
    vec3 q = vec3(vDetP.x, 0.0, vDetP.z);
    float big = dfbm(q * 0.055), mid = dfbm(q * 0.6 + 7.0);
    float tuft = dn3(q * 7.0), blade = dn3(vec3(q.x * 46.0, 0.0, q.z * 30.0));
    float s1 = dSee(0.14), s2 = dSee(0.03);
    vec3 g = mix(vec3(0.050, 0.092, 0.018), vec3(0.120, 0.165, 0.040), smoothstep(0.25, 0.75, big * 0.55 + mid * 0.45));
    g = mix(g, vec3(0.185, 0.170, 0.062), 0.55 * smoothstep(0.56, 0.80, mid) * smoothstep(0.35, 0.7, big));
    g *= mix(1.0, 0.55 + 0.9 * tuft, s1 * 0.75) * mix(1.0, 0.45 + 1.1 * blade, s2 * 0.8);
    diffuseColor.rgb = g;
    dHeight = 0.05 * tuft * s1 + 0.018 * blade * s2;`,
  // the blades of grass (grass.js): the lawn's color where they stand
  blades: `
    vec3 q = vec3(vDetP.x, 0.0, vDetP.z);
    float big = dfbm(q * 0.055), mid = dfbm(q * 0.6 + 7.0), one = dn3(q * 23.0);
    vec3 g = mix(vec3(0.085, 0.150, 0.028), vec3(0.200, 0.265, 0.062), smoothstep(0.25, 0.75, big * 0.55 + mid * 0.45));
    g = mix(g, vec3(0.260, 0.235, 0.090), 0.55 * smoothstep(0.56, 0.80, mid) * smoothstep(0.35, 0.7, big));
    diffuseColor.rgb = g * (0.55 + 0.9 * one) * mix(0.35, 1.35, clamp(vDetH / 0.16, 0.0, 1.0));`,
  asphalt: `
    float big = dfbm(vDetP * 0.12), mid = dfbm(vDetP * 1.3);
    float grit = dn3(vDetP * 52.0), fine = dn3(vDetP * 120.0);
    diffuseColor.rgb = mix(vec3(0.052, 0.053, 0.056), vec3(0.098, 0.096, 0.093), big * 0.6 + mid * 0.4);
    diffuseColor.rgb *= mix(1.0, 0.55 + 0.9 * grit, dSee(0.02)) * (1.0 + 0.9 * smoothstep(0.78, 0.95, fine) * dSee(0.01));
    dHeight = 0.006 * grit * dSee(0.02);
    dRough = -0.12 * smoothstep(0.55, 0.75, big);`,
  concrete: `
    float big = dfbm(vDetP * 0.35), mid = dfbm(vDetP * 2.4), pit = dn3(vDetP * 40.0);
    diffuseColor.rgb *= 0.74 + 0.38 * big + 0.12 * mid;
    diffuseColor.rgb *= mix(1.0, 0.86 + 0.24 * pit, dSee(0.03));
    dHeight = 0.004 * pit * dSee(0.03) + 0.006 * mid * dSee(0.3);`,
  wood: `
    vec3 an = abs(vDetN);
    vec2 q = an.y > 0.7 ? vec2(vDetP.z, vDetP.x) : vec2(an.x > an.z ? vDetP.z : vDetP.x, vDetP.y);
    float warp = dfbm(vec3(q.x * 1.6, q.y * 0.28, 3.0));
    float ring = 0.5 + 0.5 * sin((q.x * 13.0 + warp * 9.0) * 2.4);
    float fig = dfbm(vec3(q.x * 9.0, q.y * 0.55, 1.0));
    float pore = dn3(vec3(q.x * 150.0, q.y * 5.0, 2.0));
    float k = 0.80 + 0.26 * fig + 0.12 * (ring - 0.5) * dSee(0.12);
    k *= mix(1.0, 0.82 + 0.26 * smoothstep(0.12, 0.6, pore), dSee(0.012));
    diffuseColor.rgb *= pow(vec3(k), vec3(0.85, 1.1, 1.45));
    dHeight = 0.0011 * pore * dSee(0.012);
    dRough = 0.14 * (fig - 0.5);`,
  hardwood: `
    float fig = dfbm(vec3(vDetP.z * 11.0, vDetP.x * 0.6, 1.0));
    float pore = dn3(vec3(vDetP.z * 130.0, vDetP.x * 4.0, 2.0));
    float k = 0.80 + 0.30 * fig;
    k *= mix(1.0, 0.86 + 0.2 * smoothstep(0.1, 0.6, pore), dSee(0.015));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.39, 0.225, 0.100), 0.45) * 0.82 * pow(vec3(k), vec3(0.9, 1.1, 1.4));
    dHeight = 0.0008 * pore * dSee(0.015);
    dRough = 0.22 * (dfbm(vDetP * 1.7) - 0.45);`,
  leather: `
    float big = dfbm(vDetP * 2.6), crease = dfbm(vDetP * vec3(9.0, 5.0, 9.0)), peb = dn3(vDetP * 95.0);
    diffuseColor.rgb *= 0.78 + 0.46 * big;
    diffuseColor.rgb *= mix(1.0, 0.86 + 0.24 * peb, dSee(0.014));
    dHeight = 0.0016 * peb * dSee(0.014) + 0.016 * crease;
    dRough = 0.22 * (big - 0.5);`,
  fabric: `
    vec3 w = vDetP * 260.0;
    float weave = (0.5 + 0.5 * sin(w.x + sin(w.y) * 0.5)) * (0.5 + 0.5 * sin(w.z + w.y));
    float slub = dn3(vDetP * vec3(60.0, 60.0, 14.0)), big = dfbm(vDetP * 2.0);
    diffuseColor.rgb *= 0.86 + 0.24 * big;
    diffuseColor.rgb *= mix(1.0, 0.78 + 0.34 * weave + 0.14 * slub, dSee(0.022));
    dHeight = 0.0018 * weave * dSee(0.022) + 0.010 * dfbm(vDetP * 5.0);`,
  carpet: `
    float big = dfbm(vDetP * 0.5), brush = dfbm(vDetP * vec3(2.6, 1.0, 1.4)), pile = dn3(vDetP * 62.0), pile2 = dn3(vDetP * 23.0);
    diffuseColor.rgb *= 0.86 + 0.14 * big + 0.16 * brush;
    diffuseColor.rgb *= mix(1.0, 0.70 + 0.5 * pile, dSee(0.018)) * mix(1.0, 0.86 + 0.26 * pile2, dSee(0.05));
    dHeight = 0.010 * pile * dSee(0.018) + 0.012 * pile2 * dSee(0.05);`,
  paint: `
    diffuseColor.rgb *= 0.975 + 0.05 * dfbm(vDetP * 0.7);
    dHeight = 0.0009 * dn3(vDetP * 46.0) * dSee(0.022);`,
  granite: `
    float a = dn3(vDetP * 70.0), b = dn3(vDetP * 130.0 + 9.0), c = dfbm(vDetP * 6.0);
    diffuseColor.rgb *= 0.7 + 0.8 * c;
    diffuseColor.rgb += dSee(0.012) * (vec3(0.16, 0.15, 0.14) * smoothstep(0.80, 0.93, a) + vec3(0.09, 0.10, 0.12) * smoothstep(0.84, 0.95, b));`,
  steel: `
    vec3 an = abs(vDetN);
    float br = dn3(vec3(vDetP.x * 3.0, vDetP.y * 240.0, vDetP.z * 3.0));
    diffuseColor.rgb *= 0.93 + 0.12 * br * dSee(0.008);
    dRough = 0.10 * (dfbm(vDetP * 2.0) - 0.5);`,
  shingle: `
    float big = dfbm(vDetP * 0.22), mid = dfbm(vDetP * 1.7), gran = dn3(vDetP * 58.0), gran2 = dn3(vDetP * 110.0);
    diffuseColor.rgb *= 0.70 + 0.42 * big + 0.24 * mid;
    diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * gran, dSee(0.018)) * mix(1.0, 0.75 + 0.5 * gran2, dSee(0.009));
    dHeight = 0.006 * gran * dSee(0.018);`,
  siding: `
    float streak = dfbm(vec3(vDetP.x * 2.2, vDetP.y * 0.16, vDetP.z * 2.2)), big = dfbm(vDetP * 0.3);
    diffuseColor.rgb *= 0.90 + 0.09 * streak + 0.06 * big;
    diffuseColor.rgb *= mix(vec3(0.86, 0.83, 0.77), vec3(1.0), smoothstep(-1.5, 2.8, vDetP.y + streak));
    dHeight = 0.0012 * dn3(vec3(vDetP.x * 6.0, vDetP.y * 60.0, vDetP.z * 6.0)) * dSee(0.018);`,
  tile: `
    diffuseColor.rgb *= 0.95 + 0.09 * dfbm(vDetP * 1.8);
    dRough = 0.16 * (dfbm(vDetP * 3.0) - 0.5);`,
  mulch: `
    float a = dn3(vDetP * vec3(13.0, 20.0, 34.0)), b = dn3(vDetP * vec3(38.0, 20.0, 12.0) + 4.0);
    float m = max(a, b);
    diffuseColor.rgb *= 0.35 + 1.25 * m * m;
    dHeight = 0.07 * m * dSee(0.05);`,
  // composite deck boards: the board texture, weathered
  decking: `
    float fig = dfbm(vec3(vDetP.x * 0.7, vDetP.y, vDetP.z * 14.0)), big = dfbm(vDetP * 0.8);
    diffuseColor.rgb *= 0.72 + 0.36 * fig + 0.22 * big;`,
  bark: `
    float r = dfbm(vec3(vDetP.x * 9.0, vDetP.y * 1.6, vDetP.z * 9.0)), f = dn3(vec3(vDetP.x * 42.0, vDetP.y * 9.0, vDetP.z * 42.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.115, 0.10), 0.45) * (0.45 + 1.0 * r) * mix(1.0, 0.75 + 0.5 * f, dSee(0.03));
    dHeight = 0.05 * r * dSee(0.12) + 0.008 * f * dSee(0.03);`,
  // the dense inside of a tree or shrub, behind its leaf cards (leaves.js)
  foliage: `
    float a = dfbm(vDetP * 3.2), b = dn3(vDetP * 15.0);
    diffuseColor.rgb *= (0.35 + 0.75 * a) * (0.5 + 0.7 * b);`,
  glass: ``,
}

// Glass [opacity, reflection]: from outside it mirrors the sky, from inside
// it is clear
export const GLASS = { outside: [0.55, 1.1], inside: [0.22, 0.2] }

// Finish per kind: [roughness, env reflection strength]; null keeps the
// material's own roughness, no strength means no reflections
const FINISH = {
  wood: [0.5, 0.3], hardwood: [0.36, 0.45], leather: [0.48, 0.4], granite: [0.12, 0.8], steel: [0.34, 1],
  tile: [0.2, 0.5], glass: [0.03, 1.1], decking: [0.85], paint: [0.72], siding: [0.55], fabric: [0.95], gloss: [0.12, 0.8],
}

const BY_NAME = [
  [/^mat_grass/, 'grass'], [/^mat_asphalt/, 'asphalt'], [/^mat_concrete/, 'concrete'],
  [/_glass/, 'glass'], [/^mat_shingles/, 'shingle'], [/^mat_siding/, 'siding'], [/^mat_vinyl/, 'siding'],
  [/^mat_floor_hardwood/, 'hardwood'], [/^mat_floor_carpet/, 'carpet'], [/^mat_floor_tile/, 'tile'],
  [/^mat_decking/, 'decking'], [/^mat_foliage/, 'foliage'],
  [/color_(5b4636|4f4238|4b3d33|6b5641)/, 'bark'], [/color_(4a3426|3a332c|7a6a58)/, 'mulch'],
  [/color_(a8a49c|b0aca4|aeaaa2|bdbab3|cbc8c1|b9b2a6|a39e94|cfccc4|d9d4ca)/, 'concrete'],
  [/color_1c1d1f$/, 'granite'], [/color_2e3a40/, 'gloss'], [/color_(b9bcc0|b8bcc0|a9aeb3|c9ced4)/, 'steel'],
  [/color_4d4744/, 'shingle'],
]

// Brown reads as wood; anything else as a painted face
function woodOrPaint(color) {
  const hsl = color.getHSL({}, THREE.SRGBColorSpace)
  return hsl.h > 0.02 && hsl.h < 0.13 && hsl.s > 0.18 && hsl.l > 0.12 && hsl.l < 0.72 ? 'wood' : 'paint'
}

export function surfaceOf(material) {
  for (const [re, kind] of BY_NAME) if (re.test(material.name)) return kind
  if (material.map || material.alphaTest) return null
  return woodOrPaint(material.color)
}

// The surface of one part of a piece of furniture
export function furnitureSurface(piece, color, opts) {
  if (opts?.transparent) return 'glass'
  if (opts) return null // a screen or another part with its own finish
  const c = new THREE.Color(color)
  const wood = woodOrPaint(c)
  if (piece.kind === 'sofa') {
    // deep browns and blacks read as leather, the rest as cloth
    const hsl = c.getHSL({}, THREE.SRGBColorSpace)
    return hsl.l < 0.3 ? 'leather' : 'fabric'
  }
  if (piece.kind === 'bed' || piece.look?.form === 'rug') return wood === 'wood' && piece.kind === 'bed' ? 'wood' : 'fabric'
  if (piece.look?.form === 'plant') return null
  return wood
}

// Turn a MeshStandardMaterial into one of the kinds above. `local`: the
// pattern sticks to the object (furniture), otherwise to the place.
export function applySurface(mat, kind, env, { local = false } = {}) {
  if (!kind || mat.userData.surface) return mat
  mat.userData.surface = kind
  const [rough, reflect] = FINISH[kind] ?? []
  if (rough != null) mat.roughness = rough
  if (kind === 'steel') mat.metalness = 0.85
  if (reflect && env) {
    mat.envMap = env
    mat.envMapIntensity = reflect
  }
  if (kind === 'glass') {
    mat.color.set('#87949a')
    mat.metalness = 0.65 // two panes reflect more than the 4% of plain glass
    mat.depthWrite = false
    mat.opacity = Math.min(mat.opacity, GLASS.outside[0])
  }
  const code = KINDS[kind] ?? ''
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDetP;\nvarying vec3 vDetN;\nvarying float vDetH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDetH = position.y;
        #ifdef USE_INSTANCING
          vec4 dPos = instanceMatrix * vec4(position, 1.0);
        #else
          vec4 dPos = vec4(position, 1.0);
        #endif
        ${kind === 'blades' ? `{
          // blades shrink away with distance instead of ending at a line
          float far = distance(cameraPosition, (modelMatrix * dPos).xyz);
          transformed *= 1.0 - smoothstep(45.0, 82.0, far);
        }` : ''}
        ${kind === 'foliage' ? 'transformed -= normal * 0.28 / length(modelMatrix[0].xyz); // behind the leaf cards' : ''}
        vDetP = ${local ? 'position' : '(modelMatrix * dPos).xyz'};
        vDetN = ${local ? 'normal' : 'normalize(mat3(modelMatrix) * normal)'};`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        dHeight = 0.0; dRough = 0.0;
        dFade = max(length(dFdx(vDetP)), length(dFdy(vDetP)));
        { ${code} }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + dRough, 0.03, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${code.includes('dHeight') ? `{
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(dHeight) * r1 + dFdy(dHeight) * r2);
          normal = normalize(abs(det) * normal - grad);
        }` : ''}
        ${kind === 'blades' ? 'normal = normalize(vNormal);' : ''}
        ${kind === 'glass' ? `{
          float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 4.0);
          diffuseColor.a = mix(diffuseColor.a, 0.97, fr);
        }` : ''}`)
    if (kind === 'foliage') shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', SHADOW_NUDGE)
    if (kind === 'meadow') {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        outgoingLight = mix(outgoingLight, vec3(0.43, 0.50, 0.53), smoothstep(90.0, 620.0, length(vDetP.xz - vec2(28.0, 14.0))));
        #include <opaque_fragment>`)
    }
  }
  mat.customProgramCacheKey = () => `surface-${kind}-${local}`
  mat.needsUpdate = true
  return mat
}
