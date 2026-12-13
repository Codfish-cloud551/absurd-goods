/**
 * ABSURD GOODS® — HUD (persistent chrome).
 *
 * Editorial instrument panel laid over the 3D machine. The machine is the
 * subject: every zone lives in a margin, and the middle of the frame stays
 * empty. `render` is a diff against the previous snapshot — calling it a
 * hundred times adds no nodes and restarts no tween.
 */
import gsap from 'gsap'
import { BRAND, PRODUCTS, euro } from '../data/catalog'
import type { HudActions, PanelName } from '../types'
import type { StoreSnapshot } from '../core/state'

export interface Hud {
  el: HTMLElement
  render(s: Readonly<StoreSnapshot>): void
  flash(msg: string): void
  dispose(): void
}

const SVG_NS = 'http://www.w3.org/2000/svg'

const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const tag = <K extends keyof HTMLElementTagNameMap>(name: K, cls?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(name)
  if (cls) node.className = cls
  return node
}

const put = (node: Element, value: string): void => {
  if (node.textContent !== value) node.textContent = value
}

/** One-stroke geometry, 1.5px, no icon fonts. */
const stroke = (d: string, viewBox = '0 0 20 10'): SVGSVGElement => {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', viewBox)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', d)
  path.setAttribute('fill', 'none')
  path.setAttribute('stroke', 'currentColor')
  path.setAttribute('stroke-width', '1.5')
  svg.append(path)
  return svg
}

export const createHud = (root: HTMLElement, actions: HudActions): Hud => {
  const el = tag('div', 'hud')

  /* ── top left: masthead ──────────────────────────────────── */
  const mast = tag('header', 'hud__mast')
  const mark = tag('h1', 'hud__mark')
  mark.textContent = BRAND.name
  const markRule = tag('span', 'hud__mark-rule')
  const dept = tag('p', 'hud__dept')
  dept.textContent = BRAND.dept
  mast.append(mark, markRule, dept)

  /* ── top right: micro-meta stack ─────────────────────────── */
  const meta = tag('div', 'hud__meta')
  for (const line of [BRAND.collection, BRAND.series, BRAND.year]) {
    const row = tag('span', 'hud__meta-line')
    row.textContent = line
    meta.append(row)
  }

  /* ── mid left: vertical section line ─────────────────────── */
  const rail = tag('div', 'hud__rail')
  rail.textContent = BRAND.series
  rail.setAttribute('aria-hidden', 'true')

  /* ── mid right: keypad readout + selection ───────────────── */
  const column = tag('div', 'hud__right')

  const key = tag('div', 'hud__key')
  key.dataset.on = 'false'
  const keyLabel = tag('span', 'hud__key-label')
  keyLabel.textContent = 'ENTER ITEM NUMBER'
  const keyDigits = tag('div', 'hud__key-digits')
  const digits: HTMLSpanElement[] = []
  for (let i = 0; i < 3; i++) {
    const d = tag('span', 'hud__digit')
    keyDigits.append(d)
    digits.push(d)
  }
  key.append(keyLabel, keyDigits)

  const sel = tag('section', 'hud__sel')
  sel.setAttribute('aria-live', 'polite')
  const selRule = tag('span', 'hud__sel-rule')

  const selHead = tag('div', 'hud__sel-head')
  const selHeadLabel = tag('span', 'hud__sel-head-label')
  selHeadLabel.textContent = 'SELECTION'
  const clearBtn = tag('button', 'hud__clear')
  clearBtn.type = 'button'
  clearBtn.textContent = 'CLEAR'
  selHead.append(selHeadLabel, clearBtn)

  const empty = tag('div', 'hud__sel-empty')
  const emptyLine = tag('p', 'hud__sel-empty-line')
  emptyLine.textContent = 'NO SELECTION'
  const emptySub = tag('p', 'hud__sel-empty-sub')
  emptySub.textContent = 'NOTHING TO PRICE'
  empty.append(emptyLine, emptySub)

  const body = tag('div', 'hud__sel-body')
  const num = tag('div', 'hud__sel-num')
  const name = tag('div', 'hud__sel-name')
  const metaBlock = tag('div', 'hud__sel-meta')
  const price = tag('span', 'hud__price')
  const tagline = tag('span', 'hud__tag')
  metaBlock.append(price, tagline)

  const buy = tag('button', 'hud__buy')
  buy.type = 'button'
  const buyLabel = tag('span', 'hud__buy-label')
  buyLabel.textContent = 'BUY'
  const buyArrow = stroke('M0 5h18M14 1l4 4-4 4')
  const buyTail = tag('span', 'sr-only')
  buy.append(buyLabel, buyArrow, buyTail)

  body.append(num, name, metaBlock, buy)
  sel.append(selRule, selHead, empty, body)

  column.append(key, sel)

  /* ── bottom: baseline bar ────────────────────────────────── */
  const bar = tag('nav', 'hud__bar')
  bar.setAttribute('aria-label', 'Installation menu')

  const makeItem = (label: string): { btn: HTMLButtonElement; text: HTMLSpanElement } => {
    const btn = tag('button', 'hud__bar-btn')
    btn.type = 'button'
    const span = tag('span', 'hud__bar-label')
    span.textContent = label
    btn.append(span)
    return { btn, text: span }
  }

  const sound = makeItem('SOUND OFF')
  const inventory = makeItem('INVENTORY')
  const invSup = tag('sup', 'hud__sup')
  invSup.textContent = '0'
  inventory.btn.append(invSup)
  const receipts = makeItem('RECEIPTS')
  const about = makeItem('ABOUT')
  bar.append(sound.btn, inventory.btn, receipts.btn, about.btn)

  /* ── transient line ──────────────────────────────────────── */
  const flashEl = tag('div', 'hud__flash')
  flashEl.dataset.on = 'false'
  flashEl.setAttribute('role', 'status')
  flashEl.setAttribute('aria-live', 'polite')

  el.append(mast, meta, rail, column, bar, flashEl)
  root.append(el)

  /* ── wiring ──────────────────────────────────────────────── */
  const ac = new AbortController()
  const on = (node: HTMLElement, type: string, fn: () => void): void => {
    node.addEventListener(type, fn, { signal: ac.signal })
  }
  const open = (name: PanelName) => (): void => actions.onOpenPanel(name)

  on(sound.btn, 'click', () => actions.onToggleSound())
  on(inventory.btn, 'click', open('inventory'))
  on(receipts.btn, 'click', open('receipts'))
  on(about.btn, 'click', open('about'))
  on(clearBtn, 'click', () => actions.onProductSelect(null))
  on(buy, 'click', () => actions.onBuy())

  /* ── render ──────────────────────────────────────────────── */
  const tweened = [selRule, num, name, metaBlock, buy]
  let prev: Readonly<StoreSnapshot> | null = null
  let prevSelected: string | null = null

  const playEnter = (): void => {
    gsap.killTweensOf(tweened)
    if (reduced()) {
      gsap.set(tweened, { clearProps: 'all' })
      return
    }
    gsap.set(selRule, { transformOrigin: 'left center' })
    const tl = gsap.timeline()
    tl.fromTo(selRule, { scaleX: 0 }, { scaleX: 1, duration: 0.72, ease: 'power3.out' }, 0)
      .fromTo(num, { yPercent: 16, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.56, ease: 'power3.out' }, 0.06)
      .fromTo(name, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' }, 0.14)
      .fromTo(metaBlock, { y: 6, opacity: 0 }, { y: 0, opacity: 1, duration: 0.44, ease: 'power2.out' }, 0.2)
      .fromTo(buy, { y: 6, opacity: 0 }, { y: 0, opacity: 1, duration: 0.44, ease: 'power2.out' }, 0.26)
  }

  const paintSelection = (s: Readonly<StoreSnapshot>, animate: boolean): void => {
    const id = s.selected
    if (!id) {
      sel.dataset.state = 'empty'
      clearBtn.hidden = true
      return
    }
    const spec = PRODUCTS[id]
    const remaining = s.stock[id]

    put(num, spec.id)
    put(name, spec.name)
    put(price, euro(spec.price))
    put(tagline, spec.tagline)

    const busy = s.phase === 'processing' || s.phase === 'dispensing'
    if (remaining <= 0) {
      put(buyLabel, 'SOLD OUT')
      buy.disabled = true
    } else if (busy) {
      put(buyLabel, s.phase === 'processing' ? 'PROCESSING' : 'DISPENSING')
      buy.disabled = true
    } else {
      put(buyLabel, 'BUY')
      buy.disabled = false
    }
    put(buyTail, ` ${spec.id} — ${spec.name}`)
    buy.setAttribute('aria-label', `Buy ${spec.id} ${spec.name} for ${euro(spec.price)}`)

    sel.dataset.state = 'selected'
    clearBtn.hidden = false
    if (animate) playEnter()
  }

  const render = (s: Readonly<StoreSnapshot>): void => {
    const animate = prev !== null && s.selected !== null && s.selected !== prevSelected
    paintSelection(s, animate)

    put(sound.text, s.soundOn ? 'SOUND ON' : 'SOUND OFF')
    sound.btn.dataset.on = s.soundOn ? 'true' : 'false'
    sound.btn.setAttribute('aria-pressed', s.soundOn ? 'true' : 'false')

    const count = String(s.collection.length)
    put(invSup, count)
    inventory.btn.setAttribute('aria-label', `Inventory, ${count} objects acquired`)

    const keying = s.typed.length > 0 || s.phase === 'keying'
    key.dataset.on = keying ? 'true' : 'false'
    key.setAttribute('aria-hidden', keying ? 'false' : 'true')
    for (let i = 0; i < digits.length; i++) {
      put(digits[i], s.typed[i] ?? '')
    }

    prevSelected = s.selected
    prev = s
  }

  /* ── flash ───────────────────────────────────────────────── */
  let flashTimer = 0
  const flash = (msg: string): void => {
    put(flashEl, msg)
    flashEl.dataset.on = 'true'
    window.clearTimeout(flashTimer)
    gsap.killTweensOf(flashEl)
    if (reduced()) {
      gsap.set(flashEl, { opacity: 1, y: 0 })
      flashTimer = window.setTimeout(() => {
        flashEl.dataset.on = 'false'
        gsap.set(flashEl, { opacity: 0 })
      }, 2400)
      return
    }
    gsap.fromTo(flashEl, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' })
    flashTimer = window.setTimeout(() => {
      gsap.to(flashEl, { opacity: 0, duration: 0.48, ease: 'power2.inOut' })
    }, 2400)
  }

  return {
    el,
    render,
    flash,
    dispose(): void {
      ac.abort()
      window.clearTimeout(flashTimer)
      gsap.killTweensOf([flashEl, ...tweened])
      el.remove()
    },
  }
}
