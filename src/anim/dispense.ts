/**
 * The dispense sequence — the moment the machine actually works.
 *
 * FROZEN SIGNATURE. `src/app.ts` calls `runDispense` and must never be blocked
 * by it: the promise always resolves, and the product is always left resting in
 * the tray with a sane transform, whatever happens inside.
 *
 * Choreography, in machine-local space (metres):
 *
 *   scan    the column takes the load: 3 mm of settle, nothing moves
 *   motor   the helix coil turns exactly one pitch (2π) on a torque-build /
 *           constant-velocity-with-judder / hard-stop profile; the product is
 *           driven forward with the thread that carries it
 *   release the thread lets go — the product tips past its rest face
 *   fall    ballistic: y = y₀ − ½gt², T = √(2h/g) for the real shelf-to-tray
 *           distance, with a constant horizontal drift (a parabola, not a float)
 *           and a slow tumble; a corner touches down first
 *   impact  hard stop, ~6 % squash, one counter-bounce ≤ 6 % of the drop
 *   door    the hatch swings out with a sub-2° overshoot and settles
 *   ready   product re-parented under the machine root at the tray
 */
import gsap from 'gsap'
import * as THREE from 'three'
import type { AudioBus, VendingMachine } from '../types'

export type DispenseBeat =
  | 'scan'
  | 'motor'
  | 'release'
  | 'fall'
  | 'impact'
  | 'door'
  | 'ready'

export interface DispenseOptions {
  machine: VendingMachine
  /** The product instance currently resting on the shelf. */
  product: THREE.Object3D
  /** Machine-local shelf/slot the product came from. */
  slot: { shelf: 0 | 1 | 2; slot: 0 | 1 | 2 }
  audio: AudioBus
  /** Where the product lands (machine-local). Defaults to `machine.trayAnchor`. */
  trayAnchor?: THREE.Vector3
  /** Fired at each mechanical beat so the app can drive LCD / HUD state. */
  onBeat?: (beat: DispenseBeat) => void
  /** Hard cap. The sequence must resolve by then regardless of state. */
  timeoutMs?: number
}

export interface DispenseResult {
  /** The product, re-parented under the machine root at the tray. */
  product: THREE.Object3D
  /** World-space resting position of the product's base centre. */
  trayWorld: THREE.Vector3
}

/* ─────────────────────────── constants ─────────────────────────── */

const BEATS: readonly DispenseBeat[] = ['scan', 'motor', 'release', 'fall', 'impact', 'door', 'ready']

/** Mirrors `COIL_PITCH` in machine.ts: one full turn advances one product pitch. */
const COIL_PITCH = 0.11

/** Tilt the product picks up as the thread releases it. */
const TIP_ANGLE = 0.13
/** Free-fall tumble — a slow forward pitch, not a spin. */
const TUMBLE_ANGLE = 0.55
/** Mostly +X: the product tips out of the machine as it drops. */
const TUMBLE_AXIS = new THREE.Vector3(0.94, 0.08, 0.33).normalize()

interface Timing {
  readonly scan: number
  readonly motor: number
  readonly tip: number
  readonly impact: number
  readonly door: number
  /** Effective gravity — raised under reduced motion so the fall stays physical but brief. */
  readonly g: number
}

const TIMING: Timing = { scan: 0.14, motor: 0.9, tip: 0.045, impact: 0.18, door: 0.38, g: 9.81 }
/** Reduced motion keeps every beat of the sequence, it just runs the machine faster. */
const TIMING_REDUCED: Timing = {
  scan: 0.07,
  motor: 0.43,
  tip: 0.024,
  impact: 0.09,
  door: 0.19,
  g: 9.81 * 2.8,
}

/* ─────────────────────────── easings ─────────────────────────── */

/**
 * The coil's angular profile, integrated once into a monotone table:
 * torque build (creep) → the thread bites → near-constant velocity with a fine
 * step judder (the solenoid pulsing the stepper) → a hard stop. No overshoot,
 * no bounce: an electric stepper does not spring back.
 */
const buildMotorEase = (): ((p: number) => number) => {
  const N = 320
  const v = new Float32Array(N + 1)
  for (let i = 0; i <= N; i++) {
    const p = i / N
    let s: number
    if (p < 0.15) s = 0.05 // torque builds, the rotor creeps
    else if (p < 0.235) s = 0.05 + 0.95 * ((p - 0.15) / 0.085) // first thread bites
    else if (p < 0.9) s = 1 + 0.085 * Math.sin(p * 46) // constant, with step judder
    else if (p < 0.955) s = 1 - 0.98 * ((p - 0.9) / 0.055) // hard stop
    else s = 0.02
    v[i] = s
  }
  const cum = new Float32Array(N + 1)
  let acc = 0
  for (let i = 1; i <= N; i++) {
    acc += ((v[i - 1] + v[i]) * 0.5) / N
    cum[i] = acc
  }
  for (let i = 0; i <= N; i++) cum[i] /= acc
  cum[N] = 1
  return (p: number): number => {
    const x = Math.min(1, Math.max(0, p)) * N
    const i = Math.min(N - 1, Math.floor(x))
    return cum[i] + (cum[i + 1] - cum[i]) * (x - i)
  }
}
const motorEase = buildMotorEase()

/**
 * Hatch: leaves the seal fast, runs stiff, then settles on its stop with a
 * ~0.4° overshoot (well under the 2° budget) and comes back.
 */
const doorEase = (p: number): number => {
  const base = 1 - Math.pow(1 - p, 3)
  return base + 0.05 * Math.sin(Math.PI * Math.pow(p, 0.55)) * Math.pow(1 - p, 0.35)
}

const reducedMotion = (): boolean => {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* ─────────────────────── run hand-off (no stacked runs) ─────────────────────── */

/** A second purchase takes over: the first call resolves instead of hanging. */
let activeCancel: (() => void) | null = null
/** The live timeline, so a superseding run can stop it synchronously. */
let activeTimeline: gsap.core.Timeline | null = null

/* ─────────────────────────── the sequence ─────────────────────────── */

export const runDispense = async (o: DispenseOptions): Promise<DispenseResult> => {
  const { machine, product, slot, audio } = o
  const tray = (o.trayAnchor ?? machine.trayAnchor).clone()

  /* beats — each one fires exactly once, always in order */
  let cursor = 0
  const fireThrough = (beat: DispenseBeat): void => {
    const target = BEATS.indexOf(beat)
    while (cursor <= target) {
      const b = BEATS[cursor++]
      try {
        o.onBeat?.(b)
      } catch {
        /* a throwing listener must not stall the machine */
      }
    }
  }
  const say = (fn: () => void): void => {
    try {
      fn()
    } catch {
      /* the audio bus is not allowed to interrupt the mechanism */
    }
  }

  fireThrough('scan')

  const T = reducedMotion() ? TIMING_REDUCED : TIMING

  let tl: gsap.core.Timeline | null = null
  let superseded = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let wake: (() => void) | null = null

  const cancel = (): void => {
    superseded = true
    wake?.()
  }
  const previous = activeCancel
  const staleTimeline = activeTimeline
  activeCancel = cancel
  if (previous) previous()
  /* stop the superseded run's own proxies before this one takes the objects */
  staleTimeline?.kill()
  activeTimeline = null

  /** The only end state there is: product resting in the tray, hatch open. */
  const restPose = (): void => {
    product.position.copy(tray)
    product.quaternion.set(0, 0, 0, 1)
    product.scale.set(1, 1, 1)
    machine.door.rotation.y = machine.doorOpenAngle
  }

  try {
    /* `slot` is only an index into the machine — the real slot carries the rig */
    const ms = machine.slotAt(slot.shelf, slot.slot)
    const spiral = ms.spiral
    const anchor = ms.anchor

    /* ── start from a known state: no stacked tweens, product on its anchor ── */
    machine.root.updateMatrixWorld(true)
    if (product.parent !== machine.root) machine.root.add(product)
    gsap.killTweensOf([
      product,
      product.position,
      product.quaternion,
      product.rotation,
      product.scale,
      spiral,
      spiral.rotation,
      machine.door,
      machine.door.rotation,
    ])

    const startX = anchor.x
    const startY = anchor.y
    const startZ = anchor.z
    product.position.set(startX, startY, startZ)
    product.quaternion.set(0, 0, 0, 1)
    product.scale.set(1, 1, 1)

    /* how far a tilted corner hangs below the origin — it touches down first */
    const size = new THREE.Box3().setFromObject(product).getSize(new THREE.Vector3())
    const halfZ = Math.max(0.02, size.z * 0.5)

    /* ── the trajectory ── */
    const spinFrom = spiral.rotation.z
    const tipAngle = T === TIMING_REDUCED ? 0.05 : TIP_ANGLE
    const tumble = T === TIMING_REDUCED ? 0.16 : TUMBLE_ANGLE

    const y0 = startY - 0.002
    const z0 = startZ + COIL_PITCH + 0.008
    const dropH = Math.max(0.06, y0 - tray.y)
    const fallSec = Math.sqrt((2 * dropH) / T.g) // h = ½gt²
    const tiltEnd = tipAngle + tumble
    const dipEnd = halfZ * Math.sin(tiltEnd)
    const driftX = tray.x - startX
    const driftZ = tray.z - z0 // forward, out of the machine
    const bounceH = Math.min(0.06 * dropH, 0.035) // ≤ 6 % of the drop

    /* ── beat clock ── */
    const tMotor = T.scan
    const tTip = tMotor + T.motor
    const tFall = tTip + T.tip
    const tImpact = tFall + fallSec
    const tDoor = tImpact + T.impact
    const tReady = tDoor + T.door

    tl = gsap.timeline({ paused: true, defaults: { overwrite: 'auto' } })

    /* 1 · scan — the column takes the load */
    tl.to(product.position, { y: startY - 0.0035, duration: T.scan * 0.62, ease: 'power2.in' }, 0)
    tl.to(product.position, { y: startY, duration: T.scan * 0.38, ease: 'power2.out' }, T.scan * 0.62)

    /* 2 · motor — one pitch of thread, driven */
    tl.call(
      () => {
        fireThrough('motor')
        say(() => audio.motor(Math.round(T.motor * 1000)))
      },
      undefined,
      tMotor,
    )
    const spin = { p: 0 }
    tl.to(
      spin,
      {
        p: 1,
        duration: T.motor,
        ease: motorEase,
        onUpdate: () => {
          /* the thread face advances +Z under a negative rotation of the spiral */
          spiral.rotation.z = spinFrom - ms.step * spin.p
          product.position.z = startZ + COIL_PITCH * spin.p
        },
      },
      tMotor,
    )

    /* 3 · release — the thread lets go */
    tl.call(() => fireThrough('release'), undefined, tTip)
    const tip = { a: 0 }
    tl.to(
      tip,
      {
        a: 1,
        duration: T.tip,
        ease: 'power1.in',
        onUpdate: () => {
          product.quaternion.setFromAxisAngle(TUMBLE_AXIS, tipAngle * tip.a)
          product.position.z = startZ + COIL_PITCH + 0.008 * tip.a
          product.position.y = startY - 0.002 * tip.a
        },
      },
      tTip,
    )

    /* 4 · fall — ballistic, with the horizontal drift of the push */
    tl.call(() => fireThrough('fall'), undefined, tFall)
    const fall = { u: 0 }
    tl.to(
      fall,
      {
        u: 1,
        duration: fallSec,
        ease: 'none',
        onUpdate: () => {
          const u = fall.u
          /* the chute funnels the sideways travel in; vertical stays pure ballistics */
          const s = Math.pow(u, 1.35)
          product.position.x = startX + driftX * s
          product.position.y = y0 - dropH * u * u + dipEnd * u
          product.position.z = z0 + driftZ * u
          product.quaternion.setFromAxisAngle(TUMBLE_AXIS, tipAngle + tumble * u)
        },
      },
      tFall,
    )

    /* 5 · impact — hard stop, squash, one small settle */
    tl.call(
      () => {
        fireThrough('impact')
        say(() => audio.drop())
      },
      undefined,
      tImpact,
    )
    const land = { k: 0 }
    tl.to(
      land,
      {
        k: 1,
        duration: T.impact,
        ease: 'none',
        onUpdate: () => {
          const k = land.k
          const rock = Math.min(1, k / 0.32)
          product.quaternion.setFromAxisAngle(TUMBLE_AXIS, tiltEnd * Math.pow(1 - rock, 1.5))

          let y: number
          if (k <= 0.32) y = tray.y + dipEnd * (1 - rock) * (1 - rock)
          else if (k <= 0.62) y = tray.y + bounceH * Math.sin(((k - 0.32) / 0.3) * Math.PI * 0.5)
          else y = tray.y + bounceH * (1 - Math.pow((k - 0.62) / 0.38, 2))
          product.position.y = y
          product.position.x = startX + driftX
          product.position.z = z0 + driftZ

          const sq =
            0.055 * Math.sin(Math.PI * Math.min(1, k / 0.45)) +
            (k > 0.62 ? 0.022 * Math.sin(Math.PI * Math.min(1, (k - 0.62) / 0.38)) : 0)
          product.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5)
        },
      },
      tImpact,
    )

    /* 6 · door — the hatch swings out and settles */
    tl.call(
      () => {
        fireThrough('door')
        say(() => audio.door(true))
      },
      undefined,
      tDoor,
    )
    tl.to(
      machine.door.rotation,
      { y: machine.doorOpenAngle, duration: T.door, ease: doorEase },
      tDoor,
    )

    /* 7 · ready */
    tl.call(() => fireThrough('ready'), undefined, tReady)

    const finished = new Promise<void>((resolve) => {
      wake = resolve
    })
    tl.eventCallback('onComplete', () => wake?.())

    /* cut-to-end guard: the caller's cap, or a generous backstop of our own */
    const budget = o.timeoutMs === undefined ? (tReady + 0.45) * 1000 : Math.max(1, o.timeoutMs)
    timer = setTimeout(() => wake?.(), budget)

    activeTimeline = tl
    tl.play(0)
    await finished
  } catch {
    /* whatever broke, the machine still hands the product over */
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    tl?.kill()
    if (activeTimeline === tl) activeTimeline = null
    if (!superseded) {
      restPose()
      fireThrough('ready')
    }
    if (activeCancel === cancel) activeCancel = null
  }

  machine.root.updateMatrixWorld(true)
  const trayWorld = machine.root.localToWorld(tray.clone())
  return { product, trayWorld }
}
