import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// The sky, drawn in a shader (nothing to download): a clear late-morning
// blue with thin clouds, a hazy tree line at the horizon and, below it, the
// lawn fading into haze, so the edge of the modeled ground disappears.

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww; // at the far plane, whatever the camera position
}`

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSun;
uniform float uGround;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 zenith = vec3(0.10, 0.27, 0.62);
  vec3 horizon = vec3(0.62, 0.76, 0.92);
  vec3 col = mix(horizon, zenith, pow(up, 0.55));
  float s = max(dot(d, uSun), 0.0);
  col += vec3(1.0, 0.82, 0.58) * (0.22 * pow(s, 8.0) + 0.5 * pow(s, 90.0));
  // clouds on a flat layer, thinning toward the horizon
  if (d.y > 0.015) {
    vec2 q = d.xz / (d.y + 0.12) * 1.15;
    float c = fbm(q + vec2(3.2, 1.7));
    float body = smoothstep(0.50, 0.78, c);
    float lit = fbm(q + uSun.xz * 0.16 + vec2(3.2, 1.7));
    vec3 cloud = mix(vec3(1.05, 1.04, 1.02), vec3(0.62, 0.68, 0.78), clamp((lit - 0.35) * 1.5, 0.0, 1.0));
    col = mix(col, cloud, body * 0.85 * smoothstep(0.015, 0.16, d.y));
  }
  // distant tree line
  float az = atan(d.x, d.z);
  float ridge = 0.022 + 0.030 * fbm(vec2(az * 9.0, 2.0)) + 0.012 * noise(vec2(az * 60.0, 7.0));
  vec3 trees = mix(vec3(0.24, 0.31, 0.22), vec3(0.34, 0.28, 0.17), smoothstep(0.45, 0.7, noise(vec2(az * 22.0, 3.0))));
  trees = mix(trees, horizon, 0.42);
  col = mix(col, trees, smoothstep(ridge + 0.004, ridge - 0.004, d.y));
  // below the horizon: lawn into haze
  // (a flat plain far below, so the noise recedes like land does)
  vec2 land = d.xz / max(-d.y, 0.02);
  float l1 = fbm(land * 1.3 + 4.0), l2 = fbm(land * 6.0);
  vec3 ground = mix(vec3(0.062, 0.100, 0.026), vec3(0.120, 0.150, 0.050), l1) * (0.72 + 0.5 * l2);
  ground = mix(ground, mix(vec3(0.29, 0.31, 0.24), horizon, 0.42), smoothstep(-0.55, -0.015, d.y));
  col = mix(col, ground, smoothstep(0.0, -0.012, d.y) * uGround);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function createSky(sunDir) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uSun: { value: sunDir.clone().normalize() }, uGround: { value: 1 } },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
    }),
  )
  mesh.name = 'sky'
  mesh.frustumCulled = false
  mesh.renderOrder = -1000
  mesh.raycast = () => {}
  return mesh
}

// Reflections of that sky, for glossy surfaces
export function roomEnvironment(renderer) {
  // Indoors: neutral walls and soft lamps, so floors, counters and leather
  // do not mirror the blue sky
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(new RoomEnvironment(), 0.04)
  pmrem.dispose()
  return target
}

export function skyEnvironment(renderer, sunDir) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const scene = new THREE.Scene()
  const sky = createSky(sunDir)
  // seen from the generator's own cube cameras at the origin
  scene.add(sky)
  const target = pmrem.fromScene(scene, 0.01, 0.1, 10)
  sky.geometry.dispose()
  sky.material.dispose()
  pmrem.dispose()
  return target
}
