/**
 * ABSURD GOODS® — procedural hard-surface geometry.
 *
 * Every solid in the machine is a chamfered box or an extruded prism: a raw
 * BoxGeometry produces edges that catch zero light and instantly read as
 * amateur. `chamferBox` cuts a real 45° chamfer on all 12 edges + 8 corners
 * (6 faces + 12 strips + 8 triangles = 44 triangles) so every silhouette
 * carries a bright machined highlight line.
 *
 * UVs are projected in METRES, so a texture that spans 1 m is used at a
 * physically constant scale across every merged panel.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type P3 = readonly [number, number, number]

const pushTri = (out: number[], a: P3, b: P3, c: P3, o: P3): void => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  const nx = uy * vz - uz * vy
  const ny = uz * vx - ux * vz
  const nz = ux * vy - uy * vx
  if (nx * o[0] + ny * o[1] + nz * o[2] >= 0) out.push(...a, ...b, ...c)
  else out.push(...a, ...c, ...b)
}

const pushQuad = (out: number[], a: P3, b: P3, c: P3, d: P3, o: P3): void => {
  pushTri(out, a, b, c, o)
  pushTri(out, a, c, d, o)
}

/** Planar UV in metres, projected along the dominant normal axis. */
const metricUV = (g: THREE.BufferGeometry): THREE.Float32BufferAttribute => {
  const pos = g.getAttribute('position')
  const nor = g.getAttribute('normal')
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i))
    const ay = Math.abs(nor.getY(i))
    const az = Math.abs(nor.getZ(i))
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    let u: number, v: number
    if (ax >= ay && ax >= az) { u = z; v = y }
    else if (ay >= ax && ay >= az) { u = x; v = z }
    else { u = x; v = y }
    uv[i * 2] = u
    uv[i * 2 + 1] = v
  }
  return new THREE.Float32BufferAttribute(uv, 2)
}

/**
 * Box with a flat chamfer of `c` metres on every edge and corner.
 * `uvOverride` may re-map UVs (used by the keycaps to sample a label atlas).
 */
export const chamferBox = (
  w: number,
  h: number,
  d: number,
  c = 0.004,
  uvOverride?: (nx: number, ny: number, nz: number, x: number, y: number, z: number) => [number, number],
): THREE.BufferGeometry => {
  const hx = w / 2, hy = h / 2, hz = d / 2
  const k = Math.max(0.0004, Math.min(c, hx * 0.4, hy * 0.4, hz * 0.4))
  const ix = hx - k, iy = hy - k, iz = hz - k
  const o: number[] = []

  pushQuad(o, [hx, -iy, -iz], [hx, -iy, iz], [hx, iy, iz], [hx, iy, -iz], [1, 0, 0])
  pushQuad(o, [-hx, -iy, -iz], [-hx, iy, -iz], [-hx, iy, iz], [-hx, -iy, iz], [-1, 0, 0])
  pushQuad(o, [-ix, hy, -iz], [-ix, hy, iz], [ix, hy, iz], [ix, hy, -iz], [0, 1, 0])
  pushQuad(o, [-ix, -hy, -iz], [ix, -hy, -iz], [ix, -hy, iz], [-ix, -hy, iz], [0, -1, 0])
  pushQuad(o, [-ix, -iy, hz], [ix, -iy, hz], [ix, iy, hz], [-ix, iy, hz], [0, 0, 1])
  pushQuad(o, [-ix, -iy, -hz], [-ix, iy, -hz], [ix, iy, -hz], [ix, -iy, -hz], [0, 0, -1])

  for (const sy of [1, -1]) for (const sz of [1, -1])
    pushQuad(o, [-ix, sy * hy, sz * iz], [ix, sy * hy, sz * iz], [ix, sy * iy, sz * hz], [-ix, sy * iy, sz * hz], [0, sy, sz])
  for (const sx of [1, -1]) for (const sz of [1, -1])
    pushQuad(o, [sx * hx, -iy, sz * iz], [sx * hx, iy, sz * iz], [sx * ix, iy, sz * hz], [sx * ix, -iy, sz * hz], [sx, 0, sz])
  for (const sx of [1, -1]) for (const sy of [1, -1])
    pushQuad(o, [sx * hx, sy * iy, -iz], [sx * hx, sy * iy, iz], [sx * ix, sy * hy, iz], [sx * ix, sy * hy, -iz], [sx, sy, 0])
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1])
    pushTri(o, [sx * hx, sy * iy, sz * iz], [sx * ix, sy * hy, sz * iz], [sx * ix, sy * iy, sz * hz], [sx, sy, sz])

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(o, 3))
  g.computeVertexNormals()

  if (uvOverride) {
    const pos = g.getAttribute('position')
    const nor = g.getAttribute('normal')
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      const [u, v] = uvOverride(
        nor.getX(i), nor.getY(i), nor.getZ(i),
        pos.getX(i), pos.getY(i), pos.getZ(i),
      )
      uv[i * 2] = u
      uv[i * 2 + 1] = v
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  } else {
    g.setAttribute('uv', metricUV(g))
  }
  return g
}

/**
 * Extrude a side profile given in world (z, y) along X.
 * Used for the cast-and-drafted plinth: a plain box cannot express a draft angle.
 */
export const prism = (profile: [number, number][], width: number, chamfer = 0.004): THREE.BufferGeometry => {
  const shape = new THREE.Shape()
  shape.moveTo(profile[0][0], profile[0][1])
  for (let i = 1; i < profile.length; i++) shape.lineTo(profile[i][0], profile[i][1])
  shape.closePath()
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: chamfer > 0,
    bevelThickness: chamfer,
    bevelSize: chamfer,
    bevelSegments: 1,
    curveSegments: 1,
    steps: 1,
  })
  // ExtrudeGeometry runs along +Z: rotate so the profile faces (z, y) and depth runs along X.
  g.rotateY(-Math.PI / 2)
  g.computeBoundingBox()
  const bb = g.boundingBox!
  g.translate(-(bb.min.x + bb.max.x) / 2, 0, 0)
  g.computeVertexNormals()
  return g
}

export const T = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  )

/** Accumulates geometry for one material and merges it into a single draw call. */
export class Batch {
  private parts: THREE.BufferGeometry[] = []

  add(g: THREE.BufferGeometry, m?: THREE.Matrix4): this {
    const p = (g.index ? g.toNonIndexed() : g) as THREE.BufferGeometry
    if (p !== g) g.dispose()
    if (!p.getAttribute('uv')) {
      p.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.getAttribute('position').count * 2), 2))
    }
    if (!p.getAttribute('normal')) p.computeVertexNormals()
    if (m) p.applyMatrix4(m)
    this.parts.push(p)
    return this
  }

  /** Axis-aligned chamfered panel given by its extents. */
  slab(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c = 0.004): this {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0)
    return this.add(chamferBox(w, h, d, c), T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
  }

  get size(): number { return this.parts.length }

  build(material: THREE.Material): THREE.Mesh | null {
    if (!this.parts.length) return null
    const merged = mergeGeometries(this.parts, false)
    for (const p of this.parts) p.dispose()
    this.parts = []
    if (!merged) return null
    merged.computeBoundingSphere()
    const mesh = new THREE.Mesh(merged, material)
    mesh.matrixAutoUpdate = false
    mesh.updateMatrix()
    return mesh
  }
}

/** A wire coil: helix around the local Z axis, origin at the coil's back end. */
export const helixGeometry = (
  radius: number,
  turns: number,
  pitch: number,
  wire: number,
  radialSegments = 6,
): THREE.BufferGeometry => {
  const pts: THREE.Vector3[] = []
  const steps = Math.max(12, Math.round(turns * 18))
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * turns * Math.PI * 2
    pts.push(new THREE.Vector3(Math.cos(t) * radius, Math.sin(t) * radius, (t / (Math.PI * 2)) * pitch))
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0)
  return new THREE.TubeGeometry(curve, steps, wire, radialSegments, false)
}
