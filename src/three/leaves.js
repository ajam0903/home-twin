import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'

// Leaves on the trees, shrubs and hedges: small cards with a twig of leaves,
// scattered over the rounded shapes of the model, which stay as the dark
// inside. Made on the device from the model already downloaded.

function twigTexture(needles) {
  const S = 128
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  let seed = needles ? 5 : 11
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const leaf = (x, y, a, len, wid) => {
    const v = 150 + rand() * 105
    g.save()
    g.translate(x, y)
    g.rotate(a)
    const grad = g.createLinearGradient(0, -wid, 0, wid)
    grad.addColorStop(0, `rgb(${v},${v},${v})`)
    grad.addColorStop(0.5, `rgb(${v * 0.78},${v * 0.78},${v * 0.78})`)
    grad.addColorStop(1, `rgb(${v * 0.92},${v * 0.92},${v * 0.92})`)
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(len * 0.45, -wid, len, 0)
    g.quadraticCurveTo(len * 0.45, wid, 0, 0)
    g.fill()
    g.restore()
  }
  if (needles) {
    for (let k = 0; k < 70; k++) leaf(S / 2 + (rand() - 0.5) * 34, S * 0.92 - rand() * S * 0.55, -Math.PI / 2 + (rand() - 0.5) * 1.5, 22 + rand() * 22, 3.4)
  } else {
    for (let k = 0; k < 26; k++) {
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(rand()) * S * 0.3
      leaf(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, a + (rand() - 0.5) * 1.6, 20 + rand() * 12, 8 + rand() * 4)
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// Cards per square foot of surface, and their size in feet
const DENSITY = [
  [/^thuja/, { per: 10, size: 0.6, needles: true, cast: true }],
  [/^(serviceberry|cherry|japanese_maple)/, { per: 13, size: 0.52, cast: true }],
  [/^planting_bed/, { per: 26, size: 0.3, cast: true }],
  [/^woods_tree/, { per: 1.1, size: 1.8, cast: false }],
]

const materials = new Map()
function leafMaterial(needles) {
  if (!materials.has(needles)) {
    const mat = new THREE.MeshStandardMaterial({ map: twigTexture(needles), alphaTest: 0.42, roughness: 0.62, side: THREE.DoubleSide })
    // Light comes through leaves: keep the outward normal on both sides and
    // let some of the light behind show
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', SHADOW_NUDGE)
      // lit by the way the whole clump faces, whichever way the card is turned
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 clumpNormal;')
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = normalize(normalMatrix * (clumpNormal + vec3(position.x, position.y, 0.0) * 0.5));')
      s.fragmentShader = s.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.52, 0.55, 0.26);')
    }
    mat.customProgramCacheKey = () => 'leaf-card'
    materials.set(needles, mat)
  }
  return materials.get(needles)
}

// Repeatable random numbers (mulberry32: a simpler generator lined the leaves
// up in rows)
export function randomFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = randomFrom(17)

// The foliage part of a mesh as its own geometry (a tree has bark as well)
function foliageParts(mesh) {
  const mats = [mesh.material].flat()
  const geo = mesh.geometry
  const groups = Array.isArray(mesh.material) ? geo.groups : [{ start: 0, count: Infinity, materialIndex: 0 }]
  const parts = []
  const total = geo.index ? geo.index.count : geo.attributes.position.count
  for (const [i, m] of mats.entries()) {
    if (!/^mat_foliage/.test(m.name)) continue
    const idx = []
    for (const gr of groups) {
      if (gr.materialIndex !== i) continue
      const end = Math.min(total, gr.start + gr.count)
      for (let k = gr.start; k < end; k++) idx.push(geo.index ? geo.index.getX(k) : k)
    }
    if (idx.length) parts.push({ mat: m, idx })
  }
  return parts
}

function area(pos, idx) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  let s = 0
  for (let i = 0; i + 2 < idx.length; i += 3) {
    a.fromBufferAttribute(pos, idx[i])
    b.fromBufferAttribute(pos, idx[i + 1]).sub(a)
    c.fromBufferAttribute(pos, idx[i + 2]).sub(a)
    s += b.cross(c).length() / 2
  }
  return s
}

// Nudge the shadow lookup toward the light: at this scale the leaves would
// otherwise shade themselves in stripes
export const SHADOW_NUDGE = `#include <shadowmap_vertex>
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    for (int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i++) vDirectionalShadowCoord[i].z -= 0.0024;
  #endif`

// Leaf cards for one tree, hedge plant or bed; null for anything else
// `light`: a thinner coat for phones, on the trees near the house only
export function leavesFor(mesh, { light = false } = {}) {
  let spec = DENSITY.find(([re]) => re.test(mesh.name))?.[1]
  if (!spec || (light && /^woods/.test(mesh.name))) return null
  if (light) spec = { ...spec, per: spec.per * 0.3, size: spec.size * 1.5, cast: false }
  const parts = foliageParts(mesh)
  if (!parts.length) return null
  mesh.updateMatrixWorld(true)
  const scale = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld)
  const k = Math.cbrt(Math.abs(scale.x * scale.y * scale.z)) || 1
  const src = mesh.geometry
  const dummy = new THREE.Object3D()
  const up = new THREE.Vector3(0, 0, 1)
  const p = new THREE.Vector3(), n = new THREE.Vector3(), vc = new THREE.Color(), col = new THREE.Color()
  const group = new THREE.Group()
  group.name = `${mesh.name}_leaves`
  for (const { mat, idx } of parts) {
    const geo = new THREE.BufferGeometry()
    for (const a of ['position', 'normal', 'color']) if (src.attributes[a]) geo.setAttribute(a, src.attributes[a])
    geo.setIndex(idx)
    const count = Math.min(18000, Math.round(area(src.attributes.position, idx) * k * k * spec.per))
    if (count < 1) continue
    const sampler = new MeshSurfaceSampler(new THREE.Mesh(geo)).setRandomGenerator(rand).build()
    const inst = new THREE.InstancedMesh(cardGeometry().clone(), leafMaterial(!!spec.needles), count)
    const facing = new Float32Array(count * 3)
    const tint = mat.userData.leafColor ?? mat.color
    for (let i = 0; i < count; i++) {
      sampler.sample(p, n, vc)
      const s = (spec.size * (0.65 + rand() * 0.75)) / k
      dummy.position.copy(p).addScaledVector(n, spec.size / k * (rand() * rand() * 1.5 - 0.3))
      n.toArray(facing, i * 3)
      // turned every way, a little more often facing out
      n.x += (rand() - 0.5) * 3
      n.y += (rand() - 0.5) * 3
      n.z += (rand() - 0.5) * 3
      dummy.quaternion.setFromUnitVectors(up, n.normalize())
      if (spec.needles) dummy.rotateZ((rand() - 0.5) * 1.2)
      else dummy.rotateZ(rand() * Math.PI * 2)
      dummy.scale.setScalar(s)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
      col.copy(tint)
      if (mat.vertexColors && src.attributes.color) col.multiply(vc)
      const v = 1.25 + rand() * 1.0
      col.setRGB(col.r * v * (0.92 + rand() * 0.2), col.g * v, col.b * v * (0.8 + rand() * 0.3))
      inst.setColorAt(i, col)
    }
    inst.geometry.setAttribute('clumpNormal', new THREE.InstancedBufferAttribute(facing, 3))
    inst.castShadow = spec.cast
    inst.receiveShadow = true
    inst.raycast = () => {}
    group.add(inst)
  }
  mesh.add(group)
  return group
}

// Two crossed, slightly folded quads would cost twice as much: one is enough
// at these counts.
let card = null
function cardGeometry() {
  if (!card) {
    card = new THREE.PlaneGeometry(1, 1)
  }
  return card
}
