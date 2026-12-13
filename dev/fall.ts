/**
 * DROP PATH / DEV — deterministic freeze of the dispense route.
 * Not shipped.
 *
 * The live sequence cannot be caught mid-fall under CDP (gsap's lag smoothing
 * caps the timeline at one frame per rendered frame, and this tab renders at
 * well under 1 fps), so this page reproduces `src/anim/dispense.ts`'s fall
 * formulas exactly and freezes the product at one sample of that route.
 *
 *   ?view=fall&shelf=0&u=0.62&product=001   frozen mid-fall
 *   ?view=chute&shelf=2&u=0.78              hatch open, seen into the duct
 *   ?view=front                             front elevation
 *
 * It also sweeps 241 samples of the route for the three extreme products and
 * prints the exact OBB z-extents, which is the clearance proof.
 */
import '@fontsource-variable/archivo/index.css'
import '@fontsource/jetbrains-mono/400.css'
import * as THREE from 'three'
import { createStage } from '../src/core/renderer'
import { buildVendingMachine } from '../src/machine/machine'
import { buildProduct } from '../src/products/index'
import type { ProductId } from '../src/types'

/* ── constants mirrored from src/machine/machine.ts (drop path) ── */
const DECK_FRONT_Z = 0.215
const CH_FRONT_Z = 0.396
const COIL_PITCH = 0.11

/* ── constants mirrored from src/anim/dispense.ts (its frozen route) ── */
const TIP_ANGLE = 0.13
const TUMBLE_ANGLE = 0.55
const TUMBLE_AXIS = new THREE.Vector3(0.94, 0.08, 0.33).normalize()

const params = new URLSearchParams(location.search)
const view = params.get('view') ?? 'fall'
const shelf = Number(params.get('shelf') ?? 0) as 0 | 1 | 2
const uFreeze = Number(params.get('u') ?? 0.62)
const productId = (params.get('product') ?? '001') as ProductId

const canvas = document.getElementById('stage') as HTMLCanvasElement
const diag = document.getElementById('diag') as HTMLElement

const stage = createStage(canvas)
stage.resize()
stage.scene.background = new THREE.Color('#E8E6DF')

/* compact studio env so metal still reads as metal */
{
  const pmrem = new THREE.PMREMGenerator(stage.renderer)
  const env = new THREE.Scene()
  env.add(new THREE.Mesh(
    new THREE.BoxGeometry(14, 14, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#6f7276'), side: THREE.BackSide }),
  ))
  const soft = (x: number, y: number, z: number, w: number, h: number, v: number): void => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide }),
    )
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    env.add(m)
  }
  soft(4, 5, 5, 7, 7, 3.4)
  soft(-6, 1.5, 2, 4, 9, 1.6)
  soft(0, 6.4, -4, 9, 5, 2.2)
  soft(0, -5, 0, 12, 12, 1.0)
  stage.scene.environment = pmrem.fromScene(env, 0.035).texture
  pmrem.dispose()
}

const machine = buildVendingMachine()
stage.scene.add(machine.root)
machine.door.rotation.y = view === 'fall' && params.get('open') !== '1' ? 0 : machine.doorOpenAngle

/* ── the route, exactly as dispense.ts computes it ── */
interface Route {
  start: THREE.Vector3
  y0: number
  z0: number
  dropH: number
  dipEnd: number
  driftX: number
  driftZ: number
  hZ: number
}

const routeFor = (anchor: THREE.Vector3, depth: number): Route => {
  const tray = machine.trayAnchor
  const y0 = anchor.y - 0.002
  const z0 = anchor.z + COIL_PITCH + 0.008
  const hZ = Math.max(0.02, depth * 0.5)
  return {
    start: anchor.clone(),
    y0,
    z0,
    dropH: Math.max(0.06, y0 - tray.y),
    dipEnd: hZ * Math.sin(TIP_ANGLE + TUMBLE_ANGLE),
    driftX: tray.x - anchor.x,
    driftZ: tray.z - z0,
    hZ,
  }
}

const poseAt = (r: Route, u: number): { p: THREE.Vector3; q: THREE.Quaternion } => {
  const s = Math.pow(u, 1.35)
  return {
    p: new THREE.Vector3(
      r.start.x + r.driftX * s,
      r.y0 - r.dropH * u * u + r.dipEnd * u,
      r.z0 + r.driftZ * u,
    ),
    q: new THREE.Quaternion().setFromAxisAngle(TUMBLE_AXIS, TIP_ANGLE + TUMBLE_ANGLE * u),
  }
}

/** Exact swept z-extents of the product's oriented box over the route. */
interface Sweep {
  id: string
  depth: number
  height: number
  minZ: number
  maxZ: number
  maxZGlazed: number
  worstY: number
}

const sweep = (obj: THREE.Object3D, id: string, shelfIdx: 0 | 1 | 2): Sweep => {
  const box = new THREE.Box3().setFromObject(obj)
  const size = box.getSize(new THREE.Vector3())
  const slot = machine.slotAt(shelfIdx, 0)
  const r = routeFor(slot.anchor, size.z)
  let minZ = Infinity
  let maxZ = -Infinity
  let maxZGlazed = -Infinity
  let worstY = 0
  const corner = new THREE.Vector3()
  for (let i = 0; i <= 240; i++) {
    const u = i / 240
    const { p, q } = poseAt(r, u)
    let cmin = Infinity
    let cmax = -Infinity
    let ymax = -Infinity
    let ymin = Infinity
    for (const cx of [box.min.x, box.max.x]) {
      for (const cy of [box.min.y, box.max.y]) {
        for (const cz of [box.min.z, box.max.z]) {
          corner.set(cx, cy, cz).applyQuaternion(q).add(p)
          cmin = Math.min(cmin, corner.z)
          cmax = Math.max(cmax, corner.z)
          ymin = Math.min(ymin, corner.y)
          ymax = Math.max(ymax, corner.y)
        }
      }
    }
    if (cmin < minZ) { minZ = cmin; worstY = p.y }
    maxZ = Math.max(maxZ, cmax)
    if (ymax > 0.99 && ymin < 2.06) maxZGlazed = Math.max(maxZGlazed, cmax)
  }
  return { id, depth: size.z, height: size.y, minZ, maxZ, maxZGlazed, worstY }
}

/* ── build the three extremes: 001 (the test product), 003 (tallest), 007 (deepest) ── */
const EXTREMES: ProductId[] = ['001', '003', '007']
const built = new Map<ProductId, ReturnType<typeof buildProduct>>()
for (const id of EXTREMES) built.set(id, buildProduct(id))

const lines: string[] = []
lines.push(`drop path · deck front edge z ${DECK_FRONT_Z.toFixed(3)} · channel ${DECK_FRONT_Z.toFixed(3)}…${CH_FRONT_Z.toFixed(3)} (depth ${(CH_FRONT_Z - DECK_FRONT_Z).toFixed(3)}) · glass plane ${CH_FRONT_Z.toFixed(3)}`)
lines.push(`anchor z ${machine.slotAt(0, 0).anchor.z.toFixed(3)} · slot x ${machine.slots.map((s) => s.anchor.x.toFixed(2)).filter((v, i) => i % 3 === 0).join(' / ')} · tray ${machine.trayAnchor.toArray().map((n) => n.toFixed(3)).join(' ')} · chute x −0.565…0.065`)

for (const id of EXTREMES) {
  const b = built.get(id)!
  const size = new THREE.Box3().setFromObject(b.root).getSize(new THREE.Vector3())
  for (const s of [0, 1, 2] as const) {
    const res = sweep(b.root, id, s)
    const rearGap = res.minZ - DECK_FRONT_Z
    const frontGap = CH_FRONT_Z - res.maxZGlazed
    lines.push(
      `${id} ${size.x.toFixed(3)}×${size.y.toFixed(3)}×${size.z.toFixed(3)} shelf ${s} · minZ ${res.minZ.toFixed(3)} (rear gap ${(rearGap * 1000).toFixed(1)} mm @y${res.worstY.toFixed(2)}) · maxZ glazed ${res.maxZGlazed.toFixed(3)} (front gap ${(frontGap * 1000).toFixed(1)} mm) ${rearGap > 0 && frontGap > 0 ? 'CLEAR' : 'CLIP'}`,
    )
  }
}

/* ── place the frozen product ── */
const shown = built.get(productId)!
machine.root.add(shown.root)
const shownBox = new THREE.Box3().setFromObject(shown.root)
const shownSize = shownBox.getSize(new THREE.Vector3())
const route = routeFor(machine.slotAt(shelf, 0).anchor, shownSize.z)
const pose = poseAt(route, uFreeze)
shown.root.position.copy(pose.p)
shown.root.quaternion.copy(pose.q)
lines.push(`frozen: product ${productId} shelf ${shelf} u ${uFreeze} → y ${pose.p.y.toFixed(3)} z ${pose.p.z.toFixed(3)} tilt ${((TIP_ANGLE + TUMBLE_ANGLE * uFreeze) * 57.2958).toFixed(1)}°`)

/* ── camera ── */
const cam = stage.camera
const aim = (pos: [number, number, number], at: [number, number, number], fov: number): void => {
  cam.fov = fov
  cam.updateProjectionMatrix()
  cam.position.set(...pos)
  cam.lookAt(new THREE.Vector3(...at))
}
if (view === 'front') {
  // near-elevation, slight azimuth so deck edges visibly terminate behind the glazing
  aim([0.32, 1.2, 3.0], [-0.22, 1.16, 0.2], 44)
} else if (view === 'chute') {
  aim([-0.84, 1.34, 1.66], [-0.25, 0.42, 0.27], 36)
} else {
  const x = pose.p.x
  aim([x + 0.62, pose.p.y + 0.22, 1.12], [x + 0.04, pose.p.y - 0.03, 0.28], 34)
}

machine.root.updateMatrixWorld(true)
stage.renderer.render(stage.scene, stage.camera)
const info = stage.renderer.info
lines.push(`renderer: draw calls ${info.render.calls} · triangles ${info.render.triangles}`)
diag.textContent = lines.join('\n')
