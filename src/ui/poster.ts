/**
 * POSTER — the print artefact. 1600×2000 by default (4:5), authored in a
 * 1600×2000 design space and drawn through a uniform scale transform, so every
 * glyph is rasterised at the final resolution and nothing is ever a stretched
 * bitmap.
 *
 * Fonts: `renderPoster` is SYNCHRONOUS and assumes the faces are loaded.
 * `renderPosterAsync` awaits them first — use it for the export path, then
 * call `renderPoster` synchronously as often as you like.
 */
import type { ProductSpec, ReceiptRecord } from '../types'
import { BRAND, euro } from '../data/catalog'

export interface PosterInput {
  spec: ProductSpec
  record: ReceiptRecord
  /** Hero render supplied by the app: an already-painted canvas. */
  image: HTMLCanvasElement
}

export const POSTER_FONT_DISPLAY =
  '"Archivo Variable", Archivo, "Helvetica Neue", Helvetica, Arial, sans-serif'
export const POSTER_FONT_MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace'

/** Design space. Every literal below is authored against these units. */
const DW = 1600
const DH = 2000
const M = 104

/* ───────────────────────── fonts ───────────────────────── */

export const ensurePrintFonts = async (): Promise<void> => {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts
  if (!fonts) return
  try {
    await Promise.all([
      fonts.load('700 100px "Archivo Variable"'),
      fonts.load('400 100px "Archivo Variable"'),
      fonts.load('400 20px "JetBrains Mono"'),
    ])
  } catch {
    /* A missing face only degrades the fallback chain; never throw on export. */
  }
}

/* ───────────────────── tracking-aware type ───────────────────── */

interface TypeOpts {
  size: number
  weight: number
  mono?: boolean
  /** em */
  tracking?: number
  align?: 'left' | 'right' | 'center'
}

const fontOf = (o: TypeOpts): string =>
  `${o.weight} ${o.size}px ${o.mono ? POSTER_FONT_MONO : POSTER_FONT_DISPLAY}`

const measureTracked = (ctx: CanvasRenderingContext2D, text: string, o: TypeOpts): number => {
  ctx.font = fontOf(o)
  const track = (o.tracking ?? 0) * o.size
  let total = 0
  for (const ch of text) total += ctx.measureText(ch).width + track
  return total - (text.length ? track : 0)
}

const drawTracked = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  o: TypeOpts,
): number => {
  ctx.font = fontOf(o)
  const track = (o.tracking ?? 0) * o.size
  const width = measureTracked(ctx, text, o)
  let cursor = x
  if (o.align === 'right') cursor = x - width
  else if (o.align === 'center') cursor = x - width / 2
  for (const ch of text) {
    ctx.fillText(ch, cursor, y)
    cursor += ctx.measureText(ch).width + track
  }
  return width
}

const fitSize = (
  ctx: CanvasRenderingContext2D,
  text: string,
  o: Omit<TypeOpts, 'size'>,
  maxWidth: number,
  start: number,
  min: number,
): number => {
  let size = start
  while (size > min && measureTracked(ctx, text, { ...o, size }) > maxWidth) size -= 4
  return size
}

const wrapTracked = (
  ctx: CanvasRenderingContext2D,
  text: string,
  o: TypeOpts,
  maxWidth: number,
): string[] => {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && measureTracked(ctx, next, o) > maxWidth) {
      out.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) out.push(line)
  return out
}

/* ───────────────────────── barcode ───────────────────────── */

const hash32 = (s: string): number => {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/** UPC-A left-hand 7-module codes; the right half is the bitwise complement. */
const L_CODE = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
]

/**
 * 12 decimal digits derived from the transaction — deterministic per record,
 * with a real UPC-A mod-10 check digit.
 */
export const barcodeDigits = (record: ReceiptRecord): string => {
  let h = hash32(`${record.txn}|${record.productId}|${record.serial}|${record.price}`)
  let body = ''
  for (let i = 0; i < 11; i++) {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
    body += String(h % 10)
  }
  let odd = 0
  let even = 0
  for (let i = 0; i < 11; i++) {
    if (i % 2 === 0) odd += Number(body[i])
    else even += Number(body[i])
  }
  const check = (10 - ((3 * odd + even) % 10)) % 10
  return body + String(check)
}

/** 95 modules, '1' = ink bar, '0' = quiet. Real UPC-A framing. */
export const barcodeModules = (digits: string): string => {
  let out = '101'
  for (let i = 0; i < 6; i++) out += L_CODE[Number(digits[i])]
  out += '01010'
  for (let i = 6; i < 12; i++) {
    out += L_CODE[Number(digits[i])]
      .split('')
      .map((b) => (b === '1' ? '0' : '1'))
      .join('')
  }
  return `${out}101`
}

export interface BarcodeOpts {
  ink: string
  /** Print the human-readable digits under the bars. */
  label?: boolean
  labelSize?: number
  labelTracking?: number
  /** Modules of quiet zone on each side. */
  quiet?: number
}

/**
 * Draws a UPC-A barcode into the box (x, y, w, h), bars only, plus the
 * human-readable code when `label` is set. Shared with the receipt.
 */
export const drawBarcode = (
  ctx: CanvasRenderingContext2D,
  record: ReceiptRecord,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: BarcodeOpts,
): string => {
  const digits = barcodeDigits(record)
  const modules = barcodeModules(digits)
  const quiet = opts.quiet ?? 9
  const unit = w / (modules.length + quiet * 2)
  const barH = opts.label === false ? h : h * 0.74
  ctx.fillStyle = opts.ink
  let i = 0
  while (i < modules.length) {
    if (modules[i] === '1') {
      let run = 1
      while (i + run < modules.length && modules[i + run] === '1') run++
      ctx.fillRect(x + (quiet + i) * unit, y, Math.max(1, run * unit), barH)
      i += run
    } else {
      i++
    }
  }
  if (opts.label !== false) {
    const size = opts.labelSize ?? 26
    const tracking = opts.labelTracking ?? 0.3
    const baseline = y + h
    const half = digits.length / 2
    drawTracked(ctx, digits.slice(0, half), x + w * 0.07, baseline, {
      size,
      weight: 400,
      mono: true,
      tracking,
    })
    drawTracked(ctx, digits.slice(half), x + w * 0.93, baseline, {
      size,
      weight: 400,
      mono: true,
      tracking,
      align: 'right',
    })
  }
  return digits
}

/* ───────────────────────── poster ───────────────────────── */

export const renderPoster = (input: PosterInput, w = 1600, h = 2000): HTMLCanvasElement => {
  const { spec, record, image } = input
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  const ink = spec.campaign.ink
  const accent = spec.campaign.accent

  /* Paper, in device pixels, so no rounding gap can ever show at the edge. */
  ctx.fillStyle = spec.campaign.bg
  ctx.fillRect(0, 0, w, h)

  /* Uniform scale from the design space; never stretch. */
  const s = w / DW
  ctx.setTransform(s, 0, 0, s, 0, (h - DH * s) / 2)

  const hair = (y: number, alpha: number, x0 = M, x1 = DW - M): void => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = ink
    ctx.fillRect(x0, y, x1 - x0, 1)
    ctx.globalAlpha = 1
  }

  /* ── registration / crop marks ─────────────────────────── */
  const reg = 44
  const tick = 28
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.globalAlpha = 0.22
  ctx.lineWidth = 1
  const corners: Array<[number, number, number, number]> = [
    [reg, reg, 1, 1],
    [DW - reg, reg, -1, 1],
    [reg, DH - reg, 1, -1],
    [DW - reg, DH - reg, -1, -1],
  ]
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath()
    ctx.moveTo(cx + sx * tick, cy)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx, cy + sy * tick)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  /* ── header ────────────────────────────────────────────── */
  ctx.fillStyle = ink
  drawTracked(ctx, BRAND.name, M, 122, { size: 21, weight: 400, mono: true, tracking: 0.22 })
  drawTracked(ctx, `${BRAND.collection} / ${BRAND.year}`, DW - M, 122, {
    size: 21,
    weight: 400,
    mono: true,
    tracking: 0.22,
    align: 'right',
  })
  hair(146, 0.55)

  /* ── hero: large, offset right of centre, aspect preserved ─ */
  const box = { x: 700, y: 196, w: 800, h: 924 }
  const iw = image.width || 1
  const ih = image.height || 1
  const k = Math.min(box.w / iw, box.h / ih)
  ctx.drawImage(
    image,
    box.x + (box.w - iw * k) / 2,
    box.y + (box.h - ih * k) / 2,
    iw * k,
    ih * k,
  )

  /* ── the enormous figure ───────────────────────────────── */
  const numSize = fitSize(ctx, spec.id, { weight: 700, tracking: -0.06 }, 580, 360, 120)
  const numY = 604
  ctx.fillStyle = ink
  drawTracked(ctx, spec.id, M, numY, { size: numSize, weight: 700, tracking: -0.06 })

  /* ── left column: technical caption + editorial paragraph ─ */
  ctx.fillStyle = ink
  ctx.globalAlpha = 0.66
  const matOpts: TypeOpts = { size: 19, weight: 400, mono: true, tracking: 0.26 }
  wrapTracked(ctx, spec.material, matOpts, 512).forEach((line, i) => {
    drawTracked(ctx, line, M, numY + 68 + i * 28, matOpts)
  })
  ctx.globalAlpha = 0.54
  const descOpts: TypeOpts = { size: 23, weight: 400, tracking: -0.01 }
  wrapTracked(ctx, spec.description[0] ?? '', descOpts, 500).forEach((line, i) => {
    drawTracked(ctx, line, M, numY + 186 + i * 34, descOpts)
  })
  ctx.globalAlpha = 1

  /* ── the name, auto-fitted to the measure ──────────────── */
  const nameSize = fitSize(ctx, spec.name, { weight: 700, tracking: -0.045 }, DW - M * 2, 286, 76)
  const nameY = 1302
  ctx.fillStyle = ink
  drawTracked(ctx, spec.name, M, nameY, { size: nameSize, weight: 700, tracking: -0.045 })

  hair(nameY + 48, 0.42)
  drawTracked(ctx, spec.tagline, M, nameY + 98, {
    size: 24,
    weight: 400,
    mono: true,
    tracking: 0.3,
  })

  /* ── technical specification: two columns of hairlines ─── */
  const specTitleY = nameY + 200
  ctx.globalAlpha = 0.6
  drawTracked(ctx, 'TECHNICAL SPECIFICATION', M, specTitleY, {
    size: 18,
    weight: 400,
    mono: true,
    tracking: 0.22,
  })
  ctx.globalAlpha = 1

  const rows: Array<[string, string]> = [
    ['CAPACITY', spec.spec.capacity],
    ['BATCH', spec.spec.batch],
    ['ORIGIN', spec.spec.origin],
    ['WEIGHT', spec.spec.weight],
    ['WARNING', spec.spec.warning],
  ]
  const tableTop = specTitleY + 24
  const rowH = 38
  const tableRight = M + 700
  hair(tableTop, 0.4, M, tableRight)
  rows.forEach(([key, value], i) => {
    const y = tableTop + i * rowH + 26
    ctx.globalAlpha = 0.5
    drawTracked(ctx, key, M, y, { size: 17, weight: 400, mono: true, tracking: 0.18 })
    ctx.globalAlpha = 1
    drawTracked(ctx, value, M + 172, y, { size: 17, weight: 400, mono: true, tracking: 0.1 })
    hair(tableTop + (i + 1) * rowH, 0.16, M, tableRight)
  })

  /* ── price + barcode, right column ─────────────────────── */
  const rightX = DW - M
  ctx.fillStyle = accent
  ctx.fillRect(rightX - 240, specTitleY - 94, 240, 7)
  ctx.fillStyle = ink
  ctx.globalAlpha = 0.5
  drawTracked(ctx, 'VIRTUAL PRICE / NO FUNDS TRANSFERRED', rightX, specTitleY - 48, {
    size: 15,
    weight: 400,
    mono: true,
    tracking: 0.16,
    align: 'right',
  })
  ctx.globalAlpha = 1
  drawTracked(ctx, euro(spec.price), rightX, specTitleY + 86, {
    size: 92,
    weight: 600,
    tracking: -0.04,
    align: 'right',
  })

  drawBarcode(ctx, record, DW - M - 384, specTitleY + 118, 384, 76, {
    ink,
    label: true,
    labelSize: 22,
    labelTracking: 0.28,
  })

  /* ── footer micro copy ─────────────────────────────────── */
  hair(1790, 0.4)
  const footerY = 1830
  spec.posterLines.forEach((line, i) => {
    ctx.globalAlpha = i === 0 ? 1 : 0.6
    drawTracked(ctx, line, M, footerY + i * 30, {
      size: 17,
      weight: 400,
      mono: true,
      tracking: 0.2,
    })
  })
  ctx.globalAlpha = 0.55
  const colophonY = footerY + 3 * 30 + 18
  drawTracked(ctx, `${BRAND.vat} / ${BRAND.address}`, M, colophonY, {
    size: 15,
    weight: 400,
    mono: true,
    tracking: 0.18,
  })
  drawTracked(
    ctx,
    `${record.txn} / S/N ${String(record.serial).padStart(4, '0')}`,
    DW - M,
    colophonY,
    { size: 15, weight: 400, mono: true, tracking: 0.18, align: 'right' },
  )
  ctx.globalAlpha = 1

  return canvas
}

/** Await the print faces, then compose. Prefer this for export paths. */
export const renderPosterAsync = async (
  input: PosterInput,
  w = 1600,
  h = 2000,
): Promise<HTMLCanvasElement> => {
  await ensurePrintFonts()
  return renderPoster(input, w, h)
}
