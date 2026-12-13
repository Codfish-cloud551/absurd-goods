/**
 * ABSURD GOODS® — STUDIO ENVIRONMENT
 *
 * Owned by the `stage` module. Builds the photographic light that the rest of
 * the installation lives in:
 *   · a procedural PMREM environment (soft-boxes + a graded cyclorama dome)
 *   · the canvas gradients for the studio backdrop and the contact shadow
 *   · the shared convention for which scene objects are "set dressing" and
 *     must never be used to frame the camera or the shadow camera.
 *
 * Everything here is disposable: nothing allocates GPU memory that is not
 * reachable from the returned handles.
 */
import * as THREE from 'three'

/* ────────────────────────── palette ─────────────────────────── */

const readVar = (name: string, fallback: string): string => {
  if (typeof document === 'undefined') return fallback
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return raw.length > 0 ? raw : fallback
}

/** Brand palette, read from the CSS tokens (never retyped in TS). */
export const SKIN = {
  bone: readVar('--bone', '#e8e6df'),
  boneHi: readVar('--bone-hi', '#f2f0ea'),
  boneLo: readVar('--bone-lo', '#d9d6cc'),
  carbon: readVar('--carbon', '#101010'),
  chrome: readVar('--chrome', '#b9bec5'),
  blue: readVar('--blue', '#2345f5'),
  acid: readVar('--acid', '#d5ff00'),
}

/* ───────────────────── set-dressing convention ──────────────── */

/** Objects carrying this userData flag are never framed. */
export const PROP_FLAG = 'stageProp'

export const markProp = <T extends THREE.Object3D>(o: T): T => {
  o.userData[PROP_FLAG] = true
  return o
}

export const isProp = (o: THREE.Object3D): boolean =>
  o.userData[PROP_FLAG] === true || o.userData.noStageFrame === true

/**
 * Machine envelope from CONTRACT §5 — the bootstrap frame used only until the
 * real subject has been added to the scene and measured.
 */
export const nominalSubjectBox = (): THREE.Box3 =>
  new THREE.Box3(new THREE.Vector3(-0.65, 0, -0.45), new THREE.Vector3(0.65, 2.3, 0.45))

/**
 * Union of every non-prop object in the scene = the thing we are photographing.
 * Returns a fresh Box3; empty when the scene holds nothing frameable.
 */
export const subjectBox = (scene: THREE.Scene): THREE.Box3 => {
  const box = new THREE.Box3()
  const children = scene.children
  for (let i = 0; i < children.length; i++) {
    const child = children[i] as THREE.Object3D & { isLight?: boolean; isCamera?: boolean }
    if (child.isLight || child.isCamera) continue
    if (!child.visible || isProp(child)) continue
    box.expandByObject(child)
  }
  return box
}

/** True when a measured box is a plausible subject (not empty / not scenery). */
export const isPlausibleSubject = (box: THREE.Box3): boolean => {
  if (box.isEmpty()) return false
  const s = box.getSize(new THREE.Vector3())
  const biggest = Math.max(s.x, s.y, s.z)
  return biggest > 0.05 && biggest < 40
}

/* ───────────────────── canvas gradient textures ─────────────── */

const canvas2d = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null => {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')
  return ctx ? [el, ctx] : null
}

const finish = (el: HTMLCanvasElement, aniso: number): THREE.CanvasTexture => {
  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = aniso
  tex.needsUpdate = true
  return tex
}

/**
 * Environment dome (inside the PMREM scene). Bright above the horizon, a
 * hard-ish band at v≈0.5 and a dark floor: that gradient is what gives
 * polished metal a horizon line to reflect instead of a featureless void.
 */
export const makeDomeTexture = (warm: boolean, aniso = 1): THREE.CanvasTexture => {
  const made = canvas2d(8, 512)
  if (!made) return new THREE.CanvasTexture(document.createElement('canvas'))
  const [el, ctx] = made
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  // canvas y=0 is the texture's top (v=1) after flipY
  g.addColorStop(0.0, warm ? 'rgb(236,231,222)' : 'rgb(228,234,244)')
  g.addColorStop(0.28, warm ? 'rgb(255,252,246)' : 'rgb(250,253,255)')
  g.addColorStop(0.5, warm ? 'rgb(249,246,239)' : 'rgb(240,244,250)')
  g.addColorStop(0.535, warm ? 'rgb(120,116,110)' : 'rgb(104,108,116)')
  g.addColorStop(0.72, warm ? 'rgb(52,50,47)' : 'rgb(40,42,46)')
  g.addColorStop(1.0, warm ? 'rgb(26,25,23)' : 'rgb(18,19,22)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 8, 512)
  return finish(el, aniso)
}

/**
 * The visible cyclorama wall. No hard horizon here — the wall meets the lit
 * floor, so it only needs a gentle vertical falloff that fades the top of the
 * set into the page colour.
 */
export const makeWallTexture = (warm: boolean, aniso = 1): THREE.CanvasTexture => {
  const made = canvas2d(8, 512)
  if (!made) return new THREE.CanvasTexture(document.createElement('canvas'))
  const [el, ctx] = made
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0.0, warm ? 'rgb(222,218,209)' : 'rgb(214,220,230)')
  g.addColorStop(0.55, warm ? 'rgb(238,234,226)' : 'rgb(232,237,245)')
  g.addColorStop(1.0, 'rgb(255,255,255)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 8, 512)
  return finish(el, aniso)
}

/**
 * Studio floor: a soft pool of light directly under the subject fading to the
 * backdrop tint at the edges. Sells the "shot in a lightbox" read.
 */
export const makeGroundTexture = (aniso = 1): THREE.CanvasTexture => {
  const made = canvas2d(512, 512)
  if (!made) return new THREE.CanvasTexture(document.createElement('canvas'))
  const [el, ctx] = made
  const g = ctx.createRadialGradient(256, 256, 8, 256, 256, 256)
  g.addColorStop(0.0, 'rgb(255,255,255)')
  g.addColorStop(0.18, 'rgb(250,249,246)')
  g.addColorStop(0.42, 'rgb(226,224,218)')
  g.addColorStop(0.72, 'rgb(196,193,187)')
  g.addColorStop(1.0, 'rgb(176,173,167)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)
  return finish(el, aniso)
}

/**
 * Contact occlusion. Used with MultiplyBlending: white leaves the floor
 * untouched, the dark core deepens it. `toneMapped = false` on the material
 * keeps ACES from eating the white and leaving a visible disc edge.
 */
export const makeContactTexture = (aniso = 1): THREE.CanvasTexture => {
  const made = canvas2d(512, 512)
  if (!made) return new THREE.CanvasTexture(document.createElement('canvas'))
  const [el, ctx] = made
  ctx.fillStyle = 'rgb(255,255,255)'
  ctx.fillRect(0, 0, 512, 512)
  const g = ctx.createRadialGradient(256, 256, 4, 256, 256, 254)
  g.addColorStop(0.0, 'rgb(158,154,148)')
  g.addColorStop(0.22, 'rgb(176,172,166)')
  g.addColorStop(0.42, 'rgb(186,183,177)')
  g.addColorStop(0.64, 'rgb(219,217,212)')
  g.addColorStop(0.84, 'rgb(245,244,242)')
  g.addColorStop(1.0, 'rgb(255,255,255)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)
  return finish(el, aniso)
}

/* ─────────────────────── environment map ────────────────────── */

export type EnvPreset = 'warm' | 'cool'

export interface LightSpec {
  /** Unit direction from the subject towards the light. */
  dir: THREE.Vector3
  color: THREE.Color
  intensity: number
}

export interface EnvRig {
  key: LightSpec
  fill: LightSpec
  rim: LightSpec
  /** scene.environmentIntensity — keeps metals off the clipping point. */
  environmentIntensity: number
}

export interface EnvBuild {
  target: THREE.WebGLRenderTarget
  texture: THREE.Texture
  rig: EnvRig
  dispose(): void
}

type RGB = [number, number, number]
type Vec3T = [number, number, number]

interface PanelDef {
  size: [number, number]
  pos: Vec3T
  look: Vec3T
  rgb: RGB
}

interface PresetDef {
  domeTint: RGB
  panels: PanelDef[]
  rig: EnvRig
}

/* linear radiance values; >1 is intentional — these are HDR emitters */
const WARM: PresetDef = {
  domeTint: [1.16, 1.12, 1.04],
  panels: [
    // overhead scrim
    { size: [9, 7], pos: [0, 8.5, 0.6], look: [0, 0, 0], rgb: [5.2, 4.97, 4.68] },
    // warm key soft-box, front-left at 45°
    { size: [4.6, 3.4], pos: [-5.9, 5.2, 4.8], look: [0, 1.1, 0], rgb: [7.6, 6.73, 5.47] },
    // cool rim from behind-right
    { size: [3.4, 4.4], pos: [6.0, 4.4, -5.0], look: [0, 1.1, 0], rgb: [3.0, 3.75, 5.0] },
    // low bone bounce card
    { size: [7, 3.6], pos: [0.8, 0.05, 5.0], look: [0, 1.0, 0], rgb: [1.55, 1.49, 1.4] },
    // negative fill, front-right — keeps the shadow side of metal dark
    { size: [5, 6], pos: [7.0, 2.6, 3.0], look: [0, 1.1, 0], rgb: [0.035, 0.034, 0.033] },
    // negative fill, back-left
    { size: [6, 5], pos: [-6.5, 3.0, -6.0], look: [0, 1.1, 0], rgb: [0.07, 0.07, 0.075] },
    // narrow hot strip — the chrome streak
    { size: [0.55, 5.6], pos: [3.2, 5.6, 2.4], look: [0, 1.1, 0], rgb: [5.4, 5.13, 4.68] },
  ],
  rig: {
    key: { dir: new THREE.Vector3(-0.55, 1.25, 0.95).normalize(), color: new THREE.Color('#fff2dd'), intensity: 3.5 },
    fill: { dir: new THREE.Vector3(1.15, 0.45, 1.0).normalize(), color: new THREE.Color('#e2ecff'), intensity: 0.55 },
    rim: { dir: new THREE.Vector3(0.85, 1.0, -1.35).normalize(), color: new THREE.Color('#cfe1ff'), intensity: 2.3 },
    environmentIntensity: 0.62,
  },
}

const COOL: PresetDef = {
  domeTint: [1.02, 1.07, 1.18],
  panels: [
    { size: [9, 7], pos: [0, 8.0, 0.4], look: [0, 0, 0], rgb: [4.6, 4.86, 5.23] },
    { size: [5.0, 3.6], pos: [-5.6, 5.0, 4.4], look: [0, 1.1, 0], rgb: [6.23, 6.84, 7.6] },
    { size: [3.0, 4.6], pos: [5.8, 4.6, -5.4], look: [0, 1.1, 0], rgb: [4.22, 5.12, 6.4] },
    { size: [7, 3.6], pos: [0.6, 0.05, 5.2], look: [0, 1.0, 0], rgb: [1.32, 1.36, 1.44] },
    { size: [5, 6], pos: [7.0, 2.6, 3.2], look: [0, 1.1, 0], rgb: [0.03, 0.031, 0.034] },
    { size: [0.4, 6.2], pos: [3.4, 5.4, 2.0], look: [0, 1.1, 0], rgb: [8.0, 8.2, 8.6] },
    { size: [0.35, 5.0], pos: [-4.4, 3.4, -1.2], look: [0, 1.1, 0], rgb: [3.6, 4.0, 4.6] },
  ],
  rig: {
    key: { dir: new THREE.Vector3(-0.5, 1.2, 1.0).normalize(), color: new THREE.Color('#dde8ff'), intensity: 3.1 },
    fill: { dir: new THREE.Vector3(1.1, 0.4, 1.0).normalize(), color: new THREE.Color('#f6e9d6'), intensity: 0.55 },
    rim: { dir: new THREE.Vector3(0.9, 1.0, -1.3).normalize(), color: new THREE.Color('#d8e6ff'), intensity: 2.7 },
    environmentIntensity: 0.7,
  },
}

/**
 * Renders a throw-away emissive scene into a PMREM cube target.
 * The caller owns the returned target and must dispose it.
 */
export const buildEnvironment = (
  pmrem: THREE.PMREMGenerator,
  preset: EnvPreset,
  aniso = 1,
): EnvBuild => {
  const def = preset === 'cool' ? COOL : WARM
  const scene = new THREE.Scene()
  const materials: THREE.Material[] = []
  const geometries: THREE.BufferGeometry[] = []
  const textures: THREE.Texture[] = []

  /* graded dome */
  const domeTex = makeDomeTexture(preset !== 'cool', aniso)
  textures.push(domeTex)
  const domeGeo = new THREE.SphereGeometry(24, 32, 24)
  geometries.push(domeGeo)
  const domeMat = new THREE.MeshBasicMaterial({
    map: domeTex,
    side: THREE.BackSide,
    toneMapped: false,
    depthWrite: false,
    color: new THREE.Color().setRGB(def.domeTint[0], def.domeTint[1], def.domeTint[2]),
  })
  materials.push(domeMat)
  scene.add(new THREE.Mesh(domeGeo, domeMat))

  /* soft-box panels */
  const panelGeo = new THREE.PlaneGeometry(1, 1)
  geometries.push(panelGeo)
  const target = new THREE.Vector3()
  for (const p of def.panels) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(p.rgb[0], p.rgb[1], p.rgb[2]),
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    })
    materials.push(mat)
    const mesh = new THREE.Mesh(panelGeo, mat)
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2])
    mesh.scale.set(p.size[0], p.size[1], 1)
    mesh.lookAt(target.set(p.look[0], p.look[1], p.look[2]))
    scene.add(mesh)
  }

  const targetRT = pmrem.fromScene(scene, 0.018, 0.1, 120)

  for (const m of materials) m.dispose()
  for (const g of geometries) g.dispose()
  for (const t of textures) t.dispose()

  return {
    target: targetRT,
    texture: targetRT.texture,
    rig: def.rig,
    dispose: () => targetRT.dispose(),
  }
}
