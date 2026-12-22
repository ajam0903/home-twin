// Turns the FBX files from Maya into compact .pack files for the web app
// (about a fifth of the size, and no FBX parsing on the visitor's device).
// Runs by itself: the dev server packs on request, and every build packs into
// dist/model (see vite.config.js). src/three/unpack.js reads the files.
//
// File: gzip of [u32 header length][header JSON][data]. Vertices are shared
// between triangles and stored as small integers, differences only.

import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const MODEL = fileURLToPath(new URL('../public/model/', import.meta.url))
const CACHE = fileURLToPath(new URL('../node_modules/.cache/home-twin/', import.meta.url))
export const PACKS = ['house', 'woods', 'woods_phone']

let loading = null
function fbxTools() {
  // three's FBX loader expects a browser: give it just enough to hand over
  // the embedded images as bytes
  loading ??= (async () => {
    globalThis.window ??= globalThis
    const THREE = await import('three')
    const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
    THREE.TextureLoader.prototype.load = (url) => {
      const t = new THREE.Texture()
      t.userData.url = url
      return t
    }
    return { THREE, FBXLoader }
  })()
  return loading
}

class Body {
  constructor() {
    this.parts = []
    this.size = 0
  }
  add(bytes) {
    const at = this.size
    this.parts.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength))
    this.size += bytes.byteLength
    return [at, bytes.byteLength]
  }
}

// Integers as differences from the previous one (per component), zigzag, with
// the low bytes together and the high bytes together: compresses far better
export function encodeInts(ints, stride) {
  const n = ints.length
  const z = new Uint32Array(n)
  let top = 0
  for (let i = 0; i < n; i++) {
    const d = ints[i] - (i >= stride ? ints[i - stride] : 0)
    z[i] = d >= 0 ? d * 2 : -d * 2 - 1
    if (z[i] > top) top = z[i]
  }
  const width = top < 256 ? 1 : top < 65536 ? 2 : top < 16777216 ? 3 : 4
  const out = new Uint8Array(n * width)
  let p = 0
  for (let b = 0; b < width; b++) {
    for (let c = 0; c < stride; c++) for (let i = c; i < n; i += stride) out[p++] = (z[i] >>> (8 * b)) & 255
  }
  return { out, width }
}

function packGeometry(geo, scale, body) {
  const names = ['position', 'normal', 'color', 'uv'].filter((a) => geo.attributes[a])
  const attrs = {}
  const ints = {}
  const src = geo.attributes
  const count = src.position.count
  for (const a of names) {
    const { array, itemSize } = src[a]
    const min = Array(itemSize).fill(Infinity)
    const max = Array(itemSize).fill(-Infinity)
    for (let i = 0; i < array.length; i++) {
      const c = i % itemSize
      if (array[i] < min[c]) min[c] = array[i]
      if (array[i] > max[c]) max[c] = array[i]
    }
    // steps: 1/500 inch or finer for positions, 1/2000 of a texture tile
    const range = Math.max(...max.map((v, c) => v - min[c]), 1e-9)
    const step = a === 'position' ? Math.max(range / 65535, 1 / 6000 / scale) : a === 'normal' ? 1 / 127 : a === 'color' ? 1 / 1023 : 1 / 2048
    const lo = a === 'normal' ? [0, 0, 0] : min
    ints[a] = Int32Array.from(array, (v, i) => Math.round((v - lo[i % itemSize]) / step))
    attrs[a] = { size: itemSize, step, min: lo }
  }
  // one copy of each vertex
  const seen = new Map()
  const index = new Uint32Array(geo.index ? geo.index.count : count)
  const order = []
  for (let i = 0; i < index.length; i++) {
    const v = geo.index ? geo.index.getX(i) : i
    let key = ''
    for (const a of names) for (let c = 0; c < attrs[a].size; c++) key += ints[a][v * attrs[a].size + c] + ','
    let id = seen.get(key)
    if (id === undefined) {
      id = order.length
      seen.set(key, id)
      order.push(v)
    }
    index[i] = id
  }
  for (const a of names) {
    const s = attrs[a].size
    const arr = new Int32Array(order.length * s)
    order.forEach((v, i) => {
      for (let c = 0; c < s; c++) arr[i * s + c] = ints[a][v * s + c]
    })
    const { out, width } = encodeInts(arr, s)
    Object.assign(attrs[a], { width, data: body.add(out) })
  }
  const { out, width } = encodeInts(index, 1)
  return {
    count: order.length, attrs, index: { count: index.length, width, data: body.add(out) },
    groups: geo.groups.map((g) => [g.start, g.count, g.materialIndex]),
  }
}

async function packModel(name) {
  const { THREE, FBXLoader } = await fbxTools()
  const fbx = await readFile(`${MODEL}${name}.fbx`)
  const urls = new Map()
  const make = URL.createObjectURL
  let k = 0
  const blobs = []
  URL.createObjectURL = (blob) => {
    const url = `blob:pack/${k++}`
    urls.set(url, blobs.push(blob) - 1)
    return url
  }
  let root
  try {
    root = new FBXLoader().parse(fbx.buffer.slice(fbx.byteOffset, fbx.byteOffset + fbx.byteLength), '')
  } finally {
    URL.createObjectURL = make
  }
  root.updateMatrixWorld(true)

  const body = new Body()
  const images = []
  const imageOf = new Map()
  const addImage = async (bytes) => {
    const id = createHash('sha1').update(bytes).digest('hex')
    if (!imageOf.has(id)) {
      const img = sharp(bytes)
      const { width, height } = await img.metadata()
      const webp = await img.webp({ quality: 90, alphaQuality: 95, effort: 6 }).toBuffer()
      imageOf.set(id, images.push({ width, height, data: body.add(webp) }) - 1)
    }
    return imageOf.get(id)
  }

  const materials = []
  const matOf = new Map()
  const geometries = []
  const geoOf = new Map()
  const material = async (m) => {
    if (!matOf.has(m)) {
      const out = {
        name: m.name, color: m.color.toArray(), emissive: m.emissive?.toArray(),
        opacity: m.opacity, transparent: m.transparent, vertexColors: m.vertexColors,
      }
      if (m.map) {
        if (!urls.has(m.map.userData.url)) throw new Error(`${name}: the texture of ${m.name} is not embedded in the FBX`)
        out.map = {
          image: await addImage(Buffer.from(await blobs[urls.get(m.map.userData.url)].arrayBuffer())),
          name: m.map.name, repeat: m.map.repeat.toArray(), offset: m.map.offset.toArray(),
          wrap: [m.map.wrapS, m.map.wrapT], colorSpace: m.map.colorSpace,
        }
      }
      matOf.set(m, materials.push(out) - 1)
    }
    return matOf.get(m)
  }
  const scale = new THREE.Vector3()
  const node = async (o) => {
    const n = { name: o.name, matrix: o.matrix.elements }
    if (o.isMesh) {
      if (!geoOf.has(o.geometry)) {
        scale.setFromMatrixScale(o.matrixWorld)
        geoOf.set(o.geometry, geometries.push(packGeometry(o.geometry, Math.max(scale.x, scale.y, scale.z), body)) - 1)
      }
      n.geometry = geoOf.get(o.geometry)
      n.material = Array.isArray(o.material) ? await Promise.all(o.material.map(material)) : await material(o.material)
    }
    const kids = o.children.filter((c) => c.isMesh || c.children.length || c.isGroup)
    if (kids.length) {
      n.children = []
      for (const c of kids) n.children.push(await node(c))
    }
    return n
  }
  const header = { version: 1, root: await node(root), geometries, materials, images }
  const json = Buffer.from(JSON.stringify(header))
  const len = Buffer.alloc(4)
  len.writeUInt32LE(json.length)
  return gzipSync(Buffer.concat([len, json, ...body.parts]), { level: 9 })
}

// The packed file, made again only when the FBX (or this script) changed
export async function packed(name) {
  const hash = createHash('sha1')
  hash.update(await readFile(`${MODEL}${name}.fbx`))
  hash.update(await readFile(fileURLToPath(import.meta.url)))
  const file = `${CACHE}${name}-${hash.digest('hex').slice(0, 16)}.pack`
  try {
    return await readFile(file)
  } catch {
    const out = await packModel(name)
    await mkdir(CACHE, { recursive: true })
    await writeFile(file, out)
    return out
  }
}
