import * as THREE from 'three'

// Reads the .pack models made by tools/pack-models.mjs: the same objects the
// FBX loader gives (names, groups, Phong materials, textures).

export const canUnpack = typeof DecompressionStream !== 'undefined'

export async function loadPack(url, onProgress) {
  const res = await fetch(url)
  // a missing file comes back as the app's HTML page
  if (!res.ok || (res.headers.get('content-type') ?? '').includes('html')) throw new Error(`No ${url}`)
  const total = Number(res.headers.get('content-length')) || 0
  let loaded = 0
  const counted = new TransformStream({
    transform(chunk, out) {
      loaded += chunk.byteLength
      onProgress?.({ loaded, total })
      out.enqueue(chunk)
    },
  })
  const stream = res.body.pipeThrough(counted).pipeThrough(new DecompressionStream('gzip'))
  return unpack(await new Response(stream).arrayBuffer())
}

function decodeInts(bytes, count, stride, width) {
  const out = new Int32Array(count * stride)
  let p = 0
  for (let b = 0; b < width; b++) {
    for (let c = 0; c < stride; c++) for (let i = c; i < out.length; i += stride) out[i] |= bytes[p++] << (8 * b)
  }
  for (let i = 0; i < out.length; i++) {
    const z = out[i]
    out[i] = ((z >>> 1) ^ -(z & 1)) + (i >= stride ? out[i - stride] : 0)
  }
  return out
}

export async function unpack(buffer) {
  const n = new DataView(buffer).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)))
  const bytes = ([at, len]) => new Uint8Array(buffer, 4 + n + at, len)

  const geometries = head.geometries.map((g) => {
    const geo = new THREE.BufferGeometry()
    for (const [name, a] of Object.entries(g.attrs)) {
      const ints = decodeInts(bytes(a.data), g.count, a.size, a.width)
      const array = new Float32Array(ints.length)
      for (let i = 0; i < ints.length; i++) array[i] = ints[i] * a.step + a.min[i % a.size]
      geo.setAttribute(name, new THREE.BufferAttribute(array, a.size))
    }
    const index = decodeInts(bytes(g.index.data), g.index.count, 1, g.index.width)
    geo.setIndex(new THREE.BufferAttribute(g.count > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1))
    for (const [start, count, m] of g.groups) geo.addGroup(start, count, m)
    return geo
  })

  const images = await Promise.all(
    head.images.map(async (i) => {
      const img = new Image()
      img.src = URL.createObjectURL(new Blob([bytes(i.data)], { type: 'image/webp' }))
      await img.decode()
      URL.revokeObjectURL(img.src)
      return img
    }),
  )
  const materials = head.materials.map((m) => {
    const mat = new THREE.MeshPhongMaterial({ name: m.name, opacity: m.opacity, transparent: m.transparent, vertexColors: m.vertexColors })
    mat.color.fromArray(m.color)
    if (m.emissive) mat.emissive.fromArray(m.emissive)
    if (m.map) {
      const t = new THREE.Texture(images[m.map.image])
      t.name = m.map.name
      t.repeat.fromArray(m.map.repeat)
      t.offset.fromArray(m.map.offset)
      ;[t.wrapS, t.wrapT] = m.map.wrap
      t.colorSpace = m.map.colorSpace
      t.needsUpdate = true
      mat.map = t
    }
    return mat
  })

  const node = (d) => {
    const o =
      d.geometry == null
        ? new THREE.Group()
        : new THREE.Mesh(geometries[d.geometry], Array.isArray(d.material) ? d.material.map((i) => materials[i]) : materials[d.material])
    o.name = d.name
    o.matrix.fromArray(d.matrix)
    o.matrix.decompose(o.position, o.quaternion, o.scale)
    for (const c of d.children ?? []) o.add(node(c))
    return o
  }
  return node(head.root)
}
