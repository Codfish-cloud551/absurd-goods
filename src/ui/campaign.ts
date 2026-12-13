/**
 * CAMPAIGN — the moment after the purchase, where the site stops being
 * a shop and becomes a luxury campaign spread.
 *
 * The 3D hero is painted by the WebGL canvas *beneath* all DOM, so this
 * overlay is a frame and never a fill: every element lives in the margin
 * panels described in campaign.css, and the rectangle between them (the
 * stage window) is never painted over.
 */
import { gsap } from 'gsap'
import type { CampaignActions, ProductSpec, ReceiptRecord } from '../types'
import { BRAND, euro } from '../data/catalog'

/** Extra, non-frozen action. Flow may ignore it; see `isSpinPaused()`. */
export interface CampaignActionExtras {
  /**
   * Called whenever the rotation toggle flips. `paused === true` means the
   * app should stop the 3D hero spin. Primary integration point for spin.
   */
  onToggleSpin?(paused: boolean): void
}

export interface CampaignUi {
  el: HTMLElement
  open(spec: ProductSpec, record: ReceiptRecord): Promise<void>
  close(): Promise<void>
  current(): ProductSpec | null
  /** Shows the 007-only "YOU PAID FOR NOTHING." coda. */
  showNothingCoda(): void
  dispose(): void
  /* ── additive members (allowed; the frozen interface is unchanged) ── */
  /** Read-only mirror of the rotation toggle, for apps that poll. */
  isSpinPaused(): boolean
  /** Flips the rotation toggle programmatically. Returns the new paused state. */
  toggleSpin(): boolean
  /** True while the overlay is on screen (open() ran and close() has not). */
  isOpen(): boolean
}

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'

export const createCampaign = (
  root: HTMLElement,
  actions: CampaignActions & CampaignActionExtras,
): CampaignUi => {
  /* ── skeleton ──────────────────────────────────────────────── */

  const host = el('div', 'campaign')
  host.setAttribute('role', 'dialog')
  host.setAttribute('aria-modal', 'true')
  host.setAttribute('aria-label', 'ABSURD GOODS campaign')
  host.setAttribute('aria-hidden', 'true')
  host.tabIndex = -1

  const backdrop = el('div', 'campaign__backdrop')
  backdrop.setAttribute('aria-hidden', 'true')
  const panels = [
    el('div', 'campaign__bd campaign__bd--top'),
    el('div', 'campaign__bd campaign__bd--bottom'),
    el('div', 'campaign__bd campaign__bd--left'),
    el('div', 'campaign__bd campaign__bd--right'),
  ]
  for (const p of panels) backdrop.appendChild(p)

  const marks = el('div', 'campaign__marks')
  marks.setAttribute('aria-hidden', 'true')
  const markList = [
    el('i', 'campaign__mark campaign__mark--tl'),
    el('i', 'campaign__mark campaign__mark--tr'),
    el('i', 'campaign__mark campaign__mark--bl'),
    el('i', 'campaign__mark campaign__mark--br'),
  ]
  for (const m of markList) marks.appendChild(m)

  /* ── grid ──────────────────────────────────────────────────── */

  const grid = el('div', 'campaign__grid')

  const cellNum = el('div', 'campaign__cell--num')
  const numEl = el('div', 'campaign__num')
  const brandmark = el('div', 'campaign__brandmark')
  const brandLine = el('p', 'campaign__micro campaign__micro--ink')
  const collectionLine = el('p', 'campaign__micro')
  brandmark.append(brandLine, collectionLine)
  cellNum.append(numEl, brandmark)

  const cellMeta = el('div', 'campaign__cell--meta')
  const metaSeries = el('p', 'campaign__micro campaign__meta-line')
  const metaYear = el('p', 'campaign__micro campaign__meta-line')
  const metaPrice = el('p', 'campaign__price campaign__meta-line')
  const metaTxn = el('p', 'campaign__micro campaign__meta-line')
  cellMeta.append(metaSeries, metaYear, metaPrice, metaTxn)

  const cellName = el('div', 'campaign__cell--name')
  const nameEl = el('h2', 'campaign__name')
  const nameRule = el('div', 'campaign__rule')
  const taglineEl = el('p', 'campaign__tagline')
  const descEl = el('p', 'campaign__desc')
  cellName.append(nameEl, nameRule, taglineEl, descEl)

  const cellSpec = el('div', 'campaign__cell--spec')
  const specHead = el('div', 'campaign__spec-head')
  specHead.append(
    el('p', 'campaign__micro campaign__micro--ink', 'TECHNICAL'),
    el('p', 'campaign__micro', 'COLLECTION 001'),
  )
  const specList = el('div', 'campaign__spec')
  cellSpec.append(specHead, specList)

  grid.append(cellNum, cellMeta, cellName, cellSpec)

  /* ── controls ──────────────────────────────────────────────── */

  const rail = el('div', 'campaign__rail')
  const btnClose = el('button', 'campaign__btn')
  btnClose.type = 'button'
  btnClose.textContent = 'CLOSE'

  const btnPoster = el('button', 'campaign__btn')
  btnPoster.type = 'button'
  btnPoster.textContent = 'SAVE POSTER'

  const btnReceipt = el('button', 'campaign__btn')
  btnReceipt.type = 'button'
  btnReceipt.textContent = 'SAVE RECEIPT'

  const btnSpin = el('button', 'campaign__btn campaign__btn--tog')
  btnSpin.type = 'button'
  const spinLabel = el('span')
  const spinLong = el('span', 'campaign__btn-long', 'ROTATION')
  btnSpin.append(spinLabel, spinLong)
  btnSpin.setAttribute('aria-pressed', 'false')

  rail.append(btnClose, btnPoster, btnReceipt, btnSpin)
  grid.appendChild(rail)

  /* ── coda ──────────────────────────────────────────────────── */

  const coda = el('button', 'campaign__coda')
  coda.type = 'button'
  coda.setAttribute('aria-label', 'Dismiss')
  const codaLine1 = el('span', 'campaign__coda-line', 'YOU PAID FOR NOTHING.')
  const codaLine2 = el('span', 'campaign__coda-line', 'EXCEPTIONAL TASTE.')
  coda.append(codaLine1, codaLine2)

  host.append(backdrop, marks, grid, coda)
  root.appendChild(host)

  /* ── state ─────────────────────────────────────────────────── */

  let active: ProductSpec | null = null
  let opened = false
  let spinPaused = false
  let codaOn = false
  let lastFocus: HTMLElement | null = null
  let tl: gsap.core.Timeline | null = null
  let closing: Promise<void> | null = null
  let disposed = false

  const staggerItems: HTMLElement[] = [
    numEl,
    brandmark,
    cellMeta,
    nameEl,
    taglineEl,
    specHead,
    specList,
    descEl,
    rail,
  ]

  const rules: HTMLElement[] = [nameRule]

  /* ── content ───────────────────────────────────────────────── */

  const setContent = (spec: ProductSpec, record: ReceiptRecord): void => {
    numEl.textContent = spec.id
    brandLine.textContent = BRAND.name
    collectionLine.textContent = BRAND.collection

    metaSeries.textContent = BRAND.series
    metaYear.textContent = BRAND.year
    metaPrice.textContent = euro(spec.price)
    metaTxn.textContent = record.txn

    nameEl.textContent = spec.name
    taglineEl.textContent = spec.tagline
    descEl.textContent = spec.description[0] ?? ''

    const rows: Array<[string, string]> = [
      ['CAPACITY', spec.spec.capacity],
      ['BATCH', spec.spec.batch],
      ['ORIGIN', spec.spec.origin],
      ['WEIGHT', spec.spec.weight],
      ['WARNING', spec.spec.warning],
    ]
    specList.replaceChildren()
    for (const [key, value] of rows) {
      const row = el('div', 'campaign__spec-row')
      row.dataset.key = key.toLowerCase()
      const k = el('dt', 'campaign__spec-k', key)
      const v = el('dd', 'campaign__spec-v', value)
      row.append(k, v)
      specList.appendChild(row)
    }
  }

  const setPalette = (spec: ProductSpec): void => {
    host.style.setProperty('--camp-bg', spec.campaign.bg)
    host.style.setProperty('--camp-ink', spec.campaign.ink)
    host.style.setProperty('--camp-accent', spec.campaign.accent)
  }

  /* ── spin toggle ───────────────────────────────────────────── */

  const paintSpin = (): void => {
    spinLabel.textContent = spinPaused ? 'RESUME' : 'PAUSE'
    btnSpin.setAttribute('aria-pressed', spinPaused ? 'true' : 'false')
    btnSpin.setAttribute('aria-label', spinPaused ? 'Resume rotation' : 'Pause rotation')
  }

  const applySpin = (paused: boolean): boolean => {
    spinPaused = paused
    paintSpin()
    actions.onToggleSpin?.(paused)
    return spinPaused
  }

  /* ── focus ─────────────────────────────────────────────────── */

  const focusables = (): HTMLElement[] =>
    Array.from(host.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (n) => n.getClientRects().length > 0,
    )

  const restoreFocus = (): void => {
    const back = lastFocus
    lastFocus = null
    if (back && document.contains(back)) back.focus({ preventScroll: true })
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    if (!opened) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      requestClose()
      return
    }
    if (e.key !== 'Tab') return
    const list = focusables()
    if (list.length === 0) {
      e.preventDefault()
      host.focus({ preventScroll: true })
      return
    }
    const first = list[0]
    const last = list[list.length - 1]
    const now = document.activeElement as HTMLElement | null
    if (!now || !host.contains(now)) {
      e.preventDefault()
      first.focus({ preventScroll: true })
      return
    }
    if (e.shiftKey && (now === first || now === host)) {
      e.preventDefault()
      last.focus({ preventScroll: true })
    } else if (!e.shiftKey && now === last) {
      e.preventDefault()
      first.focus({ preventScroll: true })
    }
  }

  /* ── lifecycle ─────────────────────────────────────────────── */

  const requestClose = (): void => {
    actions.onClose()
    void close()
  }

  const open = (spec: ProductSpec, record: ReceiptRecord): Promise<void> => {
    if (disposed) return Promise.resolve()
    closing = null
    active = spec
    setPalette(spec)
    setContent(spec, record)
    paintSpin()

    if (!opened) {
      lastFocus = (document.activeElement as HTMLElement | null) ?? null
      opened = true
      codaOn = false
      host.classList.remove('is-coda')
      host.classList.add('is-open')
      host.setAttribute('aria-hidden', 'false')
      document.addEventListener('keydown', onKeyDown, true)
      host.focus({ preventScroll: true })
    }

    tl?.kill()
    const instant = reducedMotion()

    return new Promise<void>((resolve) => {
      const items = [...staggerItems, ...rules]
      if (instant) {
        gsap.set(panels, { opacity: 1 })
        gsap.set(markList, { opacity: 1 })
        gsap.set(items, { opacity: 1, y: 0 })
        gsap.set(rules, { scaleX: 1 })
        resolve()
        return
      }

      gsap.set(rules, { scaleX: 0, opacity: 1 })
      tl = gsap.timeline({
        onComplete: () => {
          tl = null
          resolve()
        },
      })
      tl.fromTo(
        panels,
        { opacity: 0 },
        { opacity: 1, duration: 0.7, ease: 'power2.out' },
        0,
      )
      tl.fromTo(
        markList,
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: 'power1.out' },
        0.35,
      )
      staggerItems.forEach((node, i) => {
        tl?.fromTo(
          node,
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' },
          0.1 + i * 0.045,
        )
      })
      tl.fromTo(
        rules,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.6, ease: 'power3.inOut' },
        0.3,
      )
    })
  }

  const close = (): Promise<void> => {
    if (!opened) return closing ?? Promise.resolve()
    opened = false
    codaOn = false
    host.classList.remove('is-coda')
    document.removeEventListener('keydown', onKeyDown, true)
    tl?.kill()
    tl = null

    const finish = (): void => {
      host.classList.remove('is-open')
      host.setAttribute('aria-hidden', 'true')
      gsap.set(panels, { clearProps: 'opacity' })
      gsap.set([...staggerItems, ...rules], { clearProps: 'opacity,transform' })
      gsap.set(markList, { clearProps: 'opacity' })
      restoreFocus()
    }

    if (reducedMotion()) {
      finish()
      active = null
      closing = Promise.resolve()
      return closing
    }

    closing = new Promise<void>((resolve) => {
      tl = gsap.timeline({
        onComplete: () => {
          tl = null
          finish()
          active = null
          resolve()
        },
      })
      tl.to(panels, { opacity: 0, duration: 0.32, ease: 'power2.in' }, 0)
      tl.to(
        [...staggerItems, ...rules],
        { opacity: 0, y: -8, duration: 0.26, ease: 'power2.in', stagger: 0.012 },
        0,
      )
      tl.to(markList, { opacity: 0, duration: 0.2 }, 0)
    })
    return closing
  }

  const showNothingCoda = (): void => {
    if (disposed || !opened || codaOn) return
    codaOn = true
    host.classList.add('is-coda')

    const faded = [...staggerItems, ...rules]
    if (reducedMotion()) {
      gsap.set(faded, { opacity: 0.09 })
      gsap.set([codaLine1, codaLine2], { opacity: 1, y: 0 })
    } else {
      gsap.to(faded, {
        opacity: 0.09,
        duration: 0.6,
        ease: 'power2.inOut',
        overwrite: 'auto',
      })
      gsap.fromTo(
        [codaLine1, codaLine2],
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out', stagger: 0.14, delay: 0.34 },
      )
    }
    coda.focus({ preventScroll: true })
  }

  const dismissCoda = (): void => {
    if (!codaOn) return
    codaOn = false
    host.classList.remove('is-coda')
    const faded = [...staggerItems, ...rules]
    if (reducedMotion()) gsap.set(faded, { opacity: 1 })
    else gsap.to(faded, { opacity: 1, duration: 0.4, ease: 'power2.out', overwrite: 'auto' })
    host.focus({ preventScroll: true })
  }

  /* ── wiring ────────────────────────────────────────────────── */

  btnClose.addEventListener('click', () => requestClose())
  btnPoster.addEventListener('click', () => actions.onSavePoster())
  btnReceipt.addEventListener('click', () => actions.onSaveReceipt())
  btnSpin.addEventListener('click', () => applySpin(!spinPaused))
  coda.addEventListener('click', () => dismissCoda())

  const dispose = (): void => {
    if (disposed) return
    disposed = true
    document.removeEventListener('keydown', onKeyDown, true)
    tl?.kill()
    tl = null
    gsap.killTweensOf([...staggerItems, ...rules, ...panels, ...markList, codaLine1, codaLine2])
    opened = false
    active = null
    host.remove()
  }

  return {
    el: host,
    open,
    close,
    current: () => active,
    showNothingCoda,
    dispose,
    isSpinPaused: () => spinPaused,
    toggleSpin: () => applySpin(!spinPaused),
    isOpen: () => opened,
  }
}
