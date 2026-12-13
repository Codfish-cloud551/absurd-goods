/**
 * RECEIPT — the second physical artefact: a 720px-wide thermal print.
 *
 * The paper (torn edge, feed streaks, crease, grain) is painted at full
 * resolution; the INK is rasterised into a half-resolution offscreen canvas,
 * dithered against a 4×4 Bayer matrix and then upscaled with image smoothing
 * disabled. That is what makes it read as a thermal head rather than a div
 * with a border.
 *
 * `renderReceipt` is SYNCHRONOUS and assumes the faces are loaded;
 * `renderReceiptAsync` awaits them first.
 */
import type { ReceiptRecord } from '../types'
import { BRAND, euro } from '../data/catalog'
import { barcodeDigits, barcodeModules } from './poster'

const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace'

/** Design width. Every literal below is authored at this width. */
const DESIGN_W = 720
const PAD_X = 56
const PAPER = '#F4F2EC'
const INK_R = 30
const INK_G = 34
const INK_B = 40
/** Thermal head dot doubling: ink is rasterised at 1/BLOCK, nearest-upscaled. */
const BLOCK = 2

/* ───────────────────────── helpers ───────────────────────── */

const hash32 = (s: string): number => {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

const rng = (seed: number): (() => number) => {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), 1 | t)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
].map((v) => v / 16 - 0.47)

const pad2 = (n: number): string => String(n).padStart(2, '0')

const formatDate = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return (
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` +
    `  ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  )
}

/* ───────────────────────── type ───────────────────────── */

interface T {
  size: number
  tracking?: number
}

const fontOf = (o: T): string => `400 ${o.size}px ${MONO}`

const measure = (ctx: CanvasRenderingContext2D, text: string, o: T): number => {
  ctx.font = fontOf(o)
  const track = (o.tracking ?? 0) * o.size
  let total = 0
  for (const ch of text) total += ctx.measureText(ch).width + track
  return total - (text.length ? track : 0)
}

/** Draws with per-character tracking; returns the rendered width. */
const draw = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  o: T & { align?: 'left' | 'right' | 'center' },
): number => {
  ctx.font = fontOf(o)
  const track = (o.tracking ?? 0) * o.size
  const width = measure(ctx, text, o)
  let cursor = x
  if (o.align === 'right') cursor = x - width
  else if (o.align === 'center') cursor = x - width / 2
  for (const ch of text) {
    ctx.fillText(ch, cursor, y)
    cursor += ctx.measureText(ch).width + track
  }
  return width
}

/* ───────────────────────── rows ───────────────────────── */

type Row =
  | { kind: 'line'; text: string; size: number; tracking?: number; align?: 'left' | 'right' | 'center' }
  | { kind: 'pair'; left: string; right: string; size: number; tracking?: number }
  | { kind: 'rule' }
  | { kind: 'blank'; h: number }
  | { kind: 'barcode'; h: number }

const LINE_H = 56
const RULE_H = 32
const BARCODE_H = 132
const PAD_TOP = 120
const PAD_BOTTOM = 136

const buildRows = (record: ReceiptRecord): Row[] => {
  const price = euro(record.price)
  return [
    { kind: 'line', text: BRAND.name, size: 32, tracking: 0.16, align: 'center' },
    { kind: 'line', text: BRAND.dept.toUpperCase(), size: 16, tracking: 0.12, align: 'center' },
    { kind: 'blank', h: 24 },
    { kind: 'rule' },
    { kind: 'blank', h: 30 },

    { kind: 'pair', left: `${record.productId}  ${record.name}`, right: price, size: 25 },
    { kind: 'line', text: `TRANSACTION  ${record.txn}`, size: 20, tracking: 0.05 },
    { kind: 'line', text: `DATE         ${formatDate(record.date)}`, size: 20, tracking: 0.05 },
    { kind: 'line', text: `SERIAL       ${String(record.serial).padStart(4, '0')}`, size: 20, tracking: 0.05 },

    { kind: 'blank', h: 30 },
    { kind: 'rule' },
    { kind: 'blank', h: 30 },

    { kind: 'pair', left: 'EXISTENTIAL TAX', right: '€0.00', size: 20 },
    { kind: 'pair', left: 'QUESTIONABLE DECISIONS', right: 'INCLUDED', size: 20 },

    { kind: 'blank', h: 24 },
    { kind: 'rule' },
    { kind: 'blank', h: 24 },

    { kind: 'pair', left: 'TOTAL', right: price, size: 31, tracking: 0.1 },

    { kind: 'blank', h: 32 },
    { kind: 'barcode', h: BARCODE_H },
    { kind: 'blank', h: 40 },

    { kind: 'line', text: 'NO REFUNDS ON EXISTENCE.', size: 19, tracking: 0.08, align: 'center' },
    { kind: 'line', text: 'THANK YOU FOR YOUR QUESTIONABLE PURCHASE.', size: 19, tracking: 0.05, align: 'center' },

    { kind: 'blank', h: 46 },
    { kind: 'line', text: BRAND.maker, size: 15, tracking: 0.1, align: 'center' },
    { kind: 'line', text: BRAND.address, size: 15, tracking: 0.1, align: 'center' },
    { kind: 'line', text: `VAT ${BRAND.vat}`, size: 15, tracking: 0.1, align: 'center' },
    { kind: 'line', text: 'USER CONFIRMED ACQUISITION OF A NON-EXISTENT OBJECT', size: 14, tracking: 0.04, align: 'center' },
  ]
}

const rowHeight = (row: Row): number => {
  switch (row.kind) {
    case 'blank':
      return row.h
    case 'barcode':
      return row.h + 18
    case 'rule':
      return RULE_H
    case 'line':
      return LINE_H
    case 'pair':
      return Math.max(LINE_H, row.size * 1.8)
  }
}

/* ───────────────────────── barcode, into the ink layer ───────────────────────── */

const drawBarcodeInk = (
  ctx: CanvasRenderingContext2D,
  record: ReceiptRecord,
  x: number,
  y: number,
  w: number,
  h: number,
): void => {
  const digits = barcodeDigits(record)
  const modules = barcodeModules(digits)
  const quiet = 8
  const unit = w / (modules.length + quiet * 2)
  const barH = h * 0.72
  let i = 0
  while (i < modules.length) {
    if (modules[i] === '1') {
      let run = 1
      while (i + run < modules.length && modules[i + run] === '1') run++
      ctx.fillRect(x + (quiet + i) * unit, y, Math.max(0.9, run * unit), barH)
      i += run
    } else {
      i++
    }
  }
  const o: T = { size: 17, tracking: 0.26 }
  const half = digits.length / 2
  draw(ctx, digits.slice(0, half), x + w * 0.06, y + h, o)
  draw(ctx, digits.slice(half), x + w * 0.94, y + h, { ...o, align: 'right' })
}

/* ───────────────────────── render ───────────────────────── */

export const renderReceipt = (record: ReceiptRecord, width = 720): HTMLCanvasElement => {
  const S = width / DESIGN_W
  const rows = buildRows(record)
  let designH = PAD_TOP + PAD_BOTTOM
  for (const row of rows) designH += rowHeight(row)
  designH = Math.round(designH)
  const deviceH = Math.max(1, Math.round(designH * S))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = deviceH
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  const rand = rng(hash32(`${record.txn}|${record.serial}`))
  const contentW = DESIGN_W - PAD_X * 2

  /* ── torn paper path: straight sides, cut top and bottom ─ */
  const lip = 7 + rand() * 5
  const stepX = 9
  const steps = Math.round(DESIGN_W / stepX)
  const topYs: number[] = []
  const botYs: number[] = []
  for (let i = 0; i <= steps; i++) {
    topYs.push(lip + (rand() - 0.5) * 9)
    botYs.push(designH - lip + (rand() - 0.5) * 9)
  }
  const paper = new Path2D()
  paper.moveTo(0, topYs[0])
  for (let i = 1; i <= steps; i++) paper.lineTo(i * stepX, topYs[i])
  for (let i = steps; i >= 0; i--) paper.lineTo(i * stepX, botYs[i])
  paper.closePath()

  ctx.save()
  ctx.scale(S, S)
  ctx.clip(paper)

  /* ── paper base + warm grain ──────────────────────────── */
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, DESIGN_W, designH)

  const grain = ctx.getImageData(0, 0, width, deviceH)
  const gp = grain.data
  const gr = rng(hash32(record.txn))
  for (let i = 0; i < gp.length; i += 4) {
    const n = (gr() - 0.5) * 7
    gp[i] = gp[i] + n
    gp[i + 1] = gp[i + 1] + n
    gp[i + 2] = gp[i + 2] + n * 0.8
  }
  ctx.putImageData(grain, 0, 0)

  /* ── feed streaks: faint horizontal banding ───────────── */
  const streak = rng(hash32(`streak|${record.txn}`))
  ctx.fillStyle = '#B9B4A6'
  for (let i = 0; i < 14; i++) {
    ctx.globalAlpha = 0.02 + streak() * 0.05
    ctx.fillRect(0, streak() * designH, DESIGN_W, 1 + streak() * 2.2)
  }
  ctx.fillStyle = '#FFFFFF'
  for (let i = 0; i < 9; i++) {
    ctx.globalAlpha = 0.05 + streak() * 0.09
    ctx.fillRect(0, streak() * designH, DESIGN_W, 1 + streak() * 2)
  }
  ctx.globalAlpha = 1

  /* ── one faint crease ─────────────────────────────────── */
  const creaseY = designH * (0.44 + streak() * 0.16)
  ctx.strokeStyle = '#8E8878'
  ctx.globalAlpha = 0.16
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.moveTo(-4, creaseY)
  ctx.bezierCurveTo(DESIGN_W * 0.3, creaseY - 16, DESIGN_W * 0.62, creaseY + 14, DESIGN_W + 4, creaseY - 6)
  ctx.stroke()
  ctx.globalAlpha = 0.09
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-4, creaseY + 2.4)
  ctx.bezierCurveTo(DESIGN_W * 0.32, creaseY - 13, DESIGN_W * 0.6, creaseY + 17, DESIGN_W + 4, creaseY - 3)
  ctx.stroke()
  ctx.globalAlpha = 1

  /* ── ink: half-resolution offscreen, dithered ─────────── */
  const inkCanvas = document.createElement('canvas')
  inkCanvas.width = Math.max(1, Math.round(width / BLOCK))
  inkCanvas.height = Math.max(1, Math.round(deviceH / BLOCK))
  const ictx = inkCanvas.getContext('2d')

  if (ictx) {
    ictx.setTransform(S / BLOCK, 0, 0, S / BLOCK, 0, 0)
    ictx.fillStyle = `rgb(${INK_R} ${INK_G} ${INK_B})`

    let y = PAD_TOP
    let drift = 0

    for (const row of rows) {
      const h = rowHeight(row)
      /* thermal paper skew: incremental, never corrected */
      drift += (rand() - 0.5) * 0.7
      const ox = drift

      switch (row.kind) {
        case 'blank':
          break
        case 'rule': {
          const o: T = { size: 20, tracking: 0.02 }
          const unitW = measure(ictx, '-', o)
          const count = Math.max(6, Math.floor(contentW / unitW))
          draw(ictx, '-'.repeat(count), PAD_X + ox, y + 20, o)
          break
        }
        case 'line': {
          const o: T & { align?: 'left' | 'right' | 'center' } = {
            size: row.size,
            tracking: row.tracking ?? 0,
            align: row.align ?? 'left',
          }
          const anchor =
            o.align === 'center'
              ? DESIGN_W / 2 + ox
              : o.align === 'right'
                ? DESIGN_W - PAD_X + ox
                : PAD_X + ox
          draw(ictx, row.text, anchor, y + h * 0.64, o)
          break
        }
        case 'pair': {
          const o: T = { size: row.size, tracking: row.tracking ?? 0.02 }
          draw(ictx, row.left, PAD_X + ox, y + h * 0.64, o)
          draw(ictx, row.right, DESIGN_W - PAD_X + ox, y + h * 0.64, { ...o, align: 'right' })
          break
        }
        case 'barcode':
          drawBarcodeInk(ictx, record, PAD_X + ox, y, contentW, row.h)
          break
      }
      y += h
    }

    /* dither: quantise the antialiased ink to hardware dot gain */
    const img = ictx.getImageData(0, 0, inkCanvas.width, inkCanvas.height)
    const px = img.data
    const wpx = inkCanvas.width
    for (let p = 0, i = 0; i < px.length; i += 4, p++) {
      const a = px[i + 3]
      if (a === 0) continue
      const x = p % wpx
      const yy = (p - x) / wpx
      const noise = BAYER4[(yy & 3) * 4 + (x & 3)]
      if (a / 255 > 0.28 + noise * 0.9) {
        px[i] = INK_R
        px[i + 1] = INK_G
        px[i + 2] = INK_B
        px[i + 3] = 255
      } else {
        px[i + 3] = 0
      }
    }
    ictx.putImageData(img, 0, 0)
  }

  /* nearest-neighbour upscale: the thermal dot grid */
  ctx.imageSmoothingEnabled = false
  ctx.globalAlpha = 0.93
  ctx.drawImage(inkCanvas, 0, 0, DESIGN_W, designH)
  ctx.globalAlpha = 1
  ctx.imageSmoothingEnabled = true

  /* ── heat attenuation: a few faint bands over the print ─ */
  ctx.fillStyle = PAPER
  ctx.globalAlpha = 0.07
  ctx.fillRect(0, 0, DESIGN_W, 22)
  ctx.globalAlpha = 0.05
  ctx.fillRect(0, designH - 34, DESIGN_W, 22)
  ctx.globalAlpha = 1

  ctx.restore()

  /* ── paper edge definition: one hairline inside the tear ─ */
  ctx.save()
  ctx.scale(S, S)
  ctx.strokeStyle = '#CFC9BA'
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 1 / S
  ctx.stroke(paper)
  ctx.restore()

  return canvas
}

/** Await the print faces, then compose. Prefer this for export paths. */
export const renderReceiptAsync = async (
  record: ReceiptRecord,
  width = 720,
): Promise<HTMLCanvasElement> => {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts
  if (fonts) {
    try {
      await fonts.load('400 24px "JetBrains Mono"')
    } catch {
      /* fall back to the mono stack */
    }
  }
  return renderReceipt(record, width)
}
