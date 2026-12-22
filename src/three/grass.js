import * as THREE from 'three'
import { applySurface } from './surfaces.js'
import { randomFrom } from './leaves.js'

// Real blades of grass on the lawn near the camera, in square patches so far
// ones are skipped. Desktop only.

const PATCH = 16 // feet
const NEAR = 85 // patches farther than this from the camera are not drawn
const PER_SQFT = 26
const AREA = { x0: -22, x1: 84, z0: -48, z1: 62 } // the lot and its edges

// A tuft: six bent blades, about 2" high
function tuftGeometry() {
  const pos = []
  const nor = []
  let seed = 3
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let b = 0; b < 6; b++) {
    const a = rand() * Math.PI * 2
    const r = rand() * 0.16
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    const f = rand() * Math.PI * 2 // facing
    const h = 0.09 + rand() * 0.10
    const w = 0.009 + rand() * 0.006
    const lean = 0.03 + rand() * 0.09
    const [cx, sz] = [Math.cos(f), Math.sin(f)]
    const pt = (side, y, l) => [x + cx * side - sz * l, y, z + sz * side + cx * l]
    const q = [pt(-w, 0, 0), pt(w, 0, 0), pt(w * 0.7, h * 0.6, lean * 0.4), pt(-w * 0.7, h * 0.6, lean * 0.4), pt(0, h, lean)]
    for (const i of [0, 1, 2, 0, 2, 3, 3, 2, 4]) {
      pos.push(...q[i])
      nor.push(-sz * 0.35, 1, cx * 0.35)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.normalizeNormals()
  return g
}

// Where the lawn shows from above: everything else (paving, the deck, beds)
// draws black over it
function lawnMask(renderer, scene, skip) {
  const N = 1024
  const w = AREA.x1 - AREA.x0
  const d = AREA.z1 - AREA.z0
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 1, 400)
  cam.position.set((AREA.x0 + AREA.x1) / 2, 200, (AREA.z0 + AREA.z1) / 2)
  cam.up.set(0, 0, -1)
  cam.lookAt(cam.position.x, 0, cam.position.z)
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false })
  const black = new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.DoubleSide, toneMapped: false })
  const undo = []
  scene.traverse((o) => {
    if (skip.has(o)) {
      undo.push([o, 'visible', o.visible])
      o.visible = false
    } else if (o.isMesh) {
      undo.push([o, 'material', o.material])
      const pick = (m) => (/^mat_grass/.test(m.name) ? white : black)
      o.material = Array.isArray(o.material) ? o.material.map(pick) : pick(o.material)
    }
  })
  const rt = new THREE.WebGLRenderTarget(N, N)
  const shadows = renderer.shadowMap.autoUpdate
  renderer.shadowMap.autoUpdate = false
  renderer.setRenderTarget(rt)
  renderer.clear()
  renderer.render(scene, cam)
  const px = new Uint8Array(N * N * 4)
  renderer.readRenderTargetPixels(rt, 0, 0, N, N, px)
  renderer.setRenderTarget(null)
  renderer.shadowMap.autoUpdate = shadows
  for (const [o, k, v] of undo) o[k] = v
  rt.dispose()
  white.dispose()
  black.dispose()
  return (x, z) => {
    const i = Math.floor(((x - AREA.x0) / w) * N)
    const j = Math.floor((1 - (z - AREA.z0) / d) * N)
    return i >= 0 && j >= 0 && i < N && j < N && px[(j * N + i) * 4] > 128
  }
}

export class Grass {
  // `skip`: parts that do not cover the ground when seen from above (trees, sky)
  constructor(renderer, scene, lawn, skip) {
    this.group = new THREE.Group()
    this.group.name = 'grass'
    const isLawn = lawnMask(renderer, scene, skip)
    // lawn triangles only, in world space
    const src = lawn.geometry
    const mats = [lawn.material].flat()
    const idx = []
    const total = src.index ? src.index.count : src.attributes.position.count
    for (const gr of src.groups.length ? src.groups : [{ start: 0, count: total, materialIndex: 0 }]) {
      if (!/^mat_grass/.test(mats[gr.materialIndex]?.name)) continue
      for (let k = gr.start; k < Math.min(total, gr.start + gr.count); k++) idx.push(src.index ? src.index.getX(k) : k)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', src.attributes.position.clone().applyMatrix4(lawn.matrixWorld))
    geo.setIndex(idx)
    // height of the lawn at a point: gather its triangles in a coarse grid
    this.height = heightField(geo)
    const mat = applySurface(new THREE.MeshStandardMaterial({ name: 'mat_blades', roughness: 0.75, side: THREE.DoubleSide }), 'blades')
    const tuft = tuftGeometry()
    const rand = randomFrom(29)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    this.patches = []
    for (let x = AREA.x0; x < AREA.x1; x += PATCH) {
      for (let z = AREA.z0; z < AREA.z1; z += PATCH) {
        const list = []
        for (let k = 0; k < PATCH * PATCH * PER_SQFT; k++) {
          p.set(x + rand() * PATCH, 0, z + rand() * PATCH)
          if (!isLawn(p.x, p.z)) continue
          p.y = this.height(p.x, p.z)
          if (Number.isNaN(p.y)) continue
          s.setScalar(0.7 + rand() * 0.7)
          s.y *= 0.7 + rand() * 0.6
          list.push(...m.compose(p, q.setFromAxisAngle(up, rand() * 6.283), s).elements)
        }
        if (!list.length) continue
        const inst = new THREE.InstancedMesh(tuft, mat, list.length / 16)
        inst.instanceMatrix.array.set(list)
        inst.receiveShadow = true
        inst.raycast = () => {}
        inst.computeBoundingSphere()
        this.patches.push(inst)
        this.group.add(inst)
      }
    }
    geo.dispose()
  }

  // Draw only what is close enough to see as blades
  update(camera) {
    for (const p of this.patches) p.visible = p.boundingSphere.center.distanceTo(camera.position) < NEAR
  }
}

function heightField(geo) {
  const cell = 4
  const grid = new Map()
  const pos = geo.attributes.position
  const idx = geo.index.array
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const t = [0, 1, 2].map((k) => [pos.getX(idx[i + k]), pos.getY(idx[i + k]), pos.getZ(idx[i + k])])
    const xs = t.map((v) => v[0])
    const zs = t.map((v) => v[2])
    const [x0, x1] = [Math.max(Math.min(...xs), AREA.x0), Math.min(Math.max(...xs), AREA.x1)]
    const [z0, z1] = [Math.max(Math.min(...zs), AREA.z0), Math.min(Math.max(...zs), AREA.z1)]
    for (let a = Math.floor(x0 / cell); a <= Math.floor(x1 / cell); a++) {
      for (let b = Math.floor(z0 / cell); b <= Math.floor(z1 / cell); b++) {
        const key = `${a},${b}`
        if (!grid.has(key)) grid.set(key, [])
        grid.get(key).push(t)
      }
    }
  }
  return (x, z) => {
    let best = NaN
    for (const [a, b, c] of grid.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? []) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
      if (!d) continue
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d
      const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue
      const y = u * a[1] + v * b[1] + (1 - u - v) * c[1]
      if (Number.isNaN(best) || y > best) best = y
    }
    return best
  }
}
