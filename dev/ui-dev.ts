/**
 * UI SHELL — dev harness (never shipped).
 *
 * Mounts the HUD and the panels over plain paper with fixture controls, a
 * silhouette guide for the 3D subject, and a layout audit that reports
 * overlapping zones per viewport width.
 */
import '@fontsource-variable/archivo/index.css'
import '@fontsource/jetbrains-mono/400.css'
import '../src/styles/tokens.css'
import '../src/styles/base.css'
import '../src/styles/ui.css'

import { createStore } from '../src/core/state'
import { createHud } from '../src/ui/hud'
import { createPanels } from '../src/ui/panels'
import { PRODUCTS_ORDERED } from '../src/data/catalog'
import type { PanelName, ProductId } from '../src/types'
import type { StoreSnapshot } from '../src/core/state'

const params = new URLSearchParams(location.search)
const clean = params.has('clean')
const nested = params.has('nested')
const framesMode = params.has('frames')

/* Background tabs throttle rAF, which freezes GSAP mid-tween. `still` pins
   every animated surface to its end state through CSS (see dev/ui.html). */
if (params.has('still')) document.body.dataset.still = '1'

/* ══════════════════════════════════════════════════════════
   Layout audit — measured, not assumed.
   ══════════════════════════════════════════════════════════ */

const ZONES = [
  '.hud__mast',
  '.hud__meta',
  '.hud__rail',
  '.hud__key',
  '.hud__sel',
  '.hud__bar',
  '.hud__flash',
]

const TEXTS = [
  '.hud__mark',
  '.hud__dept',
  '.hud__meta-line',
  '.hud__rail',
  '.hud__key-label',
  '.hud__digit',
  '.hud__sel-head-label',
  '.hud__clear',
  '.hud__sel-empty-line',
  '.hud__sel-empty-sub',
  '.hud__sel-num',
  '.hud__sel-name',
  '.hud__price',
  '.hud__tag',
  '.hud__buy',
  '.hud__bar-label',
]

type Box = [number, number, number, number]

const visibleBox = (node: HTMLElement): Box | null => {
  const cs = getComputedStyle(node)
  const r = node.getBoundingClientRect()
  if (r.width < 1 || r.height < 1) return null
  if (cs.display === 'none' || cs.visibility === 'hidden') return null
  if (Number(cs.opacity) < 0.05) return null
  return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]
}

const collisions = (entries: Array<[string, Box]>): string[] => {
  const out: string[] = []
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i][1]
      const b = entries[j][1]
      const ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0])
      const oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1])
      if (ox > 1 && oy > 1) out.push(`${entries[i][0]} × ${entries[j][0]} (${ox}×${oy})`)
    }
  }
  return out
}

const collect = (selectors: string[]): Array<[string, Box]> => {
  const out: Array<[string, Box]> = []
  for (const sel of selectors) {
    document.querySelectorAll<HTMLElement>(sel).forEach((node) => {
      const box = visibleBox(node)
      if (box) out.push([sel.replace('.hud__', ''), box])
    })
  }
  return out
}

interface Audit {
  kind: 'audit'
  w: number
  h: number
  zones: Array<[string, Box]>
  subject: Box | null
  subjectHits: string[]
  zoneHits: string[]
  textHits: string[]
}

const audit = (): Audit => {
  const zones = collect(ZONES)
  const texts = collect(TEXTS)
  const node = document.querySelector<HTMLElement>('.dev-subject')
  const subject = node ? visibleBox(node) : null
  const subjectHits: string[] = []
  if (subject) {
    for (const [name, b] of zones) {
      const ox = Math.min(b[2], subject[2]) - Math.max(b[0], subject[0])
      const oy = Math.min(b[3], subject[3]) - Math.max(b[1], subject[1])
      if (ox > 1 && oy > 1) subjectHits.push(`${name} (${ox}×${oy})`)
    }
  }
  return {
    kind: 'audit',
    w: window.innerWidth,
    h: window.innerHeight,
    zones,
    subject,
    subjectHits,
    zoneHits: collisions(zones),
    textHits: collisions(texts),
  }
}

/* ══════════════════════════════════════════════════════════
   Responsive matrix: three exact viewports in one tab.
   ══════════════════════════════════════════════════════════ */

const buildFrames = (): void => {
  const host = document.createElement('div')
  host.className = 'dev-frames'
  const strip = document.createElement('div')
  strip.className = 'dev-strip'
  const all = [
    { w: 1600, h: 900 },
    { w: 1024, h: 768 },
    { w: 390, h: 844 },
  ]
  const only = params.get('only')
  const sizes = only ? all.filter((s) => String(s.w) === only) : all
  const sub = params.get('sub')
  for (const s of sizes) {
    const frame = document.createElement('div')
    frame.className = 'dev-frame'
    frame.style.width = `${s.w}px`
    frame.style.height = `${s.h}px`
    const label = document.createElement('span')
    label.className = 'dev-frame__label'
    label.textContent = `${s.w} × ${s.h}`
    const iframe = document.createElement('iframe')
    iframe.width = String(s.w)
    iframe.height = String(s.h)
    iframe.src = `ui.html?clean=1&nested=1${sub ? '&' + sub : ''}`
    frame.append(iframe, label)
    strip.append(frame)
  }
  host.append(strip)
  document.body.append(host)

  const totalW = sizes.reduce((n, s) => n + s.w + 16, 0)
  const maxH = Math.max(...sizes.map((s) => s.h))
  const scale = only ? 1 : Math.min((window.innerWidth - 56) / totalW, (window.innerHeight - 72) / maxH, 1)
  strip.style.transform = `scale(${scale})`

  window.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as Audit | undefined
    if (!data || data.kind !== 'audit') return
    console.log(
      `[matrix ${data.w}×${data.h}] subject-hits=${data.subjectHits.length ? data.subjectHits.join(' | ') : 'none'}` +
        ` zone-hits=${data.zoneHits.length ? data.zoneHits.join(' | ') : 'none'}` +
        ` text-hits=${data.textHits.length ? data.textHits.join(' | ') : 'none'}` +
        ` zones=${JSON.stringify(data.zones)}`,
    )
  })
}

if (framesMode) {
  buildFrames()
} else {
  mount()
}

/* ══════════════════════════════════════════════════════════
   The rig
   ══════════════════════════════════════════════════════════ */

function mount(): void {
  const uiRoot = document.getElementById('ui') as HTMLElement
  const store = createStore()

  const hud = createHud(uiRoot, {
    onProductHover: () => {},
    onProductSelect: (id) => store.setSelected(id),
    onBuy: () => {
      const s = store.get()
      if (!s.selected) {
        hud.flash('NO ITEM SELECTED')
        return
      }
      const record = store.purchase(s.selected)
      hud.flash(record ? `ACQUIRED ${record.productId} — ${record.txn}` : 'SOLD OUT — RESTOCK REQUIRED')
    },
    onToggleSound: () => {
      store.toggleSound()
    },
    onOpenPanel: (name) => store.setPanel(name),
    onClosePanel: () => store.setPanel(null),
    onRestock: () => {
      store.restock()
      hud.flash('MACHINE RESTOCKED')
    },
  })

  const panels = createPanels(uiRoot, {
    onClose: () => store.setPanel(null),
    onRestock: () => {
      store.restock()
      hud.flash('MACHINE RESTOCKED')
    },
    onOpenReceipt: (record) => hud.flash(`RECEIPT ${record.serial} — ${record.txn}`),
    onSelectProduct: (id) => {
      store.setSelected(id)
      hud.flash(`${id} SELECTED`)
    },
  })

  let panelState: PanelName | null = null

  /* ── fixture controls ──────────────────────────────────── */
  const tools = document.getElementById('tools') as HTMLElement
  const header = el('div', 'dev-tools__head')
  const title = document.createElement('span')
  title.textContent = 'DEV / UI SHELL'
  const hide = button('HIDE ( \\ )', () => document.body.classList.toggle('dev-tools-off'))
  header.append(title, hide)
  tools.append(header)

  /* select */
  const selectRow = group('SELECT')
  const selectButtons = new Map<ProductId | 'none', HTMLButtonElement>()
  for (const spec of PRODUCTS_ORDERED) {
    const btn = button(`${spec.id} ${spec.name}`, () => store.setSelected(spec.id))
    selectButtons.set(spec.id, btn)
    selectRow.append(btn)
  }
  const noneBtn = button('NONE', () => store.setSelected(null))
  selectButtons.set('none', noneBtn)
  selectRow.append(noneBtn)

  /* keypad */
  const keyRow = group('KEYPAD')
  for (const d of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']) {
    keyRow.append(button(d, () => store.pushDigit(d)))
  }
  keyRow.append(button('CLR', () => store.clearTyped()))
  keyRow.append(
    button('OK', () => {
      const typed = store.get().typed
      const match = PRODUCTS_ORDERED.find((p) => p.id === typed)
      if (match) {
        store.setSelected(match.id)
        hud.flash(`SELECTED ${match.id} — ${match.name}`)
      } else {
        hud.flash('NO SUCH ITEM')
      }
    }),
  )

  /* state */
  const stateRow = group('STATE')
  const soundBtn = button('SOUND', () => store.toggleSound())
  stateRow.append(soundBtn)
  stateRow.append(button('KEYING', () => store.setPhase('keying')))
  stateRow.append(button('IDLE', () => store.setPhase('idle')))
  stateRow.append(
    button('RENDER ×100', () => {
      const before = document.querySelectorAll('.hud *').length
      for (let i = 0; i < 100; i++) {
        hud.render(store.get())
        panels.render(store.get())
      }
      const after = document.querySelectorAll('.hud *').length
      console.log(`[stress] hud nodes ${before} → ${after} after 100 renders`)
      hud.flash(`RENDER ×100 — NODES ${before}→${after}`)
    }),
  )
  stateRow.append(button('FLASH', () => hud.flash('THE MACHINE REMEMBERS EVERYTHING')))
  stateRow.append(
    button('AUDIT', () => {
      const result = audit()
      console.log(`[audit ${result.w}×${result.h}] ${JSON.stringify(result)}`)
      hud.flash(`AUDIT — ${result.zoneHits.length + result.textHits.length} HITS (SEE CONSOLE)`)
    }),
  )

  /* panels */
  const panelRow = group('PANELS')
  for (const name of ['inventory', 'receipts', 'about'] as PanelName[]) {
    panelRow.append(button(name.toUpperCase(), () => store.setPanel(name)))
  }
  panelRow.append(button('CLOSE', () => store.setPanel(null)))

  /* collection */
  const dataRow = group('COLLECTION')
  dataRow.append(
    button('FIXTURE ×3', () => {
      for (const id of ['001', '007', '002'] as ProductId[]) store.purchase(id)
      hud.flash('THREE OBJECTS ACQUIRED')
    }),
  )
  dataRow.append(button('FIXTURE ×9', () => {
    for (const spec of PRODUCTS_ORDERED) store.purchase(spec.id)
    hud.flash('NINE OBJECTS ACQUIRED')
  }))
  dataRow.append(
    button('RESTOCK', () => {
      store.restock()
      hud.flash('MACHINE RESTOCKED')
    }),
  )

  if (clean || nested) tools.remove()
  else tools.style.display = ''

  store.subscribe((s) => {
    hud.render(s)
    panels.render(s)
    if (s.panel !== panelState) {
      panelState = s.panel
      if (s.panel) panels.open(s.panel)
      else panels.close()
    }
    sync(s)
  })

  /* URL-seeded scenes, so screenshots never depend on clicking:
     ?select=001&collection=3&sound=1&panel=inventory&typed=00&flash=MSG */
  const scene = (): void => {
    if (params.get('sound') === '1') store.setSound(true)
    const count = Number(params.get('collection') ?? '0')
    for (let i = 0; i < count; i++) store.purchase(PRODUCTS_ORDERED[i % PRODUCTS_ORDERED.length].id)
    const typed = params.get('typed')
    if (typed) {
      store.clearTyped()
      for (const c of typed) store.pushDigit(c)
    }
    const select = params.get('select')
    if (select) store.setSelected(select as ProductId)
    if (params.get('phase') === 'keying') store.setPhase('keying')
    const panel = params.get('panel')
    if (panel) store.setPanel(panel as PanelName)
    const msg = params.get('flash')
    if (msg) hud.flash(msg)
  }
  scene()

  window.setTimeout(() => {
    const pn = document.querySelector<HTMLElement>('.pn')
    if (!pn) return
    const cs = getComputedStyle(pn)
    const r = pn.getBoundingClientRect()
    console.log(
      `[panel] on=${pn.dataset.on} vis=${cs.visibility} tf=${cs.transform} clip=${cs.clipPath}` +
        ` rect=${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`,
    )
  }, 600)

  window.addEventListener('keydown', (e) => {
    if (e.key === '\\') document.body.classList.toggle('dev-tools-off')
  })

  /* ── live sync of the fixture buttons ──────────────────── */
  function sync(s: Readonly<StoreSnapshot>): void {
    for (const [id, btn] of selectButtons) {
      btn.dataset.active = String(id === (s.selected ?? 'none'))
    }
    soundBtn.dataset.active = String(s.soundOn)
    soundBtn.textContent = s.soundOn ? 'SOUND ON' : 'SOUND OFF'
    dataRow.dataset.count = String(s.collection.length)
  }

  /* ── audit on load, for the tab's own width ────────────── */
  window.addEventListener('load', () => {
    window.setTimeout(() => {
      const result = audit()
      console.log(`[audit ${result.w}×${result.h}] ${JSON.stringify(result)}`)
      if (nested) window.parent.postMessage(result, '*')
    }, 260)
  })

  console.log(`[rig] mounted at ${window.innerWidth}×${window.innerHeight}`)

  function el(name: string, cls: string): HTMLDivElement {
    const node = document.createElement(name) as HTMLDivElement
    node.className = cls
    return node
  }

  function button(label: string, on: () => void): HTMLButtonElement {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = label
    btn.addEventListener('click', on)
    return btn
  }

  function group(label: string): HTMLDivElement {
    const row = el('div', 'dev-tools__group')
    const name = el('span', 'dev-tools__label')
    name.textContent = label
    const rowInner = el('div', 'dev-tools__row')
    row.append(name, rowInner)
    tools.append(row)
    return rowInner
  }

}
