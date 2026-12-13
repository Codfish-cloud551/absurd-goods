/**
 * DISPENSE / DEV — scratch harness for `src/anim/dispense.ts`. Not shipped.
 *
 * Boots the frozen stage + camera rig, builds the real machine and a real
 * product, and fires the real sequence from any shelf. Prints the beat stream
 * and the elapsed ms so the choreography can be audited from the DOM.
 *
 *   ?view=overview (camera rig) | vitrine | chute   — framing
 *   window.__dev  — CDP hooks: fire / arm / resume / state / stress
 */
import '@fontsource-variable/archivo/index.css'
import '@fontsource/jetbrains-mono/400.css'
import * as THREE from 'three'
import gsap from 'gsap'
import { createStage } from '../src/core/renderer'
import { createCameraRig } from '../src/core/camera'
import { createAudioBus } from '../src/audio/synth'
import { buildVendingMachine } from '../src/machine/machine'
import { buildProduct } from '../src/products/index'
import { runDispense, type DispenseBeat, type DispenseResult } from '../src/anim/dispense'

/* ── console audit ─────────────────────────────────────────────── */
const errsEl = document.getElementById('errs') as HTMLElement
const problems: string[] = []
const note = (kind: string, parts: unknown[]): void => {
  const text = parts
    .map((p) => (p instanceof Error ? `${p.name}: ${p.message}` : typeof p === 'object' ? JSON.stringify(p) : String(p)))
    .join(' ')
  problems.push(`${kind} ${text}`)
  errsEl.textContent = problems.slice(-8).join('\n')
}
const baseWarn = console.warn.bind(console)
const baseError = console.error.bind(console)
console.warn = (...a: unknown[]): void => { note('WARN', a); baseWarn(...a) }
console.error = (...a: unknown[]): void => { note('ERROR', a); baseError(...a) }
window.addEventListener('error', (e) => note('UNCAUGHT', [e.message]))
window.addEventListener('unhandledrejection', (e) => note('REJECTION', [String(e.reason)]))

/* ── stage + rig + machine ─────────────────────────────────────── */
const canvas = document.getElementById('stage') as HTMLCanvasElement
const logEl = document.getElementById('log') as HTMLElement

const stage = createStage(canvas)
stage.resize()

const rig = createCameraRig(stage.camera)
rig.setSubject(null)

const machine = buildVendingMachine()
stage.scene.add(machine.root)
rig.setSubject(machine.root)

const built = buildProduct('001')
machine.root.add(built.root)
built.root.position.copy(machine.slotAt(0, 0).anchor)

const audio = createAudioBus()

/* ── framing ───────────────────────────────────────────────────── */
type View = 'overview' | 'vitrine' | 'chute'
const view = (
  (new URLSearchParams(location.search).get('view') ??
    location.hash.replace('#', '') ??
    'overview') as View
)
const MANUAL: Record<'vitrine' | 'chute', { pos: [number, number, number]; at: [number, number, number]; fov: number }> = {
  /* looking in through the vitrine glass — the fall crosses this frame */
  vitrine: { pos: [0.30, 1.72, 1.22], at: [-0.32, 1.52, 0.26], fov: 38 },
  /* the chute mouth and tray, seen from the customer's side */
  chute: { pos: [-0.95, 1.10, 1.95], at: [-0.22, 0.52, 0.30], fov: 36 },
}
const manual = view === 'overview' ? null : MANUAL[view]
if (manual) {
  stage.camera.fov = manual.fov
  stage.camera.updateProjectionMatrix()
  stage.camera.position.set(...manual.pos)
  stage.camera.lookAt(new THREE.Vector3(...manual.at))
} else {
  void rig.goTo('overview', { duration: 1.2 })
}

/* ── run bookkeeping ───────────────────────────────────────────── */
interface BeatRecord { beat: DispenseBeat; t: number }
const beats: BeatRecord[] = []
let t0 = 0
let result: DispenseResult | null = null
let resolved = false
let running = false
let lastError = ''
let armMode: 'fall' | 'ready' | null = null
let armDrop = 0.1
let frozen = false
let releaseY = 0

const paint = (extra = ''): void => {
  const lines = [
    `view ${view} · shelf ${shelf} · ${running ? 'running' : resolved ? 'resolved' : 'idle'}${frozen ? ' · FROZEN' : ''}`,
    beats.map((b) => `${b.beat.padEnd(8, ' ')} ${b.t.toFixed(0).padStart(5, ' ')}ms`).join('   ') || '—',
  ]
  if (resolved) lines.push(`total ${beats.length ? beats[beats.length - 1].t.toFixed(0) : '—'}ms  →  trayWorld ${fmt(result?.trayWorld)}`)
  if (lastError) lines.push(`error ${lastError}`)
  if (extra) lines.push(extra)
  logEl.textContent = lines.join('\n')
}
const fmt = (v?: THREE.Vector3): string =>
  v ? `${v.x.toFixed(3)} ${v.y.toFixed(3)} ${v.z.toFixed(3)}` : '—'

let shelf = 0

const fire = (s: number, timeoutMs?: number): Promise<void> => {
  shelf = s
  const slot = machine.slotAt(s, 0)
  releaseY = slot.anchor.y
  machine.root.add(built.root)
  built.root.position.copy(slot.anchor)
  beats.length = 0
  result = null
  resolved = false
  running = true
  lastError = ''
  t0 = performance.now()
  paint()

  return runDispense({
    machine,
    product: built.root,
    slot: { shelf: slot.shelf, slot: slot.slot },
    audio,
    timeoutMs,
    onBeat: (beat) => {
      beats.push({ beat, t: performance.now() - t0 })
      paint()
      if (beat === 'ready' && armMode === 'ready') freeze()
    },
  })
    .then((r) => {
      result = r
      resolved = true
      running = false
      paint()
    })
    .catch((e: unknown) => {
      lastError = String(e)
      running = false
      paint()
      note('REJECT', [e])
    })
}

/* ── freeze: hold the picture so a screenshot is deterministic ─── */
const freeze = (): void => {
  if (frozen) return
  frozen = true
  gsap.globalTimeline.pause()
  paint(`frozen ${(performance.now() - t0).toFixed(0)}ms`)
}
const resume = (): void => {
  frozen = false
  armMode = null
  gsap.globalTimeline.resume()
  paint()
}

/* ── render loop ───────────────────────────────────────────────── */
let last = 0
const loop = (now: number): void => {
  requestAnimationFrame(loop)
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60
  last = now
  if (!manual && !frozen) rig.update(dt)

  if (!frozen && armMode === 'fall' && running) {
    const y = built.root.position.y
    if (y < releaseY - armDrop && y > machine.trayAnchor.y + 0.05) freeze()
  }
  stage.renderOnce()
}
requestAnimationFrame(loop)

/* ── controls ──────────────────────────────────────────────────── */
document.querySelectorAll<HTMLButtonElement>('#controls button[data-shelf]').forEach((b) => {
  b.addEventListener('click', () => {
    if (frozen) resume()
    void fire(Number(b.dataset.shelf))
  })
})

const soundBtn = document.getElementById('sound') as HTMLButtonElement
soundBtn.addEventListener('click', () => {
  const next = soundBtn.getAttribute('aria-pressed') !== 'true'
  soundBtn.setAttribute('aria-pressed', String(next))
  soundBtn.textContent = next ? 'on' : 'off'
  void audio.unlock().then(() => audio.setEnabled(next))
})

const stressBtn = document.getElementById('stress') as HTMLButtonElement
stressBtn.addEventListener('click', () => { void stress(30) })

/* cut each run short so the start/kill/hand-off paths take the load */
const stress = async (n: number): Promise<void> => {
  const before = gsap.globalTimeline.getChildren().length
  let ok = 0
  for (let i = 0; i < n; i++) {
    const p = runDispense({
      machine,
      product: built.root,
      slot: { shelf: (i % 3) as 0 | 1 | 2, slot: 0 },
      audio,
      timeoutMs: 90,
    })
    await p
    ok++
  }
  const after = gsap.globalTimeline.getChildren().length
  logEl.textContent = `stress ×${n}  resolved ${ok}/${n}  gsap children ${before} → ${after}`
}

/* ── CDP hooks ─────────────────────────────────────────────────── */
Object.assign(window, {
  __dev: {
    fire,
    arm: (m: 'fall' | 'ready', drop = 0.1) => { resume(); armMode = m; armDrop = drop },
    resume,
    stress,
    beats: (): BeatRecord[] => beats,
    state: () => ({
      view,
      shelf,
      beats,
      total: beats.length ? beats[beats.length - 1].t : 0,
      resolved,
      running,
      frozen,
      error: lastError,
      problems,
      tweens: gsap.globalTimeline.getChildren().length,
      productLocal: built.root.position.toArray(),
      door: machine.door.rotation.y,
      doorOpenAngle: machine.doorOpenAngle,
      trayWorld: result ? result.trayWorld.toArray() : null,
      declaredTotal: (beats.length ? beats[beats.length - 1].t : 0) > 0,
    }),
  },
})

window.addEventListener('resize', () => {
  stage.resize()
  if (manual) {
    stage.camera.fov = manual.fov
    stage.camera.updateProjectionMatrix()
    stage.camera.position.set(...manual.pos)
    stage.camera.lookAt(new THREE.Vector3(...manual.at))
  }
})

machine.lcd.setLines(['ABSURD GOODS', 'DISPENSE DEV', 'SHELF 0 / SLOT 0', 'AWAITING ORDER'])
paint()
