/**
 * ABSURD GOODS® — application integrator (module `flow`).
 *
 * Owns nothing but the wiring: the store is the single authority on state, the
 * stage owns the render loop, the rig owns the camera and every module below us
 * is frozen. Everything here is a reaction to `store.get().phase`.
 */
import * as THREE from 'three'
import { gsap } from 'gsap'

import { createStore } from './core/state'
import type { StoreSnapshot } from './core/state'
import { createStage } from './core/renderer'
import { createCameraRig } from './core/camera'
import { SKIN } from './core/env'
import { createAudioBus } from './audio/synth'
import { buildVendingMachine } from './machine/machine'
import { buildProduct } from './products/index'
import { createHud } from './ui/hud'
import { createPanels } from './ui/panels'
import { createCampaign } from './ui/campaign'
import { renderPosterAsync } from './ui/poster'
import { renderReceiptAsync } from './ui/receipt'
import { downloadCanvas } from './ui/download'
import { runDispense } from './anim/dispense'
import type { DispenseBeat } from './anim/dispense'
import { PRODUCTS, PRODUCTS_ORDERED } from './data/catalog'
import { PRODUCT_IDS } from './types'
import type { PanelName, Phase, ProductId, ProductSpec, ReceiptRecord } from './types'
import { euro } from './data/catalog'

export interface App {
  destroy(): void
}

/* ─────────────────────────── constants ─────────────────────────── */

const DISPENSE_TIMEOUT_MS = 18_000
const PROCESS_MS = 900
const PRINTER_MS = 1400
const HOVER_MIN_MS = 70
const CAPTURE_W = 864
const CAPTURE_H = 1000

const LCD_IDLE = ['ABSURD GOODS(R)', 'AG-001 READY', 'SELECT ITEM', 'CREDIT 0.00 EUR']

/* ─────────────────────────── helpers ───────────────────────────── */

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const isTypingTarget = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true
}

type Hit = { kind: 'product'; id: ProductId } | { kind: 'key'; label: string } | { kind: 'tray' }

interface ProductEntry {
  built: ReturnType<typeof buildProduct>
  object: THREE.Object3D
}

interface PhaseLog {
  t: number
  phase: Phase
  selected: ProductId | null
  collection: number
  note?: string
}

const readNumber = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/** Dev-only append log so the CDP harness can read what happened across reloads. */
const JOURNAL_KEY = 'ag-journal'
const loadJournal = (): PhaseLog[] => {
  if (!import.meta.env.DEV) return []
  try {
    const raw = window.localStorage.getItem(JOURNAL_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as PhaseLog[]).slice(-200) : []
  } catch {
    return []
  }
}

/* ─────────────────────────── app ───────────────────────────────── */

export const createApp = (canvas: HTMLCanvasElement, uiRoot: HTMLElement): App => {
  let disposed = false

  /* ═══════════════════════ bootstrap ═══════════════════════════ */

  const store = createStore()
  const stage = createStage(canvas)
  const rig = createCameraRig(stage.camera)
  const audio = createAudioBus()
  const machine = buildVendingMachine()

  stage.scene.add(machine.root)
  stage.setSubject(machine.root)
  rig.setSubject(machine.root)

  /* real anchors for the `read` / `pay` shots, `null` falls back inside the rig */
  const findByName = (name: string): THREE.Object3D | null => {
    let found: THREE.Object3D | null = null
    machine.root.traverse((n) => {
      if (!found && n.name === name) found = n
    })
    return found
  }
  rig.setAnchor('read', findByName('vitrine-glass') ?? findByName('lcd'))
  rig.setAnchor('pay', findByName('lcd') ?? machine.keys.get('OK') ?? null)

  /* ── products on their coils ── */
  const products = new Map<ProductId, ProductEntry>()
  for (const spec of PRODUCTS_ORDERED) {
    const built = buildProduct(spec.id)
    const slot = machine.slotAt(spec.shelf, spec.slot)
    built.root.position.copy(slot.anchor)
    machine.root.add(built.root)
    products.set(spec.id, { built, object: built.root })
  }

  /* ── chute cockpit: invisible framing box over the pickup hatch + tray.
        The hatch and the dispensed item must both be in the collect shot. ── */
  const trayGeo = new THREE.BoxGeometry(0.34, 0.42, 0.34)
  const trayMat = new THREE.MeshBasicMaterial()
  const trayProxy = new THREE.Mesh(trayGeo, trayMat)
  trayProxy.name = 'chute-cockpit-subject'
  trayProxy.visible = false
  trayProxy.position.set(-0.16, 0.44, 0.33)
  machine.root.add(trayProxy)

  /* ── receipt paper strip ── */
  const paperGeo = new THREE.PlaneGeometry(0.17, 0.2)
  paperGeo.translate(0, -0.1, 0)
  const paperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(SKIN.boneHi),
    roughness: 0.88,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(SKIN.boneLo),
    emissiveIntensity: 0.18,
  })
  const paper = new THREE.Mesh(paperGeo, paperMat)
  paper.name = 'receipt-paper'
  paper.position.set(0, 0.004, 0.006)
  paper.visible = false
  machine.printerMouth.add(paper)

  /* ═══════════════════════ ui ═════════════════════════════════ */

  const hudActions = {
    onProductHover: (id: ProductId | null) => setHover(id),
    onProductSelect: (id: ProductId | null) => selectProduct(id, true),
    onBuy: () => {
      const sel = store.get().selected
      if (sel) void beginPurchase(sel)
    },
    onToggleSound: () => {
      const on = store.toggleSound()
      audio.setEnabled(on)
      void audio.unlock().catch(() => undefined)
      hud.flash(on ? 'SOUND ON' : 'SOUND OFF')
    },
    onOpenPanel: (name: PanelName) => store.setPanel(name),
    onClosePanel: () => store.setPanel(null),
    onRestock: () => restockAll(),
  }

  const hud = createHud(uiRoot, hudActions)

  const panels = createPanels(uiRoot, {
    onClose: () => store.setPanel(null),
    onRestock: () => restockAll(),
    onOpenReceipt: (record: ReceiptRecord) => void saveReceiptFile(record),
    onSelectProduct: (id: ProductId) => {
      store.setPanel(null)
      selectProduct(id, true)
    },
  })

  const campaign = createCampaign(uiRoot, {
    onClose: () => void endCampaign(),
    onSavePoster: () => void savePoster(),
    onSaveReceipt: () => {
      if (lastRecord) void saveReceiptFile(lastRecord)
    },
    onToggleSpin: (paused: boolean) => applySpinPaused(paused),
  })

  /* ── collect strip: the pickup door is a 3D target, this is its DOM twin ──
     Styled by `.ag-collect` in the appended block of src/styles/ui.css. */
  const prompt = document.createElement('button')
  prompt.type = 'button'
  prompt.className = 'ag-collect'
  prompt.hidden = true
  const collectLabel = document.createElement('span')
  collectLabel.className = 'ag-collect__label'
  collectLabel.textContent = 'COLLECT ITEM'
  const collectItem = document.createElement('span')
  collectItem.className = 'ag-collect__item'
  const collectArrow = document.createElement('span')
  collectArrow.className = 'ag-collect__arrow'
  collectArrow.setAttribute('aria-hidden', 'true')
  collectArrow.textContent = '→'
  prompt.append(collectLabel, collectItem, collectArrow)
  uiRoot.appendChild(prompt)

  /* the HUD is chrome for the machine; the campaign owns the frame while it is up */
  const setHudVisible = (on: boolean): void => {
    const s = hud.el.style
    s.transition = 'opacity 420ms ease'
    s.opacity = on ? '1' : '0'
    s.visibility = on ? 'visible' : 'hidden'
  }

  /* ═══════════════════════ lcd ════════════════════════════════ */

  const setLcd = (lines: string[], tint: string = SKIN.acid): void => {
    machine.lcd.setLines(lines)
    machine.lcd.setTint(tint)
  }

  /* ═══════════════════════ audio gate ═════════════════════════ */

  const unlockAudio = (): void => {
    void audio.unlock().catch(() => undefined)
    audio.setEnabled(store.get().soundOn)
  }
  window.addEventListener('pointerdown', unlockAudio, { capture: true, once: true, passive: true })
  window.addEventListener('keydown', unlockAudio, { capture: true, once: true })

  /* ═══════════════════════ scheduling ═════════════════════════ */

  const timers = new Set<number>()

  const sleep = (ms: number): Promise<void> =>
    new Promise<void>((resolve) => {
      const id = window.setTimeout(() => {
        timers.delete(id)
        resolve()
      }, ms)
      timers.add(id)
    })

  const later = (ms: number, fn: () => void): void => {
    const id = window.setTimeout(() => {
      timers.delete(id)
      fn()
    }, ms)
    timers.add(id)
  }

  /** Resolves `null` when the timeout wins; never leaves a rejection unhandled. */
  const raceTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
    new Promise<T | null>((resolve, reject) => {
      let settled = false
      const id = window.setTimeout(() => {
        timers.delete(id)
        if (settled) return
        settled = true
        resolve(null)
      }, ms)
      timers.add(id)
      p.then(
        (v) => {
          if (settled) return
          settled = true
          window.clearTimeout(id)
          timers.delete(id)
          resolve(v)
        },
        (e: unknown) => {
          if (settled) return
          settled = true
          window.clearTimeout(id)
          timers.delete(id)
          reject(e instanceof Error ? e : new Error(String(e)))
        },
      )
    })

  /* ═══════════════════════ debug surface ══════════════════════ */

  const debug = {
    phase: 'boot' as Phase,
    selected: null as ProductId | null,
    typed: '',
    stock: {} as Record<ProductId, number>,
    collection: 0,
    campaignOpen: false,
    lastError: null as string | null,
    log: loadJournal(),
    products: [] as { id: ProductId; pos: [number, number, number]; visible: boolean }[],
  }
  debug.products = PRODUCTS_ORDERED.map((spec) => {
    const entry = products.get(spec.id)
    const p = entry ? entry.object.position : new THREE.Vector3()
    return { id: spec.id, pos: [p.x, p.y, p.z] as [number, number, number], visible: entry ? entry.object.visible : false }
  })
  const noteError = (e: unknown): void => {
    debug.lastError = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    journal(`ERR ${debug.lastError.slice(0, 120)}`)
  }
  Object.assign(window, { __APP_DEBUG: debug })

  const persistLog = (): void => {
    if (!import.meta.env.DEV) return
    try {
      window.localStorage.setItem(JOURNAL_KEY, JSON.stringify(debug.log.slice(-200)))
    } catch {
      /* private mode — the live object is enough */
    }
  }

  const journal = (note: string): void => {
    const s = store.get()
    const last = debug.log[debug.log.length - 1]
    if (note === '' && last && last.phase === s.phase && last.collection === s.collection.length) return
    debug.log.push({ t: Date.now(), phase: s.phase, selected: s.selected, collection: s.collection.length, note })
    if (debug.log.length > 240) debug.log.shift()
    persistLog()
  }

  const syncDebug = (s: Readonly<StoreSnapshot>, push: boolean): void => {
    debug.phase = s.phase
    debug.selected = s.selected
    debug.typed = s.typed
    debug.stock = s.stock
    debug.collection = s.collection.length
    debug.campaignOpen = campaign.isOpen()
    /* one attribute drives the whole chrome fade (see the appended ui.css block) */
    const rootEl = document.documentElement
    if (s.selected) {
      if (rootEl.dataset['selected'] !== s.selected) rootEl.dataset['selected'] = s.selected
    } else if (rootEl.dataset['selected'] !== undefined) {
      delete rootEl.dataset['selected']
    }
    if (push) journal('')
  }

  /* ═══════════════════════ hover / pick ═══════════════════════ */

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const productOf = new Map<THREE.Object3D, ProductId>()
  for (const [id, entry] of products) productOf.set(entry.object, id)

  let hovered: ProductId | null = null
  let pendingHover: { x: number; y: number } | null = null
  let lastHoverAt = 0
  let downAt: { x: number; y: number; t: number } | null = null

  const resolveHit = (obj: THREE.Object3D): Hit | null => {
    let node: THREE.Object3D | null = obj
    while (node) {
      const id = productOf.get(node)
      if (id) return { kind: 'product', id }
      const label = node.userData?.label
      if (typeof label === 'string' && machine.keys.get(label) === node) return { kind: 'key', label }
      if (node === machine.door) return { kind: 'tray' }
      if (node === machine.root) return null
      node = node.parent
    }
    return null
  }

  const pick = (clientX: number, clientY: number): Hit | null => {
    if (!machine.root.visible) return null
    const rect = canvas.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return null
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(pointer, stage.camera)
    const hits = raycaster.intersectObject(machine.root, true)
    for (const h of hits) {
      const hit = resolveHit(h.object)
      if (hit) return hit
    }
    return null
  }

  const screenPoint = (o: THREE.Object3D | null): [number, number] | null => {
    if (!o) return null
    const box = new THREE.Box3().setFromObject(o)
    if (box.isEmpty()) return null
    const v = box.getCenter(new THREE.Vector3()).project(stage.camera)
    const r = canvas.getBoundingClientRect()
    return [Math.round(r.left + ((v.x + 1) / 2) * r.width), Math.round(r.top + ((1 - v.y) / 2) * r.height)]
  }

  const projectBox = (box: THREE.Box3): [number, number, number, number] => {
    const r = canvas.getBoundingClientRect()
    const v = new THREE.Vector3()
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
      v.project(stage.camera)
      const x = r.left + ((v.x + 1) / 2) * r.width
      const y = r.top + ((1 - v.y) / 2) * r.height
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    return [minX, minY, maxX, maxY]
  }

  Object.assign(debug, {
    pickAt: (x: number, y: number): string => {
      const h = pick(x, y)
      return h ? (h.kind === 'product' ? `product:${h.id}` : h.kind === 'key' ? `key:${h.label}` : 'tray') : 'none'
    },
    screenOf: (id: ProductId): [number, number] | null => screenPoint(products.get(id)?.object ?? null),
    screenKey: (label: string): [number, number] | null => screenPoint(machine.keys.get(label) ?? null),
    setDetailAz: (deg: number): number => {
      detailAzDeg = deg
      return detailAzDeg
    },
    /** Projected pixel geometry of one product and of the whole cabinet. */
    measure: (id: ProductId) => {
      const entry = products.get(id)
      if (!entry) return null
      const p = projectBox(new THREE.Box3().setFromObject(entry.object))
      const c = projectBox(new THREE.Box3().setFromObject(machine.root))
      /* display column, machine-local == world (the machine root is untransformed) */
      const vitrine = projectBox(
        new THREE.Box3(new THREE.Vector3(-0.65, 0.94, -0.4), new THREE.Vector3(0.13, 2.06, 0.46)),
      )
      return {
        vitrinePx: Math.round(vitrine[3] - vitrine[1]),
        vitrineShare: Math.round(((vitrine[3] - vitrine[1]) / canvas.getBoundingClientRect().height) * 100) / 100,
        product: [Math.round(p[0]), Math.round(p[1]), Math.round(p[2]), Math.round(p[3])],
        productPx: Math.round(p[3] - p[1]),
        cabinetTop: Math.round(c[1]),
        cabinetBottom: Math.round(c[3]),
        cabinetRight: Math.round(c[2]),
      }
    },
  })

  function setHover(id: ProductId | null): void {
    if (hovered === id) return
    const previous = hovered ? products.get(hovered) : null
    if (previous) {
      gsap.killTweensOf(previous.object.scale)
      gsap.to(previous.object.scale, { x: 1, y: 1, z: 1, duration: 0.26, ease: 'power2.out' })
    }
    hovered = id
    if (id) {
      const entry = products.get(id)
      if (entry) {
        gsap.killTweensOf(entry.object.scale)
        gsap.to(entry.object.scale, { x: 1.06, y: 1.06, z: 1.06, duration: 0.26, ease: 'power2.out' })
      }
    }
    canvas.style.cursor = id ? 'pointer' : 'default'
  }

  /* ═══════════════════════ selection ══════════════════════════ */

  const lockedPhase = (phase: Phase): boolean =>
    phase === 'processing' || phase === 'dispensing' || phase === 'collectable' || phase === 'campaign'

  function selectProduct(id: ProductId | null, focus: boolean): void {
    const phase = store.get().phase
    if (lockedPhase(phase)) return
    if (!id) {
      store.setSelected(null)
      store.setPhase('idle')
      setLcd(LCD_IDLE)
      /* give the frame back: a deselect always resolves to the wide shot */
      void rig.goTo('overview', { duration: 1 }).catch((e: unknown) => noteError(e))
      return
    }
    const spec = PRODUCTS[id]
    const entry = products.get(id)
    if (!spec || !entry) return
    store.setSelected(id)
    store.setPhase('browsing')
    setLcd([spec.id, spec.name.slice(0, 20), euro(spec.price), store.isSoldOut(id) ? 'OUT OF STOCK' : 'PRESS BUY'], store.isSoldOut(id) ? SKIN.blue : SKIN.acid)
    if (focus) {
      void rig
        .focusOn(entry.object, {
          duration: 0.9,
          azimuth: (detailAzDeg * Math.PI) / 180,
        })
        .catch((e: unknown) => noteError(e))
    }
  }

  /* ═══════════════════════ keys ═══════════════════════════════ */

  const refuse = (msg: string): void => {
    audio.reject()
    setLcd(['REFUSED', msg.slice(0, 20), 'TRY ANOTHER'], SKIN.blue)
    hud.flash(msg)
    if (!lockedPhase(store.get().phase)) store.setPhase('keying')
    later(1600, () => {
      if (disposed) return
      if (store.get().phase === 'keying') setLcd(['ENTER CODE', store.get().typed.padEnd(3, '-'), 'THEN PRESS OK'])
      else setLcd(LCD_IDLE)
    })
  }

  function submitTyped(): void {
    const typed = store.get().typed
    if (typed.length < 3) {
      refuse('CODE INCOMPLETE')
      return
    }
    const id = typed as ProductId
    if (!PRODUCT_IDS.includes(id)) {
      refuse(`NO ITEM ${typed}`)
      return
    }
    if (store.isSoldOut(id)) {
      refuse(`${typed} OUT OF STOCK`)
      return
    }
    void beginPurchase(id)
  }

  function applyKey(label: string): void {
    const phase = store.get().phase
    if (lockedPhase(phase)) return
    if (label === 'CLR') {
      store.clearTyped()
      store.setSelected(null)
      store.setPhase('idle')
      setLcd(LCD_IDLE)
      return
    }
    if (label === 'OK') {
      submitTyped()
      return
    }
    if (!/^[0-9]$/.test(label)) return
    const s = store.get()
    if (s.typed.length >= 3) return
    if (s.selected && s.typed === s.selected) store.setSelected(null)
    store.pushDigit(label)
    store.setPhase('keying')
    setLcd(['ENTER CODE', store.get().typed.padEnd(3, '-'), 'THEN PRESS OK'])
  }

  const pressKey = (label: string): void => {
    const cap = machine.keys.get(label)
    if (cap) {
      const restZ = readNumber(cap.userData?.restZ, cap.position.z)
      const pressedZ = readNumber(cap.userData?.pressedZ, restZ - 0.005)
      gsap.killTweensOf(cap.position)
      const tween = gsap.to(cap.position, {
        z: pressedZ,
        duration: 0.06,
        ease: 'power2.in',
        yoyo: true,
        repeat: 1,
      })
      tween.eventCallback('onComplete', () => {
        cap.position.z = restZ
      })
    }
    audio.keypress(label)
    applyKey(label)
  }

  /* ═══════════════════════ door ═══════════════════════════════ */

  const setDoor = (open: boolean): Promise<void> =>
    new Promise<void>((resolve) => {
      if (reducedMotion()) {
        machine.door.rotation.y = open ? machine.doorOpenAngle : 0
        resolve()
        return
      }
      gsap.killTweensOf(machine.door.rotation)
      gsap.to(machine.door.rotation, {
        y: open ? machine.doorOpenAngle : 0,
        duration: open ? 0.68 : 0.42,
        ease: open ? 'power2.out' : 'power2.inOut',
        onComplete: () => resolve(),
      })
    })

  /* ═══════════════════════ paper feed ═════════════════════════ */

  const feedPaper = (): void => {
    gsap.killTweensOf(paper.scale)
    gsap.killTweensOf(paper.rotation)
    paper.visible = true
    paper.scale.set(1, 0.001, 1)
    paper.rotation.z = 0
    const tl = gsap.timeline()
    tl.to(paper.scale, { y: 1, duration: PRINTER_MS / 1000, ease: 'steps(13)' }, 0)
    tl.to(paper.rotation, { z: 0.016, duration: 0.11, ease: 'none', yoyo: true, repeat: 7 }, 0)
    tl.to({}, { duration: 1.1 })
    tl.to(paper.scale, { y: 0.001, duration: 0.34, ease: 'power2.in' })
    tl.set(paper, { visible: false })
  }

  /* ═══════════════════════ purchase ═══════════════════════════ */

  /** Detail-shot orbit. Negative = the machine's left side, where the display
      column occludes the service tower. */
  let detailAzDeg = -18
  let busy = false
  let lastRecord: ReceiptRecord | null = null
  let lastSpec: ProductSpec | null = null

  const beatLcd = (beat: DispenseBeat, spec: ProductSpec): void => {
    if (beat === 'scan') setLcd(['SCANNING COIL', `${spec.shelf}-${spec.slot}`, spec.id])
    else if (beat === 'motor') setLcd(['COIL ENGAGED', 'DO NOT PUSH', spec.id])
    else if (beat === 'release') setLcd(['PRODUCT RELEASED', 'STAND CLEAR', spec.id])
    else if (beat === 'fall') setLcd(['IN TRANSIT', 'HANDLE CAREFULLY'])
    else if (beat === 'impact') setLcd(['ITEM IN TRAY', 'CLOSE THE DOOR'])
    else if (beat === 'door') setLcd(['DOOR OPEN', 'COLLECT ITEM'])
    else if (beat === 'ready') setLcd(['COLLECT ITEM', 'IN THE TRAY', 'TAKE YOUR GOODS'])
  }

  async function runDispensePhase(id: ProductId, entry: ProductEntry, spec: ProductSpec): Promise<void> {
    const beats = (beat: DispenseBeat): void => {
      if (beat === 'impact') audio.drop()
      beatLcd(beat, spec)
    }
    let landed = false
    try {
      const running = runDispense({
        machine,
        product: entry.object,
        slot: { shelf: spec.shelf, slot: spec.slot },
        audio,
        trayAnchor: machine.trayAnchor,
        onBeat: beats,
        timeoutMs: DISPENSE_TIMEOUT_MS,
      })
      landed = (await raceTimeout(running, DISPENSE_TIMEOUT_MS)) !== null
    } catch (e) {
      noteError(e)
      landed = false
    }
    if (!landed) {
      /* never deadlock: put the object in the tray by hand */
      if (entry.object.parent !== machine.root) machine.root.add(entry.object)
      entry.object.position.copy(machine.trayAnchor)
      entry.object.rotation.set(0, 0, 0)
      entry.object.visible = true
      audio.drop()
      hud.flash('MANUAL OVERRIDE — ITEM IN TRAY')
      beatLcd('ready', spec)
      debug.lastError = debug.lastError ?? `dispense fallback ${id}`
    }
    if (disposed) return
    await setDoor(true)
    audio.door(true)
    if (disposed) return
    store.setPhase('collectable')
    setLcd(['COLLECT ITEM', 'IN THE TRAY', 'TAKE YOUR GOODS'])
    collectItem.textContent = `${spec.id} — ${spec.name} · ${euro(spec.price)}`
    prompt.hidden = false
    /* hold the tray in frame so the item is visibly waiting to be taken */
    void rig
      .focusOn(trayProxy, {
        duration: 0.9,
        azimuth: (-35 * Math.PI) / 180,
        padding: 0.36,
      })
      .catch((e: unknown) => noteError(e))
  }

  async function beginPurchase(id: ProductId): Promise<void> {
    if (busy || disposed) return
    const spec = PRODUCTS[id]
    const entry = products.get(id)
    if (!spec || !entry) return
    const phase = store.get().phase
    if (phase === 'campaign' || phase === 'collectable' || phase === 'processing' || phase === 'dispensing') return
    if (store.isSoldOut(id)) {
      refuse(`${id} OUT OF STOCK`)
      return
    }

    busy = true
    try {
      store.setSelected(id)
      store.setPhase('processing')
      setLcd(['PROCESSING...', spec.id, spec.name.slice(0, 20), 'AUTHORISING'])
      audio.confirm()
      await sleep(PROCESS_MS)
      if (disposed) return

      const record = store.purchase(id)
      if (!record) {
        busy = false
        refuse('OUT OF STOCK')
        return
      }
      lastRecord = record
      lastSpec = spec

      hud.flash(`${spec.id} ${spec.name} — SOLD`)
      feedPaper()
      audio.printer(PRINTER_MS)

      store.setPhase('dispensing')
      await runDispensePhase(id, entry, spec)
    } catch (e) {
      noteError(e)
      busy = false
      if (disposed) return
      store.setPhase('browsing')
      setLcd(['FAULT', 'TRY AGAIN'], SKIN.blue)
      hud.flash('MACHINE FAULT — TRY AGAIN')
      audio.reject()
    }
  }

  function restoreToShelf(id: ProductId): void {
    const entry = products.get(id)
    if (!entry) return
    const spec = PRODUCTS[id]
    const slot = machine.slotAt(spec.shelf, spec.slot)
    const o = entry.object
    gsap.killTweensOf(o.scale)
    gsap.killTweensOf(o.position)
    if (o.parent !== machine.root) machine.root.add(o)
    o.position.copy(slot.anchor)
    o.rotation.set(0, 0, 0)
    o.scale.set(1, 1, 1)
    o.visible = store.stockOf(id) > 0
  }

  function restockAll(): void {
    store.restock()
    for (const id of PRODUCT_IDS) restoreToShelf(id)
    if (!campaign.isOpen() && !busy) {
      store.setSelected(null)
      store.setPhase('idle')
      setLcd(LCD_IDLE)
    }
    hud.flash('ALL NINE OBJECTS RESTOCKED')
  }

  /* ═══════════════════════ collect ════════════════════════════ */

  async function collect(): Promise<void> {
    if (store.get().phase !== 'collectable' || !lastRecord) return
    const record = lastRecord
    const spec = PRODUCTS[record.productId]
    prompt.hidden = true
    audio.door(false)
    await setDoor(false)
    if (disposed) return
    const entry = products.get(record.productId)
    if (entry) entry.object.visible = false
    await startCampaign(spec, record)
  }

  /* ═══════════════════════ campaign ═══════════════════════════ */

  let spin: gsap.core.Tween | null = null
  let spinPaused = false
  let campaignClosing = false
  let activeHero: THREE.Object3D | null = null

  const applySpinPaused = (paused: boolean): void => {
    spinPaused = paused
    if (!spin) return
    if (paused) spin.pause()
    else spin.resume()
  }

  const stopSpin = (): void => {
    spin?.kill()
    spin = null
    spinPaused = false
  }

  async function startCampaign(spec: ProductSpec, record: ReceiptRecord): Promise<void> {
    const entry = products.get(spec.id)
    if (!entry) return
    prompt.hidden = true
    setHover(null)
    machine.root.visible = false
    store.setPhase('campaign')
    setHudVisible(false)
    rig.setOrbitEnabled(false)
    const hero = entry.built.hero
    activeHero = hero
    hero.position.set(0, 0.95, 0)
    hero.rotation.set(0, -0.4, 0)
    hero.scale.set(1, 1, 1)
    hero.visible = true
    stage.scene.add(hero)
    stage.setSubject(hero)
    stopSpin()
    spin = gsap.to(hero.rotation, { y: hero.rotation.y + Math.PI * 2, duration: 26, ease: 'none', repeat: -1 })
    try {
      await rig.campaignFrame(hero, { duration: 1.4 })
    } catch (e) {
      noteError(e)
    }
    if (disposed) return
    try {
      await campaign.open(spec, record)
    } catch (e) {
      noteError(e)
    }
    if (disposed) return
    if (spec.id === '007') campaign.showNothingCoda()
    audio.reveal()
    syncDebug(store.get(), true)
  }

  async function endCampaign(): Promise<void> {
    if (campaignClosing || !campaign.isOpen()) return
    campaignClosing = true
    const id = lastRecord?.productId ?? null
    try {
      try {
        await campaign.close()
      } catch (e) {
        noteError(e)
      }
      stopSpin()
      const hero = activeHero ?? (id ? products.get(id)?.built.hero ?? null : null)
      if (hero) {
        stage.scene.remove(hero)
        hero.position.set(0, 0, 0)
        hero.rotation.set(0, 0, 0)
        hero.scale.set(1, 1, 1)
      }
      activeHero = null
      machine.root.visible = true
      setHudVisible(true)
      stage.setSubject(machine.root)
      /* orbit off until the camera is home, or a click cancels the restore */
      rig.setOrbitEnabled(false)
      if (id) restoreToShelf(id)
      store.setSelected(null)
      store.setPhase('idle')
      setLcd(LCD_IDLE)
      prompt.hidden = true
      busy = false
      try {
        await rig.goTo('overview', { duration: 1.1 })
      } catch (e) {
        noteError(e)
      }
      if (!disposed) rig.setOrbitEnabled(true)
    } finally {
      campaignClosing = false
      syncDebug(store.get(), true)
    }
  }

  /* ═══════════════════════ export ═════════════════════════════ */

  let captureTarget: THREE.WebGLRenderTarget | null = null
  let srgbLut: Uint8ClampedArray | null = null

  const buildLut = (): Uint8ClampedArray => {
    if (srgbLut) return srgbLut
    const lut = new Uint8ClampedArray(256)
    for (let i = 0; i < 256; i++) {
      /* linear → soft shoulder (render targets skip tone mapping) → sRGB */
      const v = i / 255
      const s = v / (1 + v * 0.28)
      lut[i] = Math.round((s <= 0.0031308 ? s * 12.92 : 1.055 * Math.pow(s, 1 / 2.4) - 0.055) * 255)
    }
    srgbLut = lut
    return lut
  }

  const captureHero = (spec: ProductSpec): HTMLCanvasElement => {
    const out = document.createElement('canvas')
    out.width = CAPTURE_W
    out.height = CAPTURE_H
    const ctx = out.getContext('2d')
    if (!ctx) return out
    try {
      const renderer = stage.renderer
      if (!captureTarget) {
        captureTarget = new THREE.WebGLRenderTarget(CAPTURE_W, CAPTURE_H, {
          type: THREE.UnsignedByteType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        })
        captureTarget.texture.generateMipmaps = false
      }
      const previous = renderer.getRenderTarget()
      renderer.setRenderTarget(captureTarget)
      renderer.render(stage.scene, stage.camera)
      const buf = new Uint8Array(CAPTURE_W * CAPTURE_H * 4)
      renderer.readRenderTargetPixels(captureTarget, 0, 0, CAPTURE_W, CAPTURE_H, buf)
      renderer.setRenderTarget(previous)

      const lut = buildLut()
      const image = ctx.createImageData(CAPTURE_W, CAPTURE_H)
      const data = image.data
      const rowBytes = CAPTURE_W * 4
      for (let y = 0; y < CAPTURE_H; y++) {
        const src = (CAPTURE_H - 1 - y) * rowBytes
        const dst = y * rowBytes
        for (let x = 0; x < rowBytes; x += 4) {
          data[dst + x] = lut[buf[src + x]]
          data[dst + x + 1] = lut[buf[src + x + 1]]
          data[dst + x + 2] = lut[buf[src + x + 2]]
          data[dst + x + 3] = 255
        }
      }
      ctx.putImageData(image, 0, 0)
    } catch (e) {
      noteError(e)
      ctx.fillStyle = spec.campaign.bg
      ctx.fillRect(0, 0, CAPTURE_W, CAPTURE_H)
    }
    return out
  }

  async function savePoster(): Promise<void> {
    const spec = lastSpec
    const record = lastRecord
    if (!spec || !record) {
      hud.flash('NO PURCHASE ON RECORD')
      return
    }
    try {
      const image = captureHero(spec)
      const poster = await renderPosterAsync({ spec, record, image }, 1600, 2000)
      downloadCanvas(poster, `ABSURD-GOODS-${spec.id}-${record.serial}-poster.png`)
      hud.flash('POSTER EXPORTED')
    } catch (e) {
      noteError(e)
      hud.flash('POSTER EXPORT FAILED')
    }
  }

  async function saveReceiptFile(record: ReceiptRecord): Promise<void> {
    try {
      const canvas = await renderReceiptAsync(record, 720)
      downloadCanvas(canvas, `ABSURD-GOODS-receipt-${record.serial}-${record.txn}.png`)
      hud.flash(`RECEIPT ${record.txn} EXPORTED`)
    } catch (e) {
      noteError(e)
      hud.flash('RECEIPT EXPORT FAILED')
    }
  }

  /* ═══════════════════════ pointer input ══════════════════════ */

  const onClick = (clientX: number, clientY: number): void => {
    const hit = pick(clientX, clientY)
    journal(
      `click ${Math.round(clientX)},${Math.round(clientY)} -> ${
        hit ? (hit.kind === 'product' ? `product:${hit.id}` : hit.kind === 'key' ? `key:${hit.label}` : 'tray') : 'none'
      }`,
    )
    const phase = store.get().phase
    if (!hit) {
      if (!lockedPhase(phase)) selectProduct(null, false)
      return
    }
    if (hit.kind === 'product') {
      if (phase === 'collectable' && lastRecord && hit.id === lastRecord.productId) {
        void collect()
        return
      }
      selectProduct(hit.id, true)
      return
    }
    if (hit.kind === 'key') {
      pressKey(hit.label)
      return
    }
    if (hit.kind === 'tray' && phase === 'collectable') void collect()
  }

  const onPointerMove = (e: PointerEvent): void => {
    pendingHover = { x: e.clientX, y: e.clientY }
  }

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    downAt = { x: e.clientX, y: e.clientY, t: performance.now() }
  }

  const onPointerUp = (e: PointerEvent): void => {
    const start = downAt
    downAt = null
    if (!start) return
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y)
    const held = performance.now() - start.t
    if (moved > 9 || held > 900) return
    onClick(e.clientX, e.clientY)
  }

  const onPointerLeave = (): void => {
    pendingHover = null
    setHover(null)
  }

  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true })
  canvas.addEventListener('pointerup', onPointerUp, { passive: true })
  canvas.addEventListener('pointerleave', onPointerLeave, { passive: true })
  canvas.addEventListener('pointercancel', onPointerLeave, { passive: true })

  prompt.addEventListener('click', () => void collect())

  /* ═══════════════════════ keyboard ═══════════════════════════ */

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
    if (isTypingTarget(e.target)) return
    if (campaign.isOpen()) return
    if (e.key === 'Escape') {
      if (store.get().panel) {
        e.preventDefault()
        store.setPanel(null)
      }
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      pressKey('OK')
      return
    }
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (!lockedPhase(store.get().phase)) {
        store.popDigit()
        audio.keypress('CLR')
      }
      return
    }
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault()
      pressKey(e.key)
    }
  }
  window.addEventListener('keydown', onKeyDown)

  /* ═══════════════════════ store wiring ═══════════════════════ */

  let lastPanel: PanelName | null = null
  const unsubscribe = store.subscribe((s) => {
    hud.render(s)
    panels.render(s)
    if (s.panel !== lastPanel) {
      lastPanel = s.panel
      if (s.panel) panels.open(s.panel)
      else panels.close()
    }
    if (s.phase === 'processing' || s.phase === 'dispensing') prompt.hidden = true
    syncDebug(s, true)
  })

  /* ═══════════════════════ loop ═══════════════════════════════ */

  let raf = 0
  let lastT = 0

  const tick = (t: number): void => {
    if (disposed) return
    raf = window.requestAnimationFrame(tick)
    const dt = lastT ? Math.min((t - lastT) / 1000, 0.1) : 0.016
    lastT = t

    rig.update(dt)

    if (pendingHover && t - lastHoverAt >= HOVER_MIN_MS) {
      lastHoverAt = t
      const p = pendingHover
      pendingHover = null
      const hit = pick(p.x, p.y)
      setHover(hit && hit.kind === 'product' ? hit.id : null)
    }

    if (campaign.isOpen()) {
      const paused = campaign.isSpinPaused()
      if (paused !== spinPaused) applySpinPaused(paused)
    }
  }

  /* ═══════════════════════ resize ═════════════════════════════ */

  const onResize = (): void => {
    stage.resize()
    rig.resize()
  }
  window.addEventListener('resize', onResize, { passive: true })
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => rig.resize()) : null
  ro?.observe(canvas)
  onResize()

  /* ═══════════════════════ boot ═══════════════════════════════ */

  rig.setOrbitEnabled(true)
  store.setPhase('idle')
  setLcd(LCD_IDLE)
  hud.flash('TOUCH A PRODUCT OR TYPE ITS NUMBER')
  stage.start()
  raf = window.requestAnimationFrame(tick)

  void (async () => {
    try {
      await rig.goTo('intro', { duration: 1.8 })
      if (disposed) return
      await rig.goTo('overview', { duration: 1.5 })
    } catch (e) {
      noteError(e)
    }
  })()

  /* ═══════════════════════ teardown ═══════════════════════════ */

  return {
    destroy(): void {
      if (disposed) return
      disposed = true
      window.cancelAnimationFrame(raf)
      for (const id of timers) window.clearTimeout(id)
      timers.clear()

      unsubscribe()
      window.removeEventListener('pointerdown', unlockAudio, { capture: true })
      window.removeEventListener('keydown', unlockAudio, { capture: true })
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
      ro?.disconnect()

      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('pointercancel', onPointerLeave)
      prompt.remove()

      stopSpin()
      gsap.killTweensOf(machine.door.rotation)
      gsap.killTweensOf(paper.scale)
      gsap.killTweensOf(paper.rotation)
      campaign.dispose()
      panels.dispose()
      hud.dispose()
      audio.dispose()

      trayProxy.removeFromParent()
      trayGeo.dispose()
      trayMat.dispose()
      paper.removeFromParent()
      paperGeo.dispose()
      paperMat.dispose()
      captureTarget?.dispose()
      captureTarget = null

      if (activeHero) stage.scene.remove(activeHero)
      for (const [, entry] of products) {
        entry.built.root.removeFromParent()
        entry.built.hero.removeFromParent()
        entry.built.dispose()
      }
      products.clear()
      productOf.clear()

      machine.dispose()
      rig.dispose()
      stage.dispose()

      debug.phase = 'boot'
      syncDebug(store.get(), false)
    },
  }
}
