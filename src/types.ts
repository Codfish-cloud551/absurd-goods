/**
 * ABSURD GOODS® — FROZEN INTERFACE CONTRACT.
 *
 * Every module in this project compiles against this file. Treat it as the
 * shared spine: implementations may change freely, these signatures may not.
 */
import type * as THREE from 'three'

export type ProductId = '001' | '002' | '003' | '004' | '005' | '006' | '007' | '008' | '009'

export const PRODUCT_IDS: ProductId[] = [
  '001', '002', '003', '004', '005', '006', '007', '008', '009',
]

export interface ProductSpec {
  id: ProductId
  /** Display name, e.g. "SUNDAY" */
  name: string
  /** Virtual price in euro */
  price: number
  /** The campaign line, e.g. "24 HOURS. ZERO OBLIGATIONS." */
  tagline: string
  /** Physical packaging description shown in the showcase */
  material: string
  /** Shelf index 0..2 on the machine (top → bottom) */
  shelf: 0 | 1 | 2
  /** Slot index 0..2 within the shelf */
  slot: 0 | 1 | 2
  /** Technical spec block printed in the showcase + poster */
  spec: {
    capacity: string
    batch: string
    origin: string
    weight: string
    warning: string
  }
  /** Campaign stage palette — background / ink / accent hex */
  campaign: {
    bg: string
    ink: string
    accent: string
  }
  /** Editorial body copy, one paragraph per entry */
  description: string[]
  /** Footer micro-lines for the exported poster */
  posterLines: string[]
}

/* ────────────────────────── MACHINE ────────────────────────── */

export interface MachineSlot {
  shelf: 0 | 1 | 2
  slot: 0 | 1 | 2
  /** Product rest position in machine-local space */
  anchor: THREE.Vector3
  /** The helix the product sits in; rotates about its own local Z */
  spiral: THREE.Object3D
  /** Radians the helix advances for a single dispense step */
  step: number
}

export interface MachineLCD {
  /** Paints the monochrome display. Max 4 lines, ~20 chars each. */
  setLines(lines: string[]): void
  /** Sets the emissive/backlight tint (hex). */
  setTint(hex: string): void
}

export interface VendingMachine {
  root: THREE.Group
  /** 3 shelves × 3 slots, indexable via `slotAt(shelf, slot)` */
  slots: MachineSlot[]
  slotAt(shelf: number, slot: number): MachineSlot
  /** Physical keypad keys, keyed by their printed label ("0".."9", "CLR", "OK") */
  keys: Map<string, THREE.Object3D>
  lcd: MachineLCD
  /** Hinged pickup door; rotate its local Y by `doorOpenAngle` to open */
  door: THREE.Object3D
  doorOpenAngle: number
  printerMouth: THREE.Object3D
  /** Where a dispensed product comes to rest inside the tray (machine-local) */
  trayAnchor: THREE.Vector3
  /** Machine silhouette bounding box, used by the camera rig to frame it */
  bounds: THREE.Box3
  dispose(): void
}

/* ────────────────────────── PRODUCTS ───────────────────────── */

export interface BuiltProduct {
  id: ProductId
  /** Retail-ready object, ~0.16 units tall, origin at its base centre. */
  root: THREE.Group
  /** Hero variant for the campaign stage; may reuse geometry/materials. */
  hero: THREE.Group
  dispose(): void
}

/* ────────────────────────── STAGE ──────────────────────────── */

export interface StageOptions {
  /** Called when the WebGL context is lost and restored. */
  onContextRestore?: () => void
}

export interface Stage {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  /** Studio lighting + procedural environment map. */
  setEnvironment(preset: 'warm' | 'cool'): void
  /** Cross-fades the clear colour + fog to a new hex. */
  setBackground(hex: string, fadeMs?: number): void
  start(): void
  stop(): void
  resize(): void
  dispose(): void
}

export type ViewName = 'intro' | 'overview' | 'read' | 'pay'

export interface CameraRig {
  camera: THREE.PerspectiveCamera
  /** Master update; call once per rendered frame with delta seconds. */
  update(dt: number): void
  goTo(view: ViewName, opts?: { duration?: number }): Promise<void>
  /** Frames an object from a product-photography angle. */
  focusOn(object: THREE.Object3D, opts?: { duration?: number; padding?: number; azimuth?: number; elevation?: number }): Promise<void>
  /** Enables the constrained orbit gesture (machine mode only). */
  setOrbitEnabled(on: boolean): void
  /** Frames the camera for a full-screen campaign hero. */
  campaignFrame(object: THREE.Object3D, opts?: { duration?: number }): Promise<void>
  resize(): void
}

/* ────────────────────────── AUDIO ──────────────────────────── */

export interface AudioBus {
  /** Must be called from a user gesture before anything is audible. */
  unlock(): Promise<void>
  setEnabled(on: boolean): void
  readonly enabled: boolean
  keypress(label: string): void
  confirm(): void
  reject(): void
  /** Stepper motor whirr for `ms`. */
  motor(ms: number): void
  /** Product hitting the tray. */
  drop(): void
  door(open: boolean): void
  /** Thermal printer head for `ms`. */
  printer(ms: number): void
  /** Campaign reveal tone. */
  reveal(): void
  dispose(): void
}

/* ────────────────────────── STATE ──────────────────────────── */

export type Phase =
  | 'boot'
  | 'idle'
  | 'browsing'
  | 'keying'
  | 'processing'
  | 'dispensing'
  | 'collectable'
  | 'campaign'

export type PanelName = 'inventory' | 'receipts' | 'about'

export interface ReceiptRecord {
  /** Sequential purchase number, 1-based */
  serial: number
  productId: ProductId
  name: string
  price: number
  /** Fake transaction reference, e.g. "AG-8F31-C4" */
  txn: string
  /** ISO date string of the purchase */
  date: string
}

/* ────────────────────────── UI MODULES ─────────────────────── */

export interface HudActions {
  onProductHover(id: ProductId | null): void
  onProductSelect(id: ProductId | null): void
  onBuy(): void
  onToggleSound(): void
  onOpenPanel(name: PanelName): void
  onClosePanel(): void
  onRestock(): void
}

export interface CampaignActions {
  onClose(): void
  onSavePoster(): void
  onSaveReceipt(): void
}
