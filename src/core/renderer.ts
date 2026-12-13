/**
 * ABSURD GOODS® — THE STUDIO
 *
 * A warm photographic cyclorama the machine is shot in: procedural HDR
 * environment (soft-boxes + graded dome), a three-light rig that casts the
 * only hard shadow in the frame, a graded backdrop that cross-fades for the
 * campaign, and a contact-occlusion pass under the subject.
 *
 * The render loop only renders. Camera motion is driven by the flow module
 * through `CameraRig.update(dt)`.
 */
import * as THREE from 'three'
import gsap from 'gsap'
import type { Stage, StageOptions } from '../types'
import {
  markProp,
  isPlausibleSubject,
  makeContactTexture,
  makeGroundTexture,
  makeWallTexture,
  nominalSubjectBox,
  subjectBox,
  buildEnvironment,
  SKIN,
  type EnvBuild,
  type EnvPreset,
} from './env'

export interface StageStats {
  fps: number
  frameMs: number
  pixelRatio: number
  drawCalls: number
  triangles: number
}

export type StageExtended = Stage & {
  /** Optional: hand the machine root over for exact shadow/contact fitting. */
  setSubject(object: THREE.Object3D | null): void
  /** Renders one frame synchronously (pixel sampling / export tooling). */
  renderOnce(): void
  stats(): StageStats
  readonly environmentPreset: EnvPreset
}

/* pixel-ratio ladder, stepped down when the frame budget is blown.
   The rungs below 1 let a DPR-1 machine trade a little softness for frame
   time; the canvas CSS box is untouched, only the backing store shrinks. */
const PR_LADDER = [2, 1.5, 1.25, 1, 0.85, 0.75] as const
const STEP_DOWN_MS = 22
const STEP_UP_MS = 12.5
const SAMPLE_FRAMES = 30
const COOLDOWN_FRAMES = 20

/**
 * ACES rolls a 1.0 white down to ≈0.8, so the backdrop tint is pre-brightened
 * to land on the page colour #E8E6DF instead of a grey step next to the UI.
 */
const BACKDROP_GAIN = 1.3
const GROUND_GAIN = 1.55

const reducedMotion = (): boolean => {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export const createStage = (canvas: HTMLCanvasElement, options?: StageOptions): StageExtended => {
  const calm = reducedMotion()

  /* ───────────────────────── renderer ───────────────────────── */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
  })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.setClearColor(new THREE.Color(SKIN.bone), 1)

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(SKIN.bone)
  const fog = new THREE.Fog(new THREE.Color(SKIN.bone), 12, 48)
  scene.fog = fog
  scene.environmentIntensity = 0.62

  const camera = new THREE.PerspectiveCamera(27, 1, 0.08, 160)
  camera.position.set(4.1, 2.5, 4.9)
  camera.lookAt(0, 1.15, 0)
  /* the rig reaches the scene + canvas through camera.parent */
  scene.add(camera)

  /* ───────────────────────── backdrop ──────────────────────── */
  const wallTex = makeWallTexture(true, aniso)
  const wallGeo = new THREE.CylinderGeometry(17, 17, 30, 72, 1, true)
  const wallMat = new THREE.MeshBasicMaterial({
    map: wallTex,
    side: THREE.BackSide,
    depthWrite: false,
  })
  const wall = new THREE.Mesh(wallGeo, wallMat)
  wall.position.y = 13
  markProp(wall)
  scene.add(wall)

  const groundTex = makeGroundTexture(aniso)
  const groundGeo = new THREE.PlaneGeometry(40, 40)
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    color: new THREE.Color(SKIN.bone),
    roughness: 0.72,
    metalness: 0,
  })
  const ground = new THREE.Mesh(groundGeo, groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  markProp(ground)
  scene.add(ground)

  /* contact occlusion — multiply-blended, so white never shows an edge */
  const contactTex = makeContactTexture(aniso)
  const contactGeo = new THREE.PlaneGeometry(1, 1)
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.MultiplyBlending,
    toneMapped: false,
  })
  const contact = new THREE.Mesh(contactGeo, contactMat)
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.004
  markProp(contact)
  scene.add(contact)

  /* backdrop tint state (linear) */
  const bg = { r: 0, g: 0, b: 0 }
  const pageColor = new THREE.Color(SKIN.bone)
  bg.r = pageColor.r
  bg.g = pageColor.g
  bg.b = pageColor.b

  const bgColor = new THREE.Color(SKIN.bone)
  scene.background = bgColor
  const tint = new THREE.Color()
  const syncBackdrop = (): void => {
    tint.setRGB(bg.r, bg.g, bg.b)
    bgColor.copy(tint)
    renderer.setClearColor(tint, 1)
    wallMat.color.copy(tint).multiplyScalar(BACKDROP_GAIN)
    fog.color.copy(tint).multiplyScalar(BACKDROP_GAIN)
    groundMat.color.copy(tint).multiplyScalar(GROUND_GAIN)
  }
  syncBackdrop()

  /* ─────────────────────────── lights ────────────────────────── */
  const key = new THREE.DirectionalLight(0xfff0dc, 2.5)
  key.castShadow = true
  /* the shadow camera is fitted to a ~1.3 m subject: 1024 keeps ~2 mm/texel,
     which is finer than the contact texture, at a quarter of the depth fill */
  /* the shadow camera is fitted to a ~1.3 m subject: 1024 keeps ~2 mm/texel,
     which is finer than the contact texture, at a quarter of the depth fill */
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.012
  key.shadow.camera.near = 0.5
  key.shadow.camera.far = 40
  scene.add(key)
  const keyTarget = new THREE.Object3D()
  markProp(keyTarget)
  scene.add(keyTarget)
  key.target = keyTarget

  const fill = new THREE.DirectionalLight(0xdfe6f7, 0.85)
  scene.add(fill)
  const fillTarget = new THREE.Object3D()
  markProp(fillTarget)
  scene.add(fillTarget)
  fill.target = fillTarget

  const rim = new THREE.DirectionalLight(0xcfe0ff, 2.0)
  scene.add(rim)
  const rimTarget = new THREE.Object3D()
  markProp(rimTarget)
  scene.add(rimTarget)
  rim.target = rimTarget

  /* ─────────────────── subject-derived fitting ──────────────── */
  let explicitSubject: THREE.Object3D | null = null
  let framed = false
  const subjectSphere = new THREE.Sphere()
  const subjectCenter = new THREE.Vector3()
  const boxSize = new THREE.Vector3()

  /* the three light directions, replaced by whichever preset is active */
  const keyDir = new THREE.Vector3(-0.55, 1.25, 0.95).normalize()
  const fillDir = new THREE.Vector3(1.15, 0.45, 1.0).normalize()
  const rimDir = new THREE.Vector3(0.85, 1.0, -1.35).normalize()

  const measure = (): THREE.Box3 | null => {
    const box = explicitSubject
      ? new THREE.Box3().setFromObject(explicitSubject)
      : subjectBox(scene)
    if (!isPlausibleSubject(box)) return null
    return box
  }

  const placeRig = (box: THREE.Box3, fitShadow: boolean): void => {
    box.getBoundingSphere(subjectSphere)
    subjectCenter.copy(subjectSphere.center)
    const radius = Math.max(0.35, subjectSphere.radius)
    const reach = radius * 4.2

    key.position.copy(subjectCenter).addScaledVector(keyDir, reach)
    keyTarget.position.copy(subjectCenter)
    fill.position.copy(subjectCenter).addScaledVector(fillDir, reach)
    fillTarget.position.copy(subjectCenter)
    rim.position.copy(subjectCenter).addScaledVector(rimDir, reach)
    rimTarget.position.copy(subjectCenter)

    if (fitShadow) {
      const ext = radius * 1.22 + 0.22
      const sc = key.shadow.camera
      sc.left = -ext
      sc.right = ext
      sc.top = ext
      sc.bottom = -ext
      sc.near = 0.35
      sc.far = reach + radius * 4
      sc.updateProjectionMatrix()
      key.shadow.normalBias = Math.max(0.004, radius * 0.006)
      key.shadow.bias = -0.00035
    }

    box.getSize(boxSize)
    contact.position.x = subjectCenter.x
    contact.position.z = subjectCenter.z
    contact.scale.set(Math.max(0.6, boxSize.x * 1.45), Math.max(0.6, boxSize.z * 1.8), 1)
  }

  const refit = (): void => {
    const box = measure()
    if (!box) {
      placeRig(nominalSubjectBox(), true)
      return
    }
    const size = box.getSize(boxSize)
    placeRig(box, true)
    if (size.y > 0.4) framed = true
  }
  refit()

  /* ──────────────────── environment pipeline ────────────────── */
  let pmrem: THREE.PMREMGenerator | null = null
  const envCache = new Map<EnvPreset, EnvBuild>()
  const lightFade = { key: key.intensity, fill: fill.intensity, rim: rim.intensity, env: scene.environmentIntensity }
  let preset: EnvPreset = 'warm'
  let disposed = false

  const applyLightFade = (): void => {
    key.intensity = lightFade.key
    fill.intensity = lightFade.fill
    rim.intensity = lightFade.rim
    scene.environmentIntensity = lightFade.env
  }

  const ensureEnv = (which: EnvPreset): EnvBuild => {
    const cached = envCache.get(which)
    if (cached) return cached
    if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer)
    const build = buildEnvironment(pmrem, which, aniso)
    envCache.set(which, build)
    return build
  }

  const setEnvironment = (which: EnvPreset): void => {
    if (disposed) return
    const build = ensureEnv(which)
    preset = which
    scene.environment = build.texture
    const rig = build.rig
    keyDir.copy(rig.key.dir)
    fillDir.copy(rig.fill.dir)
    rimDir.copy(rig.rim.dir)
    key.color.copy(rig.key.color)
    fill.color.copy(rig.fill.color)
    rim.color.copy(rig.rim.color)
    const box = measure() ?? nominalSubjectBox()
    placeRig(box, false)

    gsap.killTweensOf(lightFade)
    if (calm) {
      lightFade.key = rig.key.intensity
      lightFade.fill = rig.fill.intensity
      lightFade.rim = rig.rim.intensity
      lightFade.env = rig.environmentIntensity
      applyLightFade()
      return
    }
    gsap.to(lightFade, {
      key: rig.key.intensity,
      fill: rig.fill.intensity,
      rim: rig.rim.intensity,
      env: rig.environmentIntensity,
      duration: 0.55,
      ease: 'power2.inOut',
      onUpdate: applyLightFade,
    })
  }

  /* warm is the house look — build it now, prewarm cool when idle */
  setEnvironment('warm')

  const prewarm = (): void => {
    if (disposed) return
    ensureEnv('cool')
  }
  const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => number })
    .requestIdleCallback
  if (typeof idle === 'function') idle(prewarm)
  else window.setTimeout(prewarm, 1200)

  /* ────────────────────── backdrop cross-fade ────────────────── */
  const setBackground = (hex: string, fadeMs = 720): void => {
    const target = new THREE.Color(hex)
    const dur = calm ? 0 : Math.max(0, fadeMs) / 1000
    gsap.killTweensOf(bg)
    if (dur <= 0) {
      bg.r = target.r
      bg.g = target.g
      bg.b = target.b
      syncBackdrop()
      return
    }
    gsap.to(bg, { r: target.r, g: target.g, b: target.b, duration: dur, ease: 'power2.inOut', onUpdate: syncBackdrop })
  }

  /* ────────────────────── adaptive resolution ────────────────── */
  const devicePr = (): number => Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 2)
  const ceilingIndex = (): number => {
    const max = devicePr()
    for (let i = 0; i < PR_LADDER.length; i++) if (PR_LADDER[i] <= max + 1e-6) return i
    return PR_LADDER.length - 1
  }
  let prIndex = ceilingIndex()
  let stepUps = 0
  let sinceChange = 0
  let accMs = 0
  let accFrames = 0
  let frameMs = 16.7
  let fps = 60

  let cssW = 1
  let cssH = 1

  const applyPixelRatio = (): void => {
    renderer.setPixelRatio(PR_LADDER[prIndex])
    renderer.setSize(cssW, cssH, false)
  }

  const resize = (): void => {
    const parent = canvas.parentElement
    const w = canvas.clientWidth || (parent ? parent.clientWidth : 0) || window.innerWidth
    const h = canvas.clientHeight || (parent ? parent.clientHeight : 0) || window.innerHeight
    cssW = Math.max(1, Math.floor(w))
    cssH = Math.max(1, Math.floor(h))
    /* a monitor/DPR change may lower the ceiling; a step-down never raises us */
    if (PR_LADDER[prIndex] > devicePr() + 1e-6) prIndex = ceilingIndex()
    applyPixelRatio()
    camera.aspect = cssW / cssH
    camera.updateProjectionMatrix()
  }

  const tune = (): void => {
    if (frameMs > STEP_DOWN_MS && prIndex < PR_LADDER.length - 1 && sinceChange > COOLDOWN_FRAMES) {
      prIndex += 1
      sinceChange = 0
      applyPixelRatio()
    } else if (
      frameMs < STEP_UP_MS &&
      stepUps < 1 &&
      prIndex > ceilingIndex() &&
      sinceChange > 180
    ) {
      prIndex -= 1
      stepUps += 1
      sinceChange = 0
      applyPixelRatio()
    }
  }

  /* ─────────────────────────── loop ──────────────────────────── */
  let raf = 0
  let running = false
  let last = 0
  let fitTick = 0

  const renderFrame = (): void => {
    if (!framed) {
      if (fitTick++ % 12 === 0) refit()
    }
    renderer.render(scene, camera)
  }

  const tick = (now: number): void => {
    if (!running) return
    raf = requestAnimationFrame(tick)
    const dt = last > 0 ? (now - last) / 1000 : 1 / 60
    last = now
    if (dt > 0.001 && dt < 0.2) {
      accMs += dt * 1000
      accFrames += 1
      sinceChange += 1
      if (accFrames >= SAMPLE_FRAMES) {
        frameMs = accMs / accFrames
        fps = Math.round(1000 / frameMs)
        accMs = 0
        accFrames = 0
        tune()
      }
    }
    renderFrame()
  }

  const start = (): void => {
    if (running || disposed) return
    running = true
    last = 0
    raf = requestAnimationFrame(tick)
  }

  const stop = (): void => {
    running = false
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    last = 0
  }

  /* ────────────────────── context + resize hooks ─────────────── */
  const onLost = (event: Event): void => {
    event.preventDefault()
    stop()
  }
  const onRestored = (): void => {
    resize()
    refit()
    start()
    options?.onContextRestore?.()
  }
  canvas.addEventListener('webglcontextlost', onLost, false)
  canvas.addEventListener('webglcontextrestored', onRestored, false)

  let resizeRaf = 0
  const scheduleResize = (): void => {
    if (resizeRaf) return
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0
      resize()
    })
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null
  ro?.observe(canvas)
  window.addEventListener('resize', scheduleResize, { passive: true })

  resize()

  /* ─────────────────────────── public ────────────────────────── */
  const setSubject = (object: THREE.Object3D | null): void => {
    explicitSubject = object
    framed = false
    refit()
  }

  const renderOnce = (): void => {
    refit()
    renderer.render(scene, camera)
  }

  const dispose = (): void => {
    if (disposed) return
    disposed = true
    stop()
    if (resizeRaf) cancelAnimationFrame(resizeRaf)
    canvas.removeEventListener('webglcontextlost', onLost, false)
    canvas.removeEventListener('webglcontextrestored', onRestored, false)
    window.removeEventListener('resize', scheduleResize)
    ro?.disconnect()
    gsap.killTweensOf(lightFade)
    gsap.killTweensOf(bg)
    for (const build of envCache.values()) build.dispose()
    envCache.clear()
    pmrem?.dispose()
    pmrem = null
    wallGeo.dispose()
    wallMat.dispose()
    wallTex.dispose()
    groundGeo.dispose()
    groundMat.dispose()
    groundTex.dispose()
    contactGeo.dispose()
    contactMat.dispose()
    contactTex.dispose()
    scene.environment = null
    renderer.dispose()
  }

  const stage: StageExtended = {
    renderer,
    scene,
    camera,
    setEnvironment,
    setBackground,
    start,
    stop,
    resize,
    dispose: () => dispose(),
    setSubject,
    renderOnce,
    stats: () => ({
      fps,
      frameMs,
      pixelRatio: renderer.getPixelRatio(),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    }),
    get environmentPreset() {
      return preset
    },
  }

  /* handshake for the camera rig: it only receives the camera */
  scene.userData.__stage = { canvas, renderer, stage }

  return stage
}
