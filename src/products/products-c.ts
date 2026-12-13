/**
 * ABSURD GOODS® — products 007–009
 * 007 NOTHING · 008 UNSEEN COLOR · 009 FEELING PRESERVATIVE
 */
import * as THREE from 'three'
import type { ProductSpec } from '../types'
import { Kit, PALETTE, boardBump, texOf } from './core'
import { knurlSection, lathe, loft, merge, polySection, ring, tray, wrapBand, type Ring } from './geometry'
import { packGiftBox, packGlass, packReagent } from './packaging'

/* ════════════════════════ 007 · NOTHING ═════════════════════════════
   Two parts, held apart by exactly two millimetres of shadow. Sharp corners,
   bone stock, one hairline debossed into the lid and one word. Restraint is
   the whole product, so every deviation from "box" had to be measured. */

export const build007 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const BW = 0.086
  const BD = 0.070
  const SHOULDER = 0.110 /* top of the base's outer wall */
  const RIM = 0.112 /* bottom of the lid — the 2 mm reveal lives between */
  const LID_H = 0.042
  const LID_W = 0.0872
  const LID_D = 0.0712

  /* base: tray + a recessed plug that the lid swallows */
  const baseGeo = kit.geo(
    merge([
      tray(BW, SHOULDER, BD, 0.0022, 0.0022),
      (() => {
        const plug = new THREE.BoxGeometry(BW - 0.0032, 0.007, BD - 0.0032)
        plug.translate(0, SHOULDER + 0.0035, 0)
        return plug
      })(),
    ]),
  )
  const lidGeo = (() => {
    const g = tray(LID_W, LID_H, LID_D, 0.0024, 0.0022)
    g.rotateX(Math.PI)
    g.translate(0, RIM + LID_H, 0)
    return kit.geo(g)
  })()

  const bump = boardBump(kit, `board-${s.id}`)
  const baseMat = kit.mat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(PALETTE.bone),
      metalness: 0,
      roughness: 0.9,
      bumpMap: bump,
      bumpScale: 0.45,
      envMapIntensity: 0.4,
    }),
  )
  baseMat.userData.role = 'paper'
  const lidMat = kit.mat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(PALETTE.boneHi),
      metalness: 0,
      roughness: 0.86,
      bumpMap: bump,
      bumpScale: 0.45,
      envMapIntensity: 0.45,
    }),
  )
  lidMat.userData.role = 'paper'

  const faces = packGiftBox(kit, s, { frontW: LID_W, lidH: LID_H, topW: LID_W, topD: LID_D, baseW: BW, baseD: BD })

  const frontMat = kit.mat(
    new THREE.MeshStandardMaterial({ map: faces.front, metalness: 0, roughness: 0.84, envMapIntensity: 0.4 }),
  )
  frontMat.userData.role = 'paper'
  const frontGeo = kit.geo(new THREE.PlaneGeometry(LID_W, LID_H))
  frontGeo.translate(0, RIM + LID_H / 2, LID_D / 2 + 0.00012)

  /* the debossed hairline lives on the lid's top face, as a real bump */
  const topMat = kit.mat(
    new THREE.MeshStandardMaterial({
      map: faces.top,
      bumpMap: faces.lidBump,
      bumpScale: 1.6,
      metalness: 0,
      roughness: 0.86,
      envMapIntensity: 0.4,
    }),
  )
  topMat.userData.role = 'paper'
  const topGeo = kit.geo(new THREE.PlaneGeometry(LID_W, LID_D))
  topGeo.rotateX(-Math.PI / 2)
  topGeo.translate(0, RIM + LID_H + 0.00012, 0)

  /* compliance is on the back, where the packer looks — never on the lid */
  const backMat = kit.mat(
    new THREE.MeshStandardMaterial({ map: faces.bottom, metalness: 0, roughness: 0.88, envMapIntensity: 0.35 }),
  )
  backMat.userData.role = 'paper'
  const backGeo = kit.geo(new THREE.PlaneGeometry(BW, BD))
  backGeo.rotateY(Math.PI)
  backGeo.translate(0, 0.006 + BD / 2, -BD / 2 - 0.00012)

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  const baseMesh = new THREE.Mesh(baseGeo, baseMat)
  baseMesh.name = 'box-base'
  baseMesh.castShadow = true
  baseMesh.receiveShadow = true
  const lidMesh = new THREE.Mesh(lidGeo, lidMat)
  lidMesh.name = 'box-lid'
  lidMesh.castShadow = true
  lidMesh.receiveShadow = true
  for (const [geo, mat, name] of [
    [frontGeo, frontMat, 'lid-face'],
    [topGeo, topMat, 'lid-top'],
    [backGeo, backMat, 'compliance'],
  ] as Array<[THREE.BufferGeometry, THREE.Material, string]>) {
    const m = new THREE.Mesh(geo, mat)
    m.name = name
    g.add(m)
  }
  g.add(baseMesh, lidMesh)
  return g
}

/* ═════════════════════ 008 · UNSEEN COLOR ═══════════════════════════
   A hexagonal prism whose corners are chamfered twice — hard arrises, no
   curvature anywhere. Thin drawn neck, ground stopper, and an iridescent
   coat that throws the spectrum back at whatever light it is given. */

export const build008 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const bodyRings: Ring[] = [
    { y: 0.0000, pts: polySection(6, 0.0292, { faceAt: Math.PI / 2, chamfer: 0.3 }) },
    { y: 0.0034, pts: polySection(6, 0.0318, { faceAt: Math.PI / 2, chamfer: 0.3 }) },
    { y: 0.0062, pts: polySection(6, 0.0330, { faceAt: Math.PI / 2, chamfer: 0.3 }) },
    { y: 0.0680, pts: polySection(6, 0.0318, { faceAt: Math.PI / 2, chamfer: 0.3 }) },
    { y: 0.0790, pts: polySection(6, 0.0242, { faceAt: Math.PI / 2, chamfer: 0.3 }) },
    { y: 0.0870, pts: polySection(6, 0.0126, { faceAt: Math.PI / 2, chamfer: 0.3 }) },
  ]
  const bodyLoft = loft(bodyRings, { capTop: true, capBottom: true })
  const neck = lathe(
    [
      [0.00002, 0.0855],
      [0.0124, 0.0862],
      [0.0088, 0.0905],
      [0.0086, 0.1130],
      [0.0096, 0.1148],
      [0.0096, 0.1180],
      [0.00002, 0.1182],
    ],
    28,
  )
  const bodyGeo = kit.geo(merge([bodyLoft, neck]))
  const stopperGeo = kit.geo(
    loft(
      [
        { y: 0.1145, pts: polySection(12, 0.0118, { faceAt: Math.PI / 2, chamfer: 0.22 }) },
        { y: 0.1185, pts: polySection(12, 0.0140, { faceAt: Math.PI / 2, chamfer: 0.22 }) },
        { y: 0.1450, pts: polySection(12, 0.0136, { faceAt: Math.PI / 2, chamfer: 0.22 }) },
        { y: 0.1520, pts: polySection(12, 0.0116, { faceAt: Math.PI / 2, chamfer: 0.22 }) },
      ],
      { capTop: true, capBottom: true },
    ),
  )

  const glass = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc9cffb,
      metalness: 0,
      roughness: 0.035,
      transmission: 1,
      thickness: 0.016,
      ior: 1.5,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      iridescence: 1,
      iridescenceIOR: 1.7,
      iridescenceThicknessRange: [100, 700],
      attenuationColor: new THREE.Color(0x9db4ff),
      attenuationDistance: 0.075,
      envMapIntensity: 1.8,
      specularIntensity: 1,
    }),
  )
  glass.userData.role = 'glass'
  const stopperMat = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf1f2f4,
      metalness: 0,
      roughness: 0.4,
      transmission: 0.88,
      thickness: 0.02,
      ior: 1.5,
      clearcoat: 0.15,
      clearcoatRoughness: 0.5,
      iridescence: 0.18,
      iridescenceIOR: 1.6,
      envMapIntensity: 1.1,
    }),
  )
  stopperMat.userData.role = 'glass'

  const PW = 0.024
  const PH = 0.0530
  const SW = 2 * Math.PI * 0.0095
  const SH = 0.016
  const marks = packGlass(kit, s, PW, PH, SW, SH)

  /* the etch: white glyphs on nothing, so the glass stays glass underneath */
  const etchMat = kit.mat(
    new THREE.MeshStandardMaterial({
      map: marks.etch,
      transparent: true,
      depthWrite: false,
      metalness: 0,
      roughness: 0.7,
      envMapIntensity: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  )
  etchMat.userData.role = 'glass'
  const etchGeo = kit.geo(new THREE.PlaneGeometry(PW, PH))
  etchGeo.translate(0, 0.0385, 0.0336)

  const sealGeo = kit.geo(wrapBand(0.0095, SH, 40))
  sealGeo.translate(0, 0.0985, 0)
  const sealMat = kit.mat(
    new THREE.MeshStandardMaterial({ map: marks.seal, metalness: 0, roughness: 0.82, envMapIntensity: 0.4 }),
  )
  sealMat.userData.role = 'paper'

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  const bodyMesh = new THREE.Mesh(bodyGeo, glass)
  bodyMesh.name = 'vessel'
  bodyMesh.castShadow = true
  const stopperMesh = new THREE.Mesh(stopperGeo, stopperMat)
  stopperMesh.name = 'stopper'
  const etchMesh = new THREE.Mesh(etchGeo, etchMat)
  etchMesh.name = 'etch'
  const sealMesh = new THREE.Mesh(sealGeo, sealMat)
  sealMesh.name = 'neck-seal'
  g.add(bodyMesh, stopperMesh, etchMesh, sealMesh)
  return g
}

/* ══════════════════ 009 · FEELING PRESERVATIVE ══════════════════════
   Squat, square, functional. A reagent bottle is the one honest container in
   the collection: no curve that is not structural, a moulded screw cap and a
   label printed by a laboratory, not a fashion house. */

export const build009 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const A = 0.033
  const bodyRings: Ring[] = [
    { y: 0.0000, pts: polySection(4, A * 0.90, { faceAt: Math.PI / 2, chamfer: 0.18 }) },
    { y: 0.0026, pts: polySection(4, A * 0.985, { faceAt: Math.PI / 2, chamfer: 0.18 }) },
    { y: 0.0058, pts: polySection(4, A, { faceAt: Math.PI / 2, chamfer: 0.18 }) },
    { y: 0.0850, pts: polySection(4, A, { faceAt: Math.PI / 2, chamfer: 0.18 }) },
    { y: 0.0930, pts: polySection(4, A * 0.86, { faceAt: Math.PI / 2, chamfer: 0.18 }) },
    { y: 0.1005, pts: polySection(4, A * 0.52, { faceAt: Math.PI / 2, chamfer: 0.18 }) },
    { y: 0.1040, pts: polySection(4, A * 0.48, { faceAt: Math.PI / 2, chamfer: 0.18 }) },
  ]
  const bodyLoft = loft(bodyRings, { capTop: true, capBottom: true })
  const neckGeo = lathe(
    [
      [0.00002, 0.1000],
      [0.0152, 0.1008],
      [0.0146, 0.1050],
      [0.0144, 0.1150],
      [0.00002, 0.1152],
    ],
    32,
  )
  const neckRing = ring(0.0145, 0.0011, 48, 8)
  neckRing.rotateX(Math.PI / 2)
  neckRing.translate(0, 0.1128, 0)
  const bodyGeo = kit.geo(merge([bodyLoft, neckGeo, neckRing]))

  const capGeo = kit.geo(
    loft(
      [
        { y: 0.1152, pts: knurlSection(0.0176, 26, 0.0004, 5) },
        { y: 0.1180, pts: knurlSection(0.0186, 26, 0.0007, 5) },
        { y: 0.1470, pts: knurlSection(0.0186, 26, 0.0007, 5) },
        { y: 0.1520, pts: knurlSection(0.0172, 26, 0.0004, 5) },
      ],
      { capTop: true, capBottom: true },
    ),
  )

  const glass = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0x4c1114,
      metalness: 0,
      roughness: 0.075,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.25,
      specularIntensity: 1,
    }),
  )
  glass.userData.role = 'glass'
  const capMat = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a1a1a,
      metalness: 0.05,
      roughness: 0.44,
      clearcoat: 0.3,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.7,
    }),
  )
  capMat.userData.role = 'plastic'

  /* label: four faces, u sliced so the front panel is the first quarter */
  const LPER = 4
  const LTOP = 0.014
  const LBOT = 0.072
  const LH = LBOT - LTOP
  /* the printed panel stops short of the chamfer so no paper floats */
  const FLAT = A * 1.6
  const labels: THREE.BufferGeometry[] = []
  const put = (inner: THREE.BufferGeometry, slice: number): void => {
    const uv = inner.getAttribute('uv')
    const out = new Float32Array(uv.count * 2)
    for (let i = 0; i < uv.count; i++) {
      out[i * 2] = uv.getX(i) / LPER + slice / LPER
      out[i * 2 + 1] = uv.getY(i)
    }
    inner.setAttribute('uv', new THREE.BufferAttribute(out, 2))
    labels.push(inner)
  }
  const off = A + 0.0009
  const front = new THREE.PlaneGeometry(FLAT, LH)
  front.translate(0, 0, off)
  put(front, 0)
  const right = new THREE.PlaneGeometry(FLAT, LH)
  right.rotateY(Math.PI / 2)
  right.translate(off, 0, 0)
  put(right, 1)
  const back = new THREE.PlaneGeometry(FLAT, LH)
  back.rotateY(Math.PI)
  back.translate(0, 0, -off)
  put(back, 2)
  const left = new THREE.PlaneGeometry(FLAT, LH)
  left.rotateY(-Math.PI / 2)
  left.translate(-off, 0, 0)
  put(left, 3)
  const labelGeo = kit.geo(merge(labels))
  labelGeo.translate(0, (LTOP + LBOT) / 2, 0)

  const print = packReagent(kit, s, FLAT * 4, LH)
  const labelMat = kit.mat(
    new THREE.MeshStandardMaterial({
      map: print,
      metalness: 0,
      roughness: 0.84,
      envMapIntensity: 0.4,
    }),
  )
  labelMat.userData.role = 'paper'

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  const bottle = new THREE.Mesh(bodyGeo, glass)
  bottle.name = 'reagent-body'
  bottle.castShadow = true
  const cap = new THREE.Mesh(capGeo, capMat)
  cap.name = 'screw-cap'
  cap.castShadow = true
  const label = new THREE.Mesh(labelGeo, labelMat)
  label.name = 'lab-label'
  g.add(bottle, cap, label)
  return g
}
