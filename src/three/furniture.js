import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Simple, recognizable furniture shapes. A piece's group sits on the floor at
// its center; local x is its width, local z its depth with the back at -z.
// Sizes come in inches. f.look (from the AI helper: colors, arm and back
// style, legs, table top and base, headboard, drawers) shapes the details;
// without it each kind gets its plain default. Sectional pieces take
// look.arm_side ('left' = the arm at local -x, the left end seen from the
// front), and a sofa with look.form 'curved_corner' is the curved wedge
// between two of them; cabinets take look.form for shapes of their own (wall TV, aquarium,
// walking treadmill, ottoman, toilet, sink vanity, wall mirror, wall art,
// potted plant, trash can, rug). Wall pieces (TV, mirror, art) give h as the
// height of their top above the floor.

const COLORS = {
  bed: { frame: '#6b5040', mattress: '#ece8e1', pillow: '#f8f7f4', blanket: '#8a9bb0' },
  sofa: { body: '#7c7f86', cushion: '#8b8e95' },
  table: { top: '#9a7351', legs: '#6e5038' },
  chair: { body: '#8a6646', seat: '#8a6646' },
  stool: { body: '#3a2a22', seat: '#18181a' },
  cabinet: { body: '#8c6b4c', top: '#7a5c41' },
}

const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null)
// A lighter or darker tone of a color (k > 1 lightens)
const tone = (color, k) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

export function buildFurniturePiece(f, mat) {
  const g = new THREE.Group()
  const W = f.w / 12
  const D = f.d / 12
  const H = f.h / 12
  const look = f.look ?? {}
  // A look measurement in feet, when it is given and fits the piece
  const ft = (inches, fallback, max = H) => (Number(inches) > 0 && inches / 12 <= max ? inches / 12 : fallback)

  // opts: material options for this part (glass, a glossy screen)
  const add = (geometry, color, x, y, z, opts) => {
    const m = new THREE.Mesh(geometry, mat(color, opts))
    m.position.set(x, y, z)
    m.castShadow = !opts?.transparent
    m.receiveShadow = true
    g.add(m)
    return m
  }
  const box = (w, h, d, x, y, z, color, opts) => add(new THREE.BoxGeometry(w, h, d), color, x, y, z, opts)
  // Soft box for cushions and upholstery
  const soft = (w, h, d, x, y, z, color, r = 0.08) =>
    add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), color, x, y, z)

  // Four legs under a w x d footprint, from the floor up to height h
  const legs = (w, d, h, style, color, inset = 0.12) => {
    if (h <= 0.01 || style === 'none') return
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = sx * (w / 2 - inset)
        const z = sz * (d / 2 - inset)
        if (style === 'splayed') {
          // Tapered leg angled out from its top corner (mid-century)
          const a = 0.2
          const len = h / Math.cos(a)
          const geo = new THREE.CylinderGeometry(0.06, 0.035, len, 10)
          geo.translate(0, -len / 2, 0)
          const m = add(geo, color, x, h, z)
          m.rotation.set(-sz * a * 0.7, 0, sx * a * 0.7)
        } else if (style === 'tapered') {
          add(new THREE.CylinderGeometry(0.06, 0.035, h, 10), color, x, h / 2, z)
        } else if (style === 'turned') {
          add(new THREE.CylinderGeometry(0.05, 0.04, h, 12), color, x, h / 2, z)
          add(new THREE.SphereGeometry(0.075, 12, 8), color, x, h * 0.55, z)
        } else if (style === 'metal') {
          box(0.05, h, 0.05, x, h / 2, z, color)
        } else {
          box(0.15, h, 0.15, x, h / 2, z, color)
        }
      }
    }
  }

  if (f.kind === 'bed') {
    const c = COLORS.bed
    const frame = hex(look.main_color) ?? c.frame
    const mattress = hex(look.accent_color) ?? c.mattress
    const legH = look.leg_style && look.leg_style !== 'none' ? ft(look.leg_height, 0.4, H * 0.6) : 0
    const base = Math.max(H * 0.45 - legH, 0.2)
    legs(W, D, legH, look.leg_style, hex(look.leg_color) ?? frame)
    box(W, base, D, 0, legH + base / 2, 0, frame)
    const top = legH + base
    box(W - 0.1, Math.max(H - top, 0.3), D - 0.15, 0, top + Math.max(H - top, 0.3) / 2, 0.05, mattress)
    const bedTop = Math.max(H, top + 0.3)
    box(W - 0.1, 0.12, D * 0.62, 0, bedTop + 0.04, D * 0.17, c.blanket)
    soft(W / 2 - 0.35, 0.3, 1.3, -W / 4 + 0.05, bedTop + 0.12, -D / 2 + 0.9, c.pillow, 0.12)
    soft(W / 2 - 0.35, 0.3, 1.3, W / 4 - 0.05, bedTop + 0.12, -D / 2 + 0.9, c.pillow, 0.12)
    const style = look.headboard ?? 'panel'
    const hbH = ft(look.headboard_height, bedTop + 1.4, 8)
    if (style === 'upholstered') {
      soft(W + 0.2, hbH, 0.35, 0, hbH / 2, -D / 2 - 0.1, frame, 0.12)
    } else if (style === 'slatted') {
      for (const s of [-1, 1]) box(0.25, hbH, 0.25, s * (W / 2 - 0.05), hbH / 2, -D / 2 - 0.05, frame)
      box(W + 0.1, 0.25, 0.2, 0, hbH - 0.12, -D / 2 - 0.05, frame)
      const n = Math.max(3, Math.round(W / 0.45))
      for (let i = 0; i < n; i++) box(0.22, hbH - bedTop, 0.1, -W / 2 + (W * (i + 0.5)) / n, bedTop + (hbH - bedTop) / 2, -D / 2 - 0.05, frame)
    } else if (style === 'panel') {
      box(W + 0.1, hbH, 0.2, 0, hbH / 2, -D / 2 - 0.05, frame)
    }
  } else if (f.kind === 'sofa' && look.form === 'curved_corner') {
    // Curved wedge at the corner of a sectional: a quarter ring that fills a
    // square, its back along the piece's back (-z) and right (+x) sides, the
    // open ends meeting the straight sections at the left and the front
    const c = COLORS.sofa
    const body = hex(look.main_color) ?? c.body
    const cushion = hex(look.accent_color) ?? (look.main_color ? tone(body, 1.06) : c.cushion)
    const legStyle = look.leg_style ?? 'block'
    const legH = legStyle === 'none' ? 0 : ft(look.leg_height, 0.33, H * 0.4)
    const ro = Math.min(W, D)
    // front-to-back depth of the seat, to match the sections beside it
    const ring = clamp(ft(look.corner_depth, Math.min(3.33, ro * 0.78), ro - 0.3), 1, ro - 0.3)
    const ri = ro - ring
    const ox = W / 2 - ro // the ring's center: the front left corner of its square
    const oz = -D / 2 + ro
    const seatTop = ft(look.seat_height, Math.min(1.55, H * 0.55), H * 0.8)
    const cushionT = clamp((seatTop - legH) * 0.45, 0.25, 0.42)
    const backD = clamp(ring * 0.22, 0.45, 0.8)
    const frameD = backD * 0.55
    const Q = Math.PI / 2
    // Part of the ring between radii r0 and r1 and angles a0 and a1 (0 = the
    // left end, a quarter turn = the front end), from height y0 up by h
    const sector = (r0, r1, a0, a1, y0, h, color, soften = 0.05) => {
      const b = Math.min(soften, h / 2 - 0.001, (r1 - r0) / 2 - 0.001)
      const shape = new THREE.Shape()
      shape.absarc(0, 0, r1 - b, Q - a0, Q - a1, true)
      shape.absarc(0, 0, r0 + b, Q - a1, Q - a0, false)
      const geo = new THREE.ExtrudeGeometry(shape, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 20 })
      // the shape is drawn looking down; stand it up so the extrusion is its height
      geo.rotateX(-Math.PI / 2)
      return add(geo, color, ox, y0 + b, oz)
    }
    const at = (r, a) => [ox + r * Math.sin(a), oz - r * Math.cos(a)]
    if (legH > 0.01) {
      for (const [r, a] of [[ro - 0.25, 0.12], [ro - 0.25, Q / 2], [ro - 0.25, Q - 0.12], [ri + 0.25, Q / 2]]) {
        const [x, z] = at(r, a)
        box(0.15, legH, 0.15, x, legH / 2, z, hex(look.leg_color) ?? '#3b2a20')
      }
    }
    const baseH = seatTop - cushionT - legH
    sector(ri, ro, 0, Q, legH, baseH, body, 0.04)
    sector(ro - frameD, ro, 0, Q, legH, H - legH, body, 0.08)
    const backs = clamp(Math.round(look.back_cushions ?? 2), 1, 4)
    const gap = 0.02
    for (let i = 0; i < backs; i++) {
      sector(ro - frameD - backD * 0.6, ro - frameD + 0.04, (Q * i) / backs + gap, (Q * (i + 1)) / backs - gap, seatTop - 0.02, Math.max(H - seatTop - 0.1, 0.4), cushion, 0.1)
    }
    const seats = clamp(Math.round(look.seat_cushions ?? 1), 1, 3)
    for (let i = 0; i < seats; i++) {
      sector(ri, ro - backD, (Q * i) / seats + (seats > 1 ? gap : 0), (Q * (i + 1)) / seats - (seats > 1 ? gap : 0), seatTop - cushionT, cushionT, cushion, 0.08)
    }
    const pillows = clamp(Math.round(look.pillows ?? 0), 0, 3)
    for (let i = 0; i < pillows; i++) {
      const a = (Q * (i + 0.5)) / pillows
      const [x, z] = at(ro - backD - 0.25, a)
      const m = soft(1.2, 1.2, 0.35, x, seatTop + 0.55, z, hex(look.pillow_color) ?? hex(look.accent_color) ?? tone(body, 1.25), 0.15)
      m.rotation.order = 'YXZ'
      m.rotation.y = -a
      m.rotation.x = -0.25
    }
  } else if (f.kind === 'sofa') {
    const c = COLORS.sofa
    const body = hex(look.main_color) ?? c.body
    const cushion = hex(look.accent_color) ?? (look.main_color ? tone(body, 1.06) : c.cushion)
    const legStyle = look.leg_style ?? (f.look ? 'block' : 'none')
    const legH = legStyle === 'none' ? 0 : ft(look.leg_height, 0.33, H * 0.4)
    const arms = look.arms ?? 'track'
    const armW = arms === 'none' ? 0 : ft(look.arm_width, clamp(W * 0.12, 0.35, 0.6), W / 4)
    // Sectional pieces have one arm or none; the seat shifts away from the arm
    const armSides = arms === 'none' || look.arm_side === 'none' ? [] : look.arm_side === 'left' ? [-1] : look.arm_side === 'right' ? [1] : [-1, 1]
    const cx = armSides.length === 1 ? (-armSides[0] * armW) / 2 : 0
    const armTop = ft(look.arm_height, H * 0.72)
    const seatTop = ft(look.seat_height, Math.min(1.55, H * 0.55), H * 0.8)
    const cushionT = clamp((seatTop - legH) * 0.45, 0.25, 0.42)
    const backD = clamp(D * 0.22, 0.45, 0.8)
    const innerW = W - armSides.length * armW
    legs(W, D, legH, legStyle, hex(look.leg_color) ?? '#3b2a20', 0.25)

    // Frame under the seat cushions
    const baseH = seatTop - cushionT - legH
    soft(innerW + 0.02, baseH, D, cx, legH + baseH / 2, 0, body, 0.06)

    // Back: tight or tufted upholstery, or a low frame behind loose cushions
    const back = look.back ?? 'cushions'
    const backZ = -D / 2 + backD / 2
    if (back === 'cushions') {
      const frameD = backD * 0.55
      soft(innerW + 0.02, H - legH, frameD, cx, legH + (H - legH) / 2, -D / 2 + frameD / 2, body, 0.1)
      const n = clamp(Math.round(look.seat_cushions ?? Math.round(innerW / 2.2)), 1, 4)
      const w = innerW / n
      const h = Math.max(H - seatTop - 0.1, 0.4)
      for (let i = 0; i < n; i++) {
        const m = soft(w - 0.06, h, backD * 0.55, cx - innerW / 2 + w * (i + 0.5), seatTop + h / 2, -D / 2 + frameD + backD * 0.2, cushion, 0.14)
        m.rotation.x = -0.12
      }
    } else {
      soft(innerW + 0.02, H - legH, backD, cx, legH + (H - legH) / 2, backZ, body, 0.14)
      if (back === 'tufted') {
        const cols = Math.max(2, Math.round(innerW / 0.6))
        const rows = H - seatTop > 1.1 ? 2 : 1
        const button = tone(body, 0.7)
        const span = H - seatTop - 0.25
        for (let r = 0; r < rows; r++) {
          for (let i = 0; i < cols; i++) {
            const x = cx - innerW / 2 + (innerW * (i + 0.5)) / cols
            const y = seatTop + 0.15 + (span * (r + 1)) / (rows + 1)
            add(new THREE.SphereGeometry(0.035, 8, 6), button, x, y, backZ + backD / 2)
          }
        }
      }
    }

    // Seat cushions
    const seats = clamp(Math.round(look.seat_cushions ?? (innerW > 4.5 ? 3 : innerW > 2.5 ? 2 : 1)), 1, 4)
    const seatD = D - backD - 0.02
    const sw = innerW / seats
    for (let i = 0; i < seats; i++) {
      soft(sw - 0.04, cushionT, seatD, cx - innerW / 2 + sw * (i + 0.5), seatTop - cushionT / 2, D / 2 - seatD / 2, cushion, 0.1)
    }

    // Arms
    for (const s of armSides) {
      const x = s * (W / 2 - armW / 2)
      const h = armTop - legH
      if (arms === 'rounded') {
        soft(armW, h, D, x, legH + h / 2, 0, body, Math.min(armW * 0.45, 0.22))
      } else if (arms === 'rolled') {
        const r = armW * 0.6
        soft(armW, h - r, D, x, legH + (h - r) / 2, 0, body, 0.05)
        const roll = add(new THREE.CylinderGeometry(r, r, D, 16), body, x + s * (r - armW / 2), armTop - r, 0)
        roll.rotation.x = Math.PI / 2
      } else if (arms === 'sloped') {
        // Side profile: full height at the back, lower toward the front
        const shape = new THREE.Shape()
        shape.moveTo(-D / 2, 0)
        shape.lineTo(D / 2, 0)
        shape.lineTo(D / 2, h * 0.7)
        shape.lineTo(-D / 2 + backD, h)
        shape.lineTo(-D / 2, h)
        const geo = new THREE.ExtrudeGeometry(shape, { depth: armW, bevelEnabled: false })
        // profile across the depth (back at -z), extruded across the arm's width
        geo.rotateY(-Math.PI / 2)
        geo.translate(armW / 2, 0, 0)
        add(geo, body, x, legH, 0)
      } else {
        soft(armW, h, D, x, legH + h / 2, 0, body, 0.05)
      }
    }

    // Throw pillows leaning on the back
    const pillows = clamp(Math.round(look.pillows ?? 0), 0, 6)
    const pw = Math.min(1.4, (innerW - 0.2) / Math.max(pillows, 1))
    for (let i = 0; i < pillows; i++) {
      const x = cx - innerW / 2 + (innerW * (i + 0.5)) / pillows
      const m = soft(pw, pw, 0.35, x, seatTop + pw / 2 - 0.05, -D / 2 + backD + 0.2, hex(look.pillow_color) ?? hex(look.accent_color) ?? tone(body, 1.25), 0.15)
      m.rotation.x = -0.25
    }
  } else if (f.kind === 'table') {
    const c = COLORS.table
    const topColor = hex(look.accent_color) ?? hex(look.main_color) ?? c.top
    const legColor = hex(look.leg_color) ?? hex(look.main_color) ?? c.legs
    const t = 0.12
    const shape = look.top_shape ?? 'rectangle'
    if (shape === 'round' || shape === 'oval') {
      const m = add(new THREE.CylinderGeometry(W / 2, W / 2, t, 40), topColor, 0, H - t / 2, 0)
      m.scale.z = D / W
    } else {
      box(W, t, D, 0, H - t / 2, 0, topColor)
    }
    const base = look.table_base ?? 'four_legs'
    const legH = H - t
    if (base === 'pedestal') {
      add(new THREE.CylinderGeometry(0.22, 0.3, legH, 16), legColor, 0, legH / 2, 0)
      add(new THREE.CylinderGeometry(Math.min(W, D) * 0.3, Math.min(W, D) * 0.33, 0.12, 24), legColor, 0, 0.06, 0)
    } else if (base === 'trestle') {
      for (const s of [-1, 1]) {
        box(0.2, legH, D * 0.6, s * (W / 2 - 0.6), legH / 2, 0, legColor)
        box(0.3, 0.15, D * 0.75, s * (W / 2 - 0.6), 0.075, 0, legColor)
      }
      box(W - 1.2, 0.18, 0.18, 0, legH * 0.3, 0, legColor)
    } else {
      const round = shape !== 'rectangle'
      // legs sit inside a round top's edge
      const w = round ? W * 0.72 : W
      const d = round ? D * 0.72 : D
      legs(w, d, legH, look.leg_style && look.leg_style !== 'none' ? look.leg_style : 'block', legColor, 0.18)
    }
  } else if (f.kind === 'chair') {
    const c = COLORS.chair
    const body = hex(look.main_color) ?? c.body
    const seat = hex(look.accent_color) ?? body
    const seatH = ft(look.seat_height, Math.min(1.5, H * 0.53), H * 0.8)
    box(W, 0.14, D, 0, seatH, 0, seat)
    box(W, H - seatH, 0.12, 0, seatH + (H - seatH) / 2, -D / 2 + 0.06, body)
    legs(W, D, seatH - 0.07, look.leg_style && look.leg_style !== 'none' ? look.leg_style : 'block', hex(look.leg_color) ?? body, 0.1)
  } else if (f.kind === 'stool') {
    // Backless saddle stool: padded seat on four legs with a footrest ring
    const c = COLORS.stool
    const body = hex(look.leg_color) ?? hex(look.main_color) ?? c.body
    soft(W, 0.25, D, 0, H - 0.12, 0, hex(look.accent_color) ?? (look.leg_color ? hex(look.main_color) : null) ?? c.seat, 0.08)
    legs(W, D, H - 0.25, look.leg_style && look.leg_style !== 'none' ? look.leg_style : 'block', body, 0.1)
    for (const sz of [-1, 1]) box(W - 0.26, 0.08, 0.08, 0, 0.75, sz * (D / 2 - 0.13), body)
  } else if (look.form === 'tv') {
    // Flat screen on the wall: a 16:9 panel whose top is at the piece's height
    const t = Math.min(D, 0.15)
    const ph = Math.min(H, (W * 9) / 16)
    const y = H - ph / 2
    box(W, ph, t, 0, y, -D / 2 + t / 2, hex(look.main_color) ?? '#151517')
    box(W - 0.08, ph - 0.08, 0.01, 0, y, -D / 2 + t + 0.005, '#08090b', { roughness: 0.25 })
  } else if (look.form === 'aquarium') {
    // Tank on a cabinet stand, with a hood, gravel and plants in the water
    const body = hex(look.main_color) ?? '#18181a'
    const standH = ft(look.leg_height, Math.min(2.5, H * 0.58), H - 0.5)
    const hood = 0.2
    const tankH = H - standH - hood
    box(W, standH, D, 0, standH / 2, 0, body)
    for (const s of [-1, 1]) box(W / 2 - 0.1, standH - 0.2, 0.03, (s * W) / 4, standH / 2, D / 2 + 0.015, tone(body, 1.25))
    box(W, 0.06, D, 0, standH + 0.03, 0, body)
    box(W - 0.1, 0.25, D - 0.1, 0, standH + 0.18, 0, '#8a7b63')
    const water = hex(look.accent_color) ?? '#7fb59a'
    box(W - 0.04, tankH - 0.12, D - 0.04, 0, standH + 0.06 + (tankH - 0.12) / 2, 0, water, { transparent: true, opacity: 0.35, roughness: 0.1 })
    const plants = clamp(Math.round(W / 0.7), 2, 10)
    for (let i = 0; i < plants; i++) {
      const ph = tankH * (0.35 + 0.45 * ((i * 7) % 5) / 4)
      const x = -W / 2 + 0.25 + ((W - 0.5) * (i + 0.5)) / plants
      const z = (i % 2 ? 0.2 : -0.25) * (D / 2)
      const m = add(new THREE.ConeGeometry(0.22, ph, 7), i % 3 ? '#3f7a3a' : '#5c8f3c', x, standH + 0.3 + ph / 2, z)
      m.rotation.z = ((i % 3) - 1) * 0.12
    }
    box(W, 0.06, D, 0, standH + tankH - 0.03, 0, body)
    box(W, hood, D, 0, H - hood / 2, 0, body)
  } else if (look.form === 'treadmill') {
    // Walking treadmill: low deck with the belt, handlebar up at the back end
    const body = hex(look.main_color) ?? '#1a1a1c'
    const deckH = Math.min(0.5, H * 0.15)
    box(W, deckH, D, 0, deckH / 2, 0, body)
    box(W - 0.35, 0.02, D - 0.6, 0, deckH + 0.01, 0.15, '#2b2c2f')
    box(W, deckH + 0.05, 0.5, 0, (deckH + 0.05) / 2, -D / 2 + 0.25, tone(body, 1.2))
    const barZ = -D / 2 + 0.2
    for (const s of [-1, 1]) box(0.08, H - deckH, 0.08, s * (W / 2 - 0.06), deckH + (H - deckH) / 2, barZ, body)
    box(W, 0.08, 0.08, 0, H - 0.04, barZ, body)
    const tray = box(W * 0.85, 0.04, 0.7, 0, H + 0.02, barZ + 0.3, body)
    tray.rotation.x = 0.15
  } else if (look.form === 'ottoman') {
    // Upholstered box on short legs
    const body = hex(look.main_color) ?? COLORS.sofa.body
    const legH = look.leg_style === 'none' ? 0 : ft(look.leg_height, 0.17, H * 0.4)
    legs(W, D, legH, look.leg_style ?? 'block', hex(look.leg_color) ?? '#2a1d18', 0.15)
    soft(W, H - legH, D, 0, legH + (H - legH) / 2, 0, body, 0.12)
  } else if (look.form === 'toilet') {
    // Tank against the wall, elongated bowl toward the front, seat with the lid up
    const body = hex(look.main_color) ?? '#f4f4f2'
    const tankD = Math.min(0.7, D * 0.3)
    const bowlH = Math.min(1.25, H * 0.5)
    const tankZ = -D / 2 + tankD / 2
    soft(W * 0.95, H - bowlH + 0.1, tankD, 0, bowlH - 0.1 + (H - bowlH + 0.1) / 2, tankZ, body, 0.06)
    soft(W, 0.08, tankD + 0.05, 0, H - 0.04, tankZ, body, 0.03)
    // lever on the side away from the wall's corner (local -x)
    box(0.18, 0.04, 0.04, -W * 0.3, H - 0.25, tankZ + tankD / 2 + 0.02, '#b8babd')
    const bowlD = D - tankD + 0.1
    const bowlZ = D / 2 - bowlD / 2
    const r = W * 0.42
    const base = add(new THREE.CylinderGeometry(r * 0.62, r * 0.55, bowlH - 0.15, 24), body, 0, (bowlH - 0.15) / 2, bowlZ - bowlD * 0.12)
    base.scale.z = (bowlD * 0.6) / (r * 1.24)
    const bowl = add(new THREE.CylinderGeometry(r, r * 0.75, 0.45, 28), body, 0, bowlH - 0.22, bowlZ)
    bowl.scale.z = bowlD / (2 * r)
    const seat = add(new THREE.TorusGeometry(r * 0.78, 0.07, 8, 28), body, 0, bowlH + 0.06, bowlZ)
    seat.rotation.x = Math.PI / 2
    seat.scale.y = bowlD / (2 * r)
    const lidL = Math.min(1.55, bowlD * 0.85)
    const lid = add(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.06, 28), body, 0, bowlH + 0.12 + lidL / 2, -D / 2 + tankD + 0.08)
    lid.scale.z = lidL / (1.9 * r)
    lid.rotation.x = Math.PI / 2 - 0.12
  } else if (look.form === 'vanity') {
    // Sink vanity: door on the left, a column of drawers on the right, on
    // short feet, a solid top with its basin, a tile backsplash, the faucet
    const body = hex(look.main_color) ?? '#f3f3f1'
    const metal = hex(look.leg_color) ?? '#c4c6c9'
    const splash = hex(look.accent_color) ?? '#4d79a6'
    const feet = 0.25
    const topT = 0.17
    const bodyH = H - topT - feet
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.14, feet, 0.14, sx * (W / 2 - 0.1), feet / 2, sz * (D / 2 - 0.12), body)
    box(W - 0.06, bodyH, D - 0.08, 0, feet + bodyH / 2, -0.04, body)
    box(W, 0.1, D - 0.04, 0, feet + 0.05, 0, tone(body, 1.02))
    // shaker fronts: a raised frame around a flat panel, a bar pull each
    const front = (w, h, x, y, pull) => {
      box(w - 0.04, h - 0.04, 0.04, x, y, D / 2 - 0.06, tone(body, 1.03))
      box(w - 0.24, h - 0.24, 0.02, x, y, D / 2 - 0.02, tone(body, 0.96))
      if (pull === 'v') box(0.03, Math.min(0.45, h * 0.5), 0.04, x + w / 2 - 0.16, y, D / 2 + 0.01, metal)
      else box(Math.min(0.5, w * 0.5), 0.03, 0.04, x, y, D / 2 + 0.01, metal)
    }
    const y0 = feet + 0.1
    const fh = bodyH - 0.12
    const doorW = W * 0.55
    front(doorW, fh, -W / 2 + doorW / 2 + 0.02, y0 + fh / 2, 'v')
    const dw = W - doorW - 0.04
    for (let i = 0; i < 3; i++) front(dw, fh / 3, W / 2 - dw / 2 - 0.02, y0 + fh - (fh / 3) * (i + 0.5), 'h')
    // top with the basin: a rim around a recessed bowl
    const topY = H - topT / 2
    const bw = W * 0.6
    const bd = D * 0.55
    const bz = 0.05
    const counter = tone(body, 1.04)
    box(W + 0.04, topT, (D + 0.04 - bd) / 2 + bz, 0, topY, -(D + 0.04) / 2 + ((D + 0.04 - bd) / 2 + bz) / 2, counter)
    box(W + 0.04, topT, (D + 0.04 - bd) / 2 - bz, 0, topY, (D + 0.04) / 2 - ((D + 0.04 - bd) / 2 - bz) / 2, counter)
    for (const s of [-1, 1]) box((W + 0.04 - bw) / 2, topT, bd, s * (W / 2 + 0.02 - (W + 0.04 - bw) / 4), topY, bz, counter)
    box(bw, 0.04, bd, 0, H - 0.4, bz, tone(body, 0.97))
    for (const s of [-1, 1]) {
      box(bw, 0.4, 0.02, 0, H - 0.2, bz + s * (bd / 2 - 0.01), tone(body, 0.99))
      box(0.02, 0.4, bd, s * (bw / 2 - 0.01), H - 0.2, bz, tone(body, 0.99))
    }
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), '#3a3b3d', 0, H - 0.37, bz)
    // backsplash: one course of tile along the wall
    box(W + 0.04, 0.3, 0.04, 0, H + 0.15, -D / 2, splash, { roughness: 0.3 })
    // faucet: a column and an arched spout
    const fz = -D / 2 + 0.25
    add(new THREE.CylinderGeometry(0.06, 0.07, 0.6, 12), metal, 0, H + 0.3, fz)
    box(0.07, 0.07, 0.38, 0, H + 0.58, fz + 0.17, metal)
    box(0.04, 0.24, 0.04, 0.09, H + 0.5, fz, metal)
  } else if (look.form === 'mirror') {
    // Wall mirror: round (or a rectangle with top_shape 'rectangle'), its top at h
    const frame = hex(look.main_color) ?? '#c9cbce'
    const r = W / 2
    const y = H - r
    if (look.top_shape === 'rectangle') {
      const h = Math.min(H, Math.max(D, W * 1.3))
      box(W, h, 0.06, 0, H - h / 2, -D / 2 + 0.03, frame)
      box(W - 0.1, h - 0.1, 0.01, 0, H - h / 2, -D / 2 + 0.065, '#e3e9ee', { roughness: 0.2 })
    } else {
      const ring = add(new THREE.CylinderGeometry(r, r, 0.06, 48), frame, 0, y, -D / 2 + 0.03)
      ring.rotation.x = Math.PI / 2
      const glass = add(new THREE.CylinderGeometry(r - 0.05, r - 0.05, 0.01, 48), '#e3e9ee', 0, y, -D / 2 + 0.065, { roughness: 0.2 })
      glass.rotation.x = Math.PI / 2
    }
  } else if (look.form === 'wall_art') {
    // Metal wall sculpture: a branch with flowers, its top at h
    const stem = hex(look.main_color) ?? '#2b2624'
    const petals = [hex(look.accent_color) ?? '#7a4a5e', hex(look.pillow_color) ?? '#a8653f']
    const h = Math.min(H, W * 2.2)
    const z = -D / 2 + 0.03
    const bottom = H - h
    const main = box(0.03, h * 0.95, 0.02, 0, bottom + h * 0.475, z, stem)
    main.rotation.z = 0.08
    const n = 7
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const side = i % 2 ? 1 : -1
      const x = side * W * (0.18 + 0.2 * ((i * 3) % 4) / 3)
      const y = bottom + h * (0.25 + 0.72 * t)
      const twig = box(Math.abs(x) + 0.02, 0.02, 0.02, x / 2, y - 0.08, z, stem)
      twig.rotation.z = side * 0.35
      const fl = add(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 6), petals[i % 2], x, y, z + 0.02)
      fl.rotation.x = Math.PI / 2
      add(new THREE.SphereGeometry(0.035, 8, 6), stem, x, y, z + 0.04)
    }
  } else if (look.form === 'plant') {
    // Potted grass or leafy plant: a pot (or basket) and a fan of blades
    const leaf = hex(look.main_color) ?? '#4f7a3a'
    const pot = hex(look.accent_color) ?? '#a8875a'
    const potH = Math.min(H * 0.3, 1.1)
    const r = Math.min(W, D) / 2
    add(new THREE.CylinderGeometry(r, r * 0.82, potH, 20), pot, 0, potH / 2, 0)
    add(new THREE.CylinderGeometry(r * 0.92, r * 0.92, 0.04, 20), '#4a3a2c', 0, potH - 0.04, 0)
    const blades = 28
    for (let i = 0; i < blades; i++) {
      const a = i * 2.39996
      const lean = 0.08 + 0.32 * ((i * 7) % 11) / 10
      const len = (H - potH) * (0.6 + 0.4 * ((i * 5) % 9) / 8)
      const geo = new THREE.ConeGeometry(0.035, len, 3)
      geo.translate(0, len / 2, 0)
      const m = add(geo, i % 3 ? leaf : tone(leaf, 1.2), Math.cos(a) * r * 0.4, potH - 0.05, Math.sin(a) * r * 0.4)
      m.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean)
    }
  } else if (look.form === 'bin') {
    // Step trash can: a tapered can with a lid and a pedal
    const body = hex(look.main_color) ?? '#7d8186'
    const r = Math.min(W, D) / 2
    add(new THREE.CylinderGeometry(r, r * 0.9, H - 0.08, 24), body, 0, (H - 0.08) / 2, 0)
    add(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.08, 24), tone(body, 1.25), 0, H - 0.04, 0)
    box(r * 0.8, 0.05, 0.15, 0, 0.06, r * 0.95, tone(body, 0.7))
  } else if (look.form === 'rug') {
    // Bath mat or rug: a soft slab on the floor
    const body = hex(look.main_color) ?? '#9a9a98'
    soft(W, Math.max(H, 0.05), D, 0, Math.max(H, 0.05) / 2, 0, body, Math.min(0.08, H / 2))
  } else {
    const c = COLORS.cabinet
    const body = hex(look.main_color) ?? c.body
    const top = hex(look.accent_color) ?? (look.main_color ? tone(body, 0.9) : c.top)
    const legH = look.leg_style && look.leg_style !== 'none' ? ft(look.leg_height, 0.35, H * 0.4) : 0
    legs(W, D, legH, look.leg_style, hex(look.leg_color) ?? tone(body, 0.75), 0.15)
    const bodyH = H - 0.06 - legH
    box(W, bodyH, D, 0, legH + bodyH / 2, 0, body)
    box(W + 0.04, 0.06, D + 0.04, 0, H - 0.03, 0, top)

    // Drawer and door fronts: raised panels with a knob each
    const front = tone(body, 1.05)
    const knob = hex(look.leg_color) ?? '#c9b48a'
    const panel = (w, h, x, y, knobX, knobY) => {
      box(w - 0.06, h - 0.06, 0.04, x, y, D / 2 + 0.02, front)
      add(new THREE.SphereGeometry(0.035, 8, 6), knob, knobX, knobY, D / 2 + 0.06)
    }
    const drawers = clamp(Math.round(look.drawers ?? 0), 0, 24)
    const doors = clamp(Math.round(look.doors ?? 0), 0, 8)
    const y0 = legH + 0.06
    const fh = bodyH - 0.12
    if (drawers) {
      const cols = clamp(Math.round(look.drawer_columns ?? (W > 4 && drawers > 3 ? 2 : 1)), 1, 4)
      const rows = Math.ceil(drawers / cols)
      // with doors too, drawers take the top third
      const dh = (doors ? fh / 3 : fh) / rows
      const dyTop = y0 + fh
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < cols; i++) {
          const w = (W - 0.12) / cols
          const x = -W / 2 + 0.06 + w * (i + 0.5)
          const y = dyTop - dh * (r + 0.5)
          panel(w, dh, x, y, x, y)
        }
      }
    }
    if (doors) {
      const h = drawers ? (fh * 2) / 3 : fh
      const w = (W - 0.12) / doors
      for (let i = 0; i < doors; i++) {
        const x = -W / 2 + 0.06 + w * (i + 0.5)
        // knobs toward the meeting edge of a pair
        const kx = x + (doors > 1 ? (i % 2 ? -1 : 1) * (w / 2 - 0.15) : w / 2 - 0.15)
        panel(w, h, x, y0 + h / 2, kx, y0 + h * 0.6)
      }
    }
  }

  g.position.set(f.x, 0, f.y)
  g.rotation.y = -THREE.MathUtils.degToRad(f.rot ?? 0)
  return g
}
