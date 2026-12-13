# ABSURD GOODS® — INTEGRATION CONTRACT

Read this fully before touching a file. It is the law for every module.

## 0. What this is

A fictional avant-garde fashion house's experimental retail installation: a
sculptural vending machine selling nine objects that do not exist. Pure English
brand copy. Vite + TypeScript + Three.js + GSAP + HTML/CSS. No backend.

## 1. Commands

```
npm run dev    # vite on 127.0.0.1:5173
npm run build  # tsc --noEmit && vite build
npx tsc --noEmit
```

`npx tsc --noEmit` MUST pass at all times. Run it before you report.

## 2. Absolute rules

1. **English only.** Every visible string — UI, packaging, receipt, poster, LCD.
2. **No external assets.** No image/video/model/`.glb`/`.hdr`/CDN/font-URL
   fetches. Everything procedural: `THREE.BufferGeometry`, `CanvasTexture`,
   `PMREMGenerator`, Web Audio. Fonts come from the two npm packages already
   installed (`Archivo Variable`, `JetBrains Mono`).
3. **No paid APIs, no generative AI, no physics engine.**
4. **Palette is five colours, defined once in `src/styles/tokens.css`.**
   Never hardcode a brand hex in TS/CSS — import `SKIN` from the module you
   own or read the CSS custom property. Product packaging may use its own
   material colours (it is merchandise, not chrome). Campaign *stage backdrops*
   may be product-tonal (they are photographic backdrops, not brand chrome).
5. **Product copy is frozen** in `src/data/catalog.ts`. Never retype, translate
   or embellish a product name, price, tagline, spec or description. Read it.
6. **Stay inside your file list.** §4. Another agent owns every other file.
   Add new files only inside your own directory.
7. **No console errors or warnings** at runtime. No unhandled promise rejections.
   Dispose geometries, materials, textures and render targets you create.
8. **Respect `prefers-reduced-motion`** and keep interactive targets ≥ 40px.
9. **No AI-slop.** Specifically banned: purple/blue gradients, emoji as icons,
   rounded card grids, glassmorphism panels, neon glow everywhere, drop-shadow
   stacks, centred hero layouts, generic "shop" UI. This must read as a Swiss
   brutalist fashion campaign, not a game store.

## 3. Visual direction (non-negotiable)

Bone white `#E8E6DF` paper, carbon black `#101010` type, chrome silver
`#B9BEC5` metal, royal blue `#2345F5` and acid green `#D5FF00` used sparingly as
punctuation. Large neo-grotesque display type, very tight tracking
(`-0.045em`), micro mono captions at `0.5625rem` with `0.16em` tracking.
Strict grid, hairline rules, enormous negative space, almost no border radius.
Think Maison Margiela's deconstruction, Balenciaga's absurd consumerism,
Dover Street Market's retail language — the design language only, never a copy.

## 4. File ownership

| Module   | Owns (may edit/create)                                        | Frozen exports it must provide |
|----------|---------------------------------------------------------------|--------------------------------|
| machine  | `src/machine/**`                                              | `buildVendingMachine(): VendingMachine` |
| products | `src/products/**`                                             | `buildProduct(id: ProductId): BuiltProduct` |
| stage    | `src/core/renderer.ts`, `src/core/camera.ts`, `src/audio/synth.ts` | `createStage`, `createCameraRig`, `createAudioBus` |
| ui-shell | `src/ui/hud.ts`, `src/ui/panels.ts`, `src/styles/ui.css`       | `createHud`, `createPanels` |
| campaign | `src/ui/campaign.ts`, `src/ui/poster.ts`, `src/ui/receipt.ts`, `src/styles/campaign.css` | `createCampaign`, `renderPoster`, `renderReceipt` |
| flow     | `src/app.ts`, `src/main.ts`, `src/anim/**`                    | `createApp` |

Frozen and read-only for everyone: `src/types.ts`, `src/data/catalog.ts`,
`src/core/*.ts`, `src/styles/tokens.css`, `src/styles/base.css`,
`src/ui/download.ts`, `index.html`, `package.json`, all config.

Scratch verification pages: you may create `dev/<module>.html` (+ its own
`.ts`) to preview your own module standalone with fixture data. Vite serves
`http://127.0.0.1:5173/dev/<module>.html`. Do not import another module's file
from a scratch page except through its frozen export.

If a frozen signature is genuinely insufficient, do **not** edit it — implement
around it and state the gap in your report.

## 5. Coordinate system

World units ≈ metres. The machine stands on `y = 0`, faces `+Z`, is roughly
`1.3 × 2.3 × 0.9`. A retail product is ≈ `0.16` tall with its origin at the
**base centre** so it can be dropped onto any surface. Product shelf anchors are
supplied by `MachineSlot.anchor` in machine-local space.

## 6. Judging criteria you will be reviewed against

1. Is the machine a real piece of industrial design — asymmetric structure,
   tight bevels, visible panel seams, real metal response — or a box?
2. Do the nine products differ in *silhouette*, not just colour?
3. Do metal / glass / paperboard / plastic read as unmistakably different
   materials under the same light?
4. Is the motion mechanically weighted (mass, inertia, precise cadence) rather
   than cartoonish?
5. Is the composition editorial — does it look like a brand campaign?
