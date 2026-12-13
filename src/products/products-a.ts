/**
 * ABSURD GOODS® — products 001–003
 * 001 SUNDAY · 002 LIQUID LUCK · 003 LUNAR AIR
 */
import * as THREE from 'three'
import type { ProductSpec } from '../types'
import { Kit, PALETTE, boardBump, brushedMetal, texOf } from './core'
import { knurlSection, lathe, loft, merge, polySection, ring, uvByHeight, wrapBand, weldSeam, type Profile, type Ring } from './geometry'
import { packCan, packCylinder, packFlacon } from './packaging'

/* ════════════════════════ 001 · SUNDAY ══════════════════════════════
   Silent lesson: a beverage can is a lathe whose profile carries every
   decision — rolled base, two pressed body grooves, a concave shoulder that
   pulls the eye up into the bead. Print is mapped in millimetres of height. */

export const build001 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const R = 0.0315
  const H = 0.1555
  const prof: Profile = [
    [0.00002, 0.0],
    [0.0240, 0.0],
    [0.0288, 0.0009],
    [0.0310, 0.0025],
    [0.0315, 0.0044],
    [0.0312, 0.0062],
    [0.0315, 0.0080],
    /* body with two pressed grooves */
    [0.0315, 0.0432],
    [0.0300, 0.0449],
    [0.0298, 0.0471],
    [0.0300, 0.0493],
    [0.0315, 0.0510],
    [0.0315, 0.0662],
    [0.0300, 0.0679],
    [0.0298, 0.0701],
    [0.0300, 0.0723],
    [0.0315, 0.0740],
    [0.0315, 0.1170],
  ]
  /* concave shoulder: radius falls quickly, then flattens into the neck */
  for (let i = 1; i <= 9; i++) {
    const t = i / 9
    prof.push([0.0315 - 0.0060 * Math.pow(Math.sin((t * Math.PI) / 2), 0.72), 0.117 + 0.0235 * t])
  }
  /* neck + rolled bead */
  prof.push([0.0252, 0.1455], [0.0268, 0.1472], [0.0276, 0.1498], [0.0272, 0.1522], [0.0252, 0.1544], [0.0238, 0.1552])
  /* recessed lid */
  prof.push([0.0236, 0.1534], [0.0200, 0.1528], [0.0120, 0.1526], [0.00002, 0.1526])

  const body = kit.geo(lathe(prof, 104, Math.PI))
  uvByHeight(body, 0, H)
  const wrap = packCan(kit, s, 2 * Math.PI * R, H)
  const rough = kit.tex(texOf(brushedMetal(512, 512, s.id), { srgb: false, repeat: [3, 2] }))

  const canMat = kit.mat(
    new THREE.MeshStandardMaterial({
      map: wrap,
      color: 0xffffff,
      metalness: 0.94,
      roughness: 0.5,
      roughnessMap: rough,
      envMapIntensity: 1.05,
    }),
  )
  canMat.userData.role = 'metal'
  const shell = new THREE.Mesh(body, canMat)
  shell.name = 'can-body'
  shell.castShadow = true
  shell.receiveShadow = true

  /* pull tab: a real lever with a finger hole, plus the rivet */
  const tabShape = new THREE.Shape()
  const tw = 0.0125
  const th = 0.0195
  const rr = 0.0042
  tabShape.moveTo(-tw / 2 + rr, -th / 2)
  tabShape.lineTo(tw / 2 - rr, -th / 2)
  tabShape.quadraticCurveTo(tw / 2, -th / 2, tw / 2, -th / 2 + rr)
  tabShape.lineTo(tw / 2, th / 2 - rr)
  tabShape.quadraticCurveTo(tw / 2, th / 2, tw / 2 - rr, th / 2)
  tabShape.lineTo(-tw / 2 + rr, th / 2)
  tabShape.quadraticCurveTo(-tw / 2, th / 2, -tw / 2, th / 2 - rr)
  tabShape.lineTo(-tw / 2, -th / 2 + rr)
  tabShape.quadraticCurveTo(-tw / 2, -th / 2, -tw / 2 + rr, -th / 2)
  const hole = new THREE.Path()
  hole.absarc(0, th * 0.16, 0.0034, 0, Math.PI * 2, true)
  tabShape.holes.push(hole)
  const tabGeo = kit.geo(
    new THREE.ExtrudeGeometry(tabShape, { depth: 0.0005, bevelEnabled: false, curveSegments: 8 }),
  )
  tabGeo.rotateX(-Math.PI / 2)
  tabGeo.rotateY(0.12)
  tabGeo.translate(0.0, 0.1533, 0.0075)
  const rivet = kit.geo(new THREE.CylinderGeometry(0.0026, 0.0029, 0.0012, 20))
  rivet.translate(0, 0.1532, -0.0035)
  const tab = kit.geo(merge([tabGeo, rivet]))
  const chrome = kit.mat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.chrome,
      metalness: 1,
      roughness: 0.26,
      roughnessMap: rough,
      envMapIntensity: 1.1,
    }),
  )
  chrome.userData.role = 'metal'
  const tabMesh = new THREE.Mesh(tab, chrome)
  tabMesh.name = 'pull-tab'
  tabMesh.castShadow = true

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  g.add(shell, tabMesh)
  return g
}

/* ═══════════════════════ 002 · LIQUID LUCK ══════════════════════════
   An octagonal barrel, chamfered on every arris, capped by a metal collar and
   a chunky faceted stopper. Tinted by absorption depth, not by a flat colour. */

export const build002 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const bodyRings: Ring[] = [
    { y: 0.0000, pts: polySection(8, 0.0272, { faceAt: Math.PI / 2, chamfer: 0.14 }) },
    { y: 0.0026, pts: polySection(8, 0.0312, { faceAt: Math.PI / 2, chamfer: 0.14 }) },
    { y: 0.0090, pts: polySection(8, 0.0334, { faceAt: Math.PI / 2, chamfer: 0.14 }) },
    { y: 0.0310, pts: polySection(8, 0.0362, { faceAt: Math.PI / 2, chamfer: 0.14 }) },
    { y: 0.0580, pts: polySection(8, 0.0352, { faceAt: Math.PI / 2, chamfer: 0.14 }) },
    { y: 0.0740, pts: polySection(8, 0.0304, { faceAt: Math.PI / 2, chamfer: 0.14 }) },
    { y: 0.0830, pts: polySection(8, 0.0224, { faceAt: Math.PI / 2, chamfer: 0.14 }) },
    { y: 0.0880, pts: polySection(8, 0.0150, { faceAt: Math.PI / 2, chamfer: 0.14 }) },
  ]
  const bodyGeo = kit.geo(loft(bodyRings, { capTop: true, capBottom: true }))
  const neckGeo = kit.geo(
    lathe(
      [
        [0.00002, 0.0855],
        [0.0148, 0.0862],
        [0.0136, 0.0902],
        [0.0130, 0.0995],
        [0.0128, 0.1030],
        [0.00002, 0.1034],
      ],
      32,
    ),
  )
  const body = kit.geo(merge([bodyGeo, neckGeo]))

  const collar = kit.geo(
    merge([
      (() => {
        const c = new THREE.CylinderGeometry(0.0146, 0.0150, 0.0132, 40, 1, false)
        c.translate(0, 0.1075, 0)
        return c
      })(),
      (() => {
        const t = ring(0.0147, 0.0011, 48, 10)
        t.rotateX(Math.PI / 2)
        t.translate(0, 0.1009, 0)
        return t
      })(),
    ]),
  )

  const stopper = kit.geo(
    loft(
      [
        { y: 0.1120, pts: polySection(8, 0.0168, { faceAt: Math.PI / 2, chamfer: 0.16 }) },
        { y: 0.1160, pts: polySection(8, 0.0208, { faceAt: Math.PI / 2, chamfer: 0.16 }) },
        { y: 0.1410, pts: polySection(8, 0.0212, { faceAt: Math.PI / 2, chamfer: 0.16 }) },
        { y: 0.1490, pts: polySection(8, 0.0192, { faceAt: Math.PI / 2, chamfer: 0.16 }) },
        { y: 0.1560, pts: polySection(8, 0.0116, { faceAt: Math.PI / 2, chamfer: 0.16 }) },
      ],
      { capTop: true, capBottom: true },
    ),
  )

  const glass = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.035,
      transmission: 1,
      thickness: 0.014,
      ior: 1.52,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      attenuationColor: new THREE.Color(PALETTE.acid),
      attenuationDistance: 0.055,
      envMapIntensity: 1.35,
      specularIntensity: 1,
    }),
  )
  glass.userData.role = 'glass'
  const stopperMat = kit.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.09,
      transmission: 1,
      thickness: 0.03,
      ior: 1.52,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      attenuationColor: new THREE.Color(PALETTE.acid),
      attenuationDistance: 0.09,
      envMapIntensity: 1.3,
    }),
  )
  stopperMat.userData.role = 'glass'
  const collarMat = kit.mat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.chrome,
      metalness: 1,
      roughness: 0.2,
      roughnessMap: kit.tex(texOf(brushedMetal(512, 512, `collar-${s.id}`), { srgb: false, repeat: [4, 1] })),
      envMapIntensity: 1.2,
    }),
  )
  collarMat.userData.role = 'metal'

  /* two labels: the front plate carries the hero line, the back the contraband */
  const LW = 0.0245
  const LH = 0.036
  const BW = 0.0205
  const BH = 0.026
  const labels = packFlacon(kit, s, LW, LH, BW, BH)
  const frontMat = kit.mat(
    new THREE.MeshStandardMaterial({ map: labels.front, metalness: 0, roughness: 0.78, envMapIntensity: 0.5 }),
  )
  frontMat.userData.role = 'paper'
  const backMat = kit.mat(
    new THREE.MeshStandardMaterial({ map: labels.back, metalness: 0, roughness: 0.8, envMapIntensity: 0.5 }),
  )
  backMat.userData.role = 'paper'
  const frontGeo = kit.geo(new THREE.PlaneGeometry(LW, LH))
  frontGeo.translate(0, 0.048, 0.0369)
  const backGeo = kit.geo(new THREE.PlaneGeometry(BW, BH))
  backGeo.rotateY(Math.PI)
  backGeo.translate(0, 0.046, -0.0369)

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  for (const [geo, mat, name] of [
    [body, glass, 'flacon-body'],
    [stopper, stopperMat, 'stopper'],
    [collar, collarMat, 'collar'],
    [frontGeo, frontMat, 'label-front'],
    [backGeo, backMat, 'label-back'],
  ] as Array<[THREE.BufferGeometry, THREE.Material, string]>) {
    const m = new THREE.Mesh(geo, mat)
    m.name = name
    m.castShadow = true
    g.add(m)
  }
  return g
}

/* ════════════════════════ 003 · LUNAR AIR ═══════════════════════════
   Tall, slender, welded at the equator. Two domed ends, three seam ridges and
   a knurled handwheel valve — the silhouette is a pressure vessel, not a tube. */

export const build003 = (kit: Kit, s: ProductSpec): THREE.Group => {
  const R = 0.0255
  const H = 0.172
  const prof: Profile = [
    [0.00002, 0.0040],
    [0.0110, 0.0012],
    [0.0192, 0.0000],
    [0.0238, 0.0016],
    [0.0253, 0.0048],
    [0.0255, 0.0062],
    [0.0255, 0.1372],
  ]
  const domeSteps: Array<[number, number]> = [
    [0.0248, 0.1432],
    [0.0234, 0.1490],
    [0.0208, 0.1540],
    [0.0168, 0.1580],
    [0.0116, 0.1608],
    [0.0058, 0.1622],
    [0.00002, 0.1626],
  ]
  for (const [r, y] of domeSteps) prof.push([r, y])

  const tank = kit.geo(lathe(prof, 104, Math.PI))
  uvByHeight(tank, 0, H)
  const rough = kit.tex(texOf(brushedMetal(512, 512, s.id), { srgb: false, repeat: [1, 4] }))

  const steel = kit.mat(
    new THREE.MeshStandardMaterial({
      color: 0xeceef0,
      metalness: 1,
      roughness: 0.15,
      roughnessMap: rough,
      envMapIntensity: 1.25,
    }),
  )
  steel.userData.role = 'metal'

  /* three circumferential weld seams: one proud, two feathered */
  const seams = kit.geo(
    merge([
      (() => {
        const w = weldSeam(R + 0.0004, 0.0011, 96)
        w.translate(0, 0.0330, 0)
        return w
      })(),
      (() => {
        const w = weldSeam(R + 0.0001, 0.0006, 96)
        w.translate(0, 0.0062, 0)
        return w
      })(),
      (() => {
        const w = weldSeam(R + 0.0001, 0.0006, 96)
        w.translate(0, 0.1372, 0)
        return w
      })(),
    ]),
  )

  /* valve: knurled handwheel over a stem, one merged casting */
  const wheelRings: Ring[] = [
    { y: 0.1618, pts: knurlSection(0.0084, 18, 0.0006, 6) },
    { y: 0.1636, pts: knurlSection(0.0110, 18, 0.0010, 6) },
    { y: 0.1706, pts: knurlSection(0.0110, 18, 0.0010, 6) },
    { y: 0.1720, pts: knurlSection(0.0094, 18, 0.0006, 6) },
  ]
  const wheelGeo = loft(wheelRings, { capTop: true, capBottom: true })
  const stem = new THREE.CylinderGeometry(0.0052, 0.0062, 0.0075, 20)
  stem.translate(0, 0.1605, 0)
  const hex = new THREE.CylinderGeometry(0.0098, 0.0098, 0.0026, 6)
  hex.translate(0, 0.1638, 0)
  const valve = kit.geo(merge([wheelGeo, stem, hex]))

  const bandGeo = kit.geo(wrapBand(R + 0.0007, 0.047, 96))
  bandGeo.translate(0, 0.0555, 0)
  const sleeve = packCylinder(kit, s, 2 * Math.PI * (R + 0.0007), 0.047)
  const sleeveMat = kit.mat(
    new THREE.MeshStandardMaterial({
      map: sleeve,
      metalness: 0.25,
      roughness: 0.46,
      envMapIntensity: 0.8,
    }),
  )
  sleeveMat.userData.role = 'paper'

  const g = new THREE.Group()
  g.name = `product-${s.id}-${s.name}`
  const tankMesh = new THREE.Mesh(tank, steel)
  tankMesh.name = 'vacuum-body'
  tankMesh.castShadow = true
  tankMesh.receiveShadow = true
  const seamMesh = new THREE.Mesh(seams, steel)
  seamMesh.name = 'weld-seams'
  const valveMesh = new THREE.Mesh(valve, steel)
  valveMesh.name = 'knurled-valve'
  valveMesh.castShadow = true
  const bandMesh = new THREE.Mesh(bandGeo, sleeveMat)
  bandMesh.name = 'sleeve'
  g.add(tankMesh, seamMesh, valveMesh, bandMesh)
  return g
}
