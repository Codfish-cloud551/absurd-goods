import '@fontsource-variable/archivo/index.css'
import '@fontsource/jetbrains-mono/400.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/campaign.css'
import { createApp } from './app'
import type { App } from './app'

const canvas = document.getElementById('stage') as HTMLCanvasElement | null
const uiRoot = document.getElementById('ui') as HTMLElement | null
const shell = document.getElementById('app') as HTMLElement | null

/* ── boot veil: the wordmark is painted before the first frame exists ── */
const boot = document.createElement('div')
boot.id = 'boot'
boot.setAttribute('aria-hidden', 'true')
const mark = document.createElement('p')
mark.textContent = 'ABSURD GOODS®'
mark.style.margin = '0'
mark.style.font = '600 clamp(2rem, 7vw, 5.5rem)/0.9 var(--font-display, sans-serif)'
mark.style.letterSpacing = '-0.045em'
mark.style.color = 'var(--ink, #101010)'
mark.style.textTransform = 'uppercase'
boot.appendChild(mark)

const veilHost = shell ?? document.body
veilHost.appendChild(boot)

let app: App | null = null
try {
  if (canvas && uiRoot) app = createApp(canvas, uiRoot)
} catch (err) {
  mark.textContent = 'ABSURD GOODS® — DISPLAY UNAVAILABLE'
  mark.style.font = '400 0.6875rem/1.4 var(--font-mono, monospace)'
  mark.style.letterSpacing = '0.16em'
  console.error(err)
}

/* lift the veil only once the first real frame has been presented */
const liftVeil = (): void => {
  boot.dataset.done = 'true'
  window.setTimeout(() => {
    boot.remove()
  }, 950)
}

const presented = (): void => {
  let frames = 0
  const step = (): void => {
    frames += 1
    if (frames >= 2) liftVeil()
    else window.requestAnimationFrame(step)
  }
  window.requestAnimationFrame(step)
}

const fonts = (document as Document & { fonts?: FontFaceSet }).fonts
if (fonts?.ready) void fonts.ready.then(presented, presented)
else presented()

window.addEventListener('beforeunload', () => {
  app?.destroy()
})
