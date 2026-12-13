/**
 * ABSURD GOODS® — products 004–006
 * 004 EXPIRED IDEAS · 005 UNDREAMED · 006 SYNTHETIC INTUITION
 */
import * as THREE from 'three'
import type { ProductSpec } from '../types'
import { Kit, PALETTE, boardBump, brushedMetal, texOf } from './core'
import {
  capsuleHalf,
  crimpEdge,
  loft,
  merge,
  pocketDome,
  ring,
  tornSheet,
  wrapBand,
  type Ring,
} from './geometry'
import { BLISTER, packBlister, packCapsule, packCarton } from './packaging'

/* ═══════════════════════ 004 · EXPIRED IDEAS ════════════════════════
   A carton that has been opened, folded, abandoned. Nothing is rectilinear:
   the top ring is rotated a degree and a half, the print is pasted on crooked,
   a torn flap is folded back over the lid and a second sheet is laid over it. */

export const build004 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const W = 0.086
  const D = 0.054
  const H = 0.126

  const rect = (w: number, d: number, rot: number, dx: number, dz: number): THREE.Vector2[] => {
    const c = Math.cos(rot)
    const sn = Math.sin(rot)
    const pts: Array<[number, number]> = [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ]
    return pts.map(([x, z]) => new THREE.Vector2(x * c - z * sn + dx, x * sn + z * c + dz))
  }

  const rings: Ring[] = [
    { y: 0.0, pts: rect(W, D, 0, 0, 0) },
    { y: 0.004, pts: rect(W * 1.004, D * 1.004, 0.004, 0.0004, 0) },
    { y: 0.016, pts: rect(W * 1.008, D * 1.008, 0.006, 0.0006, 0.0003) },
    { y: 0.100, pts: rect(W * 1.006, D * 1.006, 0.004, 0.0008, 0.0004) },
    { y: 0.118, pts: rect(W * 0.99, D * 0.99, 0.042, 0.0026, 0.0014) },
    { y: H, pts: rect(W * 0.975, D * 0.975, 0.062, 0.0042, 0.0022) },
  ]
  const body = kit.geo(loft(rings, { capTop: true, capBottom: true }))

  const bump = boardBump(kit, `board-${s.id}`)
  const board = kit.mat(
    new THREE.MeshStandardMaterial({
      color: 0xcdc9bd,
      metalness: 0,
      roughness: 0.92,
      bumpMap: bump,
      bumpScale: 0.6,
      envMapIntensity: 0.35,
    }),
  )
  board.userData.role = 'paper'
  const boardIn = kit.mat(
    new THREE.MeshStandardMaterial({
      color: 0xbfbbae,
      metalness: 0,
      roughness: 0.94,
      bumpMap: bump,
      bumpScale: 0.5,
      side: THREE.DoubleSide,
      envMapIntensity: 0.3,
    }),
  )
  boardIn.userData.role = 'paper'

  /* print sheet — pasted on, cocked by 3.4°, generously larger than the panel */
  const printW = 0.079
  const printH = 0.118
  const prints = packCarton(kit, s, printW, printH, 0.10, 0.024)
  const printMat = kit.mat(
    new THREE.MeshStandardMaterial({
      map: prints.print,
      metalness: 0,
      roughness: 0.87,
      bumpMap: bump,
      bumpScale: 0.4,
      envMapIntensity: 0.4,
    }),
  )
  printMat.userData.role = 'paper'
  const printGeo = kit.geo(new THREE.PlaneGeometry(printW, printH))
  printGeo.rotateZ(0.059)
  printGeo.translate(0.0035, 0.0575, D / 2 + 0.0007)

  /* the overprinted second layer */
  const stripMat = kit.mat(
    new THREE.MeshStandardMaterial({
      map: prints.strip,
      metalness: 0,
      roughness: 0.85,
      bumpMap: bump,
      bumpScale: 0.35,
      envMapIntensity: 0.4,
    }),
  )
  stripMat.userData.role = 'paper'
  const stripGeo = kit.geo(new THREE.PlaneGeometry(0.10, 0.024))
  stripGeo.rotateZ(-0.1)
  stripGeo.translate(-0.002, 0.093, D / 2 + 0.0017)

  /* torn flap, folded back over the lid */
  const flapGeo = kit.geo(tornSheet(0.05, 0.052, `tear-${s.id}`, 0.0007))
  const flap = new THREE.Mesh(flapGeo, boardIn)
  flap.name = 'torn-flap'
  flap.position.set(0.006, H - 0.0008, D / 2 - 0.002)
  flap.rotation.set(-1.92, 0.06, 0.03)

  /* the front tuck flap, standing open */
  const tuckGeo = kit.geo(new THREE.PlaneGeometry(0.072, 0.03))
  const tuck = new THREE.Mesh(tuckGeo, boardIn)
  tuck.name = 'tuck-flap'
  tuck.position.set(0.001, H - 0.001, -D / 2 + 0.001)
  tuck.rotation.set(1.02, 0, 0.02)

  /* back panel gets the reverse of the print, pasted square */
  const backGeo = kit.geo(new THREE.PlaneGeometry(printW * 0.94, printH * 0.94))
  backGeo.rotateY(Math.PI)
  backGeo.translate(-0.0015, 0.057, -D / 2 - 0.0007)
  const backMat = kit.mat(
    new THREE.MeshStandardMaterial({
      map: prints.print,
      metalness: 0,
      roughness: 0.88,
      bumpMap: bump,
      bumpScale: 0.3,
      envMapIntensity: 0.35,
    }),
  )
  backMat.userData.role = 'paper'

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  const bodyMesh = new THREE.Mesh(body, board)
  bodyMesh.name = 'carton'
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  for (const [geo, mat, name] of [
    [printGeo, printMat, 'print-sheet'],
    [stripGeo, stripMat, 'print-layer-2'],
    [backGeo, backMat, 'print-back'],
  ] as Array<[THREE.BufferGeometry, THREE.Material, string]>) {
    const m = new THREE.Mesh(geo, mat)
    m.name = name
    g.add(m)
  }
  g.add(bodyMesh, flap, tuck)
  return g
}

/* ═════════════════════════ 005 · UNDREAMED ══════════════════════════
   Two frosted halves that really overlap, with a seam you can find with your
   thumb, and one small impossible thing suspended inside that you cannot. */

export const build005 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const R = 0.0305
  const Rt = 0.0311
  const lowerGeo = kit.geo(capsuleHalf(R, 0.044, 64, true))
  const upperGeo = kit.geo(capsuleHalf(Rt, 0.0425, 64, false))
  upperGeo.translate(0, 0.0740, 0)
  const halves = kit.geo(merge([lowerGeo, upperGeo]))

  const frosted = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(PALETTE.boneHi),
      metalness: 0,
      roughness: 0.56,
      transmission: 0.62,
      thickness: 0.014,
      ior: 1.5,
      clearcoat: 0.35,
      clearcoatRoughness: 0.34,
      attenuationColor: new THREE.Color(0.78, 0.8, 0.76),
      attenuationDistance: 0.07,
      envMapIntensity: 1.1,
    }),
  )
  frosted.userData.role = 'glass'

  const seamGeo = kit.geo(
    (() => {
      const t = ring(Rt + 0.0002, 0.0007, 72, 8)
      t.rotateX(Math.PI / 2)
      t.translate(0, 0.0746, 0)
      return t
    })(),
  )
  const seamMat = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(PALETTE.bone),
      metalness: 0,
      roughness: 0.45,
      transmission: 0.5,
      thickness: 0.004,
      ior: 1.5,
      envMapIntensity: 1,
    }),
  )
  seamMat.userData.role = 'glass'

  /* the core: not a pill, a shape. Deliberately the only saturated thing here. */
  const coreGeo = kit.geo(new THREE.IcosahedronGeometry(0.0105, 0))
  coreGeo.scale(0.86, 1.24, 0.86)
  coreGeo.translate(0, 0.0645, 0)
  const coreMat = kit.mat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(PALETTE.acid),
      metalness: 0.1,
      roughness: 0.42,
      emissive: new THREE.Color(PALETTE.acid),
      emissiveIntensity: 0.18,
      envMapIntensity: 0.7,
    }),
  )
  coreMat.userData.role = 'plastic'

  const bandGeo = kit.geo(wrapBand(R + 0.0009, 0.034, 72))
  bandGeo.translate(0, 0.053, 0)
  const print = packCapsule(kit, s, 2 * Math.PI * (R + 0.0009), 0.034)
  const printMat = kit.mat(
    new THREE.MeshPhysicalMaterial({
      map: print,
      metalness: 0,
      roughness: 0.52,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.7,
    }),
  )
  printMat.userData.role = 'plastic'

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  const shell = new THREE.Mesh(halves, frosted)
  shell.name = 'capsule'
  shell.castShadow = true
  const seamMesh = new THREE.Mesh(seamGeo, seamMat)
  seamMesh.name = 'seam'
  const core = new THREE.Mesh(coreGeo, coreMat)
  core.name = 'inner-core'
  const label = new THREE.Mesh(bandGeo, printMat)
  label.name = 'imprint'
  g.add(shell, seamMesh, core, label)
  return g
}

/* ══════════════════ 006 · SYNTHETIC INTUITION ═══════════════════════
   The flat one. A foil card on edge: eight formed cavities, eight tablets, a
   crimped border with real teeth. The silhouette is 2 mm thick. */

export const build006 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const { cardW, cardH, columns, rows, domeR } = BLISTER
  const T = 0.0018

  const cardShape = new THREE.Shape()
  cardShape.moveTo(-cardW / 2, 0)
  cardShape.lineTo(cardW / 2, 0)
  cardShape.lineTo(cardW / 2, cardH)
  cardShape.lineTo(-cardW / 2, cardH)
  cardShape.lineTo(-cardW / 2, 0)
  const cardGeo = kit.geo(new THREE.ExtrudeGeometry(cardShape, { depth: T, bevelEnabled: false, curveSegments: 1 }))
  cardGeo.translate(0, 0, -T / 2)

  const foilRough = kit.tex(texOf(brushedMetal(512, 512, `foil-${s.id}`), { srgb: false, repeat: [2, 2] }))
  const foil = kit.mat(
    new THREE.MeshStandardMaterial({
      color: 0xd8dade,
      metalness: 0.96,
      roughness: 0.36,
      roughnessMap: foilRough,
      envMapIntensity: 1.15,
    }),
  )
  foil.userData.role = 'metal'

  const cards = packBlister(kit, s)
  const faceMat = kit.mat(
    new THREE.MeshStandardMaterial({ map: cards.front, metalness: 0.08, roughness: 0.66, envMapIntensity: 0.6 }),
  )
  faceMat.userData.role = 'paper'
  const reverseMat = kit.mat(
    new THREE.MeshStandardMaterial({ map: cards.back, metalness: 0.4, roughness: 0.44, envMapIntensity: 0.9 }),
  )
  reverseMat.userData.role = 'metal'
  const faceGeo = kit.geo(new THREE.PlaneGeometry(cardW, cardH))
  faceGeo.translate(0, cardH / 2, T / 2 + 0.00008)
  const reverseGeo = kit.geo(new THREE.PlaneGeometry(cardW, cardH))
  reverseGeo.rotateY(Math.PI)
  reverseGeo.translate(0, cardH / 2, -T / 2 - 0.00008)

  /* eight formed cavities + eight tablets behind them */
  const pockets: THREE.BufferGeometry[] = []
  const tablets: THREE.BufferGeometry[] = []
  for (const cx of columns) {
    for (const cy of rows) {
      const domeGeo = pocketDome(domeR, 0.0016, 20)
      domeGeo.rotateX(Math.PI / 2)
      domeGeo.translate(cx, cy, T / 2)
      pockets.push(domeGeo)
      const pill = new THREE.CylinderGeometry(domeR * 0.78, domeR * 0.78, 0.0014, 18)
      pill.rotateX(Math.PI / 2)
      pill.translate(cx, cy, T / 2 + 0.0002)
      tablets.push(pill)
    }
  }
  const pocketGeo = kit.geo(merge(pockets))
  const tabletGeo = kit.geo(merge(tablets))
  const filmMat = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7f8fa,
      metalness: 0,
      roughness: 0.07,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      envMapIntensity: 1.4,
    }),
  )
  filmMat.userData.role = 'plastic'
  const tabletMat = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf3f1ea,
      metalness: 0,
      roughness: 0.34,
      clearcoat: 0.7,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.8,
    }),
  )
  tabletMat.userData.role = 'plastic'

  /* crimped border: real teeth down both long edges */
  const crimpLen = cardH - 0.004
  const crimpA = crimpEdge(crimpLen, 0.0026, 0.0018, 0.0007)
  crimpA.rotateZ(Math.PI / 2)
  crimpA.translate(-cardW / 2 + 0.0006, 0.002, -T / 2 + 0.0002)
  const crimpB = crimpEdge(crimpLen, 0.0026, 0.0018, 0.0007)
  crimpB.rotateZ(Math.PI / 2)
  crimpB.scale(-1, 1, 1)
  crimpB.translate(cardW / 2 - 0.0006, 0.002, T / 2 - 0.0002)
  const crimpGeo = kit.geo(merge([crimpA, crimpB]))

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  const cardMesh = new THREE.Mesh(cardGeo, foil)
  cardMesh.name = 'blister-card'
  cardMesh.castShadow = true
  for (const [geo, mat, name] of [
    [faceGeo, faceMat, 'print-front'],
    [reverseGeo, reverseMat, 'print-back'],
    [pocketGeo, filmMat, 'cavities'],
    [tabletGeo, tabletMat, 'tablets'],
    [crimpGeo, foil, 'crimp-border'],
  ] as Array<[THREE.BufferGeometry, THREE.Material, string]>) {
    const m = new THREE.Mesh(geo, mat)
    m.name = name
    m.castShadow = true
    g.add(m)
  }
  g.add(cardMesh)
  return g
}
