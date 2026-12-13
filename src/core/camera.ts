/**
 * ABSURD GOODS® — CAMERA RIG
 *
 * A product photographer's camera: a 3/4 view from slightly above the subject,
 * a restricted orbit you can drag within the usable half of the studio, four
 * authored views and two object-frame moves. Every framing number is derived
 * from the subject's measured bounds at call time — the machine module can
 * change its proportions and the shots still compose.
 */
import * as THREE from 'three'
import gsap from 'gsap'
import type { CameraRig, ViewName } from '../types'
import { isPlausibleSubject, nominalSubjectBox, subjectBox } from './env'

export type RigAnchor = 'read' | 'pay'

export type CameraRigExtended = CameraRig & {
  /** Registers the machine root used by the machine-relative views. */
  setSubject(object: THREE.Object3D | null): void
  /** Registers the real display / keypad objects for the 'read' and 'pay' shots. */
  setAnchor(name: RigAnchor, object: THREE.Object3D | null): void
  /** Current framing, for HUD/debug readouts. */
  debug(): { azimuth: number; elevation: number; distance: number; fov: number }
  /** Releases pointer listeners. */
  dispose(): void
}

/* ── lens + composition constants ─────────────────────────────── */
/** Vertical fov ≈ 50 mm equivalent on a 16:9 frame. */
const FOV_OVERVIEW = 27
const FOV_INTRO_START = 30
const FOV_INTRO_HOLD = 26
const FOV_READ = 21
const FOV_PAY = 25
const FOV_CAMPAIGN = 20

/* overview framing: how much of the frame the subject may fill.
   0.88 of the viewport height is a hero with ~6% margins top and bottom;
   the 25% dolly-in from the previous 0.66 is what makes the vitrine legible. */
const PAD_W = 0.74
const PAD_H = 0.88

/* ── detail shots ──────────────────────────────────────────────
   A detail shot is a real push-in: the subject's own height sets the distance,
   the cabinet is allowed to crop out of frame, and the aim is solved so the
   machine's projected RIGHT EDGE lands inside DETAIL_RIGHT_EDGE of the viewport.
   That keeps the HUD's selection column (x ≥ 1230 px at 1600) on clean studio
   backdrop instead of printing type over brushed steel. */
/** Fraction of the viewport height a selected product spans (≈140 px @1000). */
const DETAIL_SUBJECT_FILL = 0.155
/** Fraction of the viewport height an authored region (vitrine, keypad) spans. */
const DETAIL_REGION_FILL = 0.78
/** Where the cabinet's projected right edge must land during a detail shot. */
const DETAIL_RIGHT_EDGE = 0.749
/** Floor for a subject's half-height, so tiny objects don't fly the camera in. */
const DETAIL_MIN_HALF = 0.055
/** The selected product must never read smaller than this in the frame. */
const DETAIL_MIN_PX = 150

/* The HUD's top and bottom bands in CSS pixels: the cabinet's projected box must
   stay inside them, so the interface never prints over the machine. */
const SAFE_TOP_PX = 110
const SAFE_BOTTOM_PX = 80

const AZ_DEFAULT = THREE.MathUtils.degToRad(25)
const EL_DEFAULT = THREE.MathUtils.degToRad(11)

/* orbit envelope, relative to the default elevation */
const AZ_LIMIT = THREE.MathUtils.degToRad(28)
const EL_UP = THREE.MathUtils.degToRad(12)
const EL_DOWN = THREE.MathUtils.degToRad(18)

/* pointer feel */
const SENS_AZ = 0.0032
const SENS_EL = 0.0022
const DAMP = 11
const INERTIA_DAMP = 3.4

const MIN_FOV = 12
const MAX_FOV = 60

interface Goal {
  az: number
  el: number
  dist: number
  fov: number
  target: THREE.Vector3
}

const reducedMotion = (): boolean => {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export const createCameraRig = (camera: THREE.PerspectiveCamera): CameraRigExtended => {
  const calm = reducedMotion()

  /* ── live + goal state (no allocations per frame) ───────────── */
  const goalTarget = new THREE.Vector3(0, 1.15, 0)
  const liveTarget = goalTarget.clone()
  const goal = { az: AZ_DEFAULT, el: EL_DEFAULT, dist: 6.4, fov: FOV_OVERVIEW }
  const live = { az: goal.az, el: goal.el, dist: goal.dist, fov: camera.fov || FOV_OVERVIEW }

  const tmpV = new THREE.Vector3()
  const tmpBox = new THREE.Box3()
  const tmpSphere = new THREE.Sphere()
  const tmpSize = new THREE.Vector3()

  let tween: gsap.core.Tween | null = null
  let tweening = false
  let resolveActive: (() => void) | null = null
  let disposed = false

  let explicitSubject: THREE.Object3D | null = null
  let resolvedSubject = false
  let lastResolve = -1e9
  let viewIssued = false
  let userTouched = false

  const anchors: Record<RigAnchor, THREE.Object3D | null> = { read: null, pay: null }

  /* ── framing maths ──────────────────────────────────────────── */
  const tanV = (fov: number): number => Math.tan(THREE.MathUtils.degToRad(fov) * 0.5)
  const limitingTan = (fov: number): number => {
    const v = tanV(fov)
    return Math.min(v, v * Math.max(camera.aspect, 0.2))
  }

  /** Distance at which a half-height/half-width box fills `pad` of the frame. */
  const fitDistance = (halfW: number, halfH: number, fov: number, padW: number, padH: number): number => {
    const v = tanV(fov)
    const h = v * Math.max(camera.aspect, 0.2)
    const dV = halfH / Math.max(1e-4, padH * v)
    const dH = halfW / Math.max(1e-4, padW * h)
    return Math.max(dV, dH, 0.4)
  }

  /** Distance at which a sphere of radius r fills `pad` of the frame. */
  const sphereDistance = (r: number, fov: number, pad: number): number =>
    Math.max(0.35, r / Math.max(1e-4, pad * limitingTan(fov)))

  /**
   * Minimum camera distance for a detail shot: the cabinet's projected width
   * must stay under CABINET_WIDTH_MAX of the viewport, otherwise the machine
   * overflows and the HUD prints on top of it. Distances are measured from the
   * camera to the machine centre, so the triangle inequality
   * (|P−C| ≥ d − |target−C|) turns into a small, always-safe offset.
   */
  /* ── detail-shot composition ────────────────────────────────── */

  /** Distance at which a world height of `2*half` spans `fill` of the viewport. */
  const fillDistance = (half: number, fill: number, fov: number): number =>
    Math.max(0.45, half / Math.max(1e-4, fill * tanV(fov)))

  /** A world box for an authored front region (vitrine, keypad, chute). */
  const regionBox = (r: { target: THREE.Vector3; halfW: number; halfH: number }): THREE.Box3 =>
    new THREE.Box3(
      new THREE.Vector3(r.target.x - r.halfW, r.target.y - r.halfH, r.target.z),
      new THREE.Vector3(r.target.x + r.halfW, r.target.y + r.halfH, r.target.z),
    )

  /**
   * Aim solve for a detail shot: walks the probe camera and slides the aim along
   * the camera's right axis until the machine's right edge lands on the detail
   * column boundary. Perspective couples the shift to the distance, hence
   * passes. The total slide is budgeted so the subject itself never leaves the
   * left of the frame, and the aim never travels back to the right (which would
   * push the cabinet over the selection column).
   */
  /** Preferred horizontal composition for the selected subject. */
  const DETAIL_SUBJECT_X = 0.115
  /** Fallback: slide the subject to the left margin only when the push-in
      would otherwise be eaten by the type column. */
  const DETAIL_SUBJECT_X_MIN = 0.06

  /** Canvas pixel width, read from the same hook as `viewportHeight`. */
  const viewportWidth = (): number => {
    const parent = camera.parent as (THREE.Object3D & { userData?: Record<string, unknown> }) | null
    const hook = parent?.userData?.['__stage'] as { canvas?: HTMLCanvasElement } | undefined
    const w = hook?.canvas?.clientWidth ?? 0
    return w > 0 ? w : 1600
  }

  /**
   * Furthest-right screen x, in pixels, of the cabinet as seen from `aim`.
   * Corners behind the near plane are skipped — projecting them returns
   * mirrored garbage that would otherwise veto every close shot.
   */
  const cabinetRightPx = (aim: THREE.Vector3, az: number, el: number, fov: number, dist: number): number => {
    const box = subjectBounds()
    if (box.isEmpty()) return -Infinity
    const cosEl = Math.cos(el)
    /* a convex box hides exactly the corner that sits on the far side of BOTH
       camera-facing faces; measuring it would overstate the silhouette */
    const centre = box.getCenter(new THREE.Vector3())
    const sideX = Math.sin(az)
    const sideZ = Math.cos(az)
    probeCam.fov = fov
    probeCam.aspect = Math.max(camera.aspect, 0.2)
    probeCam.updateProjectionMatrix()
    probeCam.position.set(
      aim.x + dist * Math.sin(az) * cosEl,
      aim.y + dist * Math.sin(el),
      aim.z + dist * Math.cos(az) * cosEl,
    )
    probeCam.lookAt(aim)
    probeCam.updateMatrixWorld()
    const forward = probeCam.getWorldDirection(new THREE.Vector3())
    const rel = new THREE.Vector3()
    loadCorners(box)
    let maxX = -Infinity
    for (const c of boxCorners) {
      const ox = c.x - centre.x
      const oz = c.z - centre.z
      const farX = Math.abs(sideX) > 0.05 && Math.sign(ox) !== Math.sign(sideX)
      const farZ = Math.abs(sideZ) > 0.05 && Math.sign(oz) !== Math.sign(sideZ)
      if (farX && farZ) continue
      if (rel.subVectors(c, probeCam.position).dot(forward) < 0.06) continue
      probeNdc.copy(c).project(probeCam)
      if (probeNdc.x > maxX) maxX = probeNdc.x
    }
    if (!Number.isFinite(maxX)) return -Infinity
    return ((maxX + 1) / 2) * viewportWidth()
  }

  /**
   * A detail goal. The subject's own height asks for the push-in; the cabinet's
   * projected right edge is what may veto it. The distance is bisected until the
   * machine clears the HUD's selection column, so the type always lands on
   * studio backdrop, while the subject stays pinned left of centre.
   */
  const detailGoal = (
    centre: THREE.Vector3,
    az: number,
    el: number,
    fov: number,
    fill: number,
    half: number,
  ): Goal => {
    const width = viewportWidth()
    const height = viewportHeight()
    const tanH = Math.max(1e-4, tanV(fov) * Math.max(camera.aspect, 0.2))
    const tanHalf = tanV(fov)
    const aimAt = (subjectX: number, d: number): THREE.Vector3 => {
      const shift = (0.5 - subjectX) * 2 * d * tanH
      return new THREE.Vector3(centre.x + Math.cos(az) * shift, centre.y, centre.z - Math.sin(az) * shift)
    }
    /** Smallest distance that keeps the machine clear of the type column. */
    const solveDist = (subjectX: number): number => {
      const clears = (d: number): boolean =>
        cabinetRightPx(aimAt(subjectX, d), az, el, fov, d) <= DETAIL_RIGHT_EDGE * width
      let dist = fillDistance(half, fill, fov)
      if (clears(dist)) return dist
      let lo = dist
      let hi = dist * 3.5
      if (clears(hi)) {
        for (let i = 0; i < 12; i++) {
          const mid = (lo + hi) * 0.5
          if (clears(mid)) hi = mid
          else lo = mid
        }
        return hi
      }
      return hi
    }
    const pxHeight = (d: number): number => (half / Math.max(1e-4, d * tanHalf)) * height
    /* keep the subject composed inside the left third when that still buys
       DETAIL_MIN_PX; slide it to the margin only to rescue the size */
    let subjectX = DETAIL_SUBJECT_X
    let dist = solveDist(subjectX)
    if (pxHeight(dist) < DETAIL_MIN_PX) {
      const tight = solveDist(DETAIL_SUBJECT_X_MIN)
      if (pxHeight(tight) > pxHeight(dist)) {
        subjectX = DETAIL_SUBJECT_X_MIN
        dist = tight
      }
    }
    allowClose(dist)
    return { az, el, dist, fov, target: aimAt(subjectX, dist) }
  }

  /** Detail shots live closer than the overview's orbit floor allows. */
  const allowClose = (dist: number): void => {
    distMin = Math.min(distMin, Math.max(0.5, dist * 0.85))
  }

  /** The real thing in the scene, or null while nothing frameable exists. */
  const discoverSubject = (): THREE.Box3 | null => {
    if (explicitSubject) {
      const box = new THREE.Box3().setFromObject(explicitSubject)
      return isPlausibleSubject(box) ? box : null
    }
    const parent = camera.parent
    if (parent && (parent as THREE.Scene).isScene) {
      const box = subjectBox(parent as THREE.Scene)
      return isPlausibleSubject(box) ? box : null
    }
    return null
  }

  const subjectBounds = (): THREE.Box3 => discoverSubject() ?? nominalSubjectBox()

  const objectBounds = (object: THREE.Object3D): THREE.Box3 => {
    object.updateWorldMatrix(true, true)
    return new THREE.Box3().setFromObject(object)
  }

  /* ── view intents, all measured from live geometry ──────────── */
  /**
   * Fits the cabinet's projected box inside the HUD's top/bottom bands.
   * The band is derived from real pixel limits and the canvas height, so the
   * same rule holds at 1600x1000 and 1024x768. Distance is scaled until the
   * projected height fits, then the aim is nudged vertically until the box is
   * centred in the band. Three passes because the aim shift changes the view.
   */
  const probeCam = new THREE.PerspectiveCamera(27, 1, 0.08, 160)
  const probeNdc = new THREE.Vector3()
  const boxCorners: THREE.Vector3[] = Array.from({ length: 8 }, () => new THREE.Vector3())

  const loadCorners = (box: THREE.Box3): void => {
    let i = 0
    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          boxCorners[i].set(
            xi ? box.max.x : box.min.x,
            yi ? box.max.y : box.min.y,
            zi ? box.max.z : box.min.z,
          )
          i += 1
        }
      }
    }
  }

  const viewportHeight = (): number => {
    const parent = camera.parent as (THREE.Object3D & { userData?: Record<string, unknown> }) | null
    const hook = parent?.userData?.['__stage'] as { canvas?: HTMLCanvasElement } | undefined
    const h = hook?.canvas?.clientHeight ?? 0
    return h > 0 ? h : 1000
  }

  const fitSafeVertical = (g: Goal): Goal => {
    const box = subjectBounds()
    if (box.isEmpty()) return g
    const h = viewportHeight()
    const topN = 1 - (2 * SAFE_TOP_PX) / h
    const botN = -1 + (2 * SAFE_BOTTOM_PX) / h
    const band = topN - botN
    if (band <= 0.05) return g
    loadCorners(box)
    const centreN = (topN + botN) / 2
    const tanHalf = tanV(g.fov)
    const posX = Math.sin(g.az)
    const posZ = Math.cos(g.az)
    const cosEl = Math.cos(g.el)
    probeCam.fov = g.fov
    probeCam.aspect = Math.max(camera.aspect, 0.2)
    let dist = g.dist
    const target = g.target.clone()
    for (let pass = 0; pass < 3; pass++) {
      probeCam.position.set(
        target.x + dist * posX * cosEl,
        target.y + dist * Math.sin(g.el),
        target.z + dist * posZ * cosEl,
      )
      probeCam.lookAt(target)
      probeCam.updateMatrixWorld()
      probeCam.updateProjectionMatrix()
      let ymin = Infinity
      let ymax = -Infinity
      for (let i = 0; i < 8; i++) {
        probeNdc.copy(boxCorners[i]).project(probeCam)
        if (probeNdc.y < ymin) ymin = probeNdc.y
        if (probeNdc.y > ymax) ymax = probeNdc.y
      }
      const height = ymax - ymin
      if (height > band) dist *= (height / band) * 1.002
      target.y += ((ymin + ymax) / 2 - centreN) * dist * tanHalf
    }
    return { az: g.az, el: g.el, dist: Math.max(0.4, dist), fov: g.fov, target }
  }

  const intentOverview = (): Goal => {
    const box = subjectBounds()
    const size = box.getSize(tmpSize)
    const centre = box.getCenter(new THREE.Vector3())
    const dist = fitDistance(Math.hypot(size.x, size.z) * 0.5, size.y * 0.5, FOV_OVERVIEW, PAD_W, PAD_H)
    return fitSafeVertical({
      az: AZ_DEFAULT,
      el: EL_DEFAULT,
      dist,
      fov: FOV_OVERVIEW,
      target: centre.clone().add(tmpV.set(0, size.y * 0.015, 0)),
    })
  }

  const intentIntroStart = (): Goal => {
    const base = intentOverview()
    return {
      az: base.az - THREE.MathUtils.degToRad(15),
      el: base.el - THREE.MathUtils.degToRad(7),
      dist: base.dist * 1.42,
      fov: FOV_INTRO_START,
      target: base.target.clone(),
    }
  }

  const intentIntroHold = (): Goal => {
    const base = intentOverview()
    return {
      az: base.az - THREE.MathUtils.degToRad(2),
      el: base.el - THREE.MathUtils.degToRad(1),
      dist: base.dist * 1.06,
      fov: FOV_INTRO_HOLD,
      target: base.target.clone(),
    }
  }

  /** A sub-region of the subject's front face, in fractions of its bounds. */
  const frontRegion = (
    fx: number,
    fy: number,
    hw: number,
    hh: number,
  ): { target: THREE.Vector3; halfW: number; halfH: number; depth: number } => {
    const box = subjectBounds()
    const size = box.getSize(new THREE.Vector3())
    const centre = box.getCenter(new THREE.Vector3())
    return {
      target: new THREE.Vector3(centre.x + size.x * fx, box.min.y + size.y * fy, box.max.z),
      halfW: Math.max(0.06, size.x * hw),
      halfH: Math.max(0.06, size.y * hh),
      depth: size.z,
    }
  }

  const intentRead = (): Goal => {
    const fov = FOV_READ
    const region = frontRegion(0, 0.685, 0.33, 0.2)
    const box = anchors.read ? objectBounds(anchors.read) : regionBox(region)
    const size = box.isEmpty() ? new THREE.Vector3(0.4, 0.4, 0.1) : box.getSize(new THREE.Vector3())
    const centre = box.isEmpty() ? region.target.clone() : box.getCenter(new THREE.Vector3())
    const az = AZ_DEFAULT - THREE.MathUtils.degToRad(8)
    const el = EL_DEFAULT - THREE.MathUtils.degToRad(6)
    return detailGoal(centre, az, el, fov, DETAIL_REGION_FILL, Math.max(size.y * 0.5, DETAIL_MIN_HALF))
  }

  const intentPay = (): Goal => {
    const fov = FOV_PAY
    const region = frontRegion(0.24, 0.36, 0.16, 0.13)
    const box = anchors.pay ? objectBounds(anchors.pay) : regionBox(region)
    const size = box.isEmpty() ? new THREE.Vector3(0.3, 0.3, 0.1) : box.getSize(new THREE.Vector3())
    const centre = box.isEmpty() ? region.target.clone() : box.getCenter(new THREE.Vector3())
    const az = AZ_DEFAULT - THREE.MathUtils.degToRad(13)
    const el = EL_DEFAULT - THREE.MathUtils.degToRad(5)
    return detailGoal(centre, az, el, fov, DETAIL_REGION_FILL, Math.max(size.y * 0.5, DETAIL_MIN_HALF))
  }

  const intentFor = (view: ViewName): Goal => {
    switch (view) {
      case 'intro':
        return intentIntroHold()
      case 'read':
        return intentRead()
      case 'pay':
        return intentPay()
      default:
        return intentOverview()
    }
  }

  let lastIntent: (() => Goal) | null = intentOverview

  /* ── applying state to the camera ───────────────────────────── */
  const place = (): void => {
    const cp = Math.cos(live.el)
    tmpV.set(
      liveTarget.x + live.dist * Math.sin(live.az) * cp,
      liveTarget.y + live.dist * Math.sin(live.el),
      liveTarget.z + live.dist * Math.cos(live.az) * cp,
    )
    /* never let the camera end up under the floor */
    if (tmpV.y < 0.22) tmpV.y = 0.22
    camera.position.copy(tmpV)
    camera.lookAt(liveTarget)
    if (Math.abs(camera.fov - live.fov) > 1e-4) {
      camera.fov = live.fov
      camera.updateProjectionMatrix()
    }
  }

  const snapTo = (g: Goal): void => {
    goal.az = g.az
    goal.el = g.el
    goal.dist = g.dist
    goal.fov = g.fov
    goalTarget.copy(g.target)
    live.az = g.az
    live.el = g.el
    live.dist = g.dist
    live.fov = g.fov
    liveTarget.copy(g.target)
    place()
  }

  const cancelActive = (): void => {
    if (tween) {
      tween.kill()
      tween = null
    }
    tweening = false
    const done = resolveActive
    resolveActive = null
    if (done) done()
  }

  const moveTo = (g: Goal, duration: number, ease: string): Promise<void> => {
    cancelActive()
    const from = {
      az: live.az,
      el: live.el,
      dist: live.dist,
      fov: live.fov,
      tx: liveTarget.x,
      ty: liveTarget.y,
      tz: liveTarget.z,
    }
    goal.az = from.az
    goal.el = from.el
    goal.dist = from.dist
    goal.fov = from.fov
    goalTarget.copy(liveTarget)

    return new Promise<void>((resolve) => {
      resolveActive = resolve
      tweening = true
      const apply = (): void => {
        goal.az = from.az
        goal.el = from.el
        goal.dist = from.dist
        goal.fov = from.fov
        goalTarget.set(from.tx, from.ty, from.tz)
        live.az = from.az
        live.el = from.el
        live.dist = from.dist
        live.fov = from.fov
        liveTarget.set(from.tx, from.ty, from.tz)
        place()
      }
      tween = gsap.to(from, {
        az: g.az,
        el: g.el,
        dist: g.dist,
        fov: g.fov,
        tx: g.target.x,
        ty: g.target.y,
        tz: g.target.z,
        duration: calm ? 0.001 : Math.max(0.05, duration),
        ease,
        overwrite: true,
        onUpdate: apply,
        onComplete: () => {
          tweening = false
          tween = null
          const done = resolveActive
          resolveActive = null
          if (done) done()
        },
      })
      apply()
    })
  }

  /* ── orbit input ───────────────────────────────────────────── */
  let orbitOn = false
  let canvasEl: HTMLCanvasElement | null = null
  const pointers = new Map<number, { x: number; y: number }>()
  let dragging = false
  let lastX = 0
  let lastY = 0
  let lastT = 0
  let azVel = 0
  let elVel = 0
  let pinchStart = 0
  let pinchDist = 0
  let distMin = 3
  let distMax = 12

  const resolveCanvas = (): HTMLCanvasElement | null => {
    const parent = camera.parent as (THREE.Object3D & { userData?: Record<string, unknown> }) | null
    const hook = parent?.userData?.['__stage'] as { canvas?: HTMLCanvasElement } | undefined
    if (hook?.canvas) return hook.canvas
    const byId = document.getElementById('stage')
    if (byId instanceof HTMLCanvasElement) return byId
    const any = document.querySelector('canvas')
    return any instanceof HTMLCanvasElement ? any : null
  }

  const clampOrbit = (): void => {
    const azMin = AZ_DEFAULT - AZ_LIMIT
    const azMax = AZ_DEFAULT + AZ_LIMIT
    const elMin = EL_DEFAULT - EL_DOWN
    const elMax = EL_DEFAULT + EL_UP
    if (goal.az < azMin) { goal.az = azMin; azVel = 0 }
    if (goal.az > azMax) { goal.az = azMax; azVel = 0 }
    if (goal.el < elMin) { goal.el = elMin; elVel = 0 }
    if (goal.el > elMax) { goal.el = elMax; elVel = 0 }
    if (goal.dist < distMin) goal.dist = distMin
    if (goal.dist > distMax) goal.dist = distMax
  }

  const refreshDistLimits = (): void => {
    const box = subjectBounds()
    const size = box.getSize(tmpSize)
    const fit = fitDistance(Math.hypot(size.x, size.z) * 0.5, size.y * 0.5, FOV_OVERVIEW, PAD_W, PAD_H)
    distMin = Math.max(0.8, fit * 0.6)
    distMax = Math.max(distMin + 0.5, fit * 1.85)
  }

  const onPointerDown = (e: PointerEvent): void => {
    if (!orbitOn) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    cancelActive()
    userTouched = true
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    canvasEl?.setPointerCapture?.(e.pointerId)
    dragging = true
    lastX = e.clientX
    lastY = e.clientY
    lastT = performance.now()
    azVel = 0
    elVel = 0
    if (pointers.size === 2) {
      const pts = [...pointers.values()]
      pinchStart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      pinchDist = goal.dist
    }
  }

  const onPointerMove = (e: PointerEvent): void => {
    if (!orbitOn) return
    if (!pointers.has(e.pointerId)) return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointers.size >= 2) {
      const pts = [...pointers.values()]
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      if (pinchStart > 1 && d > 1) {
        goal.dist = THREE.MathUtils.clamp(pinchDist * (pinchStart / d), distMin, distMax)
      }
      return
    }

    if (!dragging) return
    const now = performance.now()
    const dt = Math.max(0.001, (now - lastT) / 1000)
    const dx = e.clientX - lastX
    const dy = e.clientY - lastY
    lastX = e.clientX
    lastY = e.clientY
    lastT = now

    goal.az -= dx * SENS_AZ
    goal.el += dy * SENS_EL
    azVel = THREE.MathUtils.lerp(azVel, (-dx * SENS_AZ) / dt, 0.4)
    elVel = THREE.MathUtils.lerp(elVel, (dy * SENS_EL) / dt, 0.4)
    clampOrbit()
  }

  const onPointerUp = (e: PointerEvent): void => {
    if (!pointers.has(e.pointerId)) return
    pointers.delete(e.pointerId)
    canvasEl?.releasePointerCapture?.(e.pointerId)
    if (pointers.size === 0) {
      dragging = false
      if (calm) {
        azVel = 0
        elVel = 0
      }
    }
    if (pointers.size < 2) pinchStart = 0
  }

  const onWheel = (e: WheelEvent): void => {
    if (!orbitOn) return
    e.preventDefault()
    cancelActive()
    userTouched = true
    const factor = Math.exp(THREE.MathUtils.clamp(e.deltaY, -240, 240) * 0.0013)
    goal.dist = THREE.MathUtils.clamp(goal.dist * factor, distMin, distMax)
  }

  const onContextMenu = (e: Event): void => {
    if (orbitOn) e.preventDefault()
  }

  const attach = (): void => {
    canvasEl = resolveCanvas()
    if (!canvasEl) return
    canvasEl.style.touchAction = 'none'
    canvasEl.addEventListener('pointerdown', onPointerDown)
    canvasEl.addEventListener('pointermove', onPointerMove)
    canvasEl.addEventListener('pointerup', onPointerUp)
    canvasEl.addEventListener('pointercancel', onPointerUp)
    canvasEl.addEventListener('pointerleave', onPointerUp)
    canvasEl.addEventListener('wheel', onWheel, { passive: false })
    canvasEl.addEventListener('contextmenu', onContextMenu)
  }

  const detach = (): void => {
    const el = canvasEl
    if (!el) return
    el.style.touchAction = ''
    el.removeEventListener('pointerdown', onPointerDown)
    el.removeEventListener('pointermove', onPointerMove)
    el.removeEventListener('pointerup', onPointerUp)
    el.removeEventListener('pointercancel', onPointerUp)
    el.removeEventListener('pointerleave', onPointerUp)
    el.removeEventListener('wheel', onWheel)
    el.removeEventListener('contextmenu', onContextMenu)
    canvasEl = null
  }

  /* ── public API ────────────────────────────────────────────── */
  const setOrbitEnabled = (on: boolean): void => {
    if (on === orbitOn) return
    orbitOn = on
    if (on) {
      refreshDistLimits()
      attach()
      const g = goal
      g.dist = THREE.MathUtils.clamp(g.dist, distMin, distMax)
    } else {
      detach()
      pointers.clear()
      dragging = false
      azVel = 0
      elVel = 0
    }
  }

  const goTo = (view: ViewName, opts?: { duration?: number }): Promise<void> => {
    const duration = opts?.duration ?? (view === 'intro' ? 1.8 : 1.35)
    viewIssued = true
    if (view === 'intro') {
      /* the opening shot cuts in wide and low, then settles */
      lastIntent = intentIntroHold
      snapTo(intentIntroStart())
      return moveTo(intentIntroHold(), Math.max(0.9, duration), 'power3.inOut')
    }
    lastIntent = () => intentFor(view)
    refreshDistLimits()
    return moveTo(intentFor(view), Math.max(0.4, duration), 'power3.inOut')
  }

  const focusOn = (
    object: THREE.Object3D,
    opts?: { duration?: number; padding?: number; azimuth?: number; elevation?: number },
  ): Promise<void> => {
    const box = objectBounds(object)
    if (box.isEmpty()) return Promise.resolve()
    box.getSize(tmpSize)
    const centre = box.getCenter(new THREE.Vector3())
    const fov = FOV_OVERVIEW
    /* the subject's own height asks for the distance — this is the push-in.
       `padding` is read as an explicit fill fraction (e.g. the chute cockpit
       wants a wider subject box than a single product). */
    const half = Math.max(tmpSize.y * 0.5, DETAIL_MIN_HALF)
    const fill =
      opts?.padding === undefined ? DETAIL_SUBJECT_FILL : THREE.MathUtils.clamp(opts.padding, 0.04, 0.7)
    /* a more frontal angle than the overview: the machine's silhouette is
       narrower, so more of the frame is vitrine and less is side panel */
    const az = opts?.azimuth ?? AZ_DEFAULT - THREE.MathUtils.degToRad(12)
    const el = opts?.elevation ?? EL_DEFAULT + THREE.MathUtils.degToRad(3)
    lastIntent = null
    const g = detailGoal(centre, az, el, fov, fill, half)
    return moveTo(g, Math.max(0.35, opts?.duration ?? 1.4), 'power3.inOut')
  }

  const campaignFrame = (object: THREE.Object3D, opts?: { duration?: number }): Promise<void> => {
    const box = objectBounds(object)
    if (box.isEmpty()) return Promise.resolve()
    box.getBoundingSphere(tmpSphere)
    const radius = Math.max(0.02, tmpSphere.radius)
    const g: Goal = {
      /* 3/4 hero angle, camera a touch above the object's eye line */
      az: AZ_DEFAULT + THREE.MathUtils.degToRad(2),
      el: EL_DEFAULT + THREE.MathUtils.degToRad(4),
      dist: Math.max(radius * 1.2, sphereDistance(radius, FOV_CAMPAIGN, 0.44)),
      fov: FOV_CAMPAIGN,
      target: tmpSphere.center.clone(),
    }
    lastIntent = null
    return moveTo(g, Math.max(0.5, opts?.duration ?? 1.5), 'expo.out')
  }

  const update = (dt: number): void => {
    if (disposed) return
    const step = Math.min(Math.max(dt, 0), 0.1)

    /* one settlement pass: the machine may land in the scene after us */
    if (!resolvedSubject && !viewIssued) {
      const now = performance.now()
      if (now - lastResolve > 300) {
        lastResolve = now
        const found = discoverSubject()
        if (found) {
          resolvedSubject = true
          refreshDistLimits()
          if (!tweening && !dragging && !userTouched) snapTo(intentOverview())
        }
      }
    }

    if (!tweening && !dragging && (Math.abs(azVel) > 1e-4 || Math.abs(elVel) > 1e-4)) {
      goal.az += azVel * step
      goal.el += elVel * step
      clampOrbit()
      const decay = Math.exp(-step * INERTIA_DAMP)
      azVel *= decay
      elVel *= decay
    }

    if (tweening) {
      /* the tween already writes live; nothing to damp */
      place()
      return
    }

    const k = 1 - Math.exp(-step * DAMP)
    const dAz = ((goal.az - live.az + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
    live.az += dAz * k
    live.el += (goal.el - live.el) * k
    live.dist += (goal.dist - live.dist) * k
    live.fov +=
      (THREE.MathUtils.clamp(goal.fov, MIN_FOV, MAX_FOV) - live.fov) * k
    liveTarget.lerp(goalTarget, k)
    place()
  }

  const resize = (): void => {
    refreshDistLimits()
    if (!lastIntent || tweening) {
      place()
      return
    }
    const g = lastIntent()
    goal.dist = g.dist
    goal.fov = g.fov
    goalTarget.copy(g.target)
    live.dist = g.dist
    live.fov = g.fov
    liveTarget.copy(g.target)
    place()
  }

  /* initial shot: the machine-relative default, from contract dimensions */
  refreshDistLimits()
  snapTo(intentOverview())

  return {
    camera,
    update,
    goTo,
    focusOn,
    campaignFrame,
    setOrbitEnabled,
    resize,
    setSubject: (object) => {
      explicitSubject = object
      resolvedSubject = false
      refreshDistLimits()
      if (lastIntent) snapTo(lastIntent())
    },
    setAnchor: (name, object) => {
      anchors[name] = object
    },
    debug: () => ({
      azimuth: THREE.MathUtils.radToDeg(live.az),
      elevation: THREE.MathUtils.radToDeg(live.el),
      distance: live.dist,
      fov: live.fov,
    }),
    dispose: () => {
      disposed = true
      cancelActive()
      detach()
    },
  }
}
