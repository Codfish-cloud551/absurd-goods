/**
 * ABSURD GOODS® — products/packaging
 *
 * Nine independent packaging systems, painted on Canvas2D at build time.
 * Each one is laid out by a different art director: a condensed beverage wrap,
 * a perfumery label plate, an etched industrial sleeve, a misregistered carton
 * print, a pharma capsule imprint, a blister clinical table, a silent rigid box,
 * a laser-etched glass panel and a laboratory grid label.
 *
 * Canvas dimensions are derived from the *physical* size of the surface being
 * covered (mm × px/mm), so no type is ever stretched by a UV aspect.
 */
import type * as THREE from 'three'
import type { ProductSpec } from '../types'
import { BRAND, euro } from '../data/catalog'
import { barcode, canvas2, hairline, Kit, type, para, toTexture, vhairline, type Painter } from './core'

/* ───────────────────────── shared copy ────────────────────────────── */

const STORAGE: Record<string, string> = {
  '001': 'STORE CHILLED · UPRIGHT · UNOPENED',
  '002': 'STORE AWAY FROM DECISIONS',
  '003': 'STORE AT NOMINAL PRESSURE',
  '004': 'STORE FLAT · DARK · UNDISTURBED',
  '005': 'STORE AWAY FROM MORNING',
  '006': 'STORE BELOW 25 °C · ABOVE DOUBT',
  '007': 'STORE IN AN EMPTY ROOM',
  '008': 'STORE IN COMPLETE DARKNESS',
  '009': 'STORE SEALED · AWAY FROM PHOTOGRAPHS',
}

const skuOf = (s: ProductSpec): string => `AG${s.id}${s.price}${s.spec.batch.replace(/\s/g, '')}`

/** The smallest legal voice: maker, address, VAT, storage, disclaimer. */
const legalBlock = (s: ProductSpec): string =>
  `${BRAND.maker} · ${BRAND.address} · VAT ${BRAND.vat} · ${STORAGE[s.id]} · ${BRAND.disclaimer}`

/** canvas sized from real surface millimetres — never from a guessed aspect */
const frame = (w: number, h: number, density: number): Painter =>
  canvas2(
    Math.min(2048, Math.max(64, Math.round(w * density))),
    Math.min(2048, Math.max(64, Math.round(h * density))),
  )

/** Condensed-word wrap used by the decks whose hero line must break by hand. */
const parawrap = (ctx: CanvasRenderingContext2D, s: string, maxW: number, size: number): string[] => {
  const words = s.split(' ')
  const lines: string[] = []
  let line = ''
  ctx.save()
  ctx.font = `700 ${size}px 'Archivo Variable', Arial, sans-serif`
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width * 0.86 > maxW && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  ctx.restore()
  return lines
}

/* ══════════════════════ 001 · CAN WRAP ══════════════════════════════
   Art direction: sports-drink energy grid, condensed grotesque, everything
   keyed to a hard baseline grid and printed on a royal blue anodised body.  */

export const packCan = (kit: Kit, s: ProductSpec, circumference: number, height: number): THREE.CanvasTexture => {
  const p = frame(circumference, height, 5200)
  const { ctx, w, h } = p
  const ink = '#f2f0ea'
  const blue = '#2345f5'
  /* canvas y 0 = can top. The body (label zone) is 4 %…76 % of the height. */
  const top = h * 0.245
  const bottom = h * 0.952
  const cx = w * 0.5

  ctx.fillStyle = '#16227a'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = blue
  ctx.fillRect(0, 0, w, h)

  /* shoulder/neck and base stay plain anodised — they are curved metal */
  ctx.fillStyle = '#1b2fa8'
  ctx.fillRect(0, 0, w, top - 6)
  ctx.fillRect(0, bottom + 6, w, h - bottom)

  /* vertical registration marks every 1/12 of the wrap: a print-layout tell */
  ctx.globalAlpha = 0.16
  for (let i = 1; i < 12; i++) vhairline(ctx, (w / 12) * i, top, bottom - top, ink, 1.2)
  ctx.globalAlpha = 1

  /* micro masthead riding the shoulder */
  type(ctx, `${BRAND.name}  —  ${BRAND.collection}`, w * 0.5, top + h * 0.019, {
    size: h * 0.0225,
    family: 'mono',
    tracking: 0.22,
    align: 'center',
    color: ink,
  })

  /* the number, set enormous and rotated, bleeding off the left edge */
  ctx.save()
  ctx.translate(w * 0.085, top + h * 0.1)
  ctx.rotate(-Math.PI / 2)
  type(ctx, s.id, 0, 0, { size: h * 0.15, weight: 800, tracking: -0.03, condense: 0.72, color: ink })
  ctx.restore()

  /* the name, then the tagline as three tight decks: a can label only ever
     shows ~120° of itself, so the hero block is built to that arc */
  const nameY = top + h * 0.105
  hairline(ctx, cx - w * 0.11, nameY - h * 0.05, w * 0.22, ink, Math.max(1, h * 0.0035))
  type(ctx, s.name, cx, nameY, {
    size: h * 0.075,
    weight: 800,
    tracking: 0.02,
    condense: 0.78,
    align: 'center',
    color: ink,
  })
  const heroSize = h * 0.058
  const decks = s.tagline.split(' ')
  const stacked: string[] = []
  for (let i = 0; i < decks.length; i += 2) stacked.push(decks.slice(i, i + 2).join(' '))
  stacked.forEach((deck, i) => {
    type(ctx, deck, cx, nameY + h * 0.058 + i * heroSize * 1.04, {
      size: heroSize,
      weight: 800,
      tracking: -0.03,
      condense: 0.72,
      align: 'center',
      color: ink,
    })
  })

  const flashW = w * 0.155
  const flashH = h * 0.082
  const flashX = cx - flashW / 2
  const flashY = nameY + h * 0.285
  ctx.fillStyle = ink
  ctx.fillRect(flashX, flashY, flashW, flashH)
  type(ctx, euro(s.price), cx, flashY + flashH * 0.74, {
    size: flashH * 0.78,
    weight: 800,
    tracking: -0.03,
    condense: 0.86,
    align: 'center',
    color: blue,
  })

  /* spec column, right of the price, set as a stacked table */
  const colX = cx + w * 0.175
  const rowY = flashY - h * 0.006
  const rows: Array<[string, string]> = [
    ['CAPACITY', s.spec.capacity],
    ['BATCH', s.spec.batch],
    ['ORIGIN', s.spec.origin],
  ]
  rows.forEach(([k, v], i) => {
    const y = rowY + i * h * 0.042
    type(ctx, k, colX, y, { size: h * 0.0165, family: 'mono', tracking: 0.16, color: ink, alpha: 0.72 })
    type(ctx, v, colX, y + h * 0.019, { size: h * 0.0185, weight: 600, tracking: 0.02, condense: 0.86, color: ink })
  })

  /* warning band across the base of the label zone */
  const warnY = bottom - h * 0.062
  ctx.fillStyle = ink
  ctx.fillRect(w * 0.16, warnY, w * 0.5, h * 0.03)
  type(ctx, s.spec.warning, w * 0.17, warnY + h * 0.0225, {
    size: h * 0.0185,
    weight: 700,
    tracking: 0.12,
    condense: 0.82,
    color: blue,
  })

  /* barcode, upside of the wrap so a shelf reader can find it */
  barcode(ctx, skuOf(s), w * 0.7, warnY - h * 0.005, w * 0.16, h * 0.05, {
    ink,
    bars: 43,
    label: `${s.spec.batch}`,
    labelSize: h * 0.0165,
  })

  /* micro legal, set along the back of the wrap */
  ctx.save()
  ctx.translate(w * 0.028, bottom - h * 0.055)
  ctx.rotate(-Math.PI / 2)
  type(ctx, legalBlock(s), 0, 0, { size: h * 0.0142, family: 'mono', tracking: 0.06, color: ink, alpha: 0.78 })
  ctx.restore()

  /* ingredient deck, legal column left of the price flash */
  para(ctx, `${s.spec.capacity} · ${s.spec.weight} · CONTAINS NO SCHEDULED CONTENT`, w * 0.2, bottom - h * 0.155, w * 0.2, {
    size: h * 0.0155,
    family: 'mono',
    tracking: 0.04,
    leading: 1.5,
    color: ink,
    alpha: 0.82,
  })

  return kit.tex(toTexture(p, { srgb: true }))
}

/* ══════════════════════ 002 · FLACON LABELS ═════════════════════════
   Art direction: private, small-batch perfumery. Cream stock, wide tracking,
   one acid rule. Front holds the hero line, back holds the contraband list. */

export const packFlacon = (
  kit: Kit,
  s: ProductSpec,
  frontW: number,
  frontH: number,
  backW: number,
  backH: number,
): { front: THREE.CanvasTexture; back: THREE.CanvasTexture } => {
  const ink = '#12160a'
  const green = '#7f9c00'
  const paper = '#efece2'

  const f = frame(frontW, frontH, 13000)
  {
    const { ctx, w, h } = f
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)
    const m = w * 0.085
    ctx.strokeStyle = ink
    ctx.lineWidth = Math.max(1, w * 0.006)
    ctx.strokeRect(m, m, w - m * 2, h - m * 2)

    type(ctx, `${BRAND.name}`, w / 2, m + h * 0.075, {
      size: h * 0.026,
      family: 'mono',
      tracking: 0.3,
      align: 'center',
      color: ink,
    })
    type(ctx, s.id, w / 2, m + h * 0.135, {
      size: h * 0.05,
      weight: 300,
      tracking: 0.36,
      align: 'center',
      color: ink,
    })

    /* hero line: three decks of a tight grotesque, optically centred */
    const words = s.tagline.replace('.', '').split(' ')
    const heroSize = h * 0.085
    words.forEach((word, i) => {
      type(ctx, word, w / 2, h * 0.4 + i * heroSize * 1.02, {
        size: heroSize,
        weight: 700,
        tracking: -0.02,
        condense: 0.9,
        align: 'center',
        color: ink,
      })
    })
    type(ctx, '.', w / 2, h * 0.4 + words.length * heroSize * 1.02 - heroSize * 0.1, {
      size: heroSize,
      weight: 700,
      align: 'center',
      color: green,
    })

    hairline(ctx, m, h * 0.62, w - m * 2, green, Math.max(2, h * 0.005))
    type(ctx, s.name, w / 2, h * 0.685, {
      size: h * 0.05,
      weight: 500,
      tracking: 0.2,
      condense: 0.92,
      align: 'center',
      color: ink,
    })
    type(ctx, s.material.split(' ').slice(0, 3).join(' '), w / 2, h * 0.725, {
      size: h * 0.022,
      family: 'mono',
      tracking: 0.2,
      align: 'center',
      color: ink,
      alpha: 0.62,
    })

    type(ctx, euro(s.price), w / 2, h * 0.815, {
      size: h * 0.062,
      weight: 600,
      tracking: -0.01,
      align: 'center',
      color: ink,
    })
    type(ctx, 'THEORETICAL ONLY · NO REFUNDS ON FATE', w / 2, h * 0.85, {
      size: h * 0.0175,
      family: 'mono',
      tracking: 0.18,
      align: 'center',
      color: ink,
      alpha: 0.7,
    })

    barcode(ctx, skuOf(s), w * 0.24, h * 0.876, w * 0.52, h * 0.052, { ink, bars: 33 })
    type(ctx, `${s.spec.batch} · ${s.spec.capacity}`, w / 2, h * 0.955, {
      size: h * 0.017,
      family: 'mono',
      tracking: 0.14,
      align: 'center',
      color: ink,
      alpha: 0.66,
    })
  }

  const b = frame(backW, backH, 16000)
  {
    const { ctx, w, h } = b
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)
    const m = w * 0.09
    type(ctx, 'DIRECTIONS', m, h * 0.13, { size: h * 0.032, weight: 700, tracking: 0.16, color: '#12160a' })
    hairline(ctx, m, h * 0.15, w - m * 2, '#12160a', Math.max(1, w * 0.006))
    para(ctx, 'Apply to pulse points before any decision you cannot defend. Shake before believing. External use only.', m, h * 0.225, w - m * 2, {
      size: h * 0.036,
      weight: 400,
      leading: 1.45,
      color: '#12160a',
    })
    const rows: Array<[string, string]> = [
      ['ORIGIN', s.spec.origin],
      ['WEIGHT', s.spec.weight],
      ['CAPACITY', s.spec.capacity],
      ['BATCH', s.spec.batch],
    ]
    rows.forEach(([k, v], i) => {
      const y = h * 0.5 + i * h * 0.055
      type(ctx, k, m, y, { size: h * 0.022, family: 'mono', tracking: 0.16, color: '#12160a', alpha: 0.55 })
      type(ctx, v, w - m, y, {
        size: h * 0.023,
        weight: 600,
        tracking: 0.02,
        align: 'right',
        color: '#12160a',
      })
    })
    hairline(ctx, m, h * 0.735, w - m * 2, '#12160a', Math.max(1, w * 0.006))
    type(ctx, 'WARNING', m, h * 0.785, { size: h * 0.022, family: 'mono', tracking: 0.2, color: '#7f9c00' })
    para(ctx, s.spec.warning, m, h * 0.82, w - m * 2, { size: h * 0.026, weight: 600, leading: 1.35, color: '#12160a' })
    para(ctx, legalBlock(s), m, h * 0.9, w - m * 2, {
      size: h * 0.0175,
      family: 'mono',
      tracking: 0.02,
      leading: 1.4,
      color: '#12160a',
      alpha: 0.8,
    })
  }

  return { front: kit.tex(toTexture(f)), back: kit.tex(toTexture(b)) }
}

/* ══════════════ 003 · CYLINDER SILKSCREEN SLEEVE ════════════════════
   Art direction: industrial gas-cylinder marking. Outline numerals, hairlines,
   a stamped rating table, a warning strip. All white on graphite.          */

export const packCylinder = (kit: Kit, s: ProductSpec, circumference: number, height: number): THREE.CanvasTexture => {
  const p = frame(circumference, height, 6500)
  const { ctx, w, h } = p
  const ink = '#e9e7e0'
  const mute = 'rgba(233,231,224,0.62)'
  /* the sleeve's front is the canvas centre: the wrap is laid out as a poster */

  ctx.fillStyle = '#141414'
  ctx.fillRect(0, 0, w, h)

  /* full-wrap register rules */
  hairline(ctx, 0, h * 0.075, w, ink, Math.max(1, h * 0.012))
  hairline(ctx, 0, h * 0.93, w, ink, Math.max(1, h * 0.012))
  type(ctx, `${BRAND.name}  /  ${BRAND.series}  /  ${BRAND.year}`, w * 0.5, h * 0.055, {
    size: h * 0.06,
    family: 'mono',
    tracking: 0.28,
    align: 'center',
    color: ink,
    alpha: 0.82,
  })

  /* front: outlined numeral, name, hero line */
  type(ctx, s.id, w * 0.5, h * 0.5, {
    size: h * 0.46,
    weight: 800,
    tracking: -0.04,
    condense: 0.8,
    align: 'center',
    color: ink,
    strokeWidth: Math.max(1.4, h * 0.013),
  })
  type(ctx, s.name, w * 0.5, h * 0.2, {
    size: h * 0.1,
    weight: 500,
    tracking: 0.3,
    condense: 0.92,
    align: 'center',
    color: ink,
  })
  type(ctx, s.tagline, w * 0.5, h * 0.325, {
    size: h * 0.115,
    weight: 800,
    tracking: -0.015,
    condense: 0.78,
    align: 'center',
    color: ink,
  })
  type(ctx, `${euro(s.price)} · ${s.spec.capacity}`, w * 0.5, h * 0.79, {
    size: h * 0.055,
    family: 'mono',
    tracking: 0.18,
    align: 'center',
    color: ink,
  })

  /* right third: rating table + warning block + gauge */
  const tx = w * 0.6
  const tw = w * 0.16
  const rows: Array<[string, string]> = [
    ['CAPACITY', s.spec.capacity],
    ['BATCH', s.spec.batch],
    ['WEIGHT', s.spec.weight],
    ['ORIGIN', s.spec.origin],
  ]
  rows.forEach(([k, v], i) => {
    const y = h * 0.24 + i * h * 0.135
    hairline(ctx, tx, y - h * 0.055, tw, ink, 1)
    type(ctx, k, tx, y, { size: h * 0.05, family: 'mono', tracking: 0.18, color: mute })
    type(ctx, v, tx, y + h * 0.068, { size: h * 0.055, weight: 600, tracking: 0.01, condense: 0.9, color: ink })
  })
  hairline(ctx, tx, h * 0.24 + 4 * h * 0.135 - h * 0.055, tw, ink, 1)

  ctx.fillStyle = ink
  ctx.fillRect(w * 0.79, h * 0.19, w * 0.19, h * 0.24)
  type(ctx, 'WARNING', w * 0.8, h * 0.245, { size: h * 0.05, family: 'mono', tracking: 0.24, color: '#141414' })
  para(ctx, s.spec.warning, w * 0.8, h * 0.3, w * 0.17, {
    size: h * 0.055,
    weight: 700,
    tracking: 0.01,
    leading: 1.3,
    color: '#141414',
  })

  /* calibration ticks — the one flourish, and it is a measurement */
  for (let i = 0; i <= 24; i++) {
    const x = w * 0.02 + (w * 0.16 * i) / 24
    const big = i % 6 === 0
    vhairline(ctx, x, h * 0.22, big ? h * 0.1 : h * 0.05, ink, big ? 2 : 1)
  }
  type(ctx, 'PRESS · NOSTALGIC', w * 0.02, h * 0.4, {
    size: h * 0.05,
    family: 'mono',
    tracking: 0.16,
    color: mute,
  })

  /* left third: barcode, legal, batch stamp */
  barcode(ctx, skuOf(s), w * 0.055, h * 0.46, w * 0.15, h * 0.14, {
    ink,
    bars: 37,
    label: s.spec.batch,
    labelSize: h * 0.045,
  })
  para(ctx, legalBlock(s), w * 0.055, h * 0.72, w * 0.17, {
    size: h * 0.042,
    family: 'mono',
    tracking: 0.03,
    leading: 1.45,
    color: mute,
  })
  type(ctx, `SERIES ${s.id}`, w * 0.22, h * 0.885, {
    size: h * 0.05,
    family: 'mono',
    tracking: 0.2,
    color: ink,
    alpha: 0.7,
  })

  return kit.tex(toTexture(p))
}

/* ══════════════════════ 004 · CARTON PRINT ══════════════════════════
   Art direction: misregistered two-colour job printed on a jobbing press.
   Black plate and blue plate pulled a few millimetres apart; a whole panel of
   text is clipped by the plate edge; one corner is torn off.                */

export const packCarton = (
  kit: Kit,
  s: ProductSpec,
  w0: number,
  h0: number,
  stripW: number,
  stripH: number,
): { print: THREE.CanvasTexture; strip: THREE.CanvasTexture } => {
  const ink = '#141414'
  const blue = '#2345f5'
  const board = '#d9d6cc'

  const p = frame(w0, h0, 6500)
  {
    const { ctx, w, h } = p
    ctx.fillStyle = board
    ctx.fillRect(0, 0, w, h)

    const plate = (dx: number, dy: number, colour: string, draw: () => void): void => {
      ctx.save()
      ctx.translate(dx, dy)
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = colour
      ctx.strokeStyle = colour
      draw()
      ctx.restore()
    }

    const body = (colour: string): void => {
      ctx.fillStyle = colour
      /* masthead rule, broken in the middle where the plate ran dry */
      ctx.fillRect(w * 0.06, h * 0.055, w * 0.34, h * 0.008)
      ctx.fillRect(w * 0.46, h * 0.055, w * 0.48, h * 0.008)
      type(ctx, `${BRAND.name} · ${BRAND.collection}`, w * 0.06, h * 0.032, {
        size: h * 0.026,
        family: 'mono',
        tracking: 0.2,
        color: colour,
      })
      type(ctx, 'CLEARANCE / FINAL / NO RETURNS', w * 0.94, h * 0.032, {
        size: h * 0.026,
        family: 'mono',
        tracking: 0.14,
        align: 'right',
        color: colour,
      })

      /* hero line, split so the second deck can be clipped by the sheet edge */
      type(ctx, 'BEST BEFORE', w * 0.06, h * 0.19, {
        size: h * 0.115,
        weight: 800,
        tracking: -0.04,
        condense: 0.82,
        color: colour,
      })
      type(ctx, 'YESTERDAY.', w * 0.06, h * 0.29, {
        size: h * 0.115,
        weight: 800,
        tracking: -0.04,
        condense: 0.82,
        color: colour,
      })
      type(ctx, s.name, w * 0.06, h * 0.36, {
        size: h * 0.062,
        weight: 500,
        tracking: 0.24,
        condense: 0.92,
        color: colour,
      })

      /* the number, rotated and cropped by the plate boundary */
      ctx.save()
      ctx.translate(w * 0.9, h * 0.19)
      ctx.rotate(Math.PI / 2)
      type(ctx, s.id, 0, 0, { size: h * 0.2, weight: 800, tracking: -0.03, condense: 0.8, color: colour })
      ctx.restore()

      /* specification set as a job ticket */
      const rows = [['CAPACITY', s.spec.capacity], ['BATCH', s.spec.batch], ['ORIGIN', s.spec.origin]]
      rows.forEach(([k, v], i) => {
        const y = h * 0.45 + i * h * 0.05
        type(ctx, k, w * 0.06, y, { size: h * 0.024, family: 'mono', tracking: 0.18, color: colour })
        type(ctx, v, w * 0.4, y, { size: h * 0.026, weight: 600, tracking: 0.01, color: colour })
        ctx.fillStyle = colour
        ctx.fillRect(w * 0.06, y + h * 0.012, w * 0.88, 1)
      })

      type(ctx, euro(s.price), w * 0.06, h * 0.75, {
        size: h * 0.13,
        weight: 800,
        tracking: -0.03,
        color: colour,
      })
      type(ctx, 'SINGLE UNIT / PRE-OWNED', w * 0.06, h * 0.78, {
        size: h * 0.026,
        family: 'mono',
        tracking: 0.16,
        color: colour,
      })
    }

    /* blue plate first (offset 6 mm right, 4 mm down), black plate over it */
    plate(w * 0.022, h * 0.013, blue, () => body(blue))
    ctx.globalCompositeOperation = 'source-over'
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w, h * 0.62)
    ctx.clip()
    body(ink)
    ctx.restore()

    /* the rest of the black plate, pulled low and short */
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, h * 0.62, w, h * 0.38)
    ctx.clip()
    ctx.translate(-w * 0.03, h * 0.012)
    body(ink)
    ctx.restore()

    /* barcode, stamped, with the batch as human-readable text */
    barcode(ctx, skuOf(s), w * 0.62, h * 0.76, w * 0.3, h * 0.09, { ink, bars: 35 })
    type(ctx, s.spec.warning, w * 0.06, h * 0.9, {
      size: h * 0.028,
      weight: 700,
      tracking: 0.1,
      condense: 0.86,
      color: ink,
    })
    para(ctx, legalBlock(s), w * 0.06, h * 0.94, w * 0.88, {
      size: h * 0.0185,
      family: 'mono',
      tracking: 0.02,
      leading: 1.4,
      color: ink,
      alpha: 0.82,
    })

    /* torn corner: the sheet is missing, so the board shows through */
    ctx.fillStyle = board
    ctx.beginPath()
    ctx.moveTo(w, 0)
    ctx.lineTo(w * 0.83, 0)
    ctx.lineTo(w * 0.86, h * 0.05)
    ctx.lineTo(w * 0.93, h * 0.035)
    ctx.lineTo(w * 0.91, h * 0.09)
    ctx.lineTo(w, h * 0.075)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = ink
    ctx.lineWidth = 1.5
    ctx.globalAlpha = 0.35
    ctx.stroke()
    ctx.globalAlpha = 1

    /* VOID stamp, rotated, knocked back */
    ctx.save()
    ctx.translate(w * 0.62, h * 0.39)
    ctx.rotate(-0.24)
    ctx.strokeStyle = ink
    ctx.lineWidth = Math.max(2, h * 0.006)
    ctx.strokeRect(-w * 0.17, -h * 0.045, w * 0.34, h * 0.09)
    type(ctx, 'VOID', 0, h * 0.025, {
      size: h * 0.07,
      weight: 800,
      tracking: 0.3,
      align: 'center',
      color: ink,
      alpha: 0.5,
    })
    ctx.restore()
  }

  const st = frame(stripW, stripH, 9000)
  {
    const { ctx, w, h } = st
    ctx.fillStyle = '#e4e1d8'
    ctx.fillRect(0, 0, w, h)
    type(ctx, 'SECOND LAYER / OVERPRINT', w * 0.03, h * 0.3, {
      size: h * 0.19,
      family: 'mono',
      tracking: 0.24,
      color: '#141414',
    })
    type(ctx, s.posterLines[0], w * 0.03, h * 0.62, {
      size: h * 0.3,
      weight: 800,
      tracking: -0.02,
      condense: 0.8,
      color: '#2345f5',
    })
    type(ctx, s.posterLines[1], w * 0.03, h * 0.88, {
      size: h * 0.16,
      family: 'mono',
      tracking: 0.12,
      color: '#141414',
      alpha: 0.8,
    })
    barcode(ctx, skuOf(s) + 'X', w * 0.82, h * 0.14, w * 0.15, h * 0.7, { ink: '#141414', bars: 19 })
    hairline(ctx, w * 0.03, h * 0.94, w * 0.75, '#2345f5', 2)
  }

  return { print: toTexture(p), strip: toTexture(st) }
}

/* ══════════════════ 005 · CAPSULE IMPRINT BAND ══════════════════════
   Art direction: clinical capsule imprint. Four columns, dot leaders, one
   boxed hero line, hairline column rules — the language of a dosage form.  */

export const packCapsule = (kit: Kit, s: ProductSpec, circumference: number, height: number): THREE.CanvasTexture => {
  const p = frame(circumference, height, 8000)
  const { ctx, w, h } = p
  const ink = '#2b2b2b'
  const faint = 'rgba(43,43,43,0.55)'

  ctx.fillStyle = '#f4f2ec'
  ctx.fillRect(0, 0, w, h)
  const cols = 4
  const cw = w / cols
  for (let i = 1; i < cols; i++) vhairline(ctx, cw * i, h * 0.1, h * 0.8, ink, 1)
  hairline(ctx, 0, h * 0.1, w, ink, 1)
  hairline(ctx, 0, h * 0.9, w, ink, 1)

  /* column 1 — dosage block */
  type(ctx, '005', cw * 0.5, h * 0.42, {
    size: h * 0.36,
    weight: 800,
    tracking: -0.02,
    align: 'center',
    color: ink,
  })
  type(ctx, 'SINGLE DOSE', cw * 0.5, h * 0.55, {
    size: h * 0.09,
    family: 'mono',
    tracking: 0.2,
    align: 'center',
    color: faint,
  })
  type(ctx, 'SUBLINGUAL', cw * 0.5, h * 0.65, {
    size: h * 0.085,
    family: 'mono',
    tracking: 0.2,
    align: 'center',
    color: faint,
  })
  barcode(ctx, skuOf(s), cw * 0.18, h * 0.72, cw * 0.64, h * 0.12, { ink, bars: 21 })

  /* column 2 — hero line, boxed */
  const bx = cw * 1.1
  const bw = cw * 0.8
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1, h * 0.014)
  ctx.strokeRect(bx, h * 0.22, bw, h * 0.5)
  const heroLines = parawrap(ctx, s.tagline, bw * 0.88, h * 0.19)
  heroLines.forEach((ln, i) => {
    type(ctx, ln, bx + bw / 2, h * 0.42 + (i - (heroLines.length - 1) / 2) * h * 0.19, {
      size: h * 0.185,
      weight: 700,
      tracking: -0.01,
      condense: 0.86,
      align: 'center',
      color: ink,
    })
  })
  type(ctx, s.name, cw * 1.5, h * 0.79, {
    size: h * 0.1,
    family: 'mono',
    tracking: 0.3,
    align: 'center',
    color: ink,
  })

  /* column 3 — dot-leader dosage table */
  const tx = cw * 2.08
  const tw = cw * 0.84
  const rows: Array<[string, string]> = [
    ['BATCH', s.spec.batch],
    ['ORIGIN', s.spec.origin],
    ['WEIGHT', s.spec.weight],
    ['PRICE', euro(s.price)],
  ]
  rows.forEach(([k, v], i) => {
    const y = h * 0.28 + i * h * 0.17
    type(ctx, k, tx, y, { size: h * 0.075, family: 'mono', tracking: 0.16, color: faint })
    type(ctx, v, tx, y + h * 0.085, { size: h * 0.082, weight: 600, tracking: 0.01, color: ink })
    ctx.fillStyle = faint
    for (let x = tx; x < tx + tw; x += h * 0.035) ctx.fillRect(x, y + h * 0.115, h * 0.012, 1)
  })

  /* column 4 — caution + legal */
  type(ctx, 'CAUTION', cw * 3.1, h * 0.28, { size: h * 0.085, family: 'mono', tracking: 0.22, color: ink })
  para(ctx, s.spec.warning, cw * 3.1, h * 0.4, cw * 0.78, {
    size: h * 0.088,
    weight: 600,
    leading: 1.35,
    color: ink,
  })
  hairline(ctx, cw * 3.1, h * 0.62, cw * 0.78, ink, 1)
  para(ctx, legalBlock(s), cw * 3.1, h * 0.71, cw * 0.78, {
    size: h * 0.055,
    family: 'mono',
    tracking: 0.02,
    leading: 1.45,
    color: ink,
    alpha: 0.8,
  })

  return kit.tex(toTexture(p))
}

/* ══════════════════ 006 · BLISTER CARD (front/back) ═════════════════
   Art direction: clinical datasheet. Hairline tables, right-aligned mono
   values, a reversable pill count box, an actual barcode block.            */

export interface BlisterLayout {
  cardW: number
  cardH: number
  columns: number[]
  rows: number[]
  domeR: number
}

export const BLISTER: BlisterLayout = {
  cardW: 0.104,
  cardH: 0.15,
  columns: [-0.0215, 0.0215],
  rows: [0.052, 0.0755, 0.099, 0.1225],
  domeR: 0.0092,
}

export const packBlister = (
  kit: Kit,
  s: ProductSpec,
): { front: THREE.CanvasTexture; back: THREE.CanvasTexture } => {
  const ink = '#101010'
  const blue = '#2345f5'
  const { cardW, cardH } = BLISTER
  const f = frame(cardW, cardH, 6200)
  {
    const { ctx, w, h } = f
    ctx.fillStyle = '#f1efe9'
    ctx.fillRect(0, 0, w, h)
    const m = w * 0.055

    /* header band */
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, w, h * 0.088)
    type(ctx, `${BRAND.name} · ${BRAND.collection}`, m, h * 0.058, {
      size: h * 0.0175,
      family: 'mono',
      tracking: 0.18,
      color: '#f1efe9',
    })
    type(ctx, s.id, w - m, h * 0.063, {
      size: h * 0.046,
      weight: 800,
      tracking: 0.02,
      align: 'right',
      color: '#f1efe9',
    })

    /* hero line */
    parawrap(ctx, s.tagline, w - m * 2, h * 0.072).forEach((ln, i) => {
      type(ctx, ln, m, h * 0.185 + i * h * 0.072, {
        size: h * 0.078,
        weight: 800,
        tracking: -0.035,
        condense: 0.86,
        color: ink,
      })
    })
    type(ctx, s.name, m, h * 0.315, {
      size: h * 0.032,
      weight: 500,
      tracking: 0.26,
      condense: 0.94,
      color: ink,
    })

    /* the blister window frame: hairlines only, the domes are geometry */
    const zoneTop = h * (1 - (BLISTER.rows[3] + BLISTER.domeR * 2.1) / cardH)
    const zoneBot = h * (1 - (BLISTER.rows[0] - BLISTER.domeR * 1.9) / cardH)
    ctx.strokeStyle = ink
    ctx.lineWidth = 1
    ctx.strokeRect(m * 0.6, zoneTop - h * 0.012, w - m * 1.2, zoneBot - zoneTop + h * 0.024)
    type(ctx, '8 × PLACEBO', m * 0.6 + w * 0.012, zoneTop - h * 0.02, {
      size: h * 0.021,
      family: 'mono',
      tracking: 0.2,
      color: ink,
      alpha: 0.7,
    })
    /* grid guides between the cavities */
    ctx.globalAlpha = 0.28
    BLISTER.columns.forEach((x) => vhairline(ctx, w / 2 + (x / cardW) * w, zoneTop - h * 0.006, zoneBot - zoneTop + h * 0.012, ink, 1))
    BLISTER.rows.forEach((y) => {
      const py = h * (1 - y / cardH)
      hairline(ctx, m, py, w - m * 2, ink, 1)
    })
    ctx.globalAlpha = 1

    /* datasheet table */
    const tableTop = h * 0.755
    const rows: Array<[string, string]> = [
      ['CAPACITY', s.spec.capacity],
      ['BATCH', s.spec.batch],
      ['ORIGIN', s.spec.origin],
      ['WEIGHT', s.spec.weight],
    ]
    rows.forEach(([k, v], i) => {
      const y = tableTop + i * h * 0.036
      hairline(ctx, m, y - h * 0.021, w - m * 2, ink, 1)
      type(ctx, k, m, y, { size: h * 0.021, family: 'mono', tracking: 0.18, color: ink, alpha: 0.62 })
      type(ctx, v, w - m, y, { size: h * 0.022, weight: 600, tracking: 0.01, align: 'right', color: ink })
    })
    hairline(ctx, m, tableTop + 4 * h * 0.036 - h * 0.021, w - m * 2, ink, 1)

    /* pill count, reversed box */
    ctx.fillStyle = blue
    ctx.fillRect(m, h * 0.895, w * 0.2, h * 0.036)
    type(ctx, '8 TAB', m + w * 0.014, h * 0.921, {
      size: h * 0.024,
      weight: 700,
      tracking: 0.12,
      color: '#f1efe9',
    })
    barcode(ctx, skuOf(s), w * 0.36, h * 0.895, w * 0.36, h * 0.04, { ink, bars: 33 })
    type(ctx, euro(s.price), w - m, h * 0.93, {
      size: h * 0.038,
      weight: 800,
      tracking: -0.02,
      align: 'right',
      color: ink,
    })
    type(ctx, 'NO PRESCRIPTION REQUIRED · KEEP OUT OF REACH OF REASON', m, h * 0.975, {
      size: h * 0.0165,
      family: 'mono',
      tracking: 0.14,
      color: ink,
      alpha: 0.72,
    })
  }

  const b = frame(cardW, cardH, 6200)
  {
    const { ctx, w, h } = b
    ctx.fillStyle = '#cfd2d6'
    ctx.fillRect(0, 0, w, h)
    const m = w * 0.055
    type(ctx, 'REVERSE / FOIL SIDE', m, h * 0.06, {
      size: h * 0.024,
      family: 'mono',
      tracking: 0.24,
      color: ink,
    })
    hairline(ctx, 0, h * 0.075, w, ink, 1)
    type(ctx, s.id, m, h * 0.2, { size: h * 0.115, weight: 800, tracking: -0.03, condense: 0.84, color: ink })
    type(ctx, s.name, m, h * 0.245, {
      size: h * 0.03,
      weight: 500,
      tracking: 0.24,
      color: ink,
    })
    type(ctx, s.tagline, m, h * 0.29, { size: h * 0.028, family: 'mono', tracking: 0.14, color: ink })
    para(ctx, s.spec.warning, m, h * 0.36, w - m * 2, {
      size: h * 0.03,
      weight: 700,
      leading: 1.3,
      color: ink,
    })
    /* dosing matrix, printed as a reversed table */
    const cols = 4
    const cellW = (w - m * 2) / cols
    for (let i = 0; i <= cols; i++) vhairline(ctx, m + i * cellW, h * 0.44, h * 0.16, ink, 1)
    for (let r = 0; r <= 2; r++) hairline(ctx, m, h * 0.44 + (r * h * 0.08), w - m * 2, ink, 1)
    type(ctx, 'PLACEBO GRADE · DOUBLE BLIND · DOUBLE SURE', m, h * 0.65, {
      size: h * 0.022,
      family: 'mono',
      tracking: 0.1,
      color: ink,
    })
    para(ctx, legalBlock(s), m, h * 0.72, w - m * 2, {
      size: h * 0.019,
      family: 'mono',
      tracking: 0.02,
      leading: 1.5,
      color: ink,
      alpha: 0.85,
    })
    barcode(ctx, skuOf(s) + 'R', m, h * 0.84, w * 0.5, h * 0.1, {
      ink,
      bars: 29,
      label: s.spec.batch,
      labelSize: h * 0.02,
    })
  }

  return { front: kit.tex(toTexture(f)), back: kit.tex(toTexture(b)) }
}

/* ══════════════════════ 007 · RIGID BOX ═════════════════════════════
   Art direction: silence. The lid face carries one hairline and one word; the
   compliance block is printed underneath, where only the packer reads it.   */

export const packGiftBox = (
  kit: Kit,
  s: ProductSpec,
  sizes: { frontW: number; lidH: number; topW: number; topD: number; baseW: number; baseD: number },
): { front: THREE.CanvasTexture; top: THREE.CanvasTexture; bottom: THREE.CanvasTexture; lidBump: THREE.CanvasTexture } => {
  const ink = '#1b1a17'
  const bone = '#f2f0ea'

  const f = frame(sizes.frontW, sizes.lidH, 8000)
  {
    const { ctx, w, h } = f
    ctx.fillStyle = bone
    ctx.fillRect(0, 0, w, h)
    /* the single hairline: three quarters width, optically centred */
    hairline(ctx, w * 0.12, h * 0.36, w * 0.76, ink, Math.max(1, h * 0.012))
    type(ctx, s.name, w * 0.12, h * 0.66, {
      size: h * 0.2,
      weight: 400,
      tracking: 0.3,
      condense: 0.96,
      color: ink,
    })
  }

  const top = frame(sizes.topW, sizes.topD, 8000)
  {
    const { ctx, w, h } = top
    ctx.fillStyle = bone
    ctx.fillRect(0, 0, w, h)
    /* debossed hairline: a hairline shadow pair, drawn in the surface */
    const inset = w * 0.075
    ctx.globalAlpha = 0.16
    ctx.fillStyle = ink
    ctx.fillRect(inset, inset, w - inset * 2, Math.max(1, h * 0.006))
    ctx.fillRect(inset, inset, Math.max(1, w * 0.006), h - inset * 2)
    ctx.fillRect(inset, h - inset - Math.max(1, h * 0.006), w - inset * 2, Math.max(1, h * 0.006))
    ctx.fillRect(w - inset - Math.max(1, w * 0.006), inset, Math.max(1, w * 0.006), h - inset * 2)
    ctx.globalAlpha = 0.1
    type(ctx, s.id, w - inset * 1.6, h - inset * 1.6, {
      size: h * 0.028,
      family: 'mono',
      tracking: 0.2,
      align: 'right',
      color: ink,
    })
    ctx.globalAlpha = 1
  }

  const bottom = frame(sizes.baseW, sizes.baseD, 8000)
  {
    const { ctx, w, h } = bottom
    ctx.fillStyle = bone
    ctx.fillRect(0, 0, w, h)
    const m = w * 0.1
    type(ctx, `${s.id}  ·  ${s.name}`, m, h * 0.16, {
      size: h * 0.042,
      weight: 500,
      tracking: 0.18,
      color: ink,
    })
    hairline(ctx, m, h * 0.2, w - m * 2, ink, 1)
    type(ctx, s.tagline, m, h * 0.27, {
      size: h * 0.032,
      weight: 700,
      tracking: 0.02,
      condense: 0.9,
      color: ink,
    })
    const rows: Array<[string, string]> = [
      ['CONTENTS', s.spec.capacity],
      ['BATCH', s.spec.batch],
      ['ORIGIN', s.spec.origin],
      ['WEIGHT', s.spec.weight],
      ['PRICE', euro(s.price)],
    ]
    rows.forEach(([k, v], i) => {
      const y = h * 0.37 + i * h * 0.052
      type(ctx, k, m, y, { size: h * 0.026, family: 'mono', tracking: 0.18, color: ink, alpha: 0.6 })
      type(ctx, v, w - m, y, { size: h * 0.028, weight: 600, tracking: 0.01, align: 'right', color: ink })
    })
    hairline(ctx, m, h * 0.37 + 5 * h * 0.052 - h * 0.026, w - m * 2, ink, 1)
    type(ctx, 'WARNING', m, h * 0.665, { size: h * 0.026, family: 'mono', tracking: 0.2, color: ink })
    para(ctx, s.spec.warning, m, h * 0.71, w - m * 2, {
      size: h * 0.03,
      weight: 700,
      leading: 1.3,
      color: ink,
    })
    para(ctx, legalBlock(s), m, h * 0.79, w * 0.55, {
      size: h * 0.0185,
      family: 'mono',
      tracking: 0.02,
      leading: 1.45,
      color: ink,
      alpha: 0.8,
    })
    barcode(ctx, skuOf(s), w * 0.63, h * 0.79, w * 0.27, h * 0.1, { ink, bars: 31 })
    type(ctx, 'CERTIFICATE OF ABSENCE INCLUDED', m, h * 0.955, {
      size: h * 0.021,
      family: 'mono',
      tracking: 0.16,
      color: ink,
      alpha: 0.7,
    })
  }

  /* a very shallow bump so the lid's hairline reads as a deboss, not as ink */
  const bump = canvas2(top.w, top.h)
  {
    const { ctx, w, h } = bump
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, w, h)
    const inset = w * 0.075
    ctx.fillStyle = '#4a4a4a'
    ctx.fillRect(inset, inset, w - inset * 2, Math.max(2, h * 0.01))
    ctx.fillRect(inset, inset, Math.max(2, w * 0.01), h - inset * 2)
    ctx.fillRect(inset, h - inset - Math.max(2, h * 0.01), w - inset * 2, Math.max(2, h * 0.01))
    ctx.fillRect(w - inset - Math.max(2, w * 0.01), inset, Math.max(2, w * 0.01), h - inset * 2)
  }

  return {
    front: kit.tex(toTexture(f)),
    top: kit.tex(toTexture(top)),
    bottom: kit.tex(toTexture(bottom)),
    lidBump: kit.tex(toTexture(bump, { srgb: false })),
  }
}

/* ══════════════════════ 008 · GLASS ETCH ════════════════════════════
   Art direction: laser-etched, nothing printed. White glyphs on transparent,
   ultra-wide tracking, a dot matrix, no ink anywhere.                     */

export const packGlass = (
  kit: Kit,
  s: ProductSpec,
  panelW: number,
  panelH: number,
  sealW: number,
  sealH: number,
): { etch: THREE.CanvasTexture; seal: THREE.CanvasTexture } => {
  const white = '#ffffff'
  const e = frame(panelW, panelH, 16000)
  {
    const { ctx, w, h } = e
    ctx.clearRect(0, 0, w, h)
    const m = w * 0.1
    ctx.strokeStyle = white
    ctx.lineWidth = Math.max(1, w * 0.008)
    ctx.strokeRect(m, m, w - m * 2, h - m * 2)

    type(ctx, s.id, w / 2, h * 0.115, {
      size: h * 0.032,
      weight: 300,
      tracking: 0.5,
      align: 'center',
      color: white,
    })
    type(ctx, s.name, w / 2, h * 0.175, {
      size: h * 0.042,
      weight: 300,
      tracking: 0.28,
      condense: 0.92,
      align: 'center',
      color: white,
    })

    /* dot matrix: the laser-cut pattern that gives the panel its texture */
    const cols = 9
    const rows = 26
    const pad = w * 0.16
    const stepX = (w - pad * 2) / (cols - 1)
    const stepY = (h * 0.44) / (rows - 1)
    ctx.fillStyle = white
    ctx.globalAlpha = 0.55
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const on = (r * cols + c * 7) % 11 < 6
        if (!on) continue
        /* the matrix steps aside for the name so the type stays clean */
        if (r < 3) continue
        ctx.beginPath()
        ctx.arc(pad + c * stepX, h * 0.215 + r * stepY, w * 0.006, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1

    /* hero line, in a clear channel cut through the matrix */
    const heroWords = s.tagline.split(' ')
    heroWords.forEach((word, i) => {
      type(ctx, word, w / 2, h * 0.72 + i * h * 0.062, {
        size: h * 0.05,
        weight: 400,
        tracking: 0.1,
        condense: 0.9,
        align: 'center',
        color: white,
      })
    })
    type(ctx, euro(s.price), w / 2, h * 0.885, {
      size: h * 0.045,
      weight: 300,
      tracking: 0.16,
      align: 'center',
      color: white,
    })
    barcode(ctx, skuOf(s), w * 0.28, h * 0.9, w * 0.44, h * 0.045, { ink: white, bars: 25 })
    type(ctx, 'COLOUR INDEX: UNDEFINED', w / 2, h * 0.965, {
      size: h * 0.017,
      family: 'mono',
      tracking: 0.24,
      align: 'center',
      color: white,
    })
  }

  const s2 = frame(sealW, sealH, 24000)
  {
    const { ctx, w, h } = s2
    ctx.fillStyle = '#efece4'
    ctx.fillRect(0, 0, w, h)
    type(ctx, `${s.id} · ${s.name}`, w * 0.06, h * 0.26, {
      size: h * 0.15,
      weight: 700,
      tracking: 0.1,
      condense: 0.84,
      color: '#101010',
    })
    type(ctx, s.spec.capacity, w * 0.06, h * 0.4, {
      size: h * 0.1,
      family: 'mono',
      tracking: 0.14,
      color: '#101010',
    })
    type(ctx, s.spec.batch, w * 0.06, h * 0.52, {
      size: h * 0.1,
      family: 'mono',
      tracking: 0.14,
      color: '#101010',
      alpha: 0.7,
    })
    para(ctx, s.spec.warning, w * 0.06, h * 0.63, w * 0.56, {
      size: h * 0.075,
      weight: 600,
      leading: 1.3,
      color: '#101010',
    })
    para(ctx, legalBlock(s), w * 0.06, h * 0.78, w * 0.55, {
      size: h * 0.045,
      family: 'mono',
      tracking: 0.02,
      leading: 1.4,
      color: '#101010',
      alpha: 0.8,
    })
    barcode(ctx, skuOf(s), w * 0.63, h * 0.2, w * 0.32, h * 0.45, { ink: '#101010', bars: 23 })
    type(ctx, euro(s.price), w * 0.95, h * 0.85, {
      size: h * 0.17,
      weight: 800,
      tracking: -0.02,
      align: 'right',
      color: '#101010',
    })
    /* perforation line down the seal */
    ctx.fillStyle = '#101010'
    ctx.globalAlpha = 0.4
    for (let y = h * 0.1; y < h * 0.95; y += h * 0.06) ctx.fillRect(w * 0.995, y, 2, h * 0.025)
    ctx.globalAlpha = 1
  }

  return { etch: kit.tex(toTexture(e)), seal: kit.tex(toTexture(s2)) }
}

/* ══════════════════ 009 · REAGENT LABEL ═════════════════════════════
   Art direction: laboratory owner's label, grid rule, reversed header, hazard
   corner. Type is mono throughout; the number is a classification code.    */

export const packReagent = (kit: Kit, s: ProductSpec, perimeter: number, height: number): THREE.CanvasTexture => {
  const p = frame(perimeter, height, 6500)
  const { ctx, w, h } = p
  const ink = '#141414'
  const red = '#6d1418'
  const paper = '#efece3'
  const panel = w / 4 /* front / right / back / left, in that order */

  ctx.fillStyle = paper
  ctx.fillRect(0, 0, w, h)

  /* front panel (canvas 0..panel) */
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, panel, h * 0.2)
  type(ctx, `${s.id}  ${s.name}`, panel * 0.045, h * 0.145, {
    size: h * 0.115,
    weight: 800,
    tracking: -0.01,
    condense: 0.78,
    color: paper,
  })
  /* hero line in a ruled box */
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1, h * 0.012)
  ctx.strokeRect(panel * 0.045, h * 0.245, panel * 0.91, h * 0.21)
  parawrap(ctx, s.tagline, panel * 0.8, h * 0.088).forEach((ln, i, all) => {
    type(ctx, ln, panel * 0.5, h * 0.335 + (i - (all.length - 1) / 2) * h * 0.095, {
      size: h * 0.088,
      weight: 700,
      tracking: 0.01,
      condense: 0.86,
      align: 'center',
      color: ink,
    })
  })
  /* grid cells */
  const cell = (cx: number, cy: number, cw: number, ch: number, k: string, v: string): void => {
    ctx.strokeStyle = ink
    ctx.lineWidth = 1
    ctx.strokeRect(cx, cy, cw, ch)
    type(ctx, k, cx + cw * 0.05, cy + h * 0.062, {
      size: h * 0.042,
      family: 'mono',
      tracking: 0.18,
      color: ink,
      alpha: 0.6,
    })
    para(ctx, v, cx + cw * 0.05, cy + h * 0.105, cw * 0.9, {
      size: h * 0.05,
      weight: 600,
      leading: 1.25,
      color: ink,
    })
  }
  cell(panel * 0.045, h * 0.49, panel * 0.44, h * 0.17, 'BATCH', s.spec.batch)
  cell(panel * 0.515, h * 0.49, panel * 0.44, h * 0.17, 'CAPACITY', s.spec.capacity)
  cell(panel * 0.045, h * 0.675, panel * 0.44, h * 0.17, 'ORIGIN', s.spec.origin)
  cell(panel * 0.515, h * 0.675, panel * 0.44, h * 0.17, 'WEIGHT', s.spec.weight)

  /* hazard checker corner on the front panel's foot */
  const cs = h * 0.06
  const hzX = panel * 0.045
  const hzY = h * 0.9
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      if ((r + c) % 2) continue
      ctx.fillStyle = red
      ctx.fillRect(hzX + c * cs, hzY + r * cs, cs * 2, cs)
    }
  }
  type(ctx, euro(s.price), panel * 0.95, h * 0.945, {
    size: h * 0.11,
    weight: 800,
    tracking: -0.02,
    align: 'right',
    color: ink,
  })

  /* right panel — warning + barcode */
  const rx = panel
  hairline(ctx, rx + panel * 0.05, h * 0.12, panel * 0.9, ink, Math.max(1, h * 0.012))
  type(ctx, 'WARNING', rx + panel * 0.05, h * 0.22, {
    size: h * 0.075,
    family: 'mono',
    tracking: 0.24,
    color: red,
  })
  para(ctx, s.spec.warning, rx + panel * 0.05, h * 0.3, panel * 0.9, {
    size: h * 0.085,
    weight: 700,
    leading: 1.28,
    color: ink,
  })
  barcode(ctx, skuOf(s), rx + panel * 0.05, h * 0.5, panel * 0.62, h * 0.17, {
    ink,
    bars: 27,
    label: s.spec.batch,
    labelSize: h * 0.045,
  })
  para(ctx, legalBlock(s), rx + panel * 0.05, h * 0.78, panel * 0.9, {
    size: h * 0.045,
    family: 'mono',
    tracking: 0.02,
    leading: 1.4,
    color: ink,
    alpha: 0.82,
  })

  /* back panel — directions, set as a numbered procedure table */
  const bx = panel * 2
  type(ctx, 'DIRECTIONS FOR USE', bx + panel * 0.05, h * 0.2, {
    size: h * 0.07,
    weight: 700,
    tracking: 0.14,
    color: ink,
  })
  hairline(ctx, bx + panel * 0.05, h * 0.225, panel * 0.9, ink, 1)
  const steps = [
    '01 · UNSEAL AT ROOM TEMPERATURE.',
    '02 · SUSPEND ONE CAPFUL OF FEELING.',
    '03 · SEAL BEFORE THE FEELING ESCAPES.',
    '04 · DO NOT DISCUSS THE CONTENTS.',
  ]
  steps.forEach((line, i) => {
    const y = h * 0.32 + i * h * 0.115
    type(ctx, line, bx + panel * 0.05, y, {
      size: h * 0.052,
      family: 'mono',
      tracking: 0.06,
      color: ink,
    })
    hairline(ctx, bx + panel * 0.05, y + h * 0.032, panel * 0.9, ink, 1)
  })
  type(ctx, `SERIES ${s.id} · ${BRAND.year}`, bx + panel * 0.05, h * 0.86, {
    size: h * 0.048,
    family: 'mono',
    tracking: 0.16,
    color: ink,
    alpha: 0.7,
  })
  barcode(ctx, skuOf(s) + 'B', bx + panel * 0.58, h * 0.79, panel * 0.36, h * 0.12, { ink, bars: 21 })

  /* left panel — brand block, big and quiet */
  const lx = panel * 3
  type(ctx, BRAND.name, lx + panel * 0.05, h * 0.3, {
    size: h * 0.12,
    weight: 800,
    tracking: -0.01,
    condense: 0.8,
    color: ink,
  })
  type(ctx, BRAND.dept.toUpperCase(), lx + panel * 0.05, h * 0.38, {
    size: h * 0.045,
    family: 'mono',
    tracking: 0.14,
    color: ink,
    alpha: 0.72,
  })
  hairline(ctx, lx + panel * 0.05, h * 0.42, panel * 0.9, ink, 1)
  type(ctx, s.material, lx + panel * 0.05, h * 0.5, {
    size: h * 0.048,
    weight: 600,
    tracking: 0.06,
    condense: 0.9,
    color: ink,
  })
  type(ctx, `${BRAND.collection} / ${BRAND.series}`, lx + panel * 0.05, h * 0.56, {
    size: h * 0.04,
    family: 'mono',
    tracking: 0.16,
    color: ink,
    alpha: 0.7,
  })
  type(ctx, 'HARMFUL IF RELEASED', lx + panel * 0.05, h * 0.66, {
    size: h * 0.055,
    weight: 700,
    tracking: 0.1,
    color: red,
  })
  para(ctx, `${s.description[1] ?? ''}`, lx + panel * 0.05, h * 0.73, panel * 0.9, {
    size: h * 0.042,
    family: 'mono',
    tracking: 0.02,
    leading: 1.4,
    color: ink,
    alpha: 0.8,
  })

  /* continuous rules top and bottom of the whole wrap */
  hairline(ctx, 0, h * 0.02, w, ink, Math.max(1, h * 0.01))
  hairline(ctx, 0, h * 0.965, w, ink, Math.max(1, h * 0.01))

  return kit.tex(toTexture(p))
}

/** Kept for the campaign poster: the exact storage line each pack carries. */
export const storageLine = (id: string): string => STORAGE[id] ?? ''
