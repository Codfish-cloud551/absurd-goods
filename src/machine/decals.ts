/**
 * ABSURD GOODS® — canvas-drawn decals for the machine.
 *
 * Nothing here is fetched: every label, barcode, engraving and the dot-matrix
 * LCD is painted into an offscreen canvas at build time. Painters re-run once
 * `document.fonts.ready` resolves, so type is never baked in a fallback face.
 */
import * as THREE from 'three'
import { BRAND } from '../data/catalog'
import type { MachineLCD } from '../types'

/** The five brand colours. The only place the machine module names a hex. */
export const SKIN = {
  bone: '#E8E6DF',
  carbon: '#101010',
  chrome: '#B9BEC5',
  blue: '#2345F5',
  acid: '#D5FF00',
} as const

/** Neutrals derived from carbon / bone (mirrors src/styles/tokens.css). */
export const NEUTRAL = {
  boneHi: '#F2F0EA',
  boneLo: '#D9D6CC',
  g80: '#2A2A2A',
  g60: '#4A4A4A',
  g40: '#6D6D6D',
  g24: '#9A9A9A',
} as const

const FONT_DISPLAY = "'Archivo Variable', 'Archivo', Helvetica, Arial, sans-serif"
const FONT_MONO = "'JetBrains Mono', monospace"

type Painter = (c: CanvasRenderingContext2D, w: number, h: number) => void

interface DecalEntry {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  paint: Painter
  tex: THREE.CanvasTexture
}

const registry: DecalEntry[] = []
let repaintArmed = false

const setTracking = (c: CanvasRenderingContext2D, em: number): void => {
  try {
    (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${em}em`
  } catch {
    /* older engines: tracking is a nice-to-have */
  }
}

const mono = (px: number, weight = 400): string => `${weight} ${px}px ${FONT_MONO}`
const display = (px: number, weight = 700): string => `${weight} ${px}px ${FONT_DISPLAY}`

/** Shrinks a font size until `text` fits `maxPx` along its run. */
const fitSize = (
  c: CanvasRenderingContext2D,
  text: string,
  maxPx: number,
  startPx: number,
  family: string,
  em: number,
  weight = 700,
): number => {
  let size = startPx
  for (let i = 0; i < 48; i++) {
    c.font = `${weight} ${size}px ${family}`
    setTracking(c, em)
    if (c.measureText(text).width <= maxPx) break
    size *= 0.94
  }
  return size
}

/** Type rotated 90°: runs down the canvas, glyph tops toward +x. */
const vertical = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  family: string,
  px: number,
  em: number,
  ink: string,
  weight = 700,
): void => {
  c.save()
  c.translate(x, y)
  c.rotate(Math.PI / 2)
  c.font = `${weight} ${px}px ${family}`
  setTracking(c, em)
  c.fillStyle = ink
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  c.fillText(text, 0, 0)
  c.restore()
}

const wrapChars = (text: string, max: number): string[] => {
  const words = text.split(' ')
  const out: string[] = []
  let line = ''
  for (const w of words) {
    if (!line.length) line = w
    else if (line.length + 1 + w.length <= max) line += ' ' + w
    else { out.push(line); line = w }
  }
  if (line.length) out.push(line)
  return out
}

/** Paints `paint` into a canvas and returns a managed texture + live repaint. */
export const makeDecal = (w: number, h: number, paint: Painter): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  paint(ctx, w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  registry.push({ ctx, w, h, paint, tex })

  if (!repaintArmed && typeof document !== 'undefined' && document.fonts) {
    repaintArmed = true
    void document.fonts.ready.then(() => {
      for (const e of registry) {
        e.ctx.clearRect(0, 0, e.w, e.h)
        e.paint(e.ctx, e.w, e.h)
        e.tex.needsUpdate = true
      }
    })
  }
  return tex
}

/** Drops a decal from the repaint registry and disposes it. */
export const releaseDecal = (tex: THREE.CanvasTexture): void => {
  const i = registry.findIndex((e) => e.tex === tex)
  if (i >= 0) registry.splice(i, 1)
  tex.dispose()
}

/* ─────────────────────────── barcode ─────────────────────────── */

const CODE39: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
}

/** Real Code 39 bar pattern: 9 elements per character, 3 of them wide. */
const drawBarcode = (
  c: CanvasRenderingContext2D,
  value: string,
  x0: number,
  y0: number,
  width: number,
  height: number,
  ink: string,
): void => {
  const chars = ['*', ...value.toUpperCase(), '*']
  const units: number[] = []
  for (const ch of chars) {
    const pat = CODE39[ch] ?? CODE39['-']
    for (const el of pat) units.push(el === 'w' ? 2.6 : 1)
    units.push(1) // inter-character gap
  }
  const total = units.reduce((a, b) => a + b, 0)
  const unit = width / total
  c.fillStyle = ink
  let x = x0
  for (let i = 0; i < units.length; i++) {
    const w = units[i] * unit
    if (i % 2 === 0) c.fillRect(x, y0, w, height)
    x += w
  }
}

/* ──────────────────────── decal painters ─────────────────────── */

/** Huge vertical wordmark along the display column's outer side panel. */
export const sideBrandDecal = (): THREE.CanvasTexture =>
  makeDecal(900, 1550, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    const ink = SKIN.carbon
    const [first, ...rest] = BRAND.name.split(' ')
    const second = rest.join(' ')

    const xA = 92
    const xB = 528
    const maxLen = h - 150
    const sizeA = fitSize(c, first, maxLen, 400, FONT_DISPLAY, -0.045, 700)
    vertical(c, xA, 76, first, FONT_DISPLAY, sizeA, -0.045, ink, 700)
    const sizeB = fitSize(c, second, maxLen, 400, FONT_DISPLAY, -0.045, 700)
    vertical(c, xB, 76, second, FONT_DISPLAY, sizeB, -0.045, ink, 700)

    // micro column between the two words
    const micro = `${BRAND.collection} / ${BRAND.series}`
    vertical(c, 462, 76, micro, FONT_MONO, 30, 0.16, NEUTRAL.g60, 400)
    c.fillStyle = SKIN.acid
    c.fillRect(444, 76, 10, 150)
    vertical(c, 462, 1030, BRAND.dept.toUpperCase(), FONT_MONO, 26, 0.16, NEUTRAL.g40, 400)
    vertical(c, 462, 1030 + c.measureText(BRAND.dept).width + 40, BRAND.year, FONT_MONO, 26, 0.16, NEUTRAL.g40, 400)

    // hairline rule, perpendicular to the type
    c.fillStyle = ink
    c.fillRect(xA, h - 62, xB + 300 - xA, 3)
  })

/** Front header band above the vitrine. */
export const headerDecal = (): THREE.CanvasTexture =>
  makeDecal(1300, 300, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    c.fillStyle = SKIN.carbon
    c.fillRect(46, 40, w - 92, 3)
    c.textBaseline = 'alphabetic'
    c.textAlign = 'left'
    c.fillStyle = SKIN.carbon
    c.font = mono(46, 500)
    setTracking(c, 0.16)
    c.fillText(BRAND.name, 46, 132)
    c.fillStyle = NEUTRAL.g60
    c.font = mono(27, 400)
    setTracking(c, 0.16)
    c.fillText('DISPENSARY UNIT AG-001', 46, 196)
    c.fillText(BRAND.collection + ' / ' + BRAND.series, 46, 282)
    c.fillStyle = SKIN.acid
    c.fillRect(w - 96 - 34, 118, 34, 34)
    c.fillStyle = NEUTRAL.g80
    c.font = mono(24, 400)
    setTracking(c, 0.16)
    c.textAlign = 'right'
    const disclaimer = BRAND.disclaimer.split('. ').map((s, i, arr) => (i < arr.length - 1 ? s + '.' : s))
    disclaimer.forEach((line, i) => c.fillText(line, w - 46, 196 + i * 40))
  })

/** Engraved stainless plate on the collection chute. */
export const nameplateDecal = (): THREE.CanvasTexture =>
  makeDecal(1000, 188, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    const text1 = 'AG-001   ·   SERIAL 0001 / 0900'
    const text2 = '230 V 50 Hz 4.2 A   ·   AISI 304   ·   MADE FOR NO REASON'
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    // engraved = a bright lower edge plus a dark body
    c.fillStyle = NEUTRAL.boneHi
    c.font = mono(56, 500)
    setTracking(c, 0.06)
    c.fillText(text1, 33, 103)
    c.font = mono(24, 400)
    setTracking(c, 0.14)
    c.fillText(text2, 33, 163)
    c.fillStyle = NEUTRAL.g80
    c.font = mono(56, 500)
    setTracking(c, 0.06)
    c.fillText(text1, 30, 100)
    c.font = mono(24, 400)
    setTracking(c, 0.14)
    c.fillText(text2, 30, 160)
    c.fillStyle = SKIN.carbon
    c.fillRect(30, 24, 2, h - 48)
  })

/** Manufacturer plate: real Code 39 barcode, address, VAT, disclaimer. */
export const makerDecal = (): THREE.CanvasTexture =>
  makeDecal(780, 600, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    c.fillStyle = NEUTRAL.boneLo
    c.fillRect(0, 0, w, h)
    c.fillStyle = SKIN.carbon
    c.fillRect(0, 0, w, 6)
    c.fillRect(0, h - 6, w, 6)

    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    c.fillStyle = SKIN.carbon
    c.font = mono(30, 500)
    setTracking(c, 0.1)
    c.fillText(BRAND.maker, 32, 66)

    c.fillStyle = NEUTRAL.g60
    c.font = mono(22, 400)
    setTracking(c, 0.1)
    c.fillText(BRAND.address, 32, 110)
    c.fillText('VAT ' + BRAND.vat, 32, 146)

    drawBarcode(c, 'AG-001', 32, 180, 560, 150, SKIN.carbon)
    c.fillStyle = SKIN.carbon
    c.font = mono(24, 400)
    setTracking(c, 0.28)
    c.fillText('AG-001-ABSURD-2026', 32, 366)

    c.fillStyle = NEUTRAL.g60
    c.font = mono(19, 400)
    setTracking(c, 0.06)
    wrapChars(BRAND.disclaimer, 46).forEach((line, i) => c.fillText(line, 32, 424 + i * 30))
    c.fillStyle = SKIN.acid
    c.fillRect(w - 96, 486, 64, 26)
  })

/** Industrial warning label: hazard stripes, caution block. */
export const warningDecal = (): THREE.CanvasTexture =>
  makeDecal(760, 480, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    // hazard band
    c.save()
    c.beginPath()
    c.rect(0, 0, w, 92)
    c.clip()
    c.fillStyle = SKIN.carbon
    c.fillRect(0, 0, w, 92)
    c.fillStyle = SKIN.bone
    for (let x = -120; x < w + 120; x += 48) {
      c.beginPath()
      c.moveTo(x, 92)
      c.lineTo(x + 26, 92)
      c.lineTo(x + 26 + 92, 0)
      c.lineTo(x + 92, 0)
      c.closePath()
      c.fill()
    }
    c.restore()

    c.fillStyle = SKIN.carbon
    c.font = display(64, 700)
    setTracking(c, -0.04)
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    c.fillText('CAUTION', 0, 176)

    const lines = [
      'NO SERVICEABLE PARTS INSIDE.',
      'DO NOT INSERT OBJECTS THAT EXIST.',
      'KEEP UPRIGHT. KEEP UNCONVINCED.',
      'DISCONNECT BEFORE BELIEVING.',
    ]
    c.font = mono(24, 400)
    setTracking(c, 0.1)
    c.fillStyle = NEUTRAL.g60
    lines.forEach((line, i) => c.fillText(line, 0, 224 + i * 42))
    c.fillStyle = SKIN.blue
    c.fillRect(0, h - 26, 92, 8)
  })

/** "RECEIPT" caption under the thermal printer slit. */
export const printerDecal = (): THREE.CanvasTexture =>
  makeDecal(600, 150, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    c.fillStyle = NEUTRAL.g24
    c.font = mono(46, 500)
    setTracking(c, 0.2)
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText('RECEIPT', 0, h / 2)
    const tw = c.measureText('RECEIPT').width
    c.strokeStyle = NEUTRAL.g24
    c.lineWidth = 4
    c.beginPath()
    c.moveTo(tw + 34, h / 2)
    c.lineTo(w - 24, h / 2)
    c.moveTo(w - 56, h / 2 - 18)
    c.lineTo(w - 24, h / 2)
    c.lineTo(w - 56, h / 2 + 18)
    c.stroke()
  })

/* ─────────────────────── keycap label atlas ──────────────────── */

export interface KeyAtlas {
  texture: THREE.CanvasTexture
  /** UV rect of a label cell. */
  cell(label: string): [number, number, number, number]
  /** Constant UV of the flat cap body (non-labelled faces). */
  flat: [number, number]
  dispose(): void
}

const KEY_ROWS: string[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['CLR', '0', 'OK'],
]
const CELLS = 4
const CELL_PX = 160

export const createKeyAtlas = (): KeyAtlas => {
  const texture = makeDecal(CELLS * CELL_PX, CELLS * CELL_PX, (c) => {
    c.fillStyle = NEUTRAL.g80
    c.fillRect(0, 0, CELLS * CELL_PX, CELLS * CELL_PX)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    KEY_ROWS.forEach((row, r) => {
      row.forEach((label, col) => {
        const cx = col * CELL_PX + CELL_PX / 2
        const cy = r * CELL_PX + CELL_PX / 2
        const size = label.length > 1 ? 48 : 78
        c.fillStyle = label === 'OK' ? SKIN.acid : label === 'CLR' ? NEUTRAL.boneLo : SKIN.bone
        c.font = mono(size, 500)
        setTracking(c, -0.02)
        c.fillText(label, cx, cy + 2)
        c.strokeStyle = NEUTRAL.g60
        c.lineWidth = 2
        c.strokeRect(col * CELL_PX + 12, r * CELL_PX + 12, CELL_PX - 24, CELL_PX - 24)
      })
    })
  })
  return {
    texture,
    cell: (label) => {
      let col = 3
      let row = 3
      KEY_ROWS.forEach((r, ri) => {
        const ci = r.indexOf(label)
        if (ci >= 0) { col = ci; row = ri }
      })
      const u0 = col / CELLS
      const v1 = 1 - row / CELLS
      return [u0, v1 - 1 / CELLS, u0 + 1 / CELLS, v1]
    },
    flat: [0.875, 0.125],
    dispose: () => releaseDecal(texture),
  }
}

/* ─────────────────────── dot-matrix LCD ──────────────────────── */

const DOT_COLS = 160
const DOT_ROWS = 56
const DOT_PX = 5

/** rgba packed little-endian */
const rgba = (r: number, g: number, b: number): number => (255 << 24) | (b << 16) | (g << 8) | r

export interface Lcd {
  lcd: MachineLCD
  material: THREE.MeshStandardMaterial
  texture: THREE.CanvasTexture
  dispose(): void
}

export const createLcd = (): Lcd => {
  const W = DOT_COLS * DOT_PX
  const H = DOT_ROWS * DOT_PX

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const probe = document.createElement('canvas')
  probe.width = DOT_COLS
  probe.height = DOT_ROWS
  const pctx = probe.getContext('2d', { willReadFrequently: true })!

  // round dot mask inside one cell
  const mask: number[][] = []
  const radius = DOT_PX / 2 - 0.5
  for (let y = 0; y < DOT_PX; y++) {
    for (let x = 0; x < DOT_PX; x++) {
      const dx = x + 0.5 - DOT_PX / 2
      const dy = y + 0.5 - DOT_PX / 2
      if (dx * dx + dy * dy <= radius * radius) mask.push([x, y])
    }
  }

  const FIELD = rgba(0xb0, 0xb6, 0xa8)
  const DOT = rgba(0x1c, 0x20, 0x1a)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.anisotropy = 4

  const paint = (lines: string[]): void => {
    pctx.fillStyle = '#000'
    pctx.fillRect(0, 0, DOT_COLS, DOT_ROWS)
    pctx.fillStyle = '#fff'
    pctx.font = "13px 'JetBrains Mono', monospace"
    pctx.textBaseline = 'top'
    pctx.textAlign = 'left'
    for (let i = 0; i < 4; i++) {
      const raw = (lines[i] ?? '').toString().toUpperCase().slice(0, 20)
      pctx.fillText(raw, 1, i * 14)
    }
    const src = pctx.getImageData(0, 0, DOT_COLS, DOT_ROWS).data

    const img = ctx.createImageData(W, H)
    const px = new Uint32Array(img.data.buffer)
    px.fill(FIELD)
    for (let j = 0; j < DOT_ROWS; j++) {
      for (let i = 0; i < DOT_COLS; i++) {
        const value = src[(j * DOT_COLS + i) * 4] > 96 ? DOT : FIELD
        const ox = i * DOT_PX
        const oy = j * DOT_PX
        for (const [mx, my] of mask) px[(oy + my) * W + ox + mx] = value
      }
    }
    ctx.putImageData(img, 0, 0)
    texture.needsUpdate = true
  }

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(SKIN.carbon),
    emissive: new THREE.Color(SKIN.acid),
    emissiveMap: texture,
    emissiveIntensity: 1.15,
    roughness: 0.42,
    metalness: 0,
  })
  material.toneMapped = true

  paint(['ABSURD GOODS', 'AG-001 READY', 'SELECT ITEM', 'INSERT € 0.00'])

  return {
    lcd: {
      setLines: (lines: string[]) => paint(lines),
      setTint: (hex: string) => {
        material.emissive.set(hex)
        material.needsUpdate = true
      },
    },
    material,
    texture,
    dispose: () => {
      texture.dispose()
      material.dispose()
    },
  }
}
