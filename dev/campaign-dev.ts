/**
 * SCRATCH — campaign / poster / receipt verification page.
 * Everything here is fixture data; the real hero image is supplied by the
 * flow module as an already-painted canvas.
 */
import '@fontsource-variable/archivo/index.css'
import '@fontsource/jetbrains-mono/400.css'
import '../src/styles/tokens.css'
import '../src/styles/base.css'
import '../src/styles/campaign.css'

import type { ProductId, ProductSpec, ReceiptRecord } from '../src/types'
import { BRAND, PRODUCTS, PRODUCTS_ORDERED } from '../src/data/catalog'
import { downloadCanvas } from '../src/ui/download'
import { createCampaign } from '../src/ui/campaign'
import { renderPosterAsync } from '../src/ui/poster'
import { renderReceiptAsync } from '../src/ui/receipt'

const $ = <T extends HTMLElement>(sel: string): T => {
  const node = document.querySelector(sel)
  if (!node) throw new Error(`missing ${sel}`)
  return node as T
}

/* ── stand-in hero: what the WebGL stage would hand us ────── */

const heroCanvas = $<HTMLCanvasElement>('#fake-hero')

const paintHero = (spec: ProductSpec): void => {
  const ctx = heroCanvas.getContext('2d')
  if (!ctx) return
  const w = heroCanvas.width
  const h = heroCanvas.height
  ctx.clearRect(0, 0, w, h)

  const cx = w / 2
  const bodyTop = h * 0.16
  const bodyBottom = h * 0.86
  const halfW = w * 0.22

  /* contact shade */
  ctx.save()
  ctx.translate(cx, bodyBottom + 14)
  ctx.scale(1, 0.16)
  const shade = ctx.createRadialGradient(0, 0, 4, 0, 0, halfW * 1.5)
  shade.addColorStop(0, 'rgba(0,0,0,0.34)')
  shade.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = shade
  ctx.beginPath()
  ctx.arc(0, 0, halfW * 1.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  /* body */
  const body = ctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0)
  body.addColorStop(0, 'rgba(255,255,255,0.10)')
  body.addColorStop(0.18, spec.campaign.ink === '#101010' ? '#3a3a3a' : '#8f949a')
  body.addColorStop(0.42, '#ffffff')
  body.addColorStop(0.58, spec.campaign.accent)
  body.addColorStop(0.86, '#2b2f36')
  body.addColorStop(1, 'rgba(255,255,255,0.14)')
  ctx.fillStyle = body
  ctx.fillRect(cx - halfW, bodyTop, halfW * 2, bodyBottom - bodyTop)

  /* shoulder + base ellipses */
  ctx.beginPath()
  ctx.ellipse(cx, bodyTop, halfW, halfW * 0.26, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#e9e6df'
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(cx, bodyBottom, halfW, halfW * 0.22, 0, 0, Math.PI)
  ctx.fillStyle = 'rgba(0,0,0,0.28)'
  ctx.fill()

  /* the label band */
  ctx.fillStyle = spec.campaign.ink
  ctx.fillRect(cx - halfW, bodyTop + (bodyBottom - bodyTop) * 0.34, halfW * 2, 26)
  ctx.fillStyle = spec.campaign.bg
  ctx.font = '600 20px "Archivo Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(BRAND.name.replace('®', ''), cx, bodyTop + (bodyBottom - bodyTop) * 0.34 + 19)
}

/* ── fixtures ─────────────────────────────────────────────── */

const TXNS = [
  'AG-8F31-C4', 'AG-1C09-7E', 'AG-B442-02', 'AG-55DE-9A', 'AG-2A7F-13',
  'AG-90BC-6D', 'AG-Ø001-77', 'AG-3E68-B1', 'AG-CF20-45',
]

const recordFor = (spec: ProductSpec, index: number): ReceiptRecord => ({
  serial: index + 1,
  productId: spec.id,
  name: spec.name,
  price: spec.price,
  txn: TXNS[index] ?? `AG-${spec.id}-00`,
  date: new Date(2026, 1, 14 + index, 17 + (index % 5), 3 + index).toISOString(),
})

/* ── campaign wiring ──────────────────────────────────────── */

const status = $<HTMLDivElement>('#status')
const posterSlot = $<HTMLDivElement>('#poster-slot')
const receiptSlot = $<HTMLDivElement>('#receipt-slot')
const capPoster = $<HTMLElement>('#cap-poster')
const capReceipt = $<HTMLElement>('#cap-receipt')

const setStatus = (text: string): void => {
  status.textContent = text
}

let activeSpec: ProductSpec | null = null
let activeRecord: ReceiptRecord | null = null

const blobSize = (canvas: HTMLCanvasElement): Promise<number> =>
  new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob ? blob.size : 0), 'image/png')
  })

const kb = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KB`

const showPoster = async (): Promise<HTMLCanvasElement | null> => {
  if (!activeSpec || !activeRecord) return null
  paintHero(activeSpec)
  const canvas = await renderPosterAsync(
    { spec: activeSpec, record: activeRecord, image: heroCanvas },
    1600,
    2000,
  )
  posterSlot.replaceChildren(canvas)
  const size = await blobSize(canvas)
  capPoster.textContent = `POSTER ${canvas.width}×${canvas.height} · ${kb(size)}`
  return canvas
}

const showReceipt = async (): Promise<HTMLCanvasElement | null> => {
  if (!activeRecord) return null
  const canvas = await renderReceiptAsync(activeRecord, 720)
  receiptSlot.replaceChildren(canvas)
  const size = await blobSize(canvas)
  capReceipt.textContent = `RECEIPT ${canvas.width}×${canvas.height} · ${kb(size)}`
  return canvas
}

const campaign = createCampaign($<HTMLDivElement>('#campaign-root'), {
  onClose: () => {
    void closeOverlay()
  },
  onSavePoster: () => {
    void (async () => {
      const canvas = await showPoster()
      if (!canvas || !activeSpec) return
      downloadCanvas(canvas, `absurd-goods-poster-${activeSpec.id}.png`)
      const size = await blobSize(canvas)
      setStatus(`SAVE POSTER → absurd-goods-poster-${activeSpec.id}.png · ${kb(size)}`)
    })()
  },
  onSaveReceipt: () => {
    void (async () => {
      const canvas = await showReceipt()
      if (!canvas) return
      downloadCanvas(canvas, `absurd-goods-receipt-${canvas.width}x${canvas.height}.png`)
      const size = await blobSize(canvas)
      setStatus(`SAVE RECEIPT → ${canvas.width}×${canvas.height} · ${kb(size)}`)
    })()
  },
  onToggleSpin: (paused) => {
    setStatus(`SPIN ${paused ? 'PAUSED' : 'RESUMED'} — isSpinPaused()=${campaign.isSpinPaused()}`)
  },
})

const closeOverlay = async (): Promise<void> => {
  await campaign.close()
  document.body.classList.remove('is-campaign')
  setStatus('CLOSED — overlay reversed out; use the bar or keys 1-9.')
}

const openProduct = async (spec: ProductSpec, index: number): Promise<void> => {
  activeSpec = spec
  activeRecord = recordFor(spec, index)
  document.body.classList.add('is-campaign')
  await campaign.open(spec, activeRecord)
  setStatus(`OPEN ${spec.id} ${spec.name} · ${BRAND.collection} · ${spec.tagline}`)
}

/* ── dev bar ──────────────────────────────────────────────── */

const buttonHost = $<HTMLSpanElement>('#product-buttons')
PRODUCTS_ORDERED.forEach((spec, index) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = `${spec.id} ${spec.name}`
  b.addEventListener('click', () => {
    void openProduct(spec, index)
  })
  buttonHost.appendChild(b)
})

const codaButton = $<HTMLButtonElement>('#btn-coda')
const triggerCoda = (): void => {
  const spec = PRODUCTS['007']
  const run = async (): Promise<void> => {
    if (campaign.current()?.id !== '007') {
      await openProduct(spec, 6)
      setStatus('OPEN 007 NOTHING · triggering coda')
    }
    campaign.showNothingCoda()
    setStatus('CODA — YOU PAID FOR NOTHING. / EXCEPTIONAL TASTE.')
  }
  void run()
}
codaButton.addEventListener('click', triggerCoda)

$<HTMLButtonElement>('#btn-close').addEventListener('click', () => {
  void closeOverlay()
})

/* keys work while the overlay is open and covering the dev bar */
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'c' || e.key === 'C') {
    triggerCoda()
    return
  }
  const n = Number(e.key)
  if (!Number.isInteger(n) || n < 1 || n > 9) return
  const spec = PRODUCTS[String(n).padStart(3, '0') as ProductId]
  if (!spec) return
  void openProduct(spec, n - 1)
})

/* embed mode: this page is being rendered inside the mobile-check iframe */
const EMBED = new URLSearchParams(location.search).has('embed')
if (EMBED) {
  $<HTMLElement>('#devbar').remove()
  $<HTMLElement>('#status').remove()
  $<HTMLElement>('#artefacts').remove()
  $<HTMLElement>('#mobile-check').remove()
  posterSlot.remove()
  receiptSlot.remove()
  void campaign.open(PRODUCTS['005'], recordFor(PRODUCTS['005'], 4)).then(() => {
    document.body.classList.add('is-campaign')
  })
}

/* first paint so the page is never empty */
if (!EMBED) void (async () => {
  activeSpec = PRODUCTS['001']
  activeRecord = recordFor(activeSpec, 0)
  paintHero(activeSpec)
  await showPoster()
  await showReceipt()
  setStatus(`READY — keys 1-9 open a campaign, C triggers the 007 coda. Poster + receipt previews below.`)
})()
