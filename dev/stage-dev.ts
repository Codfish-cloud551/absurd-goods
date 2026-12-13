/**
 * STAGE / DEV — scratch page for the `stage` module.
 * Material acceptance: chrome, paperboard, glass, metal under the studio rig.
 */
import * as THREE from 'three'
import { createStage } from '../src/core/renderer'
import { createCameraRig } from '../src/core/camera'
import { createAudioBus } from '../src/audio/synth'

/* ── console audit: everything surfaces in the DOM ─────────────── */
const alerts: string[] = []
const alertsEl = document.getElementById('alerts') as HTMLDivElement
const paintAlerts = (): void => {
  alertsEl.textContent = alerts.slice(-14).join('\n')
}
const note = (kind: string, parts: unknown[]): void => {
  const text = parts
    .map((p) => (p instanceof Error ? `${p.name}: ${p.message}` : typeof p === 'object' ? JSON.stringify(p) : String(p)))
    .join(' ')
  alerts.push(`${kind} ${text}`)
  paintAlerts()
}
const baseWarn = console.warn.bind(console)
const baseError = console.error.bind(console)
console.warn = (...args: unknown[]): void => {
  note('WARN', args)
  baseWarn(...args)
}
console.error = (...args: unknown[]): void => {
  note('ERROR', args)
  baseError(...args)
}
window.addEventListener('error', (e) => note('UNCAUGHT', [e.message]))
window.addEventListener('unhandledrejection', (e) => note('REJECTION', [String(e.reason)]))

/* ── stage + rig ───────────────────────────────────────────────── */
/* ?dpr2 fakes a HiDPI display so the adaptive ladder can be exercised here */
if (location.search.includes('dpr2')) {
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 2 })
}

const canvas = document.getElementById('stage') as HTMLCanvasElement
const stage = createStage(canvas)
const rig = createCameraRig(stage.camera)
const scene = stage.scene

/* machine blockout at CONTRACT §5 dimensions — the framing target */
const machine = new THREE.Group()
machine.name = 'machine-blockout'
const shell = new THREE.Mesh(
  new THREE.BoxGeometry(1.3, 2.3, 0.9),
  new THREE.MeshStandardMaterial({ color: '#2a2a2a', metalness: 0.4, roughness: 0.48 }),
)
shell.position.y = 1.15
shell.castShadow = true
shell.receiveShadow = true
machine.add(shell)

const glassPanel = new THREE.Mesh(
  new THREE.BoxGeometry(1.12, 1.06, 0.06),
  new THREE.MeshPhysicalMaterial({
    color: '#eef2f5',
    metalness: 0,
    roughness: 0.03,
    transmission: 0.92,
    thickness: 0.12,
    ior: 1.5,
  }),
)
glassPanel.position.set(0, 1.62, 0.44)
machine.add(glassPanel)
scene.add(machine)

stage.setSubject(machine)
rig.setSubject(machine)

/* ── materials under test ──────────────────────────────────────── */
const chromeSphere = new THREE.Mesh(
  new THREE.SphereGeometry(0.17, 64, 48),
  new THREE.MeshStandardMaterial({ color: '#dfe3e8', metalness: 1, roughness: 0.045 }),
)
chromeSphere.position.set(1.02, 0.17, 0.62)
chromeSphere.castShadow = true
scene.add(chromeSphere)

const paperBox = new THREE.Mesh(
  new THREE.BoxGeometry(0.36, 0.3, 0.26),
  new THREE.MeshStandardMaterial({ color: '#cfcabc', metalness: 0, roughness: 0.96 }),
)
paperBox.position.set(-1.02, 0.15, 0.6)
paperBox.rotation.y = 0.22
paperBox.castShadow = true
paperBox.receiveShadow = true
scene.add(paperBox)

const glassSlab = new THREE.Mesh(
  new THREE.BoxGeometry(0.46, 0.72, 0.07),
  new THREE.MeshPhysicalMaterial({
    color: '#edf1f4',
    metalness: 0,
    roughness: 0.02,
    transmission: 1,
    thickness: 0.42,
    ior: 1.52,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
  }),
)
/* sits against the bright backdrop, so transmission has something to bend */
glassSlab.position.set(-1.62, 0.42, 1.02)
glassSlab.rotation.set(-0.05, -0.28, 0.03)
glassSlab.castShadow = true
scene.add(glassSlab)

const metalCylinder = new THREE.Mesh(
  new THREE.CylinderGeometry(0.038, 0.038, 0.92, 40, 1),
  new THREE.MeshStandardMaterial({ color: '#b9bec5', metalness: 1, roughness: 0.22 }),
)
metalCylinder.position.set(-0.62, 0.46, 0.98)
metalCylinder.castShadow = true
scene.add(metalCylinder)

/* ── audio ─────────────────────────────────────────────────────── */
const bus = createAudioBus()
const soundState = document.getElementById('sound-state') as HTMLSpanElement
const soundToggle = document.getElementById('sound-toggle') as HTMLButtonElement

const enableSound = async (): Promise<void> => {
  await bus.unlock()
  bus.setEnabled(true)
  soundState.textContent = 'ON'
  soundToggle.classList.add('on')
}

/* ── readout ───────────────────────────────────────────────────── */
const readout = document.getElementById('readout') as HTMLDivElement
const envTag = document.getElementById('env-tag') as HTMLSpanElement
const probe = document.createElement('canvas')
probe.width = 96
probe.height = 54
let sampleText = '—'

const hex = (d: Uint8ClampedArray): string =>
  '#' +
  [d[0], d[1], d[2]]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()

const measurePixels = (): void => {
  stage.renderOnce()
  const ctx = probe.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, probe.width, probe.height)
  ctx.drawImage(canvas, 0, 0, probe.width, probe.height)
  const at = (x: number, y: number): string => hex(ctx.getImageData(x, y, 1, 1).data)
  sampleText = `WALL ${at(88, 8)} ${at(8, 6)} · FLOOR ${at(14, 50)} ${at(84, 50)}`
  paintReadout()
}

const shadowState = (): string => {
  const lights = scene.children.filter((c) => (c as THREE.DirectionalLight).isDirectionalLight)
  const shadowed = lights.filter((l) => (l as THREE.DirectionalLight).castShadow)
  const withMap = shadowed.filter((l) => Boolean((l as THREE.DirectionalLight).shadow.map))
  return `SHADOWMAP ${stage.renderer.shadowMap.enabled ? 'ON' : 'OFF'} / ${shadowed.length} CAST / ${withMap.length} MAP`
}

const gpuString = (() => {
  const gl = stage.renderer.getContext()
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const raw = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown'
  return raw.replace(/ANGLE \(|\)$/g, '').slice(0, 46)
})()

let frames = 0
const paintReadout = (): void => {
  const s = stage.stats()
  const c = rig.debug()
  readout.textContent = [
    `FPS ${s.fps}    FRAME ${s.frameMs.toFixed(1)}MS`,
    `PIXEL RATIO ${s.pixelRatio}   ${canvas.width}x${canvas.height}`,
    `CALLS ${s.drawCalls}   TRIANGLES ${s.triangles.toLocaleString('en-US')}`,
    `AZ ${c.azimuth.toFixed(1)}°  EL ${c.elevation.toFixed(1)}°`,
    `DIST ${c.distance.toFixed(2)}  FOV ${c.fov.toFixed(1)}`,
    `ENV ${stage.environmentPreset.toUpperCase()}  EXPOSURE 1.08  ACES`,
    sampleText,
    `AUDIO ${bus.enabled ? 'ON' : 'OFF'}  ${frames} FRAMES`,
    `GPU ${gpuString}`,
    `${shadowState()}`,
    `ALERTS ${alerts.length}`,
  ].join('\n')
  envTag.textContent = stage.environmentPreset.toUpperCase()
}

/* ── controls ──────────────────────────────────────────────────── */
const viewButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-view]'))
const goTo = (view: 'intro' | 'overview' | 'read' | 'pay'): void => {
  void rig.goTo(view, { duration: view === 'intro' ? 1.8 : 1.3 })
}

let orbitOn = true
const orbitBtn = document.getElementById('orbit-toggle') as HTMLButtonElement
const setOrbit = (on: boolean): void => {
  orbitOn = on
  rig.setOrbitEnabled(on)
  orbitBtn.textContent = on ? 'ORBIT ON' : 'ORBIT OFF'
  orbitBtn.classList.toggle('on', on)
}

const setEnv = (preset: 'warm' | 'cool'): void => {
  stage.setEnvironment(preset)
  document.getElementById('env-warm')?.classList.toggle('on', preset === 'warm')
  document.getElementById('env-cool')?.classList.toggle('on', preset === 'cool')
  paintReadout()
}

viewButtons.forEach((b) => b.addEventListener('click', () => goTo(b.dataset.view as 'intro')))
document.getElementById('focus-chrome')?.addEventListener('click', () => void rig.focusOn(chromeSphere))
document.getElementById('focus-glass')?.addEventListener('click', () => void rig.focusOn(glassSlab, { padding: 0.62 }))
document.getElementById('campaign-paper')?.addEventListener('click', () => void rig.campaignFrame(paperBox))
document.getElementById('campaign-cylinder')?.addEventListener('click', () => void rig.campaignFrame(metalCylinder))
document.getElementById('env-warm')?.addEventListener('click', () => setEnv('warm'))
document.getElementById('env-cool')?.addEventListener('click', () => setEnv('cool'))
orbitBtn.addEventListener('click', () => setOrbit(!orbitOn))
document.getElementById('measure')?.addEventListener('click', measurePixels)

Array.from(document.querySelectorAll<HTMLButtonElement>('[data-bg]')).forEach((b) =>
  b.addEventListener('click', () => stage.setBackground(b.dataset.bg as string, 700)),
)

soundToggle.addEventListener('click', () => {
  if (bus.enabled) {
    bus.setEnabled(false)
    soundState.textContent = 'OFF'
    soundToggle.classList.remove('on')
  } else {
    void enableSound()
  }
})

Array.from(document.querySelectorAll<HTMLButtonElement>('[data-voice]')).forEach((b) =>
  b.addEventListener('click', () => {
    void enableSound()
    const voice = b.dataset.voice
    if (voice === 'keypress') bus.keypress('7')
    else if (voice === 'confirm') bus.confirm()
    else if (voice === 'reject') bus.reject()
    else if (voice === 'motor') bus.motor(1400)
    else if (voice === 'drop') bus.drop()
    else if (voice === 'door-open') bus.door(true)
    else if (voice === 'door-close') bus.door(false)
    else if (voice === 'printer') bus.printer(1100)
    else if (voice === 'reveal') bus.reveal()
  }),
)

const BG_CYCLE = ['#E8E6DF', '#101010', '#2345F5', '#D5FF00', '#B9BEC5']
let bgIndex = 0

window.addEventListener('keydown', (e) => {
  switch (e.key) {
    case '1': goTo('intro'); break
    case '2': goTo('overview'); break
    case '3': goTo('read'); break
    case '4': goTo('pay'); break
    case '5': void rig.focusOn(chromeSphere); break
    case '6': void rig.focusOn(glassSlab, { padding: 0.62 }); break
    case '7': void rig.campaignFrame(paperBox); break
    case '8': void rig.campaignFrame(metalCylinder); break
    case '9': void enableSound().then(() => bus.keypress('9')); break
    case 'w': case 'W': setEnv('warm'); break
    case 'e': case 'E': setEnv('cool'); break
    case 'o': case 'O': setOrbit(!orbitOn); break
    case 'm': case 'M': measurePixels(); break
    case 'b': case 'B':
      bgIndex = (bgIndex + 1) % BG_CYCLE.length
      stage.setBackground(BG_CYCLE[bgIndex], 700)
      break
    default: break
  }
})

/* ── loop ──────────────────────────────────────────────────────── */
stage.start()
setOrbit(true)

let last = performance.now()
const tick = (now: number): void => {
  const dt = (now - last) / 1000
  last = now
  frames += 1
  rig.update(dt)
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)

window.addEventListener('resize', () => {
  stage.resize()
  rig.resize()
})

setInterval(paintReadout, 250)
setTimeout(measurePixels, 1200)
measurePixels()

/* kept for console poking */
Object.assign(window as unknown as Record<string, unknown>, {
  stage, rig, bus, scene, THREE, chromeSphere, paperBox, glassSlab, metalCylinder,
})
