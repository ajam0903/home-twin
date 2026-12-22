import * as THREE from 'three'
import { randomFrom } from './leaves.js'

// The lawn on phones: one picture over the whole ground, so it shows no
// tiling, with clumps, drier spots and mowing wear. Drawn on the device from
// blurred noise; a plain texture is all the graphics chip has to handle.

const SIZE = 1024
const AREA = { x: 28, z: 6, feet: 300 } // centered on the lot; edges repeat outward

// `n` x `n` random grey dots, for stretching over the picture
function noise(n, rand, rgb, max) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  const g = c.getContext('2d')
  const img = g.createImageData(n, n)
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = rgb[0]
    img.data[i + 1] = rgb[1]
    img.data[i + 2] = rgb[2]
    img.data[i + 3] = rand() * max
  }
  g.putImageData(img, 0, 0)
  return c
}

export function layLawn(mesh, material) {
  const rand = randomFrom(41)
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  const g = c.getContext('2d')
  g.fillStyle = '#62803c'
  g.fillRect(0, 0, SIZE, SIZE)
  g.imageSmoothingQuality = 'high'
  for (const [n, rgb, max] of [
    [9, [38, 62, 22], 130], [23, [150, 148, 78], 90], [60, [34, 58, 20], 120],
    [150, [140, 158, 74], 90], [420, [24, 44, 14], 120], [SIZE, [20, 38, 12], 110], [SIZE, [176, 196, 104], 70],
  ]) g.drawImage(noise(n, rand, rgb, max), 0, 0, SIZE, SIZE)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping
  t.anisotropy = 4
  t.channel = 1 // its own coordinates: the paving in the same mesh keeps its
  mesh.updateMatrixWorld(true)
  const pos = mesh.geometry.attributes.position
  const uv = new Float32Array(pos.count * 2)
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
    uv[i * 2] = (p.x - AREA.x) / AREA.feet + 0.5
    uv[i * 2 + 1] = (p.z - AREA.z) / AREA.feet + 0.5
  }
  mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv, 2))
  material.map = t
  material.color.set('#ffffff')
  material.needsUpdate = true
}
