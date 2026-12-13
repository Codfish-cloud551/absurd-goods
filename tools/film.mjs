#!/usr/bin/env node
/**
 * ABSURD GOODS® — promo capture.
 *
 * Drives a scripted run of the live site through the Chrome DevTools Protocol
 * screencast and writes numbered JPEG frames plus a timestamp table. Assembly
 * into a constant-frame-rate MP4 is a separate ffmpeg step (see make-video.sh).
 *
 *   node tools/film.mjs [--out .shots/film] [--fps 30] [--w 1600] [--h 1000]
 */
import { writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { resolve, dirname } from 'node:path'

const argv = process.argv.slice(2)
const arg = (k, d) => {
  const i = argv.indexOf(k)
  return i >= 0 ? argv[i + 1] : d
}

const OUT = resolve(arg('--out', '.shots/film'))
const FPS = Number(arg('--fps', 30))
const W = Number(arg('--w', 1600))
const H = Number(arg('--h', 1000))
const BASE = arg('--url', 'http://127.0.0.1:5173/')
const Q = Number(arg('--quality', 88))

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const version = await (await fetch('http://127.0.0.1:9222/json/version')).json()
const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true })
  ws.addEventListener('error', rej, { once: true })
})

let nextId = 1
const pending = new Map()
const frames = []
let recording = false
let inFlight = 0

ws.addEventListener('message', async (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve: ok, reject: no } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? no(new Error(JSON.stringify(msg.error))) : ok(msg.result)
    return
  }
  if (msg.method === 'Page.screencastFrame') {
    const { data, metadata, sessionId } = msg.params
    if (recording) {
      frames.push({ t: metadata.timestamp, data })
    }
    inFlight--
    send('Page.screencastFrameAck', { sessionId }, S).catch(() => {})
  }
})

const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

const target = await send('Target.createTarget', { url: 'about:blank' })
const attach = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
const S = attach.sessionId

await send('Page.enable', {}, S)
await send('Runtime.enable', {}, S)
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }, S)
await send('Page.navigate', { url: BASE }, S)
await sleep(1200)

const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, S)
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text)
  return r.result?.value
}

const mouseClick = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }, S)
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, S)
  await sleep(60)
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, S)
}

const clickSel = async (sel) => {
  const r = await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]})()`)
  if (!r) throw new Error(`selector not found: ${sel}`)
  await mouseClick(r[0], r[1])
}

const clickText = async (txt) => {
  const r = await evaluate(`(()=>{const t=${JSON.stringify(txt)};const els=[...document.querySelectorAll('button,[role=button],a')];const e=els.find(x=>{const b=x.getBoundingClientRect();return b.width>0&&b.height>0&&(x.textContent||'').toUpperCase().includes(t.toUpperCase())});if(!e)return null;const b=e.getBoundingClientRect();return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]})()`)
  if (!r) throw new Error(`text not found: ${txt}`)
  await mouseClick(r[0], r[1])
}

const clickProduct = async (id) => {
  const r = await evaluate(`(()=>{const c=window.__APP_DEBUG&&window.__APP_DEBUG.screenOf(${JSON.stringify(id)});return c?[Math.round(c[0]),Math.round(c[1])]:null})()`)
  if (!r) throw new Error(`product not found: ${id}`)
  await mouseClick(r[0], r[1])
}

// ── wait for the app to be genuinely ready, then for the intro to settle ────
console.log('waiting for app…')
let ready = false
for (let i = 0; i < 40; i++) {
  try {
    const ok = await evaluate(`!!(window.__APP_DEBUG && window.__APP_DEBUG.screenOf && window.__APP_DEBUG.screenOf('002'))`)
    if (ok) { ready = true; break }
  } catch { /* page still booting */ }
  await sleep(500)
}
if (!ready) throw new Error('app never became ready')
console.log('settling intro…')
await sleep(9000)

console.log('recording…')
recording = true
const t0 = Date.now()
const mark = (label) => console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${label}`)

await send('Page.startScreencast', {
  format: 'jpeg', quality: Q, maxWidth: W, maxHeight: H, everyNthFrame: 1,
}, S)

mark('hold hero')
await sleep(3000)

mark('drift to product 002')
await clickProduct('002')
await sleep(3600)

mark('read the selection')
await sleep(2200)

mark('buy')
await clickSel('.hud__buy')
await sleep(4200)

mark('dispensed / collectable')
await sleep(2600)

mark('collect -> campaign')
await clickSel('.ag-collect')
await sleep(4600)

mark('campaign hold')
await sleep(3200)

mark('back to machine')
await clickText('CLOSE')
await sleep(3000)

mark('second look — 007')
await clickProduct('007')
await sleep(3400)

recording = false
await send('Page.stopScreencast', {}, S).catch(() => {})

// ── assemble a constant-frame-rate frame list ──────────────────────────────
const total = (Date.now() - t0) / 1000
const base = frames.length ? frames[0].t : 0
const planned = Math.round(total * FPS)

let written = 0
let cursor = 0
for (let i = 0; i < planned; i++) {
  const target = base + i / FPS
  while (cursor + 1 < frames.length && frames[cursor + 1].t <= target) cursor++
  const f = frames[cursor]
  if (!f) break
  writeFileSync(`${OUT}/f${String(i).padStart(5, '0')}.jpg`, Buffer.from(f.data, 'base64'))
  written++
}

console.log(`\ncaptured ${frames.length} frames over ${total.toFixed(1)}s`)
console.log(`wrote ${written} CFR frames at ${FPS}fps to ${OUT}`)

await send('Target.closeTarget', { targetId: target.targetId }).catch(() => {})
ws.close()
process.exit(0)
