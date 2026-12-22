import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Photo-like light once the camera rests. While the view moves, the normal
// live picture shows (sun, sky fill, ambient occlusion). When it stops, the
// scene is drawn again and again, each time with the sky light coming from
// another direction (with shadows), the sun moved within its disc and the
// camera shifted by a fraction of a pixel, and the average builds up over the
// live picture: soft sky light in the corners, under the eaves and furniture,
// shadows that soften with distance, clean edges. Desktop only.

const SAMPLES = 160
const FADE_FROM = 6 // samples before the average starts to show
const FADE_TO = 36

// low-discrepancy sequence, so few samples already cover the sky evenly
const R2 = (n) => [(0.5 + n * 0.7548776662466927) % 1, (0.5 + n * 0.5698402909980532) % 1]

export class Progressive {
  constructor(renderer, scene, camera, { composer, sun, hemi, fill, center }) {
    Object.assign(this, { renderer, scene, camera, composer, sun, hemi, fill, center })
    this.n = 0
    this.liveHemi = hemi.intensity
    this.stillHemi = 0.55
    this.liveFill = fill.intensity
    this.stillFill = 0.08
    this.skyPower = 1.2
    this.sunHome = sun.position.clone()
    this.max = SAMPLES
    sun.shadow.autoUpdate = false
    this.staleSun = true
    this.slow = 0

    // The sky light: one direction per sample, dark in the live picture (a
    // light that comes and goes would recompile every shader)
    const sky = new THREE.DirectionalLight('#e9f0ff', 0)
    sky.castShadow = true
    sky.shadow.mapSize.set(2048, 2048)
    const c = sky.shadow.camera
    c.left = c.bottom = -62
    c.right = c.top = 62
    c.near = 10
    c.far = 290
    sky.shadow.bias = -0.0005
    sky.shadow.normalBias = 0.05
    sky.shadow.autoUpdate = false
    sky.target.position.copy(center)
    sky.position.copy(center).add(new THREE.Vector3(0, 140, 0))
    scene.add(sky, sky.target)
    this.sky = sky

    const rt = (type) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: type === THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    this.frame = rt(THREE.HalfFloatType)
    this.sums = [rt(THREE.FloatType), rt(THREE.FloatType)]
    for (const t of this.sums) t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter

    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
    this.mixer = new FullScreenQuad(new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tSum; uniform sampler2D tFrame; uniform float uK;
        void main() { vec3 f = min(texture2D(tFrame, vUv).rgb, vec3(12.0)); gl_FragColor = vec4(mix(texture2D(tSum, vUv).rgb, f, uK), 1.0); }`,
      uniforms: { tSum: { value: null }, tFrame: { value: null }, uK: { value: 1 } },
      depthTest: false, depthWrite: false, toneMapped: false,
    }))
    // To the screen: tone curve, a touch of contrast and vignette, and a
    // little grain, which also hides banding in the sky
    this.final = new FullScreenQuad(new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tLive; uniform sampler2D tSum; uniform float uMix; uniform float uSeed;
        float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
        void main() {
          vec3 c = mix(texture2D(tLive, vUv).rgb, texture2D(tSum, vUv).rgb, uMix);
          vec2 q = vUv - 0.5;
          c *= 1.0 - 0.32 * dot(q, q);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          vec3 t = gl_FragColor.rgb;
          t = mix(vec3(dot(t, vec3(0.2126, 0.7152, 0.0722))), t, 1.07);
          t = mix(t, t * t * (3.0 - 2.0 * t), 0.28);
          gl_FragColor.rgb = clamp(t, 0.0, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (h(gl_FragCoord.xy) - 0.5) / 110.0;
        }`,
      uniforms: { tLive: { value: null }, tSum: { value: null }, uMix: { value: 0 }, uSeed: { value: 0 } },
      depthTest: false, depthWrite: false,
    }))
  }

  setSize(w, h) {
    this.frame.setSize(w, h)
    for (const t of this.sums) t.setSize(w, h)
    this.n = 0
  }

  get resting() {
    return this.n < this.max
  }

  // The moving picture; starts the average over
  // `moving`: only the camera changed, so the sun's shadows are kept
  live(moving = false) {
    this.sun.shadow.needsUpdate = !moving || this.staleSun
    this.staleSun = false
    this.composer.renderToScreen = false
    this.composer.render()
    this.n = 0
    this.last = 0
    this.show()
  }

  // One more sample. Returns false when the picture is finished.
  refine(now = performance.now()) {
    if (this.n >= this.max) return false
    // A slow graphics chip gets a shorter build-up
    if (this.last && this.n > 4) {
      const ms = now - this.last
      if (ms > 70) this.slow++
    }
    this.last = now
    // browsers also hold back pages in the background, so time a real one
    const check = this.slow > 8 ? performance.now() : 0
    const { renderer, scene, camera, sun, hemi, fill, sky, center } = this
    const n = this.n++
    const [u, v] = R2(n)
    const [ju, jv] = R2(n + 37)

    // sky direction, even over the half sphere (just above the horizon at least)
    const y = 0.04 + 0.96 * u
    const r = Math.sqrt(1 - y * y)
    const a = v * Math.PI * 2
    sky.position.set(center.x + r * Math.cos(a) * 140, center.y + y * 140, center.z + r * Math.sin(a) * 140)
    sky.intensity = 2 * this.skyPower
    sky.shadow.needsUpdate = true
    sun.shadow.needsUpdate = this.staleSun = true
    hemi.intensity = this.stillHemi
    fill.intensity = this.stillFill
    // the sun's disc, a little larger than life for thin haze
    const sa = ju * Math.PI * 2
    const sr = Math.sqrt(jv) * 1.5
    sun.position.set(this.sunHome.x + Math.cos(sa) * sr, this.sunHome.y + Math.sin(sa) * sr * 0.6, this.sunHome.z + Math.sin(sa) * sr)
    // part of a pixel
    const e = camera.projectionMatrix.elements
    const [e8, e9] = [e[8], e[9]]
    const [px, py] = R2(n + 11)
    e[8] += ((px - 0.5) * 2) / this.frame.width
    e[9] += ((py - 0.5) * 2) / this.frame.height

    renderer.setRenderTarget(this.frame)
    renderer.clear()
    renderer.render(scene, camera)

    e[8] = e8
    e[9] = e9
    sun.position.copy(this.sunHome)
    hemi.intensity = this.liveHemi
    fill.intensity = this.liveFill
    sky.intensity = 0

    const [from, to] = this.sums
    const m = this.mixer.material.uniforms
    m.tSum.value = from.texture
    m.tFrame.value = this.frame.texture
    m.uK.value = 1 / (n + 1)
    renderer.setRenderTarget(to)
    this.mixer.render(renderer)
    renderer.setRenderTarget(null)
    this.sums = [to, from]
    this.show()
    if (check) {
      this.slow = 0
      if (this.finish() - check > 60) this.max = 48
    }
    return true
  }

  // Wait for the graphics chip to be done; returns the time
  finish() {
    const gl = this.renderer.getContext()
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    return performance.now()
  }

  show() {
    const u = this.final.material.uniforms
    u.tLive.value = this.composer.readBuffer.texture
    u.tSum.value = this.sums[0].texture
    const k = Math.min(1, Math.max(0, (this.n - FADE_FROM) / (Math.min(FADE_TO, this.max) - FADE_FROM)))
    u.uMix.value = k * k * (3 - 2 * k)
    u.uSeed.value = this.n % 7
    this.renderer.setRenderTarget(null)
    this.final.render(this.renderer)
  }

  dispose() {
    this.frame.dispose()
    for (const t of this.sums) t.dispose()
    this.sky.shadow.map?.dispose()
    for (const q of [this.mixer, this.final]) {
      q.material.dispose()
      q.dispose()
    }
  }
}
