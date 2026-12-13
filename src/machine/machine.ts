/**
 * ABSURD GOODS® — DISPENSARY UNIT AG-001.
 *
 * A sculptural concept vending machine, entirely procedural:
 *  · two unequal volumes (a tall glazed display column, a narrow service column)
 *    on a drafted cast plinth, separated by a 6 mm machined reveal that exposes
 *    a carbon spine;
 *  · every solid is a chamfered box or an extruded prism — never a raw box;
 *  · brushed stainless (procedural ORM streak map), anodised aluminium, bone
 *    powder coat, silicone seals and real transmissive glass;
 *  · nine wire-pusher coils, a twelve-key machined keypad, a dot-matrix LCD,
 *    a coin/card payment fascia, a thermal printer mouth and a hinged chute.
 *
 * Local space: metres, machine stands on y = 0, faces +Z.
 */
import * as THREE from 'three'
import type { MachineLCD, MachineSlot, VendingMachine } from '../types'
import { Batch, chamferBox, helixGeometry, prism, T } from './geo'
import { createMaterials, type MatLib } from './materials'
import {
  createLcd,
  headerDecal,
  makerDecal,
  nameplateDecal,
  printerDecal,
  releaseDecal,
  sideBrandDecal,
  warningDecal,
  SKIN,
} from './decals'

/* ───────────────────────── dimensions ───────────────────────── */

const X_L = -0.65            // display column, left face
const X_D_R = 0.13           // display column, right face
const X_S_L = 0.136          // service column, left face  (6 mm reveal between)
const X_S_R = 0.65           // service column, right face
const Z_BACK = -0.44
const Z_DF = 0.42            // display front plane
const Z_SF = 0.38            // service front plane (40 mm behind)
const Y_BODY = 0.14          // body bottom, sunk 10 mm into the plinth
const Y_PLINTH = 0.15        // visible plinth top
const Y_TOP_D = 2.24         // display column body top; the canted cap rises above it
const Y_CAP_B = 2.265        // cap, back edge
const Y_CAP_F = 2.325        // cap, front edge — a 4° cant that answers the plinth draft
const Y_TOP_S = 2.02
const Y_WIN_B = 0.94         // glazed band
const Y_WIN_T = 2.06
const Y_FASCIA_B = 0.46      // service fascia opening
const Y_FASCIA_T = 1.96
const Z_FASCIA = 0.359       // fascia plate face
const X_TRAY_L = -0.565      // chute opening spans the full vendor width, so slot 0 drops inside it
const X_TRAY_R = 0.065
const Y_TRAY_B = 0.3
const Y_TRAY_T = 0.64
const TRAY_FLOOR = 0.302

/* ── drop path ────────────────────────────────────────────────────────────────
   `dispense.ts` advances a product one COIL_PITCH (+0.110) past its rest
   position, releases it at z = ANCHOR_Z + 0.118 and drops it ballistically
   while it tumbles to 0.68 rad. A product is at most 0.0712 deep (product 007,
   the deepest of the nine), so every deck front edge stops at DECK_FRONT_Z:
   the whole swept body — tumbled, not upright — passes through empty air.
   Nothing structural of the vitrine passes GLASS_Z; the glazing plane is
   CH_FRONT_Z … 0.408. */
const DECK_FRONT_Z = 0.215   // deck front edge — the rear wall of the drop channel
const CH_REAR_Z = 0.215      // duct rear wall below the vitrine floor
const CH_FRONT_Z = 0.396     // inner face of the chin's front wall (= glazing plane)
const GLASS_Z = 0.402        // hard limit: no deck, liner or rail may pass this

const SLOT_X = [-0.5, -0.26, -0.02]
/* Coil geometry is deliberately subordinate to the merchandise: a 90 mm spring
   (radius 0.045 clears the widest product, 0.086) sitting on the deck, so 126–172
   mm products stand clear above it. Five turns of 4.4 mm graphite wire reach the
   front wire at z = 0.225 and enclose the product resting at ANCHOR_Z = 0.17 in
   the gap between z 0.115 and 0.225. Step stays exactly one pitch. */
const COIL_R = 0.045
const COIL_TURNS = 5
const COIL_PITCH = 0.11
const COIL_Z0 = -0.325
const ANCHOR_Z = 0.17        // product rest sits in the coil gap between z 0.115 and 0.225

const deckTop = (shelf: number): number => 1.72 - shelf * 0.38

const KEY_COLS = [0.281, 0.393, 0.505]
const KEY_ROWS_Y = [1.512, 1.408, 1.304, 1.2]
const KEY_SIZE = 0.086
const KEY_THICK = 0.014
const KEY_REST_Z = 0.3675
const KEY_PRESS_Z = 0.3625
const KEY_LAYOUT = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['CLR', '0', 'OK'],
]

export const buildVendingMachine = (): VendingMachine => {
  const M = createMaterials()
  const root = new THREE.Group()
  root.name = 'dispensary-unit-ag-001'

  const owned: THREE.BufferGeometry[] = []
  const ownedMaterials: THREE.Material[] = []
  const ownedTextures: THREE.Texture[] = []

  const bone = new Batch()
  const steel = new Batch()
  const anode = new Batch()
  const carbon = new Batch()
  const rubber = new Batch()
  const glassB = new Batch()
  const sheenB = new Batch()
  const ledWarm = new Batch()
  const ledBlue = new Batch()
  const ledAcid = new Batch()

  const own = <G extends THREE.BufferGeometry>(g: G): G => {
    owned.push(g)
    return g
  }
  const attach = (batch: Batch, material: THREE.Material): void => {
    const mesh = batch.build(material)
    if (!mesh) return
    owned.push(mesh.geometry)
    mesh.name = mesh.name || 'merged'
    root.add(mesh)
  }

  const cylinder = (
    r0: number,
    r1: number,
    h: number,
    seg: number,
    matrix: THREE.Matrix4,
  ): void => {
    const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1)
    steel.add(g, matrix)
  }

  /* ═════════════════════════ 1 · plinth ═════════════════════════ */
  // Drafted cast base: footprint flares out over the first 55 mm, then runs
  // vertical so the body appears to grow out of the casting.
  const plinthProfile: [number, number][] = [
    [-0.452, 0.055], [-0.452, 0.145], [0.452, 0.145],
    [0.452, 0.055], [0.436, 0.005], [-0.436, 0.005],
  ]
  anode.add(prism(plinthProfile, 1.328, 0.005))

  /* ════════════════════ 2 · display column shell ═════════════════ */
  bone.slab(X_L, X_D_R, Y_BODY, Y_TOP_D, Z_BACK, -0.4)     // back
  bone.slab(X_L, X_L + 0.03, Y_BODY, Y_WIN_T, -0.4, Z_DF)          // left wall
  bone.slab(X_D_R - 0.03, X_D_R, Y_BODY, Y_WIN_T, -0.4, Z_DF)      // right wall
  bone.slab(X_L, X_D_R, Y_WIN_T, Y_TOP_D, -0.4, Z_DF)       // header
  // chin, built as a frame around the chute so no boolean is needed
  bone.slab(X_L, X_TRAY_L, Y_BODY, Y_WIN_B, -0.4, Z_DF)
  bone.slab(X_TRAY_R, X_D_R, Y_BODY, Y_WIN_B, -0.4, Z_DF)
  // above the chute the chin is split by the drop duct: a rear block, a 24 mm
  // front wall (which carries the nameplate), and the open duct between them
  bone.slab(X_TRAY_L, X_TRAY_R, Y_TRAY_T, Y_WIN_B, -0.4, CH_REAR_Z)
  bone.slab(X_TRAY_L, X_TRAY_R, Y_TRAY_T, Y_WIN_B, CH_FRONT_Z, Z_DF)
  bone.slab(X_TRAY_L, X_TRAY_R, Y_BODY, Y_TRAY_B, -0.4, Z_DF)
  // canted stainless cap — the top section answers the plinth's draft
  steel.add(prism([
    [-0.443, Y_TOP_D - 0.002],
    [-0.443, Y_CAP_B],
    [0.423, Y_CAP_F],
    [0.423, Y_TOP_D - 0.002],
  ], 0.786, 0.005), T((X_L + X_D_R) / 2, 0, 0))

  /* ═══════════════════ 3 · vitrine interior liner ════════════════ */
  carbon.slab(-0.624, 0.104, Y_WIN_B - 0.006, Y_WIN_T + 0.002, Z_BACK + 0.036, Z_BACK + 0.044)
  carbon.slab(-0.624, -0.616, Y_WIN_B - 0.006, Y_WIN_T + 0.002, Z_BACK + 0.044, CH_FRONT_Z)
  carbon.slab(0.096, 0.104, Y_WIN_B - 0.006, Y_WIN_T + 0.002, Z_BACK + 0.044, CH_FRONT_Z)
  carbon.slab(-0.624, 0.104, Y_WIN_T - 0.006, Y_WIN_T + 0.002, Z_BACK + 0.044, CH_FRONT_Z)
  // the vitrine floor stops at the drop channel — beyond it the shelf is open to the glass
  carbon.slab(-0.624, 0.104, Y_WIN_B - 0.006, Y_WIN_B + 0.004, Z_BACK + 0.044, DECK_FRONT_Z)

  /* ═════════ 4 · shelves: decks, frames, glass, coils, anchors ═════ */
  const slots: MachineSlot[] = []
  const glassPanes: { x0: number; x1: number; y0: number; y1: number; z: number }[] = []

  for (let shelf = 0; shelf < 3; shelf++) {
    const top = deckTop(shelf)
    const bandTop = shelf === 0 ? 2.054 : deckTop(shelf - 1) - 0.017

    // deck: front edge pulled back to DECK_FRONT_Z, opening the drop channel.
    // Dark anodised, not bright steel: pale merchandise must read against the
    // shelf the way it does against a museum plinth.
    anode.slab(-0.618, 0.098, top - 0.016, top, -0.386, DECK_FRONT_Z, 0.003)

    // glazing: bottom rail sits on the deck, top rail under the deck above
    const yb = top + 0.016
    const yt = bandTop
    steel.slab(-0.616, 0.096, yb, yb + 0.014, 0.388, GLASS_Z, 0.003)       // bottom rail
    steel.slab(-0.616, 0.096, yt - 0.014, yt, 0.388, GLASS_Z, 0.003)       // top rail
    steel.slab(-0.616, -0.602, yb, yt, 0.388, GLASS_Z, 0.003)              // left stile
    steel.slab(0.082, 0.096, yb, yt, 0.388, GLASS_Z, 0.003)                // right stile

    glassPanes.push({ x0: -0.602, x1: 0.082, y0: yb + 0.014, y1: yt - 0.014, z: 0.402 })

    // shop light: a strip over the merchandise, not a bar across the glazing,
    // so each shelf reads as a lit display case
    ledWarm.slab(-0.586, 0.066, yt - 0.022, yt - 0.017, 0.06, 0.3, 0.001)

    for (let slot = 0; slot < 3; slot++) {
      const sx = SLOT_X[slot]

      // coil motor housing behind the coil's first turn
      anode.slab(sx - 0.052, sx + 0.052, top + 0.008, top + 0.104, -0.392, -0.322, 0.003)
      // drive shaft, stopping behind the release point so it cannot cut the falling product
      cylinder(0.0045, 0.0045, 0.56, 8, T(sx, top + COIL_R, -0.0478, Math.PI / 2, 0, 0))

      const spiral = new THREE.Object3D()
      spiral.name = `coil-${shelf}-${slot}`
      spiral.position.set(sx, top + COIL_R, COIL_Z0)
      const coilGeo = own(helixGeometry(COIL_R, COIL_TURNS, COIL_PITCH, 0.0022, 6))
      const coil = new THREE.Mesh(coilGeo, M.wire)
      coil.name = `helix-${shelf}-${slot}`
      spiral.add(coil)
      root.add(spiral)

      slots.push({
        shelf: shelf as 0 | 1 | 2,
        slot: slot as 0 | 1 | 2,
        anchor: new THREE.Vector3(sx, top, ANCHOR_Z),
        spiral,
        // one full turn advances the coil by exactly one product pitch
        step: Math.PI * 2,
      })
    }
  }

  /* ═══════════ 4b · standoff stainless surround (front elevation) ═══════════ */
  // A 30 mm frame standing 22 mm proud of the bone face: the glazed band reads
  // as a framed vitrine set into the cabinet rather than a hole in a box.
  steel.slab(-0.634, -0.604, 0.916, 2.064, 0.415, 0.442, 0.004)
  steel.slab(0.084, 0.114, 0.916, 2.064, 0.415, 0.442, 0.004)
  steel.slab(-0.604, 0.084, 0.916, 0.946, 0.415, 0.442, 0.004)
  steel.slab(-0.604, 0.084, 2.034, 2.064, 0.415, 0.442, 0.004)

  /* ══════════════════════ 5 · fused glass panes ══════════════════ */
  for (const p of glassPanes) {
    glassB.add(chamferBox(p.x1 - p.x0, p.y1 - p.y0, 0.012, 0.0015), T(
      (p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, p.z,
    ))
    sheenB.add(new THREE.PlaneGeometry(p.x1 - p.x0, p.y1 - p.y0), T(
      (p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, p.z + 0.0075,
    ))
  }

  /* ═════════════════════ 6 · service column ═════════════════════ */
  bone.slab(X_S_L, X_S_L + 0.032, Y_BODY, Y_TOP_S, -0.4, Z_SF)
  bone.slab(X_S_R - 0.032, X_S_R, Y_BODY, Y_TOP_S, -0.4, Z_SF)
  bone.slab(X_S_L, X_S_R, Y_BODY, Y_TOP_S, Z_BACK, -0.4)
  bone.slab(X_S_L + 0.032, X_S_R - 0.032, Y_FASCIA_T, Y_TOP_S, -0.4, Z_SF)
  bone.slab(X_S_L + 0.032, X_S_R - 0.032, Y_BODY, Y_FASCIA_B, -0.4, Z_SF)
  steel.slab(X_S_L - 0.002, X_S_R + 0.002, Y_TOP_S, Y_TOP_S + 0.04, Z_BACK - 0.003, Z_SF + 0.003, 0.005)

  // recessed technical fascia + 20 mm reveal
  anode.slab(0.168, 0.618, Y_FASCIA_B, Y_FASCIA_T, 0.3425, Z_FASCIA)
  anode.slab(0.169, 0.189, Y_FASCIA_B + 0.001, Y_FASCIA_T - 0.001, Z_FASCIA, Z_SF)
  anode.slab(0.597, 0.617, Y_FASCIA_B + 0.001, Y_FASCIA_T - 0.001, Z_FASCIA, Z_SF)
  anode.slab(0.189, 0.597, Y_FASCIA_T - 0.021, Y_FASCIA_T - 0.001, Z_FASCIA, Z_SF)
  anode.slab(0.189, 0.597, Y_FASCIA_B + 0.001, Y_FASCIA_B + 0.021, Z_FASCIA, Z_SF)

  // carbon spine showing through the 6 mm reveal
  carbon.slab(0.09, 0.1345, Y_BODY, Y_TOP_S, -0.42, 0.395, 0.002)

  /* ═══════════════════════ 7 · LCD module ═══════════════════════ */
  steel.slab(0.259, 0.527, 1.632, 1.646, 0.3545, 0.3715, 0.003)
  steel.slab(0.259, 0.527, 1.73, 1.744, 0.3545, 0.3715, 0.003)
  steel.slab(0.259, 0.273, 1.646, 1.73, 0.3545, 0.3715, 0.003)
  steel.slab(0.513, 0.527, 1.646, 1.73, 0.3545, 0.3715, 0.003)

  const lcdModule = createLcd()
  const lcdGeo = own(new THREE.PlaneGeometry(0.24, 0.084))
  const lcdMesh = new THREE.Mesh(lcdGeo, lcdModule.material)
  lcdMesh.name = 'lcd'
  lcdMesh.position.set(0.393, 1.688, 0.3688)
  root.add(lcdMesh)
  ownedMaterials.push(lcdModule.material)
  ownedTextures.push(lcdModule.texture)
  const lcd: MachineLCD = lcdModule.lcd

  /* ═════════════════════════ 8 · keypad ═════════════════════════ */
  anode.slab(0.213, 0.573, 1.13, 1.57, 0.3485, 0.3645, 0.003)

  const keys = new Map<string, THREE.Object3D>()
  KEY_LAYOUT.forEach((row, r) => {
    row.forEach((label, c) => {
      const kx = KEY_COLS[c]
      const ky = KEY_ROWS_Y[r]
      // dark shaft so a pressed cap reads as travel, not a floating tile
      carbon.slab(kx - 0.026, kx + 0.026, ky - 0.026, ky + 0.026, 0.352, 0.362, 0.002)

      const [u0, v0, u1, v1] = M.atlas.cell(label)
      const du = u1 - u0
      const dv = v1 - v0
      // the label lives on the keycap's +Z face (the one facing the customer)
      const geo = own(chamferBox(KEY_SIZE, KEY_SIZE, KEY_THICK, 0.0028, (_nx, _ny, nz, x, y) => {
        if (nz > 0.9) {
          return [
            u0 + ((x + KEY_SIZE / 2) / KEY_SIZE) * du,
            v0 + ((y + KEY_SIZE / 2) / KEY_SIZE) * dv,
          ]
        }
        return M.atlas.flat
      }))
      const cap = new THREE.Mesh(geo, M.keypad)
      cap.name = `key-${label}`
      cap.position.set(kx, ky, KEY_REST_Z)
      cap.userData.label = label
      cap.userData.restZ = KEY_REST_Z
      cap.userData.pressedZ = KEY_PRESS_Z
      root.add(cap)
      keys.set(label, cap)
    })
  })

  /* ═══════════════════ 9 · payment module ═══════════════════════ */
  anode.slab(0.213, 0.573, 0.836, 1.086, 0.3485, 0.3645, 0.003)

  // coin slot: chrome bezel around a 6 mm slot
  steel.slab(0.244, 0.3, 0.856, 0.876, 0.356, 0.3735, 0.002)
  steel.slab(0.244, 0.3, 1.046, 1.066, 0.356, 0.3735, 0.002)
  steel.slab(0.244, 0.269, 0.876, 1.046, 0.356, 0.3735, 0.002)
  steel.slab(0.275, 0.3, 0.876, 1.046, 0.356, 0.3735, 0.002)
  carbon.slab(0.2695, 0.2745, 0.878, 1.044, 0.35, 0.3605, 0.001)

  // card reader plate + modelled contactless glyph
  steel.slab(0.366, 0.52, 0.866, 1.056, 0.3645, 0.3725, 0.003)
  for (const [i, radius] of [0.012, 0.022, 0.032, 0.042].entries()) {
    const g = new THREE.TorusGeometry(radius, 0.0032, 4, 20, Math.PI * 0.5)
    steel.add(g, new THREE.Matrix4().makeTranslation(0.443, 0.961, 0.3738)
      .multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 4))
      .multiply(new THREE.Matrix4().makeScale(1, 1, 1 + i * 0)))
  }
  steel.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 10), T(0.397, 0.961, 0.3742, Math.PI / 2, 0, 0))

  // indicator LEDs
  const led = (batch: Batch, x: number, y: number): void => {
    batch.add(new THREE.CylinderGeometry(0.0048, 0.0048, 0.005, 10), T(x, y, 0.3745, Math.PI / 2, 0, 0))
  }
  led(ledBlue, 0.333, 1.02)
  led(ledBlue, 0.333, 0.998)
  led(ledAcid, 0.333, 0.976)

  /* ═══════════════════ 10 · receipt printer ═════════════════════ */
  steel.slab(0.243, 0.543, 0.548, 0.76, 0.3585, 0.3665, 0.003)
  steel.slab(0.283, 0.503, 0.62, 0.639, 0.357, 0.3705, 0.002)
  steel.slab(0.283, 0.503, 0.642, 0.661, 0.357, 0.3705, 0.002)
  carbon.slab(0.293, 0.493, 0.6392, 0.6418, 0.348, 0.362, 0.001)

  const printerMouth = new THREE.Object3D()
  printerMouth.name = 'printer-mouth'
  printerMouth.position.set(0.393, 0.6405, 0.3708)
  root.add(printerMouth)

  /* ══════════════════════ 11 · chute hatch ══════════════════════ */
  // rubber compression bead on the cabinet face
  carbon.slab(X_TRAY_L - 0.008, X_TRAY_R + 0.008, Y_TRAY_B - 0.008, Y_TRAY_B + 0.004, 0.42, 0.4226, 0.001)
  carbon.slab(X_TRAY_L - 0.008, X_TRAY_R + 0.008, Y_TRAY_T - 0.004, Y_TRAY_T + 0.008, 0.42, 0.4226, 0.001)
  carbon.slab(X_TRAY_L - 0.008, X_TRAY_L + 0.004, Y_TRAY_B - 0.008, Y_TRAY_T + 0.008, 0.42, 0.4226, 0.001)
  carbon.slab(X_TRAY_R - 0.004, X_TRAY_R + 0.008, Y_TRAY_B - 0.008, Y_TRAY_T + 0.008, 0.42, 0.4226, 0.001)

  // ── chute + drop duct: machined carbon liner, open at the hatch ──
  carbon.slab(X_TRAY_L + 0.002, X_TRAY_R - 0.002, 0.292, TRAY_FLOOR, 0.105, 0.424)                       // tray floor
  carbon.slab(X_TRAY_L + 0.002, X_TRAY_R - 0.002, TRAY_FLOOR, Y_TRAY_T, 0.105, 0.115)                   // tray rear wall
  carbon.slab(X_TRAY_L + 0.002, X_TRAY_R - 0.002, Y_TRAY_T - 0.01, Y_TRAY_T, 0.105, CH_REAR_Z)          // tray ceiling, behind the duct
  carbon.slab(X_TRAY_L + 0.002, X_TRAY_R - 0.002, Y_TRAY_T - 0.01, Y_TRAY_T, CH_FRONT_Z - 0.004, 0.424)  // tray ceiling, in front of it
  carbon.slab(X_TRAY_L + 0.002, X_TRAY_L + 0.01, TRAY_FLOOR, Y_TRAY_T, 0.105, 0.424)                    // tray left wall
  carbon.slab(X_TRAY_R - 0.01, X_TRAY_R - 0.002, TRAY_FLOOR, Y_TRAY_T, 0.105, 0.424)                    // tray right wall
  carbon.slab(X_TRAY_L + 0.002, X_TRAY_L + 0.008, Y_TRAY_T, Y_WIN_B, CH_REAR_Z, CH_FRONT_Z)             // duct left wall
  carbon.slab(X_TRAY_R - 0.008, X_TRAY_R - 0.002, Y_TRAY_T, Y_WIN_B, CH_REAR_Z, CH_FRONT_Z)             // duct right wall
  carbon.slab(X_TRAY_L + 0.002, X_TRAY_R - 0.002, Y_TRAY_T, Y_WIN_B, CH_REAR_Z, CH_REAR_Z + 0.008)      // duct rear wall
  carbon.slab(X_TRAY_L + 0.002, X_TRAY_R - 0.002, Y_TRAY_T, Y_WIN_B, 0.3925, CH_FRONT_Z - 0.0005)       // duct front wall

  // galvanised deflector ramp — it sits in the dead zone behind the fall path
  // and sends anything that lands back aft forward to the hatch
  {
    const ramp = new Batch()
    ramp.add(
      chamferBox(X_TRAY_R - X_TRAY_L - 0.02, 0.288, 0.005, 0.002),
      T((X_TRAY_L + X_TRAY_R) / 2, 0.444, 0.16, -0.3386, 0, 0),
    )
    // folded hem at the toe: catches a highlight and reads as a real deflector
    ramp.slab(X_TRAY_L + 0.012, X_TRAY_R - 0.012, 0.302, 0.32, 0.194, 0.208, 0.002)
    const mesh = ramp.build(M.steel)
    if (mesh) { mesh.name = 'chute-ramp'; owned.push(mesh.geometry); root.add(mesh) }
  }

  // hinge bracket + bosses (right jamb)
  steel.slab(0.073, 0.105, 0.286, 0.654, 0.4202, 0.4262, 0.002)
  cylinder(0.011, 0.011, 0.026, 10, T(0.089, 0.312, 0.434))
  cylinder(0.011, 0.011, 0.026, 10, T(0.089, 0.628, 0.434))

  const door = new THREE.Group()
  door.name = 'chute-hatch'
  door.position.set(0.089, 0.47, 0.434)
  {
    const plate = new Batch()
    plate.slab(-0.674, 0, -0.182, 0.182, -0.007, 0.007, 0.004)
    plate.slab(-0.662, -0.608, -0.013, 0.013, 0.007, 0.017, 0.003)
    const mesh = plate.build(M.steel)
    if (mesh) { owned.push(mesh.geometry); door.add(mesh) }

    const seal = new Batch()
    seal.slab(-0.664, -0.01, -0.172, -0.158, -0.0108, -0.007, 0.001)
    seal.slab(-0.664, -0.01, 0.158, 0.172, -0.0108, -0.007, 0.001)
    seal.slab(-0.664, -0.65, -0.158, 0.158, -0.0108, -0.007, 0.001)
    seal.slab(-0.024, -0.01, -0.158, 0.158, -0.0108, -0.007, 0.001)
    // rubber face pad: steel frame, rubber inset, chrome pull — three materials
    seal.slab(-0.585, -0.038, -0.134, 0.134, 0.007, 0.0104, 0.002)
    const sealMesh = seal.build(M.rubber)
    if (sealMesh) { owned.push(sealMesh.geometry); door.add(sealMesh) }
  }
  root.add(door)
  const doorOpenAngle = 1.72

  /* ═══════════════════════ 12 · nameplate ═══════════════════════ */
  steel.slab(-0.5, -0.1, 0.7, 0.775, 0.418, 0.424, 0.002)

  /* ═══════════════════ 13 · merge the static batches ════════════ */
  attach(bone, M.bone)
  attach(steel, M.steel)
  attach(anode, M.anode)
  attach(carbon, M.carbon)
  attach(rubber, M.rubber)
  attach(ledWarm, M.ledWarm)
  attach(ledBlue, M.ledBlue)
  attach(ledAcid, M.ledAcid)

  const glassMesh = glassB.build(M.glass)
  if (glassMesh) {
    glassMesh.name = 'vitrine-glass'
    glassMesh.renderOrder = 2
    owned.push(glassMesh.geometry)
    root.add(glassMesh)
  }
  const sheenMesh = sheenB.build(M.sheen)
  if (sheenMesh) {
    sheenMesh.name = 'glass-sheen'
    sheenMesh.renderOrder = 3
    owned.push(sheenMesh.geometry)
    root.add(sheenMesh)
  }

  /* ═══════════════════ 14 · printed decals ══════════════════════ */
  const decal = (
    tex: THREE.CanvasTexture,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    ry: number,
  ): THREE.Mesh => {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      roughness: 0.52,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      envMapIntensity: 0.8,
    })
    const geo = own(new THREE.PlaneGeometry(w, h))
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.rotation.y = ry
    ownedMaterials.push(mat)
    ownedTextures.push(tex)
    root.add(mesh)
    return mesh
  }

  // front header
  decal(headerDecal(), 0.78, 0.18, -0.26, 2.16, Z_DF + 0.0009, 0)
  // engraved nameplate on the chute
  decal(nameplateDecal(), 0.4, 0.075, -0.3, 0.7375, 0.4243, 0)
  // "RECEIPT" caption under the printer mouth
  decal(printerDecal(), 0.2, 0.048, 0.393, 0.596, 0.3668, 0)
  // campaign wordmark, running down the display column's outer side
  decal(sideBrandDecal(), 0.8, 1.38, X_L - 0.0012, 1.55, 0.01, -Math.PI / 2)
  // manufacturer plate with a real Code 39 barcode
  decal(makerDecal(), 0.34, 0.26, X_L - 0.0012, 0.33, 0.23, -Math.PI / 2)
  // hazard / caution label
  decal(warningDecal(), 0.32, 0.2, X_L - 0.0012, 0.3, -0.2, -Math.PI / 2)

  /* ═══════════════════════ 15 · finish ══════════════════════════ */
  root.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(root)

  const trayAnchor = new THREE.Vector3(
    (X_TRAY_L + X_TRAY_R) / 2,
    TRAY_FLOOR,
    0.26,
  )

  const dispose = (): void => {
    for (const g of owned) g.dispose()
    for (const m of ownedMaterials) m.dispose()
    for (const t of ownedTextures) {
      if (t instanceof THREE.CanvasTexture) releaseDecal(t)
      else t.dispose()
    }
    owned.length = 0
    ownedMaterials.length = 0
    ownedTextures.length = 0
    for (const slot of slots) slot.spiral.clear()
    root.clear()
    M.dispose()
  }

  return {
    root,
    slots,
    slotAt: (shelf: number, slot: number) => slots[shelf * 3 + slot],
    keys,
    lcd,
    door,
    doorOpenAngle,
    printerMouth,
    trayAnchor,
    bounds,
    dispose,
  }
}

/** Exposed for the dev harness: the palette the machine was built from. */
export const MACHINE_SKIN = SKIN
