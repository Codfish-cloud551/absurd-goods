/**
 * ABSURD GOODS® — AUDIO
 *
 * Every sound in the installation is synthesised at call time: no samples, no
 * files, no fetches. The bus is lazy (the context is only created inside the
 * user gesture that unlocks it), silent and harmless when it is disabled, and
 * every node it schedules is torn down — hundreds of keypresses leave no graph
 * fragments behind.
 */
import type { AudioBus } from '../types'

/** Headroom on the master bus: −14 dBFS before the limiter. */
const MASTER_DB = -14
const dbToGain = (db: number): number => Math.pow(10, db / 20)
const MASTER_GAIN = dbToGain(MASTER_DB)

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)

/** Stable 0..1 fingerprint of a key label, so digits feel physical. */
const labelHash = (label: string): number => {
  let h = 2166136261
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 997) / 997
}

interface Voice {
  readonly c: AudioContext
  readonly t0: number
  gain(dest: AudioNode | AudioParam, value?: number): GainNode
  filter(type: BiquadFilterType, freq: number, q: number, dest: AudioNode): BiquadFilterNode
  osc(type: OscillatorType, freq: number, dest: AudioNode | AudioParam, at?: number): OscillatorNode
  noise(dest: AudioNode, at: number, duration: number, loop?: boolean): AudioBufferSourceNode
  /** Schedules teardown of every node in this voice. */
  end(at: number): void
  /** Tears the voice down immediately. */
  kill(): void
}

/* short exponential envelope, always strictly positive */
const pulse = (p: AudioParam, t: number, peak: number, attack: number, decay: number): void => {
  p.setValueAtTime(0.0001, t)
  p.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  p.exponentialRampToValueAtTime(0.0001, t + attack + decay)
}

export const createAudioBus = (): AudioBus => {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let limiter: DynamicsCompressorNode | null = null
  let noiseBuffer: AudioBuffer | null = null
  let reverb: ConvolverNode | null = null
  let reverbSend: GainNode | null = null

  /* mirrors the frozen store's `soundOn: false` default */
  let enabled = false
  let disposed = false

  const live = new Set<() => void>()
  const timers = new Set<number>()

  /* ── graph construction ────────────────────────────────────── */
  const makeNoise = (c: AudioContext): AudioBuffer => {
    const len = Math.floor(c.sampleRate * 2)
    const buf = c.createBuffer(1, len, c.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    return buf
  }

  /** A small procedurally generated room — no sample files involved. */
  const makeImpulse = (c: AudioContext): AudioBuffer => {
    const len = Math.floor(c.sampleRate * 1.5)
    const buf = c.createBuffer(2, len, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) {
        const t = i / len
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * 0.7
      }
    }
    return buf
  }

  const build = (c: AudioContext): void => {
    master = c.createGain()
    master.gain.value = MASTER_GAIN
    limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.knee.value = 6
    limiter.ratio.value = 5
    limiter.attack.value = 0.004
    limiter.release.value = 0.14
    master.connect(limiter)
    limiter.connect(c.destination)

    noiseBuffer = makeNoise(c)

    reverb = c.createConvolver()
    reverb.normalize = true
    reverb.buffer = makeImpulse(c)
    reverbSend = c.createGain()
    reverbSend.gain.value = 0.22
    reverbSend.connect(reverb)
    reverb.connect(master)
  }

  const ready = (): boolean => ctx !== null && master !== null && enabled && ctx.state === 'running'

  /* ── voice factory ─────────────────────────────────────────── */
  const startVoice = (): Voice | null => {
    if (!ready() || !ctx || !master) return null
    const c = ctx
    const nodes: AudioNode[] = []
    const sources: AudioScheduledSourceNode[] = []
    let dead = false

    const teardown = (): void => {
      if (dead) return
      dead = true
      for (const s of sources) {
        try {
          s.stop()
        } catch {
          /* already stopped */
        }
        try {
          s.disconnect()
        } catch {
          /* already detached */
        }
      }
      for (const n of nodes) {
        try {
          n.disconnect()
        } catch {
          /* already detached */
        }
      }
      nodes.length = 0
      sources.length = 0
      live.delete(kill)
    }
    const kill = (): void => teardown()
    live.add(kill)

    const t0 = c.currentTime + 0.002

    const connectTo = (node: AudioNode, dest: AudioNode | AudioParam): void => {
      if (dest instanceof AudioParam) node.connect(dest)
      else node.connect(dest)
    }

    const gain = (dest: AudioNode | AudioParam, value = 1): GainNode => {
      const g = c.createGain()
      g.gain.value = value
      connectTo(g, dest)
      nodes.push(g)
      return g
    }

    const filter = (type: BiquadFilterType, freq: number, q: number, dest: AudioNode): BiquadFilterNode => {
      const f = c.createBiquadFilter()
      f.type = type
      f.frequency.value = freq
      f.Q.value = q
      f.connect(dest)
      nodes.push(f)
      return f
    }

    const osc = (
      type: OscillatorType,
      freq: number,
      dest: AudioNode | AudioParam,
      at = t0,
    ): OscillatorNode => {
      const o = c.createOscillator()
      o.type = type
      o.frequency.setValueAtTime(freq, at)
      connectTo(o, dest)
      o.start(at)
      sources.push(o)
      return o
    }

    const noise = (dest: AudioNode, at: number, duration: number, loop = false): AudioBufferSourceNode => {
      const s = c.createBufferSource()
      s.buffer = noiseBuffer
      s.loop = loop
      s.connect(dest)
      if (loop) {
        s.start(at)
      } else {
        s.start(at, Math.random() * 0.6, Math.max(0.005, duration))
      }
      sources.push(s)
      return s
    }

    const end = (at: number): void => {
      const ms = Math.max(20, (at - c.currentTime) * 1000) + 120
      const id = window.setTimeout(() => {
        timers.delete(id)
        teardown()
      }, ms)
      timers.add(id)
    }

    return { c, t0, gain, filter, osc, noise, end, kill }
  }

  /* ── voices ────────────────────────────────────────────────── */

  const keypress = (label: string): void => {
    const v = startVoice()
    if (!v || !master) return
    const { t0 } = v
    const h = labelHash(label)
    const body = 172 + h * 92

    /* the crisp mechanical transient */
    const bp = v.filter('bandpass', 2500 + h * 900, 1.15, master)
    bp.frequency.setValueAtTime(2500 + h * 900, t0)
    bp.frequency.exponentialRampToValueAtTime(1250 + h * 350, t0 + 0.013)
    const ng = v.gain(bp, 0.0001)
    pulse(ng.gain, t0, 0.5, 0.0012, 0.0072)
    v.noise(ng, t0, 0.02)

    /* the pitched click under it */
    const clickBus = v.gain(master, 0.0001)
    const o = v.osc('triangle', body, clickBus, t0)
    o.frequency.exponentialRampToValueAtTime(body * 0.6, t0 + 0.036)
    pulse(clickBus.gain, t0, 0.28, 0.0016, 0.031)

    /* a whisper of plastic-high harmonic */
    const air = v.gain(master, 0.0001)
    v.osc('sine', body * 3.9, air, t0)
    pulse(air.gain, t0, 0.07, 0.001, 0.012)

    v.end(t0 + 0.055)
  }

  const confirm = (): void => {
    const v = startVoice()
    if (!v || !master) return
    const { t0 } = v
    const tones = [
      { f: 783.99, at: t0 },
      { f: 1046.5, at: t0 + 0.085 },
    ]
    for (const tone of tones) {
      const bus = v.gain(master, 0.0001)
      const lp = v.filter('lowpass', 4200, 0.7, bus)
      const a = v.osc('sine', tone.f, lp, tone.at)
      a.frequency.value = tone.f
      const b = v.osc('triangle', tone.f * 1.004, lp, tone.at)
      b.detune.value = 6
      pulse(bus.gain, tone.at, 0.22, 0.004, 0.12)
    }
    v.end(t0 + 0.27)
  }

  const reject = (): void => {
    const v = startVoice()
    if (!v || !master) return
    const { t0 } = v
    const bus = v.gain(master, 0.0001)
    const lp = v.filter('lowpass', 620, 0.8, bus)
    const a = v.osc('square', 96, lp, t0)
    const b = v.osc('square', 101.5, lp, t0)
    a.frequency.exponentialRampToValueAtTime(74, t0 + 0.12)
    b.frequency.exponentialRampToValueAtTime(78, t0 + 0.12)
    lp.frequency.setValueAtTime(620, t0)
    lp.frequency.exponentialRampToValueAtTime(340, t0 + 0.12)
    bus.gain.setValueAtTime(0.0001, t0)
    bus.gain.exponentialRampToValueAtTime(0.16, t0 + 0.008)
    bus.gain.setValueAtTime(0.16, t0 + 0.1)
    bus.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.125)
    v.end(t0 + 0.16)
  }

  const motor = (ms: number): void => {
    const v = startVoice()
    if (!v || !master) return
    const { t0 } = v
    const dur = clamp(ms / 1000, 0.12, 6)
    const attack = Math.min(0.06, dur * 0.2)
    const release = Math.min(0.12, dur * 0.25)

    const out = v.gain(master, 0.0001)
    out.gain.setValueAtTime(0.0001, t0)
    out.gain.exponentialRampToValueAtTime(0.17, t0 + attack)
    out.gain.setValueAtTime(0.17, t0 + Math.max(attack + 0.01, dur - release))
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)

    /* gear body: two detuned saws + a square octave up, all low-passed */
    const lp = v.filter('lowpass', 320, 0.9, out)
    lp.frequency.setValueAtTime(300, t0)
    lp.frequency.exponentialRampToValueAtTime(1450, t0 + Math.min(0.14, dur * 0.4))
    lp.frequency.exponentialRampToValueAtTime(620, t0 + dur)

    const s1 = v.osc('sawtooth', 58, lp, t0)
    const s2 = v.osc('sawtooth', 58.6, lp, t0)
    const s3 = v.osc('square', 116.4, lp, t0)
    for (const s of [s1, s2, s3]) {
      const f = s.frequency.value
      s.frequency.setValueAtTime(f * 0.72, t0)
      s.frequency.exponentialRampToValueAtTime(f, t0 + Math.min(0.15, dur * 0.45))
    }

    /* ~33 Hz amplitude tremolo: the stepper's pulse */
    const trem = v.gain(out, 0.55)
    v.osc('sine', 33, v.gain(trem.gain, 0.32), t0)

    /* gear texture */
    const nbp = v.filter('bandpass', 1150, 0.9, out)
    const ng = v.gain(nbp, 0.0001)
    ng.gain.setValueAtTime(0.0001, t0)
    ng.gain.exponentialRampToValueAtTime(0.05, t0 + attack)
    ng.gain.setValueAtTime(0.05, t0 + Math.max(attack + 0.01, dur - release))
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    v.noise(ng, t0, dur, true)

    v.end(t0 + dur + 0.1)
  }

  const drop = (): void => {
    const v = startVoice()
    if (!v || !master) return
    const { t0 } = v

    /* weight: noise thump with a fast downward sweep */
    const bus = v.gain(master, 0.0001)
    const lp = v.filter('lowpass', 1100, 0.9, bus)
    lp.frequency.setValueAtTime(1100, t0)
    lp.frequency.exponentialRampToValueAtTime(160, t0 + 0.16)
    bus.gain.setValueAtTime(0.0001, t0)
    bus.gain.exponentialRampToValueAtTime(0.5, t0 + 0.005)
    bus.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2)
    v.noise(lp, t0, 0.26)

    /* body: low sine thud */
    const bodyBus = v.gain(master, 0.0001)
    const thud = v.osc('sine', 155, bodyBus, t0)
    thud.frequency.exponentialRampToValueAtTime(58, t0 + 0.17)
    pulse(bodyBus.gain, t0, 0.42, 0.004, 0.22)

    /* surface contact tick */
    const tick = v.filter('bandpass', 2800, 1.4, master)
    const tg = v.gain(tick, 0.0001)
    pulse(tg.gain, t0, 0.14, 0.001, 0.008)
    v.noise(tg, t0, 0.02)

    v.end(t0 + 0.34)
  }

  const door = (open: boolean): void => {
    const v = startVoice()
    if (!v || !master) return
    const { t0 } = v
    const bright = open

    /* flap sweep */
    const bp = v.filter('bandpass', bright ? 700 : 2400, 1.6, master)
    bp.frequency.setValueAtTime(bright ? 600 : 2600, t0)
    bp.frequency.exponentialRampToValueAtTime(bright ? 2900 : 420, t0 + (bright ? 0.1 : 0.075))
    const fg = v.gain(bp, 0.0001)
    pulse(fg.gain, t0, bright ? 0.3 : 0.26, 0.005, bright ? 0.11 : 0.08)
    v.noise(fg, t0, 0.2)

    /* metal ring: detuned partials */
    const ring = v.gain(master, 0.0001)
    const rl = v.filter('lowpass', bright ? 6200 : 2400, 0.7, ring)
    const p1 = v.osc('sine', 1830, rl, t0)
    const p2 = v.osc('sine', 3105, rl, t0)
    const p3 = v.osc('sine', 1830 * 1.004, rl, t0)
    p1.detune.value = -4
    p2.detune.value = 3
    p3.detune.value = 9
    pulse(ring.gain, t0 + 0.004, bright ? 0.11 : 0.06, 0.006, bright ? 0.34 : 0.16)

    if (!bright) {
      /* latch click at the end of the close */
      const tl = t0 + 0.1
      const cb = v.filter('bandpass', 4200, 1.2, master)
      const cg = v.gain(cb, 0.0001)
      pulse(cg.gain, tl, 0.2, 0.001, 0.012)
      v.noise(cg, tl, 0.02)
      const pg = v.gain(master, 0.0001)
      v.osc('sine', 1920, pg, tl)
      pulse(pg.gain, tl, 0.09, 0.0012, 0.03)
    }

    v.end(t0 + (bright ? 0.46 : 0.36))
  }

  const printer = (ms: number): void => {
    const v = startVoice()
    if (!v || !master) return
    const { t0 } = v
    const dur = clamp(ms / 1000, 0.15, 8)

    const out = v.gain(master, 0.0001)
    out.gain.setValueAtTime(0.0001, t0)
    out.gain.exponentialRampToValueAtTime(0.15, t0 + 0.012)
    out.gain.setValueAtTime(0.15, t0 + Math.max(0.02, dur - 0.04))
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)

    /* gated chatter bed */
    const bp = v.filter('bandpass', 2600, 3.2, out)
    bp.frequency.setValueAtTime(2400, t0)
    bp.frequency.linearRampToValueAtTime(3100, t0 + dur)
    const gate = v.gain(bp, 0.24)
    const lfoAmp = v.gain(gate.gain, 0.24)
    v.osc('square', 68, lfoAmp, t0)
    v.noise(gate, t0, dur, true)

    /* print-head motor whine underneath */
    const whineBus = v.gain(out, 0.22)
    const wl = v.filter('lowpass', 1400, 1.1, whineBus)
    const w1 = v.osc('triangle', 236, wl, t0)
    const w2 = v.osc('triangle', 238.4, wl, t0)
    w1.detune.value = -4
    w2.detune.value = 5

    v.end(t0 + dur + 0.08)
  }

  const reveal = (): void => {
    const v = startVoice()
    if (!v || !master || !reverbSend) return
    const { t0 } = v
    const partials = [
      { f: 523.25, at: 0, peak: 0.1, dec: 1.9 },
      { f: 783.99, at: 0.09, peak: 0.085, dec: 1.7 },
      { f: 1046.5, at: 0.19, peak: 0.06, dec: 1.4 },
      { f: 1567.98, at: 0.22, peak: 0.022, dec: 1.1 },
    ]
    for (const p of partials) {
      const at = t0 + p.at
      const bus = v.gain(master, 0.0001)
      const send = v.gain(reverbSend, 0.55)
      const lp = v.filter('lowpass', 3600, 0.6, bus)
      lp.connect(send)
      const a = v.osc('sine', p.f, lp, at)
      const b = v.osc('sine', p.f * 1.0015, lp, at)
      a.detune.value = -3
      b.detune.value = 4
      pulse(bus.gain, at, p.peak, 0.02, p.dec)
    }
    v.end(t0 + 2.6)
  }

  /* ── public API ────────────────────────────────────────────── */
  const unlock = async (): Promise<void> => {
    if (disposed) return
    if (!ctx) {
      const Ctor =
        typeof window !== 'undefined'
          ? window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          : undefined
      if (!Ctor) return
      ctx = new Ctor({ latencyHint: 'interactive' })
      build(ctx)
    }
    if (ctx.state !== 'running') {
      try {
        await ctx.resume()
      } catch {
        /* the gesture was not trusted; stay silent */
      }
    }
  }

  const setEnabled = (on: boolean): void => {
    enabled = on
    if (disposed) return
    const m = master
    const c = ctx
    if (m && c) {
      const now = c.currentTime
      m.gain.cancelScheduledValues(now)
      m.gain.setValueAtTime(m.gain.value, now)
      m.gain.linearRampToValueAtTime(on ? MASTER_GAIN : 0, now + 0.06)
    }
    if (!on) {
      for (const kill of [...live]) kill()
      for (const id of timers) {
        window.clearTimeout(id)
      }
      timers.clear()
    } else if (c && c.state === 'suspended') {
      void c.resume().catch(() => undefined)
    }
  }

  const dispose = (): void => {
    if (disposed) return
    for (const kill of [...live]) kill()
    live.clear()
    for (const id of timers) window.clearTimeout(id)
    timers.clear()
    disposed = true
    const c = ctx
    ctx = null
    reverb?.disconnect()
    reverbSend?.disconnect()
    master?.disconnect()
    limiter?.disconnect()
    reverb = null
    reverbSend = null
    master = null
    limiter = null
    noiseBuffer = null
    if (c && c.state !== 'closed') {
      void c.close().catch(() => undefined)
    }
  }

  return {
    get enabled() {
      return enabled
    },
    unlock,
    setEnabled,
    keypress,
    confirm,
    reject,
    motor,
    drop,
    door,
    printer,
    reveal,
    dispose,
  }
}
