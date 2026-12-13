#!/usr/bin/env node
/**
 * Minimal CDP driver for acceptance testing.
 * No dependencies — uses Node's built-in global WebSocket (Node 22+).
 *
 *   node tools/cdp.mjs --url <u> --out shot.png [--w 1600] [--h 1000]
 *                      [--wait 900] [--eval "js"]... [--click x,y]...
 *                      [--type "001"] [--key Enter] [--json]
 *
 * Prints a JSON report: console errors, page exceptions, failed requests,
 * a perf sample and any --eval results.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const argv = process.argv.slice(2)
const args = { eval: [], click: [], clickSel: [], actions: [], key: [], dpr: 0, stepdelay: 420 }
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a === '--url') args.url = argv[++i]
  else if (a === '--out') args.out = argv[++i]
  else if (a === '--w') args.w = Number(argv[++i])
  else if (a === '--h') args.h = Number(argv[++i])
  else if (a === '--wait') args.wait = Number(argv[++i])
  else if (a === '--dpr') args.dpr = Number(argv[++i])
  else if (a === '--eval') args.eval.push(argv[++i])
  else if (a === '--click') args.actions.push({ kind: 'xy', value: argv[++i] })
  else if (a === '--clickSel') args.actions.push({ kind: 'sel', value: argv[++i] })
  else if (a === '--clickProduct') args.actions.push({ kind: 'product', value: argv[++i] })
  else if (a === '--clickText') args.actions.push({ kind: 'text', value: argv[++i] })
  else if (a === '--dl') args.dl = argv[++i]
  else if (a === '--stepdelay') args.stepdelay = Number(argv[++i])
  else if (a === '--fps') args.fps = Number(argv[++i])
  else if (a === '--clip') args.clip = argv[++i]
  else if (a === '--cliscale') args.clipScale = Number(argv[++i])
  else if (a === '--type') args.type = argv[++i]
  else if (a === '--key') args.key.push(argv[++i])
  else if (a === '--json') args.json = true
}

const ENDPOINT = process.env.CDP_ENDPOINT || 'http://127.0.0.1:9222'
const W = args.w || 1600
const H = args.h || 1000

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const version = await (await fetch(`${ENDPOINT}/json/version`)).json()
const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true })
  ws.addEventListener('error', rej, { once: true })
})

let nextId = 1
const pending = new Map()
const waiters = []
const consoleErrors = []
const exceptions = []
const failedRequests = []

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve: ok, reject: no } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? no(new Error(JSON.stringify(msg.error))) : ok(msg.result)
    return
  }
  if (msg.method) {
    const p = msg.params || {}
    if (msg.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning')) {
      consoleErrors.push(`[${p.type}] ` + (p.args || []).map((x) => x.value ?? x.description ?? x.type).join(' '))
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = p.exceptionDetails || {}
      exceptions.push(`${d.text || ''} ${d.exception?.description || ''}`.slice(0, 600))
    }
    if (msg.method === 'Log.entryAdded' && p.entry?.level === 'error') {
      consoleErrors.push(`[log] ${p.entry.text} ${p.entry.url || ''}`)
    }
    if (msg.method === 'Network.loadingFailed') {
      failedRequests.push(`${p.type} ${p.errorText}`)
    }
    for (let i = waiters.length - 1; i >= 0; i--) {
      if (waiters[i].method === msg.method) {
        waiters[i].resolve(p)
        waiters.splice(i, 1)
      }
    }
  }
})

const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

const waitForEvent = (method, timeout = 20000) =>
  new Promise((resolve, reject) => {
    const w = { method, resolve }
    waiters.push(w)
    setTimeout(() => {
      const i = waiters.indexOf(w)
      if (i >= 0) {
        waiters.splice(i, 1)
        reject(new Error(`timeout waiting ${method}`))
      }
    }, timeout)
  })

const target = await send('Target.createTarget', { url: 'about:blank' })
const attach = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
const S = attach.sessionId

await send('Page.enable', {}, S)
await send('Runtime.enable', {}, S)
await send('Log.enable', {}, S)
await send('Network.enable', {}, S)
if (args.dl) {
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: resolve(args.dl) })
}

await send('Emulation.setDeviceMetricsOverride', {
  width: W, height: H, deviceScaleFactor: args.dpr || 1, mobile: W < 700,
}, S)

const loaded = waitForEvent('Page.loadEventFired', 25000).catch(() => null)
await send('Page.navigate', { url: args.url }, S)
await loaded
await sleep(args.wait ?? 1200)

const evalOut = []
const evaluate = async (expression) => {
  try {
    const r = await send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true, userGesture: true,
    }, S)
    if (r.exceptionDetails) return { error: r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || '') }
    return r.result?.value
  } catch (e) {
    return { error: String(e.message || e) }
  }
}

// Interactions first, then assertions — the common case is "act, then verify".
const mouseClick = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }, S)
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, S)
  await sleep(40)
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, S)
  await sleep(args.stepdelay)
}

// Actions execute in COMMAND-LINE ORDER so a scripted flow reads as written.
const DO = `(()=>{const q=__Q__;const els=[...document.querySelectorAll(q.sel||'button,[role=button],a')];const e=q.sel?document.querySelector(q.sel):els.find(x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(x).visibility!=='hidden'&&getComputedStyle(x).opacity!=='0'&&(x.textContent||'').toUpperCase().includes(q.text.toUpperCase())});if(!e)return null;const b=e.getBoundingClientRect();if(b.width===0&&b.height===0)return null;return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]})()`

for (const act of args.actions) {
  let coords = null
  if (act.kind === 'product') {
    coords = await evaluate(`(()=>{const c=window.__APP_DEBUG&&window.__APP_DEBUG.screenOf(${JSON.stringify(act.value)});return c?[Math.round(c[0]),Math.round(c[1])]:null})()`)
  } else if (act.kind === 'xy') {
    coords = act.value.split(',').map(Number)
  } else if (act.kind === 'sel') {
    coords = await evaluate(DO.replace('__Q__', JSON.stringify({ sel: act.value })))
  } else if (act.kind === 'text') {
    coords = await evaluate(DO.replace('__Q__', JSON.stringify({ text: act.value })))
  }
  if (!Array.isArray(coords)) {
    evalOut.push({ actionFailed: act, hint: 'element not found / not visible / no coords' })
    continue
  }
  await mouseClick(coords[0], coords[1])
}

if (args.type) {
  for (const ch of args.type) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch }, S)
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch }, S)
    await sleep(60)
  }
}

for (const k of args.key) {
  const codes = { Enter: 13, Escape: 27, Tab: 9, ArrowRight: 39, ArrowLeft: 37, ' ': 32 }
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown', key: k, windowsVirtualKeyCode: codes[k] || 0, nativeVirtualKeyCode: codes[k] || 0,
  }, S)
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: codes[k] || 0 }, S)
  await sleep(300)
}

await sleep(300)

if (args.fps) {
  const fpsExpr = `new Promise(r=>{let n=0;const t0=performance.now();const step=()=>{n++;const dt=performance.now()-t0;if(dt<${args.fps})requestAnimationFrame(step);else r(JSON.stringify({fps:+(n/(dt/1000)).toFixed(1),dpr:window.devicePixelRatio}))};requestAnimationFrame(step)})`
  evalOut.push({ fps: await evaluate(fpsExpr) })
}

for (const expr of args.eval) evalOut.push(await evaluate(expr))

let shotInfo = null
if (args.out) {
  const shotParams = { format: 'png', captureBeyondViewport: false }
  if (args.clip) {
    const [cx, cy, cw, ch] = args.clip.split(',').map(Number)
    shotParams.clip = { x: cx, y: cy, width: cw, height: ch, scale: args.clipScale || 1 }
  }
  const shot = await send('Page.captureScreenshot', shotParams, S)
  const buf = Buffer.from(shot.data, 'base64')
  const outPath = resolve(args.out)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, buf)
  shotInfo = { path: outPath, bytes: buf.length }
}

const report = {
  url: args.url,
  viewport: `${W}x${H}`,
  consoleErrors: consoleErrors.slice(0, 40),
  exceptions: exceptions.slice(0, 20),
  failedRequests: failedRequests.slice(0, 20),
  eval: evalOut,
  screenshot: shotInfo,
}

await send('Target.closeTarget', { targetId: target.targetId }).catch(() => {})
ws.close()

console.log(JSON.stringify(report, null, 2))
process.exit(0)
