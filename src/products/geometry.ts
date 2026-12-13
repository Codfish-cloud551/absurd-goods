/**
 * ABSURD GOODS® — products/geometry
 * The nine silhouettes. Nothing here is a scaled copy of anything else: each
 * builder produces a different topology (lathe, hard-faceted loft, folded
 * sheet, hollow tray) so the objects read apart in pure silhouette.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Profile = Array<[radius: number, y: number]>

/* ─────────────────────────── lathe ────────────────────────────────── */

/** Quadratic-connects a radius/height profile, then lathes it. */
export const lathe = (
  profile: Profile,
  segments: number,
  phiStart = 0,
  phiLength = Math.PI * 2,
): THREE.LatheGeometry => {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.00002), y))
  return new THREE.LatheGeometry(pts, segments, phiStart, phiLength)
}

/**
 * A cylindrical print sleeve whose *canvas centre* lands on +Z, so a wrap can
 * be laid out like a flat poster and still face the camera unmirrored.
 */
export const wrapBand = (r: number, h: number, seg = 96, rBottom = r): THREE.CylinderGeometry =>
  new THREE.CylinderGeometry(r, rBottom, h, seg, 1, true, Math.PI, Math.PI * 2)

/** Sample a profile through a generator, so curves are dense without typing. */
export const sampleProfile = (
  from: [number, number],
  to: [number, number],
  steps: number,
  ease: (t: number) => number = (t) => t,
): Profile => {
  const out: Profile = []
  for (let i = 0; i <= steps; i++) {
    const t = ease(i / steps)
    out.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t])
  }
  return out
}

/**
 * Rewrites every lathe/cylinder v-coordinate from the vertex height, so a
 * printed wrap is measured in millimetres of the object and can never stretch
 * across the shoulder. u is left untouched (it already runs 0..1 around).
 */
export const uvByHeight = (g: THREE.BufferGeometry, y0: number, y1: number, flip = false): THREE.BufferGeometry => {
  const pos = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  if (!uv) return g
  const span = y1 - y0 || 1
  const out = new Float32Array(uv.count * 2)
  for (let i = 0; i < uv.count; i++) {
    let t = (pos.getY(i) - y0) / span
    t = Math.min(1, Math.max(0, t))
    out[i * 2] = uv.getX(i)
    out[i * 2 + 1] = flip ? 1 - t : t
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2))
  return g
}

/* ─────────────────────── hard-faceted loft ────────────────────────── */

export interface Ring {
  y: number
  /** Section points in the XZ plane: x → x, y → z. */
  pts: THREE.Vector2[]
  /** Explicit v coordinate, else normalised ring index. */
  v?: number
  /** Rotation of this ring about Y, radians. */
  rot?: number
}

export interface LoftOpts {
  capTop?: boolean
  capBottom?: boolean
}

/**
 * Lofts a stack of same-cardinality sections into a *non-indexed* mesh, so
 * computeVertexNormals() lands a normal per face: every arris stays a hard
 * laser-cut edge instead of being rounded away by smooth shading.
 */
export const loft = (rings: Ring[], o: LoftOpts = {}): THREE.BufferGeometry => {
  const n = rings[0].pts.length
  const pos: number[] = []
  const uv: number[] = []

  const uTable = rings.map((ring) => {
    const acc: number[] = [0]
    for (let i = 1; i <= n; i++) {
      const a = ring.pts[i - 1]
      const b = ring.pts[i % n]
      acc.push(acc[i - 1] + Math.hypot(b.x - a.x, b.y - a.y))
    }
    return acc
  })

  const vTable = rings.map((r, i) => r.v ?? i / Math.max(1, rings.length - 1))

  const pt = (ri: number, si: number): THREE.Vector3 => {
    const r = rings[ri]
    const p = r.pts[si % n]
    const rot = r.rot ?? 0
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    return new THREE.Vector3(p.x * c - p.y * s, r.y, p.x * s + p.y * c)
  }
  const uOf = (ri: number, si: number): number => uTable[ri][si] / (uTable[ri][n] || 1)

  const push = (a: THREE.Vector3, ua: number, va: number, b: THREE.Vector3, ub: number, vb: number, c: THREE.Vector3, uc: number, vc: number): void => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    uv.push(ua, va, ub, vb, uc, vc)
  }

  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let si = 0; si < n; si++) {
      const A = pt(ri, si)
      const B = pt(ri, si + 1)
      const C = pt(ri + 1, si + 1)
      const D = pt(ri + 1, si)
      const uA = uOf(ri, si)
      const uB = uOf(ri, si + 1)
      const uC = uOf(ri + 1, si + 1)
      const uD = uOf(ri + 1, si)
      /* outward winding for a section ordered counter-clockwise in XZ */
      push(A, uA, vTable[ri], C, uC, vTable[ri + 1], B, uB, vTable[ri])
      push(A, uA, vTable[ri], D, uD, vTable[ri + 1], C, uC, vTable[ri + 1])
    }
  }

  const capFan = (ri: number, up: boolean): void => {
    const ring = rings[ri]
    let cx = 0
    let cz = 0
    for (const p of ring.pts) {
      cx += p.x
      cz += p.y
    }
    cx /= n
    cz /= n
    const centre = new THREE.Vector3(cx, ring.y, cz)
    const R = Math.max(1e-5, ...ring.pts.map((p) => Math.hypot(p.x - cx, p.y - cz)))
    const uvOf = (p: THREE.Vector3): [number, number] => [0.5 + (p.x - cx) / (2 * R), 0.5 + (p.z - cz) / (2 * R)]
    for (let si = 0; si < n; si++) {
      const A = pt(ri, si)
      const B = pt(ri, si + 1)
      const [ua, va] = uvOf(A)
      const [ub, vb] = uvOf(B)
      const [uc, vc] = uvOf(centre)
      if (up) push(centre, uc, vc, B, ub, vb, A, ua, va)
      else push(centre, uc, vc, A, ua, va, B, ub, vb)
    }
  }

  if (o.capBottom !== false) capFan(0, false)
  if (o.capTop !== false) capFan(rings.length - 1, true)

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/**
 * A polygon section in the XZ plane with a face aimed at `faceAt` (radians,
 * measured from +X toward +Z) — so `faceAt = Math.PI/2` puts a flat facet
 * dead ahead of the camera and a label can sit on it without bending.
 */
export const polySection = (
  sides: number,
  apothem: number,
  opt: { faceAt?: number; chamfer?: number; scale?: number } = {},
): THREE.Vector2[] => {
  const faceAt = opt.faceAt ?? Math.PI / 2
  const step = (Math.PI * 2) / sides
  const k = opt.scale ?? 1
  const cham = Math.min(0.45, Math.max(0, opt.chamfer ?? 0)) * step * 0.5
  /* the circumradius is solved from the *chamfered* face chord, so `apothem`
     stays the true distance to each flat facet and labels can sit on it */
  const R = apothem / Math.cos(step / 2 - cham)
  const pts: THREE.Vector2[] = []
  for (let i = 0; i < sides; i++) {
    const faceAngle = faceAt + i * step
    if (cham > 0) {
      const a = faceAngle - step / 2 + cham
      const b = faceAngle + step / 2 - cham
      pts.push(new THREE.Vector2(Math.cos(a) * R * k, Math.sin(a) * R * k))
      pts.push(new THREE.Vector2(Math.cos(b) * R * k, Math.sin(b) * R * k))
    } else {
      const a = faceAngle + step / 2
      pts.push(new THREE.Vector2(Math.cos(a) * R * k, Math.sin(a) * R * k))
    }
  }
  return pts
}

/** Scalloped ring section — the silhouette of a moulded or knurled grip. */
export const knurlSection = (r: number, teeth: number, depth: number, samples = 12): THREE.Vector2[] => {
  const count = teeth * samples
  const pts: THREE.Vector2[] = []
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2
    const s = Math.abs(Math.sin(a * teeth * 0.5))
    pts.push(new THREE.Vector2(Math.cos(a) * (r - depth * (1 - s)), Math.sin(a) * (r - depth * (1 - s))))
  }
  return pts
}

/* ─────────────────────────── primitives ───────────────────────────── */

/** Open-ended cylinder band: u runs once around, v top→bottom. */
export const band = (r: number, h: number, seg = 96, rBottom = r): THREE.CylinderGeometry =>
  new THREE.CylinderGeometry(r, rBottom, h, seg, 1, true)

/** Flat printable panel in the XY plane, facing +Z. */
export const panel = (w: number, h: number, segX = 1, segY = 1): THREE.PlaneGeometry => new THREE.PlaneGeometry(w, h, segX, segY)

/** A quarter-ellipse dome, closed on the underside. */
export const dome = (r: number, height: number, seg = 48, steps = 10): THREE.LatheGeometry => {
  const pts: Profile = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    pts.push([Math.sin(t * Math.PI * 0.5) * r, height * (1 - Math.cos(t * Math.PI * 0.5))])
  }
  pts.unshift([0, 0])
  return lathe(pts, seg)
}

/** Torus, upright around Y. */
export const ring = (radius: number, tube: number, seg = 64, radial = 10): THREE.TorusGeometry =>
  new THREE.TorusGeometry(radius, tube, radial, seg)

/** Crescent weld seam: a shallow torus squashed into the surface. */
export const weldSeam = (radius: number, tube = 0.0009, seg = 96): THREE.TorusGeometry => {
  const g = new THREE.TorusGeometry(radius, tube, 8, seg)
  g.rotateX(Math.PI / 2)
  return g
}

export const merge = (geos: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const flat = geos.map((g) => (g.getIndex() ? g.toNonIndexed() : g))
  const merged = mergeGeometries(flat, false)
  if (!merged) throw new Error('geometry merge failed')
  return merged
}

/** Box translated so its centre sits at (x,y,z). */
export const boxAt = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(x, y, z)
  return g
}

/** Hollow, sharp-cornered tray: bottom + four walls. The rigid-box primitive. */
export const tray = (w: number, h: number, d: number, wall: number, bottom: number): THREE.BufferGeometry => {
  const hw = w / 2
  const hd = d / 2
  const wallH = h - bottom
  const wallY = bottom + wallH / 2
  return merge([
    boxAt(w, bottom, d, 0, bottom / 2, 0),
    boxAt(wall, wallH, d, -hw + wall / 2, wallY, 0),
    boxAt(wall, wallH, d, hw - wall / 2, wallY, 0),
    boxAt(w - wall * 2, wallH, wall, 0, wallY, -hd + wall / 2),
    boxAt(w - wall * 2, wallH, wall, 0, wallY, hd - wall / 2),
  ])
}

/**
 * A rectangular sheet with a torn upper edge. Returns geometry in the XY plane
 * (origin at the sheet's bottom edge centre) so it can be hinged about X.
 */
export const tornSheet = (w: number, h: number, seed: number | string, depth = 0.0012): THREE.ExtrudeGeometry => {
  let a = 0
  const next = (): number => {
    a = (a * 1664525 + 1013904223) >>> 0
    return a / 4294967296
  }
  const s = typeof seed === 'string' ? seed.length * 977 + 13 : seed
  a = Math.imul(s, 2654435761) >>> 0

  const shape = new THREE.Shape()
  shape.moveTo(-w / 2, 0)
  shape.lineTo(w / 2, 0)
  shape.lineTo(w / 2, h * 0.62)
  const tears = 7
  for (let i = 1; i <= tears; i++) {
    const t = 1 - i / tears
    const x = -w / 2 + w * t
    const y = h * (0.62 + 0.3 * (0.35 + next() * 0.65)) + (next() - 0.5) * h * 0.06
    shape.lineTo(x, y)
  }
  shape.lineTo(-w / 2, h * 0.9)
  shape.lineTo(-w / 2, 0)
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 })
  return g
}

/** Flat capsule half: hemisphere + straight wall, closed at the seam. */
export const capsuleHalf = (r: number, cyl: number, seg = 64, down = true): THREE.LatheGeometry => {
  const steps = 12
  const pts: Profile = []
  if (down) {
    pts.push([0.00002, 0])
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      pts.push([Math.sin(t * Math.PI * 0.5) * r, r * (1 - Math.cos(t * Math.PI * 0.5))])
    }
    pts.push([r, r + cyl])
    pts.push([0.00002, r + cyl])
  } else {
    pts.push([0.00002, 0])
    pts.push([r, 0])
    pts.push([r, cyl])
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      pts.push([Math.cos((t * Math.PI) / 2) * r, cyl + Math.sin((t * Math.PI) / 2) * r])
    }
  }
  return lathe(pts, seg)
}

/** Small shallow pocket dome for a blister cavity. */
export const pocketDome = (r: number, height: number, seg = 24): THREE.LatheGeometry => {
  const pts: Profile = [[0.00002, 0], [r, 0]]
  for (let i = 1; i <= 6; i++) {
    const t = i / 6
    pts.push([r * Math.cos((t * Math.PI) / 2), height * Math.sin((t * Math.PI) / 2)])
  }
  pts.push([0.00002, height])
  return lathe(pts, seg)
}

/** Crimped foil border: a run of shallow triangular teeth along one edge. */
export const crimpEdge = (length: number, toothW: number, height: number, depth: number): THREE.BufferGeometry => {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.lineTo(length, 0)
  let x = length
  let up = true
  while (x > 0) {
    x -= toothW
    shape.lineTo(Math.max(0, x + toothW * 0.5), up ? height : height * 0.75)
    shape.lineTo(Math.max(0, x), depth)
    up = !up
  }
  shape.lineTo(0, 0)
  return new THREE.ExtrudeGeometry(shape, { depth: 0.0006, bevelEnabled: false, curveSegments: 1 })
}

/** Ring of vertical grip ribs, merged into one draw call. */
export const gripRibs = (radius: number, height: number, count: number, ribW: number, ribD: number): THREE.BufferGeometry => {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2
    const g = new THREE.BoxGeometry(ribW, height, ribD)
    g.translate(0, 0, radius)
    g.rotateY(-a)
    parts.push(g)
  }
  return merge(parts)
}

/** Bends a flat sheet (XY plane) around a cylinder of `radius`. */
export const bendAroundY = (g: THREE.BufferGeometry, radius: number): THREE.BufferGeometry => {
  const pos = g.getAttribute('position')
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.set(pos.getX(i), pos.getY(i), pos.getZ(i))
    const theta = p.x / radius
    const r = radius + p.z
    pos.setXYZ(i, Math.sin(theta) * r, p.y, Math.cos(theta) * r)
  }
  pos.needsUpdate = true
  g.computeVertexNormals()
  return g
}
