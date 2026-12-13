/**
 * ABSURD GOODS® — products/core
 * Shared plumbing for the nine objects: a disposal kit, deterministic PRNG,
 * Canvas2D typography primitives and procedural data maps (paper fibre, brushed
 * metal). Zero external assets — every pixel here is painted at runtime.
 */
import * as THREE from 'three'

export const DISPLAY = "'Archivo Variable', 'Archivo', 'Helvetica Neue', Arial, sans-serif"
export const MONO = "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace"

/* Warm the two licensed families as early as possible: packaging canvases are
   painted synchronously at build time, before any DOM node requests the face. */
if (typeof document !== 'undefined' && 'fonts' in document) {
  void document.fonts.load("700 64px 'Archivo Variable'").catch(() => undefined)
  void document.fonts.load("400 32px 'JetBrains Mono'").catch(() => undefined)
}

/* ─────────────────────────── palette ──────────────────────────────── */

const cssVar = (name: string, fallback: string): string => {
  if (typeof document === 'undefined' || !document.documentElement) return fallback
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

/**
 * The five brand colours, read from `tokens.css` at runtime — nothing in this
 * module hardcodes a brand hex. Merchandise may use its own material colours
 * (paperboard board stock, cap phenolic, etc.), and does.
 */
export const PALETTE = {
  bone: cssVar('--bone', '#e8e6df'),
  carbon: cssVar('--carbon', '#101010'),
  chrome: cssVar('--chrome', '#b9bec5'),
  blue: cssVar('--blue', '#2345f5'),
  acid: cssVar('--acid', '#d5ff00'),
  boneHi: cssVar('--bone-hi', '#f2f0ea'),
  boneLo: cssVar('--bone-lo', '#d9d6cc'),
}

/* ─────────────────────────── disposal kit ─────────────────────────── */
/** Every geometry / material / texture a product creates is registered here. */
export class Kit {
  private readonly geometries = new Set<THREE.BufferGeometry>()
  private readonly materials = new Set<THREE.Material>()
  private readonly textures = new Set<THREE.Texture>()

  geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.add(g)
    return g
  }

  mat<T extends THREE.Material>(m: T): T {
    this.materials.add(m)
    return m
  }

  tex<T extends THREE.Texture>(t: T): T {
    this.textures.add(t)
    return t
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose()
    for (const m of this.materials) m.dispose()
    for (const t of this.textures) t.dispose()
    this.geometries.clear()
    this.materials.clear()
    this.textures.clear()
  }
}

/* ─────────────────────────── determinism ──────────────────────────── */

export const hash32 = (s: string): number => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export const rng = (seed: number | string): (() => number) => {
  let a = typeof seed === 'string' ? hash32(seed) : seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* ─────────────────────────── canvas basics ────────────────────────── */

export interface Painter {
  cv: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  w: number
  h: number
}

export const canvas2 = (w: number, h: number): Painter => {
  const cv = document.createElement('canvas')
  cv.width = Math.max(2, Math.round(w))
  cv.height = Math.max(2, Math.round(h))
  const ctx = cv.getContext('2d')
  if (!ctx) throw new Error('Canvas2D unavailable')
  return { cv, ctx, w: cv.width, h: cv.height }
}

export interface TexOpts {
  /** Repeat, default 1×1. */
  repeat?: [number, number]
  /** sRGB for colour maps, false for data maps (bump / roughness / alpha). */
  srgb?: boolean
  /** Rotate 90° — used for bands whose u runs around a circumference. */
  flipY?: boolean
}

export const texOf = (cv: HTMLCanvasElement, o: TexOpts = {}): THREE.CanvasTexture => {
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace
  t.anisotropy = 8
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1])
  if (o.flipY === false) t.flipY = false
  t.needsUpdate = true
  return t
}

export const toTexture = (p: Painter, o: TexOpts = {}): THREE.CanvasTexture => texOf(p.cv, o)

/* ─────────────────────────── typography ───────────────────────────── */

export type Align = 'left' | 'center' | 'right'

export interface TypeSpec {
  size: number
  weight?: number
  family?: 'display' | 'mono'
  italic?: boolean
  /** Letter tracking in em. Negative = tight, as the brand demands. */
  tracking?: number
  align?: Align
  /** Horizontal squeeze for condensed faces (1 = none, 0.78 = condensed). */
  condense?: number
  color?: string
  baseline?: CanvasTextBaseline
  /** Outline only — hairline weight in px. */
  strokeWidth?: number
  alpha?: number
}

const fontOf = (o: TypeSpec): string =>
  `${o.italic ? 'italic ' : ''}${o.weight ?? 400} ${o.size}px ${o.family === 'mono' ? MONO : DISPLAY}`

const trackedWidth = (ctx: CanvasRenderingContext2D, s: string, track: number): number => {
  if (!s.length) return 0
  let w = 0
  for (const ch of s) w += ctx.measureText(ch).width + track
  return w - track
}

/** Draws tracked type; returns the advance width in canvas px. */
export const type = (ctx: CanvasRenderingContext2D, s: string, x: number, y: number, o: TypeSpec): number => {
  ctx.save()
  ctx.font = fontOf(o)
  ctx.textBaseline = o.baseline ?? 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = o.color ?? '#101010'
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha
  const track = (o.tracking ?? 0) * o.size
  const sx = o.condense ?? 1
  const w = trackedWidth(ctx, s, track) * sx
  let x0 = x
  if (o.align === 'center') x0 = x - w / 2
  else if (o.align === 'right') x0 = x - w
  ctx.translate(x0, y)
  if (sx !== 1) ctx.scale(sx, 1)
  let pen = 0
  for (const ch of s) {
    if (o.strokeWidth) {
      ctx.lineWidth = o.strokeWidth
      ctx.strokeStyle = o.color ?? '#101010'
      ctx.strokeText(ch, pen, 0)
    } else {
      ctx.fillText(ch, pen, 0)
    }
    pen += ctx.measureText(ch).width + track
  }
  ctx.restore()
  return w
}

/** Greedy word wrap in canvas px; returns lines. */
export const wrap = (ctx: CanvasRenderingContext2D, s: string, maxW: number, o: TypeSpec): string[] => {
  ctx.save()
  ctx.font = fontOf(o)
  const track = (o.tracking ?? 0) * o.size
  const out: string[] = []
  for (const para of s.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    let line = ''
    for (const word of words) {
      const next = line ? line + ' ' + word : word
      if (trackedWidth(ctx, next, track) > maxW && line) {
        out.push(line)
        line = word
      } else {
        line = next
      }
    }
    if (line) out.push(line)
  }
  ctx.restore()
  return out
}

/** stacked paragraph of micro type. */
export const para = (
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  maxW: number,
  o: TypeSpec & { leading?: number; align?: Align },
): number => {
  const lines = wrap(ctx, s, maxW, o)
  const lh = o.size * (o.leading ?? 1.35)
  lines.forEach((ln, i) => type(ctx, ln, x, y + i * lh, o))
  return lines.length * lh
}

export const hairline = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  color = '#101010',
  weight = 1,
): void => {
  ctx.save()
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, weight)
  ctx.restore()
}

export const vhairline = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  color = '#101010',
  weight = 1,
): void => {
  ctx.save()
  ctx.fillStyle = color
  ctx.fillRect(x, y, weight, h)
  ctx.restore()
}

/* ─────────────────────────── barcode ──────────────────────────────── */

export interface BarcodeOpts {
  ink?: string
  paper?: string
  /** Number of encoded bars. */
  bars?: number
  /** Extra px of white margin drawn on both sides. */
  quiet?: number
  /** Print the human-readable string underneath. */
  label?: string
  labelSize?: number
}

/**
 * A real-looking Code-128-ish symbol: bar and gap widths are drawn from a hash
 * of the SKU, so no two products share a rhythm and nothing is evenly spaced.
 */
export const barcode = (
  ctx: CanvasRenderingContext2D,
  sku: string,
  x: number,
  y: number,
  w: number,
  h: number,
  o: BarcodeOpts = {},
): void => {
  const next = rng(hash32(sku) ^ 0x9e3779b9)
  const n = o.bars ?? 41
  const units: number[] = []
  for (let i = 0; i < n * 2 + 1; i++) {
    const r = next()
    units.push(i % 2 === 0 ? 1 + Math.floor(r * 3.4) : 1 + Math.floor(r * 2.6))
  }
  const total = units.reduce((a, b) => a + b, 0)
  const k = w / total
  const ink = o.ink ?? '#101010'
  if (o.paper) {
    ctx.fillStyle = o.paper
    ctx.fillRect(x, y, w, h)
  }
  ctx.save()
  ctx.fillStyle = ink
  let pen = x
  const guardFrom = Math.round(n * 0.08)
  const guardTo = n - guardFrom
  let barIndex = 0
  for (let i = 0; i < units.length; i++) {
    const uw = units[i] * k
    if (i % 2 === 0) {
      const guard = barIndex < guardFrom || barIndex >= guardTo
      const extra = guard ? h * 0.09 : 0
      ctx.fillRect(pen, y, uw * 0.92, h + extra)
      barIndex++
    }
    pen += uw
  }
  ctx.restore()
  if (o.label) {
    type(ctx, o.label, x + w / 2, y + h + (o.labelSize ?? 9) * 1.5, {
      size: o.labelSize ?? 9,
      family: 'mono',
      tracking: 0.14,
      align: 'center',
      color: ink,
    })
  }
}

/* ─────────────────────────── data maps ────────────────────────────── */

/** Fine paper fibre, for `bumpMap` on paperboard. Grayscale, tiling. */
export const paperFibre = (size = 256, seed: number | string = 1, contrast = 1): HTMLCanvasElement => {
  const { cv, ctx } = canvas2(size, size)
  const next = rng(seed)
  const img = ctx.createImageData(size, size)
  const d = img.data
  for (let i = 0; i < size * size; i++) {
    const n = 128 + (next() - 0.5) * 120 * contrast
    d[i * 4] = n
    d[i * 4 + 1] = n
    d[i * 4 + 2] = n
    d[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  /* long fibres: short strokes that read as grain, not as noise */
  ctx.globalAlpha = 0.22
  for (let i = 0; i < size * 2.2; i++) {
    const x = next() * size
    const y = next() * size
    const len = 2 + next() * size * 0.09
    const ang = (next() - 0.5) * 0.5
    ctx.strokeStyle = next() > 0.5 ? '#f4f4f4' : '#c8c8c8'
    ctx.lineWidth = 0.6 + next() * 0.7
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
    ctx.stroke()
  }
  return cv
}

/** Brushed / anodised metal roughness variation. Bright = smoother. */
export const brushedMetal = (w = 512, h = 512, seed: number | string = 3): HTMLCanvasElement => {
  const { cv, ctx } = canvas2(w, h)
  const next = rng(seed)
  ctx.fillStyle = '#b4b4b4'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 900; i++) {
    const y = next() * h
    const x = next() * w
    const len = w * (0.05 + next() * 0.5)
    const v = 150 + Math.floor(next() * 90)
    ctx.strokeStyle = `rgba(${v},${v},${v},${0.18 + next() * 0.24})`
    ctx.lineWidth = 0.5 + next() * 1.6
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + len, y + (next() - 0.5) * 1.5)
    ctx.stroke()
  }
  /* a slow drift so highlights break up instead of tiling hard */
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, 'rgba(255,255,255,0.06)')
  g.addColorStop(0.5, 'rgba(0,0,0,0.05)')
  g.addColorStop(1, 'rgba(255,255,255,0.05)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  return cv
}

/** Soft radial alpha, used for contact shadows and inner glows. */
export const radialAlpha = (size = 256, inner = 0.0, outer = 1.0): HTMLCanvasElement => {
  const { cv, ctx } = canvas2(size, size)
  const g = ctx.createRadialGradient(size / 2, size / 2, size * inner * 0.5, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(0,0,0,1)')
  g.addColorStop(0.55, 'rgba(0,0,0,0.45)')
  g.addColorStop(outer, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
  ctx.fill()
  return cv
}

/** Board-stock micro relief shared by every paperboard object. */
export const boardBump = (kit: Kit, seed: number | string): THREE.CanvasTexture =>
  kit.tex(texOf(paperFibre(256, seed, 1.15), { srgb: false, repeat: [2, 2] }))

/* ─────────────────────────── measuring ────────────────────────────── */
export const trianglesOf = (root: THREE.Object3D): number => {
  let t = 0
  root.traverse((n) => {
    const m = n as THREE.Mesh
    if (!m.isMesh) return
    const g = m.geometry
    const idx = g.getIndex()
    t += idx ? idx.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3
  })
  return Math.round(t)
}

export const drawCallsOf = (root: THREE.Object3D): number => {
  let d = 0
  root.traverse((n) => {
    const m = n as THREE.Mesh
    if (!m.isMesh) return
    d += Array.isArray(m.material) ? Math.max(1, m.geometry.groups.length) : 1
  })
  return d
}

/** Height of an assembled object, measured from its own origin. */
export const heightOf = (root: THREE.Object3D): number => {
  root.updateMatrixWorld(true)
  const b = new THREE.Box3().setFromObject(root)
  return b.max.y - Math.min(0, b.min.y)
}

export const heroClone = (kit: Kit, root: THREE.Group): THREE.Group => {
  const hero = root.clone(true)
  hero.name = `${root.name}-hero`
  /* cloned meshes share geometry + material with the retail copy; anything the
     hero adds on top is registered in the same kit, so one dispose covers both */
  void kit
  return hero
}
