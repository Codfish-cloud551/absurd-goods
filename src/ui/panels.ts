/**
 * ABSURD GOODS® — editorial side panels.
 *
 * One full-height column, three sections. The panel owns its own scroll, its
 * close control, and its own chrome; the flow module owns `store.panel`.
 */
import gsap from 'gsap'
import { BRAND, PRODUCTS, euro } from '../data/catalog'
import type { PanelName, ProductId, ReceiptRecord } from '../types'
import type { StoreSnapshot } from '../core/state'

export interface Panels {
  el: HTMLElement
  open(name: PanelName): void
  close(): void
  render(s: Readonly<StoreSnapshot>): void
  dispose(): void
}

export interface PanelActions {
  onClose(): void
  onRestock(): void
  onOpenReceipt(record: ReceiptRecord): void
  onSelectProduct(id: ProductId): void
}

const SVG_NS = 'http://www.w3.org/2000/svg'

const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const tag = <K extends keyof HTMLElementTagNameMap>(name: K, cls?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(name)
  if (cls) node.className = cls
  return node
}

const put = (node: Node, value: string): void => {
  if (node.textContent !== value) node.textContent = value
}

const stroke = (d: string, viewBox: string): SVGSVGElement => {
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

const arrow = (): SVGSVGElement => stroke('M0 5h18M14 1l4 4-4 4', '0 0 20 10')

const cross = (): SVGSVGElement => stroke('M1 1l12 12M13 1L1 13', '0 0 14 14')

const pad2 = (n: number): string => (n < 10 ? '0' + n : String(n))

/** 14.02.2026 — deterministic, timezone-local, tabular. */
const stamp = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`
}

const clock = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

interface Section {
  root: HTMLElement
  sup: HTMLElement | null
}

export const createPanels = (root: HTMLElement, actions: PanelActions): Panels => {
  const uid = Math.random().toString(36).slice(2, 7)
  const titleId = `pn-title-${uid}`

  const el = tag('div', 'panels')
  el.dataset.open = 'false'
  const scrim = tag('div', 'panels__scrim')
  scrim.setAttribute('aria-hidden', 'true')

  const aside = tag('aside', 'pn')
  aside.dataset.on = 'false'
  aside.dataset.name = 'inventory'
  aside.setAttribute('aria-labelledby', titleId)
  aside.setAttribute('inert', '')
  aside.setAttribute('aria-hidden', 'true')

  /* ── head ────────────────────────────────────────────────── */
  const head = tag('header', 'pn__head')
  const headMain = tag('div', 'pn__head-main')
  const kicker = tag('div', 'pn__kicker')
  const kickerText = tag('span', 'pn__kicker-text')
  kickerText.textContent = BRAND.series
  const index = tag('span', 'pn__index')
  index.textContent = '01 / 03'
  kicker.append(kickerText, index)
  const title = tag('h2', 'pn__title')
  title.id = titleId
  const titleText = tag('span', 'pn__title-text')
  titleText.textContent = 'INVENTORY'
  headMain.append(kicker, title)
  title.append(titleText)

  const closeBtn = tag('button', 'pn__close')
  closeBtn.type = 'button'
  closeBtn.setAttribute('aria-label', 'Close panel')
  closeBtn.append(cross())
  head.append(headMain, closeBtn)

  /* ── inventory ───────────────────────────────────────────── */
  const invSection = tag('section', 'pn__section')
  invSection.dataset.section = 'inventory'
  const invEmpty = tag('div', 'pn-empty')
  const invEmptyLine = tag('p', 'pn-empty__line')
  invEmptyLine.textContent = 'NO OBJECTS ACQUIRED.'
  const invEmptySub = tag('p', 'pn-empty__sub')
  invEmptySub.textContent = 'THE MACHINE HAS DISPENSED NOTHING. A CLEAN RECORD OF A CLEAN CONSCIENCE.'
  invEmpty.append(invEmptyLine, invEmptySub)
  const invGrid = tag('div', 'pn-inv')
  const invSup = tag('sup', 'pn__sup')
  invSup.textContent = '0'
  invSection.append(invEmpty, invGrid)

  /* ── receipts ────────────────────────────────────────────── */
  const recSection = tag('section', 'pn__section')
  recSection.dataset.section = 'receipts'
  const recEmpty = tag('div', 'pn-empty')
  const recEmptyLine = tag('p', 'pn-empty__line')
  recEmptyLine.textContent = 'NO TRANSACTIONS.'
  const recEmptySub = tag('p', 'pn-empty__sub')
  recEmptySub.textContent = 'NOTHING HAS BEEN BOUGHT. NOTHING HAS BEEN OWED. THE LEDGER WAITS.'
  recEmpty.append(recEmptyLine, recEmptySub)
  const recList = tag('div', 'pn-ledger')
  const recSup = tag('sup', 'pn__sup')
  recSup.textContent = '0'
  recSection.append(recEmpty, recList)

  /* ── about ───────────────────────────────────────────────── */
  const aboutSection = tag('section', 'pn__section')
  aboutSection.dataset.section = 'about'

  const slogan = tag('p', 'pn-about__slogan')
  slogan.textContent = BRAND.slogan
  const deptLine = tag('p', 'pn-about__dept')
  deptLine.textContent = BRAND.dept

  const lead = tag('p', 'pn-about__lead')
  lead.textContent =
    'We deal in objects nobody needs, priced as though each one were the last of something. Nothing in the machine will improve your life, extend your time or settle your argument. That is the entire proposition, and it is not negotiable.'

  const cols = tag('div', 'pn-about__cols')
  const m1 = tag('p', 'pn-about__p')
  m1.textContent =
    'A single machine in a single room, holding nine objects and no explanation. Each is manufactured without function, packaged without excuse and priced without apology. The inventory is replenished; the reasoning is not.'
  const m2 = tag('p', 'pn-about__p')
  m2.textContent =
    'We sell certainty in a sealed vessel. We bottle air collected where no weather has ever happened and charge by the litre. What leaves the tray is not the object but the transaction: the weight of the paper, the serial number, the short mechanical ceremony of receiving what was never there.'
  cols.append(m1, m2)

  const claim = tag('p', 'pn-about__claim')
  claim.textContent = 'NO REFUNDS ON EXISTENCE'

  const rule = tag('div', 'pn-rule')
  rule.setAttribute('aria-hidden', 'true')

  const colophon = tag('dl', 'pn-colophon')
  const colophonRows: Array<[string, string]> = [
    ['MAKER', BRAND.maker],
    ['ADDRESS', BRAND.address],
    ['VAT', BRAND.vat],
    ['ISSUE', `${BRAND.collection} / ${BRAND.year}`],
  ]
  for (const [label, value] of colophonRows) {
    const dt = tag('dt', 'pn-colophon__key')
    dt.textContent = label
    const dd = tag('dd', 'pn-colophon__val')
    dd.textContent = value
    colophon.append(dt, dd)
  }

  const disclaimer = tag('p', 'pn-about__disclaimer')
  disclaimer.textContent = BRAND.disclaimer

  aboutSection.append(slogan, deptLine, lead, cols, claim, rule, colophon, disclaimer)

  /* ── body + foot ─────────────────────────────────────────── */
  const scroll = tag('div', 'pn__scroll')
  scroll.append(invSection, recSection, aboutSection)

  const foot = tag('footer', 'pn__foot')
  const restock = tag('button', 'pn-restock')
  restock.type = 'button'
  const restockLabel = tag('span', 'pn-restock__label')
  restockLabel.textContent = 'RESTOCK MACHINE'
  restock.append(restockLabel, arrow())
  foot.append(restock)

  aside.append(head, scroll, foot)
  el.append(scrim, aside)
  root.append(el)

  /* Closed position is set here, in gsap's own cache — see the .pn rule. */
  gsap.set(aside, { x: 0, xPercent: 100 })

  /* ── wiring ──────────────────────────────────────────────── */
  const ac = new AbortController()
  const on = (node: HTMLElement, type: string, fn: () => void): void => {
    node.addEventListener(type, fn, { signal: ac.signal })
  }
  on(closeBtn, 'click', () => actions.onClose())
  on(restock, 'click', () => actions.onRestock())

  /* The panel must end on the baseline bar's top hairline so every bar control
     stays live while a panel is open. The bar's height is a calc() plus a
     breakpoint, so it is measured, never guessed: one number, one source. */
  let bottomWatch: ResizeObserver | null = null
  const measureBottom = (): void => {
    const node = root.querySelector<HTMLElement>('.hud__bar')
    const h = node ? node.getBoundingClientRect().height : 0
    if (h > 0) el.style.setProperty('--pn-bottom', `${h}px`)
  }
  measureBottom()
  window.addEventListener('resize', measureBottom, { signal: ac.signal })
  if (typeof ResizeObserver !== 'undefined') {
    const node = root.querySelector<HTMLElement>('.hud__bar')
    if (node) {
      bottomWatch = new ResizeObserver(measureBottom)
      bottomWatch.observe(node)
    }
  }

  /* ── list rendering ──────────────────────────────────────── */
  const buildCell = (record: ReceiptRecord): HTMLButtonElement => {
    const spec = PRODUCTS[record.productId]
    const cell = tag('button', 'pn-inv__cell')
    cell.type = 'button'
    cell.setAttribute('aria-label', `${spec.id} ${spec.name}, ${euro(record.price)}`)
    cell.addEventListener('click', () => actions.onSelectProduct(spec.id), { signal: ac.signal })

    const swatch = tag('span', 'pn-inv__swatch')
    swatch.setAttribute('aria-hidden', 'true')
    const swatchBg = tag('span', 'pn-inv__swatch-bg')
    swatchBg.style.background = spec.campaign.bg
    const swatchAc = tag('span', 'pn-inv__swatch-ac')
    swatchAc.style.background = spec.campaign.accent
    swatch.append(swatchBg, swatchAc)

    const id = tag('span', 'pn-inv__id')
    id.textContent = spec.id
    const name = tag('span', 'pn-inv__name')
    name.textContent = spec.name
    const price = tag('span', 'pn-inv__price')
    price.textContent = euro(record.price)

    const text = tag('span', 'pn-inv__text')
    text.append(id, name, price)
    cell.append(swatch, text)
    return cell
  }

  const buildRow = (record: ReceiptRecord): HTMLButtonElement => {
    const row = tag('button', 'pn-row')
    row.type = 'button'
    row.setAttribute('aria-label', `Open receipt ${record.serial}, ${record.name}, ${euro(record.price)}`)

    const serial = tag('span', 'pn-row__serial')
    serial.textContent = pad2(record.serial)

    const main = tag('span', 'pn-row__main')
    const name = tag('span', 'pn-row__name')
    name.textContent = `${record.productId} — ${record.name}`
    const txn = tag('span', 'pn-row__txn')
    txn.textContent = record.txn
    main.append(name, txn)

    const right = tag('span', 'pn-row__right')
    const price = tag('span', 'pn-row__price')
    price.textContent = euro(record.price)
    const date = tag('span', 'pn-row__date')
    date.textContent = `${stamp(record.date)} ${clock(record.date)}`
    right.append(price, date)

    row.append(serial, main, right)
    row.addEventListener('click', () => actions.onOpenReceipt(record), { signal: ac.signal })
    return row
  }

  let invKey = ''
  let recKey = ''
  let prevCount = -1

  /* ── open / close ────────────────────────────────────────── */
  const sections: Record<PanelName, Section> = {
    inventory: { root: invSection, sup: invSup },
    receipts: { root: recSection, sup: recSup },
    about: { root: aboutSection, sup: null },
  }
  const titleFor: Record<PanelName, string> = {
    inventory: 'INVENTORY',
    receipts: 'RECEIPTS',
    about: 'ABOUT',
  }
  const indexFor: Record<PanelName, string> = {
    inventory: '01 / 03',
    receipts: '02 / 03',
    about: '03 / 03',
  }

  let current: PanelName | null = null
  let lastFocus: HTMLElement | null = null

  const parts = [headMain, scroll]

  const showTab = (name: PanelName): void => {
    for (const key of Object.keys(sections) as PanelName[]) {
      sections[key].root.hidden = key !== name
    }
    foot.hidden = name !== 'inventory'
    put(titleText, titleFor[name])
    put(index, indexFor[name])
    title.querySelectorAll('sup').forEach((node) => node.remove())
    const sup = sections[name].sup
    if (sup) title.append(sup)
  }

  const finishClose = (): void => {
    aside.dataset.on = 'false'
    gsap.set(aside, { x: 0, xPercent: 100, clipPath: 'none' })
    if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true })
    aside.setAttribute('aria-hidden', 'true')
    aside.setAttribute('inert', '')
  }

  const open = (name: PanelName): void => {
    measureBottom()
    const alreadyOn = aside.dataset.on === 'true'
    if (current === name && alreadyOn) return

    const switching = alreadyOn && current !== name
    current = name
    aside.dataset.name = name
    showTab(name)

    /* Remember the control that opened the panel currently shown, and only that
       control: after a direct A->B switch focus belongs back on B, not on A. */
    const active = document.activeElement
    if (active instanceof HTMLElement && !aside.contains(active)) lastFocus = active

    if (!alreadyOn) {
      el.dataset.open = 'true'
      aside.dataset.on = 'true'
      aside.removeAttribute('aria-hidden')
      aside.removeAttribute('inert')
    }

    gsap.killTweensOf([aside, ...parts])

    if (reduced()) {
      gsap.set(aside, { x: 0, xPercent: 0, clipPath: 'none' })
      gsap.set(parts, { clearProps: 'all' })
    } else if (switching) {
      /* already on screen: hold x at 0 and re-enter the content only */
      gsap.to(aside, { x: 0, xPercent: 0, clipPath: 'inset(0 0 0 0%)', duration: 0.32, ease: 'power2.out' })
      gsap.fromTo(parts, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.36, ease: 'power2.out', stagger: 0.05 })
    } else {
      gsap.set(aside, { x: 0, xPercent: 100, clipPath: 'inset(0 0 0 14%)' })
      gsap.set(parts, { y: 14, opacity: 0 })
      const tl = gsap.timeline()
      tl.to(aside, { x: 0, xPercent: 0, clipPath: 'inset(0 0 0 0%)', duration: 0.72, ease: 'power3.out' })
        .to(parts, { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.06 }, 0.16)
    }

    closeBtn.focus({ preventScroll: true })
  }

  const close = (): void => {
    if (aside.dataset.on !== 'true') return
    current = null
    el.dataset.open = 'false'
    gsap.killTweensOf([aside, ...parts])
    if (reduced()) {
      finishClose()
      return
    }
    gsap.to(aside, {
      x: 0,
      xPercent: 100,
      clipPath: 'inset(0 0 0 10%)',
      duration: 0.42,
      ease: 'power2.in',
      onComplete: finishClose,
    })
  }

  /* ── render ──────────────────────────────────────────────── */
  const render = (s: Readonly<StoreSnapshot>): void => {
    const count = s.collection.length
    if (count !== prevCount) {
      put(invSup, String(count))
      put(recSup, String(count))
      prevCount = count
    }

    const nextInv = s.collection.map((r) => `${r.serial}:${r.productId}`).join(',')
    if (nextInv !== invKey) {
      invKey = nextInv
      invGrid.replaceChildren(...s.collection.map(buildCell))
      invEmpty.hidden = count > 0
      invGrid.hidden = count === 0
    }

    const nextRec = s.collection.map((r) => `${r.serial}:${r.txn}`).join(',')
    if (nextRec !== recKey) {
      recKey = nextRec
      recList.replaceChildren(...s.collection.slice().reverse().map(buildRow))
      recEmpty.hidden = count > 0
      recList.hidden = count === 0
    }
  }

  showTab('inventory')
  invEmpty.hidden = false
  invGrid.hidden = true
  recEmpty.hidden = false
  recList.hidden = true

  return {
    el,
    open,
    close,
    render,
    dispose(): void {
      ac.abort()
      bottomWatch?.disconnect()
      bottomWatch = null
      gsap.killTweensOf([aside, ...parts])
      el.remove()
    },
  }
}
