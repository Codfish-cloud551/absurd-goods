/**
 * ABSURD GOODS® — machine material library.
 *
 * Materials are created once and shared by every merged batch. The brushed
 * steel response comes from one ORM-style canvas map (G = roughness streak,
 * B = metalness speckle) sampled at a physically constant 1 m scale, because
 * three's core materials have no anisotropy term.
 */
import * as THREE from 'three'
import { SKIN, NEUTRAL, createKeyAtlas, type KeyAtlas } from './decals'

const mixed = (from: string, to: string, t: number): THREE.Color =>
  new THREE.Color(from).lerp(new THREE.Color(to), t)

/**
 * Fine directional brushed texture packed as ORM:
 * R = 1, G = roughness variation, B = metalness variation.
 * 1024 px spans 1 m, so each streak is 2–20 mm of real surface.
 */
const brushedORM = (): THREE.CanvasTexture => {
  const S = 1024
  const seed = document.createElement('canvas')
  seed.width = S
  seed.height = S
  const sc = seed.getContext('2d')!
  sc.fillStyle = 'rgb(96,96,96)'
  sc.fillRect(0, 0, S, S)

  let y = -20
  while (y < S + 40) {
    const band = 2 + Math.random() * 20
    const v = Math.round(56 + Math.random() * 78)
    sc.fillStyle = `rgba(${v},${v},${v},${0.08 + Math.random() * 0.1})`
    sc.fillRect(0, y, S, band)
    y += band * (0.45 + Math.random() * 0.7)
  }

  for (let i = 0; i < 1100; i++) {
    const yy = Math.random() * S
    const len = 60 + Math.random() * S
    const x0 = Math.random() * S - len * 0.5
    const v = Math.random() < 0.5 ? 42 : 158
    sc.strokeStyle = `rgba(${v},${v},${v},${0.04 + Math.random() * 0.26})`
    sc.lineWidth = Math.random() < 0.82 ? 1 : 2
    sc.beginPath()
    sc.moveTo(x0, yy)
    sc.lineTo(x0 + len, yy + (Math.random() - 0.5) * 2.2)
    sc.stroke()
  }

  const src = sc.getImageData(0, 0, S, S).data
  const out = document.createElement('canvas')
  out.width = S
  out.height = S
  const oc = out.getContext('2d')!
  const img = oc.createImageData(S, S)
  const d = img.data
  for (let i = 0; i < S * S; i++) {
    const s = src[i * 4] / 255
    const jitter = Math.random() * 0.05 - 0.025
    const rough = Math.min(0.74, Math.max(0.13, 0.15 + s * 0.46 + jitter))
    d[i * 4] = 255
    d[i * 4 + 1] = Math.round(rough * 255)
    d[i * 4 + 2] = Math.round(Math.min(1, 0.93 + jitter * 0.6) * 255)
    d[i * 4 + 3] = 255
  }
  oc.putImageData(img, 0, 0)

  const tex = new THREE.CanvasTexture(out)
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  return tex
}

/** Faint diagonal reflection used over the glass panes. */
const sheenTex = (): THREE.CanvasTexture => {
  const S = 256
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const c = canvas.getContext('2d')!
  c.clearRect(0, 0, S, S)
  const band = (x0: number, w: number, a: number): void => {
    const g = c.createLinearGradient(x0, 0, x0 + w, S)
    g.addColorStop(0, `rgba(255,255,255,0)`)
    g.addColorStop(0.5, `rgba(255,255,255,${a})`)
    g.addColorStop(1, `rgba(255,255,255,0)`)
    c.fillStyle = g
    c.fillRect(0, 0, S, S)
  }
  band(-10, 58, 0.34)
  band(72, 20, 0.16)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

export interface MatLib {
  bone: THREE.MeshStandardMaterial
  steel: THREE.MeshStandardMaterial
  wire: THREE.MeshStandardMaterial
  anode: THREE.MeshStandardMaterial
  carbon: THREE.MeshStandardMaterial
  rubber: THREE.MeshStandardMaterial
  glass: THREE.MeshPhysicalMaterial
  sheen: THREE.MeshBasicMaterial
  keypad: THREE.MeshStandardMaterial
  ledWarm: THREE.MeshStandardMaterial
  ledBlue: THREE.MeshStandardMaterial
  ledAcid: THREE.MeshStandardMaterial
  atlas: KeyAtlas
  dispose(): void
}

export const createMaterials = (): MatLib => {
  const orm = brushedORM()
  const sheen = sheenTex()
  const atlas = createKeyAtlas()

  const bone = new THREE.MeshStandardMaterial({
    color: new THREE.Color(SKIN.bone),
    metalness: 0.04,
    roughness: 0.46,
    envMapIntensity: 0.9,
  })

  const steel = new THREE.MeshStandardMaterial({
    color: new THREE.Color(SKIN.chrome),
    metalness: 1,
    roughness: 0.82,
    roughnessMap: orm,
    metalnessMap: orm,
    envMapIntensity: 1.15,
  })

  // graphite pusher wire: the products are the foreground, the spring is mechanism
  const wire = new THREE.MeshStandardMaterial({
    color: mixed(SKIN.carbon, SKIN.chrome, 0.3),
    metalness: 1,
    roughness: 0.34,
    envMapIntensity: 0.9,
  })

  const anode = new THREE.MeshStandardMaterial({
    color: mixed(SKIN.carbon, SKIN.chrome, 0.2),
    metalness: 0.88,
    roughness: 1.15,
    roughnessMap: orm,
    metalnessMap: orm,
    envMapIntensity: 0.95,
  })

  const carbon = new THREE.MeshStandardMaterial({
    color: mixed(SKIN.carbon, SKIN.chrome, 0.05),
    metalness: 0.18,
    roughness: 0.74,
  })

  const rubber = new THREE.MeshStandardMaterial({
    color: mixed(SKIN.carbon, SKIN.chrome, 0.03),
    metalness: 0,
    roughness: 0.94,
  })

  const glass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(SKIN.bone),
    metalness: 0,
    roughness: 0.1,
    transmission: 1,
    thickness: 0.012,
    ior: 1.5,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    clearcoat: 0,
    specularIntensity: 0.6,
    envMapIntensity: 0.18,
  })

  const sheenMat = new THREE.MeshBasicMaterial({
    map: sheen,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  const keypad = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: atlas.texture,
    metalness: 0.3,
    roughness: 0.4,
    envMapIntensity: 1,
  })

  const led = (hex: string, intensity: number): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({
      color: mixed(SKIN.carbon, hex, 0.25),
      emissive: new THREE.Color(hex),
      emissiveIntensity: intensity,
      roughness: 0.35,
      metalness: 0,
    })

  const ledWarm = led(SKIN.bone, 1.5)
  const ledBlue = led(SKIN.blue, 2.2)
  const ledAcid = led(SKIN.acid, 2.2)

  const all: THREE.Material[] = [
    bone, steel, wire, anode, carbon, rubber, glass, sheenMat, keypad, ledWarm, ledBlue, ledAcid,
  ]

  return {
    bone, steel, wire, anode, carbon, rubber, glass, sheen: sheenMat, keypad,
    ledWarm, ledBlue, ledAcid,
    atlas,
    dispose: () => {
      for (const m of all) m.dispose()
      orm.dispose()
      sheen.dispose()
      atlas.dispose()
    },
  }
}
