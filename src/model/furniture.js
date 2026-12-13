import { WALLS, openingPoint } from './house.js'

// Furniture the owner places and edits in the app. Sizes are in inches (as
// you would measure them); positions are plan feet at the center of the
// piece; rotation is in degrees, clockwise seen from above. Rotation 0 puts
// the back of the piece (headboard, sofa back) toward the rear of the house.

export const FURNITURE_PRESETS = [
  { kind: 'bed', name: 'Twin bed', w: 39, d: 75, h: 24 },
  { kind: 'bed', name: 'Full bed', w: 54, d: 75, h: 24 },
  { kind: 'bed', name: 'Queen bed', w: 60, d: 80, h: 24 },
  { kind: 'bed', name: 'King bed', w: 76, d: 80, h: 24 },
  { kind: 'sofa', name: 'Sofa', w: 84, d: 36, h: 34 },
  { kind: 'sofa', name: 'Armchair', w: 34, d: 34, h: 34 },
  { kind: 'table', name: 'Coffee table', w: 48, d: 24, h: 18 },
  { kind: 'table', name: 'Dining table', w: 72, d: 40, h: 30 },
  { kind: 'chair', name: 'Dining chair', w: 18, d: 20, h: 38 },
  { kind: 'stool', name: 'Counter stool', w: 18, d: 14, h: 26 },
  { kind: 'table', name: 'Desk', w: 60, d: 30, h: 30 },
  { kind: 'cabinet', name: 'Dresser', w: 60, d: 20, h: 34 },
  { kind: 'cabinet', name: 'Nightstand', w: 22, d: 18, h: 24 },
  { kind: 'cabinet', name: 'Bookcase', w: 36, d: 12, h: 72 },
  { kind: 'cabinet', name: 'TV stand', w: 60, d: 18, h: 24 },
  { kind: 'cabinet', name: 'Box / other', w: 24, d: 24, h: 24 },
]

// Optional `colors` override a kind's default colors (see three/furniture.js).
const ESPRESSO = { body: '#3a2a22', seat: '#18181a' }
const LEATHER = {
  main_color: '#3a211d', leg_color: '#1e1412', pillow_color: '#8a7658',
  arms: 'rolled', back: 'cushions', leg_style: 'block', leg_height: 3,
}
export const DEFAULT_FURNITURE = [
  { id: 'nook-bed', kind: 'bed', name: 'Twin bed', level: 'L2', x: 43.75, y: 21.2, w: 39, d: 75, h: 24, rot: 0 },
  // Kitchen, from photos (Oct 2026): dinette set along the half wall by the bay,
  // stools at the island, black storage cabinet on the wall toward the foyer
  { id: 'dinette-table', kind: 'table', name: 'Dinette table', level: 'L1', x: 19.1, y: 4.5, w: 36, d: 60, h: 30, rot: 0, colors: { top: '#a39686', legs: '#3a2a22' } },
  { id: 'dinette-chair-1', kind: 'chair', name: 'Dinette chair', level: 'L1', x: 19.1, y: 7.7, w: 18, d: 21, h: 38, rot: 180, colors: ESPRESSO },
  { id: 'dinette-chair-2', kind: 'chair', name: 'Dinette chair', level: 'L1', x: 19.1, y: 1.3, w: 18, d: 21, h: 38, rot: 0, colors: ESPRESSO },
  { id: 'dinette-chair-3', kind: 'chair', name: 'Dinette chair', level: 'L1', x: 21.5, y: 3.4, w: 18, d: 21, h: 38, rot: 90, colors: ESPRESSO },
  { id: 'dinette-chair-4', kind: 'chair', name: 'Dinette chair', level: 'L1', x: 21.5, y: 5.6, w: 18, d: 21, h: 38, rot: 90, colors: ESPRESSO },
  { id: 'island-stool-1', kind: 'stool', name: 'Counter stool', level: 'L1', x: 26.4, y: 6.7, w: 18, d: 14, h: 26, rot: 90, colors: ESPRESSO },
  { id: 'island-stool-2', kind: 'stool', name: 'Counter stool', level: 'L1', x: 26.4, y: 8.8, w: 18, d: 14, h: 26, rot: 90, colors: ESPRESSO },
  { id: 'black-cabinet', kind: 'cabinet', name: 'Black storage cabinet', level: 'L1', x: 23.6, y: 14.65, w: 26, d: 16, h: 58, rot: 180, colors: { body: '#1c1c1e', top: '#141416' } },
  // Family room, from photos (Dec 2026): oxblood leather sectional along the
  // back wall and the kitchen half wall with a curved wedge in the corner, recliner by the fireplace, TV over
  // it, aquarium in the corner, walking treadmill along the living room wall
  { id: 'family-sectional', kind: 'sofa', name: 'Leather sectional (back wall)', level: 'L1', x: 8.36, y: 1.95, w: 89, d: 40, h: 37, rot: 0, look: { ...LEATHER, arm_side: 'left', seat_cushions: 3, pillows: 2 } },
  { id: 'family-sectional-corner', kind: 'sofa', name: 'Leather sectional (curved corner)', level: 'L1', x: 14.28, y: 2.49, w: 53, d: 53, h: 37, rot: 0, look: { ...LEATHER, form: 'curved_corner', corner_depth: 40 } },
  { id: 'family-sectional-return', kind: 'sofa', name: 'Leather sectional (half wall)', level: 'L1', x: 14.82, y: 6.86, w: 52, d: 40, h: 37, rot: 90, look: { ...LEATHER, arm_side: 'right', seat_cushions: 2, pillows: 1 } },
  { id: 'family-ottoman', kind: 'cabinet', name: 'Leather ottoman', level: 'L1', x: 3.3, y: 1.6, w: 30, d: 22, h: 18, rot: 0, look: { form: 'ottoman', main_color: LEATHER.main_color } },
  { id: 'family-recliner', kind: 'sofa', name: 'Leather recliner', level: 'L1', x: 1.95, y: 13.2, w: 40, d: 38, h: 40, rot: 270, look: { ...LEATHER, back: 'tight', seat_cushions: 1, pillows: 1 } },
  { id: 'family-side-table', kind: 'table', name: 'Round side table', level: 'L1', x: 1.05, y: 10.85, w: 16, d: 16, h: 24, rot: 0, look: { top_shape: 'round', table_base: 'pedestal', accent_color: '#ecebe8', leg_color: '#1b1b1d' } },
  { id: 'family-end-table', kind: 'table', name: 'Marble end table', level: 'L1', x: 15.75, y: 9.6, w: 16, d: 12, h: 26, rot: 0, look: { accent_color: '#e8e5df', leg_color: '#1b1b1d', leg_style: 'metal' } },
  { id: 'family-tv', kind: 'cabinet', name: 'TV over the fireplace', level: 'L1', x: 0.38, y: 8, w: 57, d: 3, h: 90, rot: 270, look: { form: 'tv' } },
  { id: 'family-aquarium', kind: 'cabinet', name: 'Planted aquarium', level: 'L1', x: 1.05, y: 3.5, w: 48, d: 18, h: 54, rot: 270, look: { form: 'aquarium', leg_height: 30 } },
  { id: 'family-treadmill', kind: 'cabinet', name: 'Walking treadmill', level: 'L1', x: 6.2, y: 14, w: 22, d: 56, h: 42, rot: 270, look: { form: 'treadmill' } },
  // Powder room, from photos (Dec 2026): white shaker vanity with a blue tile
  // backsplash and a round mirror on the left wall by the door, the toilet
  // past it toward the window, metal flower art on the window wall, a potted
  // grass in the far corner, gray bath mats
  { id: 'powder-vanity', kind: 'cabinet', name: 'Sink vanity', level: 'L1', x: 37.12, y: 7.2, w: 30, d: 19, h: 34, rot: 270, look: { form: 'vanity' } },
  { id: 'powder-mirror', kind: 'cabinet', name: 'Round mirror', level: 'L1', x: 36.38, y: 7.2, w: 24, d: 1, h: 66, rot: 270, look: { form: 'mirror' } },
  { id: 'powder-toilet', kind: 'cabinet', name: 'Toilet', level: 'L1', x: 37.55, y: 4.6, w: 19, d: 29, h: 30, rot: 270, look: { form: 'toilet' } },
  { id: 'powder-art', kind: 'cabinet', name: 'Metal flower wall art', level: 'L1', x: 37.15, y: 3.34, w: 14, d: 2, h: 76, rot: 0, look: { form: 'wall_art' } },
  { id: 'powder-plant', kind: 'cabinet', name: 'Potted grass', level: 'L1', x: 39.95, y: 3.9, w: 13, d: 13, h: 44, rot: 0, look: { form: 'plant' } },
  { id: 'powder-bin', kind: 'cabinet', name: 'Step trash can', level: 'L1', x: 38.3, y: 5.8, w: 9, d: 9, h: 13, rot: 270, look: { form: 'bin' } },
  { id: 'powder-mat-vanity', kind: 'cabinet', name: 'Bath mat (vanity)', level: 'L1', x: 38.75, y: 7.5, w: 32, d: 20, h: 1, rot: 270, look: { form: 'rug' } },
  { id: 'powder-mat-toilet', kind: 'cabinet', name: 'Bath mat (toilet)', level: 'L1', x: 39.5, y: 4.6, w: 17, d: 24, h: 1, rot: 270, look: { form: 'rug' } },
]

const KEY = 'homeTwin.furniture.v1'
// v3 (Dec 13 2026): the v2 record could say defaults were placed that the
// layout never got (see sharedSeeded); without a v3 record, the pieces in the
// saved layout are the ones that count as placed
const SEEDED = 'homeTwin.furnitureSeeded.v3'

// Kept in this browser, as a copy of the shared layout (see model/shared.js).
// Defaults added to the app later are placed once into a saved layout; ones
// the owner removed stay removed. Loading has no side effects (React may call
// it twice); saving records which defaults have been placed.
export function loadFurniture() {
  let list = null
  let seeded = []
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (Array.isArray(saved)) list = saved
    seeded = JSON.parse(localStorage.getItem(SEEDED)) ?? (list ? list.map((f) => f.id) : [])
  } catch {
    // no saved layout
  }
  return withNewDefaults(list ?? [], seeded)
}

// A layout plus the defaults it has not had yet (`seeded`: default ids
// already placed once)
export function withNewDefaults(list, seeded = []) {
  const out = Array.isArray(list) ? [...list] : []
  for (const f of DEFAULT_FURNITURE) {
    if (!seeded.includes(f.id) && !out.some((g) => g.id === f.id)) out.push({ ...f })
  }
  return out
}

export const defaultFurnitureIds = () => DEFAULT_FURNITURE.map((f) => f.id)

// The shared document's record of placed defaults (furnitureSeeded). On Dec 13
// 2026 "Save them" on the kept-aside banner replaced the shared layout with a
// 9-piece copy from October and stamped every default as placed, so the family
// room and powder room pieces disappeared for everyone. Records written since
// carry SEEDED_MARK; one without it is trusted only for the defaults that
// existed in October, and the rest are placed again.
const SEEDED_MARK = '#checked-2026-12-13'
const SEEDED_BEFORE_MARK = [
  'nook-bed', 'dinette-table', 'dinette-chair-1', 'dinette-chair-2', 'dinette-chair-3', 'dinette-chair-4',
  'island-stool-1', 'island-stool-2', 'black-cabinet',
]
export const sharedSeeded = (seeded) =>
  !Array.isArray(seeded) ? [] : seeded.includes(SEEDED_MARK) ? seeded : seeded.filter((id) => SEEDED_BEFORE_MARK.includes(id))
export const seededToShare = () => [...defaultFurnitureIds(), SEEDED_MARK]

export function saveFurniture(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
    localStorage.setItem(SEEDED, JSON.stringify(defaultFurnitureIds()))
  } catch {
    // storage unavailable: changes last for this session only
  }
}

// ---------------------------------------------------------------- walls
// Furniture may not overlap a wall. A piece can stand in a doorway or a
// framed opening if it fits under the head; window openings count as wall.

let wallsByLevel = null
function walls(level) {
  if (!wallsByLevel) {
    wallsByLevel = {}
    for (const w of WALLS) {
      const [ax, ay] = w.a
      const [bx, by] = w.b
      const L = Math.hypot(bx - ax, by - ay)
      const gaps = (w.openings ?? [])
        .filter((op) => (op.sill ?? 0) <= 0.01)
        .map((op) => {
          const { d } = openingPoint(w, op)
          return { s0: d - op.w / 2, s1: d + op.w / 2, head: op.head }
        })
      ;(wallsByLevel[w.level] ??= []).push({ ax, ay, ux: (bx - ax) / L, uy: (by - ay) / L, L, t: w.t, gaps })
    }
  }
  return wallsByLevel[level] ?? []
}

// Solid stretches of a wall (along it, ends overlapping the walls they meet)
// for a piece `h` feet tall
function solidSpans(w, h) {
  const spans = []
  let s = -w.t / 2
  for (const g of [...w.gaps].sort((a, b) => a.s0 - b.s0)) {
    if (h > g.head) continue
    if (g.s0 > s) spans.push([s, g.s0])
    s = Math.max(s, g.s1)
  }
  if (w.L + w.t / 2 > s) spans.push([s, w.L + w.t / 2])
  return spans
}

const dot = (p, q) => p[0] * q[0] + p[1] * q[1]
// Separating-axis test for two rectangles {c, u, v, hu, hv}; touching is allowed
function overlaps(a, b) {
  const d = [b.c[0] - a.c[0], b.c[1] - a.c[1]]
  if (Math.hypot(...d) > Math.hypot(a.hu, a.hv) + Math.hypot(b.hu, b.hv)) return false
  for (const axis of [a.u, a.v, b.u, b.v]) {
    const ra = a.hu * Math.abs(dot(a.u, axis)) + a.hv * Math.abs(dot(a.v, axis))
    const rb = b.hu * Math.abs(dot(b.u, axis)) + b.hv * Math.abs(dot(b.v, axis))
    if (Math.abs(dot(d, axis)) >= ra + rb - 0.02) return false
  }
  return true
}

export function hitsWall(f) {
  const r = ((f.rot ?? 0) * Math.PI) / 180
  const a = { c: [f.x, f.y], u: [Math.cos(r), Math.sin(r)], v: [-Math.sin(r), Math.cos(r)], hu: f.w / 24, hv: f.d / 24 }
  for (const w of walls(f.level)) {
    for (const [s0, s1] of solidSpans(w, f.h / 12)) {
      const m = (s0 + s1) / 2
      const b = { c: [w.ax + w.ux * m, w.ay + w.uy * m], u: [w.ux, w.uy], v: [-w.uy, w.ux], hu: (s1 - s0) / 2, hv: w.t / 2 }
      if (overlaps(a, b)) return true
    }
  }
  return false
}

// Move a piece from `from` toward (x, y) in short steps, sliding along walls
// and stopping at them. A piece that already overlaps a wall moves freely
// until it is clear.
export function moveFurniture(from, x, y) {
  if (hitsWall(from)) return { x, y }
  // Steps shorter than the thinnest wall, each taken from where the piece is
  // now, so it can never hop over a wall
  const n = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / 0.1))
  const sx = (x - from.x) / n
  const sy = (y - from.y) / n
  let cx = from.x
  let cy = from.y
  const free = (px, py) => !hitsWall({ ...from, x: px, y: py })
  for (let i = 0; i < n; i++) {
    if (free(cx + sx, cy + sy)) [cx, cy] = [cx + sx, cy + sy]
    else if (sx && free(cx + sx, cy)) cx += sx
    else if (sy && free(cx, cy + sy)) cy += sy
  }
  // the last free spot, snapped to the inch if that is still free
  const rx = Math.round(cx * 12) / 12
  const ry = Math.round(cy * 12) / 12
  return free(rx, ry) ? { x: rx, y: ry } : { x: cx, y: cy }
}

// After a typed change (size, rotation) pushes a piece into a wall: the
// nearest free spot within 3 feet, else the change is undone.
export function settleFurniture(next, prev) {
  if (!hitsWall(next) || (prev && hitsWall(prev))) return next
  const step = 1 / 12
  for (let r = 1; r <= 36; r++) {
    let best = null
    let bestD = Infinity
    for (let i = -r; i <= r; i++) {
      for (const [dx, dy] of [[i, -r], [i, r], [-r, i], [r, i]]) {
        const dd = dx * dx + dy * dy
        if (dd >= bestD) continue
        const c = { ...next, x: next.x + dx * step, y: next.y + dy * step }
        if (!hitsWall(c)) [best, bestD] = [c, dd]
      }
    }
    if (best) return best
  }
  return prev ?? next
}

// Pieces hung on a wall (cabinet forms): h is the height of their top above
// the floor, and the piece itself is sized from its width (see
// three/furniture.js). wallItemHeight is that size in inches, so the bottom
// edge sits at h - wallItemHeight(f).
export const isWallPiece = (f) => ['tv', 'mirror', 'wall_art'].includes(f?.look?.form)
export function wallItemHeight(f) {
  const form = f.look?.form
  if (form === 'tv') return (f.w * 9) / 16
  if (form === 'mirror') return f.look.top_shape === 'rectangle' ? f.w * 1.3 : f.w
  if (form === 'wall_art') return f.w * 2.2
  return 0
}

export const feetInches = (inches) => {
  const ft = Math.floor(inches / 12)
  const inch = Math.round(inches - ft * 12)
  return inch === 12 ? `${ft + 1}'-0"` : `${ft}'-${inch}"`
}
