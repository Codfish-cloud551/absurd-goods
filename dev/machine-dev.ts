/**
 * dev harness for the machine module — not part of the shipped app.
 * Boots the frozen stage, drops in the dispensary unit, prints real
 * renderer.info numbers, and frames five inspection views.
 */
import '@fontsource-variable/archivo/index.css'
import '@fontsource/jetbrains-mono/400.css'
import * as THREE from 'three'
import { createStage } from '../src/core/renderer'
import { buildVendingMachine } from '../src/machine/machine'
import { PRODUCTS_ORDERED } from '../src/data/catalog'

const canvas = document.getElementById('stage') as HTMLCanvasElement
const diag = document.getElementById('diag') as HTMLElement

const stage = createStage(canvas)
stage.resize()
stage.scene.background = new THREE.Color('#E8E6DF')

/* ── studio environment so metal actually behaves like metal ── */
const pmrem = new THREE.PMREMGenerator(stage.renderer)
{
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

/* ── studio floor + contact shadow ── */
{
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshStandardMaterial({ color: new THREE.Color('#E8E6DF'), roughness: 0.82, metalness: 0 }),
  )
  floor.rotation.x = -Math.PI / 2
  stage.scene.add(floor)

  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 126)
  g.addColorStop(0, 'rgba(16,16,16,0.42)')
  g.addColorStop(0.55, 'rgba(16,16,16,0.16)')
  g.addColorStop(1, 'rgba(16,16,16,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 1.9),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.002
  stage.scene.add(shadow)
}

/* ── the machine ── */
const machine = buildVendingMachine()
stage.scene.add(machine.root)

/* ── product stand-ins on every anchor (frozen export if it is healthy) ── */
const placeProducts = (build: ((id: (typeof PRODUCTS_ORDERED)[number]['id']) => { root: THREE.Object3D }) | null): void => {
  for (const spec of PRODUCTS_ORDERED) {
    const slot = machine.slotAt(spec.shelf, spec.slot)
    if (build) {
      const product = build(spec.id)
      product.root.position.copy(slot.anchor)
      stage.scene.add(product.root)
    } else {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.16, 0.09),
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#B9BEC5'), roughness: 0.4, metalness: 0.6 }),
      )
      mesh.position.copy(slot.anchor).add(new THREE.Vector3(0, 0.08, 0))
      stage.scene.add(mesh)
    }
  }
}

/* ── views ── */
const VIEWS: Record<string, { pos: [number, number, number]; at: [number, number, number]; fov: number }> = {
  overview: { pos: [2.6, 1.9, 3.5], at: [0, 1.1, 0], fov: 30 },
  vitrine: { pos: [0.42, 1.62, 1.5], at: [-0.26, 1.45, 0.24], fov: 34 },
  fascia: { pos: [1.02, 1.42, 1.16], at: [0.39, 1.33, 0.34], fov: 34 },
  lcd: { pos: [0.63, 1.79, 0.72], at: [0.39, 1.7, 0.36], fov: 26 },
  chute: { pos: [-0.62, 0.92, 1.42], at: [-0.26, 0.52, 0.36], fov: 34 },
  side: { pos: [-1.85, 1.3, 1.05], at: [-0.62, 1.12, -0.04], fov: 36 },
}

const applyView = (name: string): void => {
  const v = VIEWS[name] ?? VIEWS.overview
  stage.camera.fov = v.fov
  stage.camera.updateProjectionMatrix()
  stage.camera.position.set(...v.pos)
  stage.camera.lookAt(new THREE.Vector3(...v.at))
  document.querySelectorAll('#views button').forEach((b) => {
    b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.view === name))
  })
}

document.querySelectorAll('#views button').forEach((b) => {
  b.addEventListener('click', () => applyView((b as HTMLElement).dataset.view ?? 'overview'))
})
// the hash is the reliable driver when the tab is shared with other agents
const fromHash = (): void => applyView(window.location.hash.replace('#', '') || 'overview')
window.addEventListener('hashchange', fromHash)
fromHash()

/* ── diagnostics ── */
const anchors = machine.slots
  .map((s) => `  shelf ${s.shelf} slot ${s.slot}  ${s.anchor.x.toFixed(3)} ${s.anchor.y.toFixed(3)} ${s.anchor.z.toFixed(3)}`)
  .join('\n')

const report = (): void => {
  const info = stage.renderer.info
  // machine in isolation: same environment, no floor / shadow / stand-in products
  const probe = new THREE.Scene()
  probe.environment = stage.scene.environment
  probe.add(machine.root)
  stage.renderer.render(probe, stage.camera)
  const soloCalls = info.render.calls
  const soloTris = info.render.triangles
  stage.scene.add(machine.root)
  stage.renderer.render(stage.scene, stage.camera)

  const b = machine.bounds
  let meshes = 0
  machine.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++ })
  diag.textContent = [
    `dispensary unit ag-001 — ${meshes} meshes / ${machine.slots.length} slots / ${machine.keys.size} keys`,
    `MACHINE ONLY (renderer.info, incl. transmission pass): draw calls ${soloCalls}   triangles ${soloTris}`,
    `whole dev scene: draw calls ${info.render.calls}   triangles ${info.render.triangles}   programs ${info.programs?.length ?? 0}`,
    `bounds min ${b.min.x.toFixed(3)} ${b.min.y.toFixed(3)} ${b.min.z.toFixed(3)}`,
    `bounds max ${b.max.x.toFixed(3)} ${b.max.y.toFixed(3)} ${b.max.z.toFixed(3)}`,
    `door ${machine.door.name} open ${machine.doorOpenAngle.toFixed(2)} rad   tray ${machine.trayAnchor.toArray().map((n) => n.toFixed(3)).join(' ')}`,
    `printer mouth ${machine.printerMouth.position.toArray().map((n) => n.toFixed(3)).join(' ')}`,
    'slot anchors (machine-local):',
    anchors,
  ].join('\n')
}

stage.start()
requestAnimationFrame(() => requestAnimationFrame(report))

window.addEventListener('resize', () => {
  stage.resize()
  applyView((document.querySelector('#views button[aria-pressed="true"]') as HTMLElement)?.dataset.view ?? 'overview')
})

machine.lcd.setLines(['ABSURD GOODS', 'AG-001  READY', 'SELECT ITEM', 'CREDIT  € 0.00'])

void (async () => {
  try {
    const mod = await import('../src/products/index')
    placeProducts((id) => mod.buildProduct(id))
  } catch (err) {
    placeProducts(null)
    // eslint-disable-next-line no-console
    console.info('[machine-dev] products module unavailable, using blocks', err)
  }
  requestAnimationFrame(report)
})()
