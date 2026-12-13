<div align="center">

# ABSURD GOODS®

**The Department of Unnecessary Things.**

NOTHING YOU NEED. EVERYTHING YOU WANT.
COLLECTION 001 — OBJECTS WITHOUT PURPOSE · 2026

</div>

<p align="center">
  <img src="docs/preview.gif" width="760" alt="Purchasing an object that does not exist">
</p>

<p align="center">
  <img src="docs/hero.png" width="49%" alt="The dispensary unit">
  <img src="docs/detail.png" width="49%" alt="Selecting a product in the vitrine">
</p>

<p align="center">
  <img src="docs/campaign.png" width="100%" alt="Full-screen campaign spread after purchase">
</p>

---

## What this is

A fictional avant-garde fashion house's experimental retail installation:
a sculptural vending machine that sells **nine objects which do not exist**.

You orbit the machine, select an item on a shelf, buy it with a three-digit code
on the physical keypad, watch the helical coil turn and the object fall into the
pickup hatch, collect it, and land in a full-screen campaign spread where the
poster and the thermal receipt both export as PNG.

No backend. No database. No API keys. No external images, models or video.
Every mesh is built from code, every package label is painted onto a canvas at
runtime, the studio environment map is generated with `PMREMGenerator`, and
every sound is synthesised with the Web Audio API.

## The collection

| № | Object | Packaging | Price |
|---|---|---|---|
| 001 | **SUNDAY** — *24 HOURS. ZERO OBLIGATIONS.* | royal blue matte aluminium can | €19 |
| 002 | **LIQUID LUCK** — *RESULTS MAY VARY.* | acid green transparent flacon | €88 |
| 003 | **LUNAR AIR** — *IMPORTED FROM NOWHERE.* | chrome vacuum cylinder | €120 |
| 004 | **EXPIRED IDEAS** — *BEST BEFORE YESTERDAY.* | deconstructed paper carton | €9 |
| 005 | **UNDREAMED** — *DO NOT OPEN WHILE AWAKE.* | frosted translucent capsule | €66 |
| 006 | **SYNTHETIC INTUITION** — *TRUST YOUR ARTIFICIAL INSTINCT.* | silver blister foil | €45 |
| 007 | **NOTHING** — *CONTAINS ABSOLUTELY NOTHING.* | pure white rigid gift box | €999 |
| 008 | **UNSEEN COLOR** — *VISIBLE TO NOBODY.* | holographic laser-cut glass | €77 |
| 009 | **FEELING PRESERVATIVE** — *KEEP AWAY FROM REALITY.* | dark red reagent bottle | €39 |

`007 / NOTHING` has its own ending: the box opens onto nothing, then the page
says *YOU PAID FOR NOTHING. EXCEPTIONAL TASTE.*

## Run it

```bash
npm install
npm run dev      # → http://127.0.0.1:5173
```

```bash
npm run build    # typecheck + bundle → dist/  (~0.9 MB, no external requests)
npm run preview
```

Node 18+.

## Controls

| | |
|---|---|
| Orbit / zoom | drag, scroll, pinch — clamped to a product-photography arc |
| Select an object | click it in the vitrine |
| Buy | the **BUY** action, or type its 3-digit code on the physical keypad and press **OK** |
| Collect | click the open hatch, the dispensed item, or the COLLECT strip |
| Keyboard | `0`–`9` keypad · `Enter` submit · `Backspace` delete · `Esc` close |
| Panels | INVENTORY · RECEIPTS · ABOUT |
| Sound | SOUND OFF/ON — never autoplays, unlocks on first gesture |

Each SKU holds three units. **RESTOCK MACHINE** in the INVENTORY panel refills
every shelf, so the loop can never deadlock.

## Stack

Vite · TypeScript (strict) · Three.js · GSAP · hand-written CSS · Web Audio API.
Two locally bundled typefaces (Archivo, JetBrains Mono). Nothing else.

## Architecture

The build was organised around a frozen interface contract (`CONTRACT.md`)
so independent modules could be developed in parallel without touching each
other's files.

```
src/
  types.ts          frozen interfaces every module compiles against
  data/catalog.ts   the nine objects + all brand copy (single source)
  core/
    state.ts        session store: phase, stock, collection, sound, panel
    renderer.ts     renderer, PMREM studio environment, contact shadow, adaptive DPR
    camera.ts       constrained orbit rig · intro/overview/read/pay/focus composition
    events.ts       typed emitter
  machine/          cabinet: chamfered geometry, helix coils, keypad, dot-matrix LCD, chute
  products/         nine silhouettes + nine Canvas packaging systems
  anim/dispense.ts  coil rotation → ballistic fall → impact → hatch
  audio/synth.ts    every sound, synthesised
  ui/               editorial HUD, three panels, campaign overlay, poster, receipt
  app.ts            purchase state machine and all wiring
  main.ts           bootstrap, fonts, boot veil
dev/                standalone per-module harnesses (dev server only)
tools/              dependency-free CDP harness + acceptance script used for QA
```

A few decisions worth calling out:

- **The fall is real physics.** A product leaving a shelf takes `√(2h/g)` — 538 ms
  from the top shelf, 366 ms from the bottom. The drop channel through the decks
  was cut into the cabinet geometry and then proven collision-free by sweeping an
  oriented bounding box along the actual trajectory of three worst-case products
  from all three shelves.
- **The springs are real helixes** swept along a curve, rotating exactly one
  pitch per dispense, with the wire face advancing toward the product.
- **Packaging is a Canvas texture pipeline**, not a shared template: each object
  gets its own typographic system, generated barcode, batch code and micro-legal
  block, at a resolution that holds up in a 1600 × 2000 print export.
- **The poster and the receipt are drawn, not screenshotted.** The hero is
  rendered into a `WebGLRenderTarget` and composited with measured canvas
  typography; the receipt is dithered against a 4×4 Bayer matrix at half
  resolution and nearest-upscaled, so it reads as a thermal print rather than a
  styled div.

## Performance

Fill-rate bound, so the renderer runs an adaptive pixel-ratio ladder that can
step **below** 1.0 on weak GPUs (the HUD is DOM and stays crisp).

| viewport | median fps |
|---|---|
| 1600 × 1000 | ~41–49 |
| 1280 × 800 | ~53 |
| 1024 × 768 | ~70 |

Measured on an integrated Radeon 610M. The largest single win was not the 3D at
all: a full-viewport film-grain layer with `mix-blend-mode: multiply` at 4×
viewport area was costing ~40 % of the frame budget. It is now a plain
low-opacity overlay with a small overscan — same look, +20 fps.

## Deploy

`base: './'` is set, so the build runs from a root domain or any subdirectory.

- **Netlify / Cloudflare Pages** — connect the repo; `netlify.toml` already sets
  the build command, publish dir and cache headers. Or drag `dist/` onto
  [netlify.com/drop](https://app.netlify.com/drop).
- **Any static host** — upload `dist/`.

See `DEPLOY.md` for the long version, including mainland-China hosting notes.

## Notes & limitations

Honest list rather than a highlight reel:

- The service tower (keypad / LCD) stays in frame during a detail shot. Hiding
  it behind the display column would require an orbit steep enough that the
  machine's own side panel occludes the merchandise — verified by angle sweep,
  so this is a geometric bound, not a tuning miss.
- The remaining render cost is Three.js's transmission pass, which in r169 is
  fixed at drawing-buffer resolution. Fixing it properly needs a newer Three or
  cheaper fake glass.
- A 3-second frame-rate sample is unreliable in a backgrounded tab; take a
  ≥12 s median (`tools/accept.sh` does).

## QA

`bash tools/accept.sh` drives the live site through Chrome DevTools Protocol and
asserts eleven things end to end: console cleanliness, median frame rate, all
nine objects selectable, a full purchase, both PNG exports actually landing on
disk, all three panels opening, the 007 ending, and no horizontal overflow at
390 px.

---

<sub>ABSURD GOODS® is a fictional brand created for this project. All products,
prices, manufacturers and transactions are invented. No affiliation with any
real fashion house. Design language is referenced, never copied.</sub>
