/**
 * ABSURD GOODS® — dev/ products
 * Nine objects, one row, one neutral studio. Verifies silhouette separation,
 * material separation, height envelope, triangle and draw-call budgets.
 */
import '@fontsource-variable/archivo/index.css'
import '@fontsource/jetbrains-mono/400.css'
import '../src/styles/tokens.css'
import * as THREE from 'three'
import { createStage } from '../src/core/renderer'
import { PRODUCTS, PRODUCTS_ORDERED, euro } from '../src/data/catalog'
import { PRODUCT_IDS } from '../src/types'
import { buildProduct } from '../src/products/index'
import { drawCallsOf, heightOf, trianglesOf } from '../src/products/core'

const TRI_LIMIT = 45000
const CALL_LIMIT = 14
const H_MIN = 0.13
const H_MAX = 0.2

/** procedural studio environment: softboxes inside a mid-grey shell, no assets */
const studioEnvironment = (renderer: THREE.WebGLRenderer): THREE.Texture => {
  const env = new THREE.Scene()
  const shellGeo = new THREE.BoxGeometry(12, 12, 12)
  const shellMat = new THREE.MeshBasicMaterial({ color: 0x55534e, side: THREE.BackSide })
  env.add(new THREE.Mesh(shellGeo, shellMat))

  const panel = (w: number, h: number, k: number, pos: [number, number, number], look: [number, number, number]): void => {
    const g = new THREE.PlaneGeometry(w, h)
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(g, m)
    mesh.position.set(...pos)
    mesh.lookAt(new THREE.Vector3(...look))
    env.add(mesh)
  }
  panel(5.2, 5.2, 7.0, [0, 4.4, 0.4], [0, 0, 0]) /* overhead softbox */
  panel(0.5, 4.4, 12.0, [-3.2, 1.1, 1.4], [0, 0.6, 0]) /* strip light, camera left */
  panel(0.5, 4.4, 8.0, [3.0, 1.3, -1.4], [0, 0.6, 0]) /* strip light, rear right */
  panel(3.6, 0.8, 2.2, [0, 1.0, 3.4], [0, 0.4, 0]) /* low fill, camera front */
  panel(3.0, 1.4, 4.0, [0, 0.35, -3.4], [0, 0.4, 0]) /* low kicker behind: glass edge */

  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const target = pmrem.fromScene(env, 0.035)
  pmrem.dispose()
  env.traverse((n) => {
    const m = n as THREE.Mesh
    if (m.isMesh) {
      m.geometry.dispose()
      const mat = m.material
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat.dispose()
    }
  })
  return target.texture
}

/** soft radial contact shadow, painted on a canvas — no shadow maps needed */
const contactShadow = (): THREE.Mesh => {
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 256
  const ctx = cv.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 126)
    g.addColorStop(0, 'rgba(0,0,0,0.62)')
    g.addColorStop(0.35, 'rgba(0,0,0,0.3)')
    g.addColorStop(0.72, 'rgba(0,0,0,0.08)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const geo = new THREE.PlaneGeometry(1, 1)
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 1 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.0007
  mesh.name = 'contact-shadow'
  return mesh
}

const main = async (): Promise<void> => {
  await Promise.all([
    document.fonts.load("400 40px 'Archivo Variable'"),
    document.fonts.load("500 40px 'Archivo Variable'"),
    document.fonts.load("700 40px 'Archivo Variable'"),
    document.fonts.load("800 40px 'Archivo Variable'"),
    document.fonts.load("400 22px 'JetBrains Mono'"),
  ])

  const canvas = document.getElementById('stage') as HTMLCanvasElement
  const stage = createStage(canvas)
  const { renderer, scene, camera } = stage

  renderer.toneMappingExposure = 1.02
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

  /* backdrop: a neutral studio sweep — graded card behind, mid-bone floor */
  scene.background = new THREE.Color(0xc6c3ba)
  const floorGeo = new THREE.PlaneGeometry(14, 14)
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xbdbab1, roughness: 0.9, metalness: 0 })
  const floor = new THREE.Mesh(floorGeo, floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = 0
  floor.receiveShadow = true
  scene.add(floor)

  /* a graded backdrop card: glass and chrome need something to bend */
  const cardCv = document.createElement('canvas')
  cardCv.width = 8
  cardCv.height = 256
  const cardCtx = cardCv.getContext('2d')
  if (cardCtx) {
    const g = cardCtx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#cfccc3')
    g.addColorStop(0.28, '#bab7ad')
    g.addColorStop(0.42, '#6d6b64')
    g.addColorStop(0.78, '#6d6b64')
    g.addColorStop(0.95, '#a8a59c')
    g.addColorStop(1, '#a8a59c')
    cardCtx.fillStyle = g
    cardCtx.fillRect(0, 0, 8, 256)
  }
  const cardTex = new THREE.CanvasTexture(cardCv)
  cardTex.colorSpace = THREE.SRGBColorSpace
  const cardGeo = new THREE.PlaneGeometry(7, 0.86)
  const cardMat = new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.95, metalness: 0 })
  const backdrop = new THREE.Mesh(cardGeo, cardMat)
  backdrop.position.set(0, 0.43, -0.62)
  scene.add(backdrop)

  const envTex = studioEnvironment(renderer)
  scene.environment = envTex
  if ('environmentIntensity' in scene) (scene as unknown as { environmentIntensity: number }).environmentIntensity = 1

  const soloParam = new URLSearchParams(location.search).get('solo')
  const soloIds = soloParam ? soloParam.split(',').filter((x): x is (typeof PRODUCT_IDS)[number] => (PRODUCT_IDS as string[]).includes(x)) : []
  const shown = soloIds.length ? soloIds : PRODUCT_IDS
  const solo = soloIds.length > 0
  const spacing = 0.132
  const shadows: THREE.Mesh[] = []
  const built = shown.map((id, i) => {
    const p = buildProduct(id)
    const x = (i - (shown.length - 1) / 2) * spacing
    p.root.position.set(x, 0, 0)
    scene.add(p.root)
    const sh = contactShadow()
    sh.position.set(x, 0.0007, 0)
    const s = soloIds.length === 1 ? 0.34 : solo ? 0.26 : 0.2
    sh.scale.set(s, s, s)
    scene.add(sh)
    shadows.push(sh)
    return p
  })
  const builtAll = PRODUCT_IDS.map((id) => {
    const at = shown.indexOf(id)
    return at >= 0 ? built[at] : null
  })

  if (soloIds.length === 1) {
    const span = 0.3
    camera.position.set(span * 0.6, span * 0.46, span * 1.5)
    camera.fov = 26
    camera.lookAt(0, 0.082, 0)
  } else if (solo) {
    const span = 0.42 + shown.length * 0.09
    camera.position.set(span * 0.58, span * 0.42, span * 1.4)
    camera.fov = 26
    camera.lookAt(0, 0.08, 0)
  } else {
    camera.position.set(0.44, 0.285, 0.92)
    camera.fov = 30
    camera.lookAt(0, 0.076, 0)
  }
  camera.near = 0.02
  camera.far = 40
  camera.updateProjectionMatrix()

  stage.resize()
  stage.start()

  /* ── report ─────────────────────────────────────────────────────── */
  const tbody = document.querySelector('#report tbody') as HTMLElement
  const rows: string[] = []
  let worstTris = 0
  let overBudget = 0
  PRODUCTS_ORDERED.forEach((spec) => {
    const p = builtAll[PRODUCT_IDS.indexOf(spec.id)]
    if (!p) return
    const tri = trianglesOf(p.root)
    const calls = drawCallsOf(p.root)
    const hTri = trianglesOf(p.hero)
    const hCalls = drawCallsOf(p.hero)
    const hgt = heightOf(p.root)
    worstTris = Math.max(worstTris, tri, hTri)
    const bad = tri > TRI_LIMIT || calls > CALL_LIMIT || hgt < H_MIN || hgt > H_MAX
    if (bad) overBudget++
    rows.push(
      `<tr class="${bad ? 'over' : ''}">
        <td>${spec.id}</td>
        <td>${spec.name}</td>
        <td class="num">${hgt.toFixed(4)}</td>
        <td class="num">${tri.toLocaleString()}</td>
        <td class="num">${calls}</td>
        <td class="num">${hTri.toLocaleString()}</td>
        <td class="num">${hCalls}</td>
        <td class="num">${euro(spec.price)}</td>
      </tr>`,
    )
  })
  tbody.innerHTML = rows.join('')

  const measured = document.getElementById('measured')
  if (measured) {
    measured.textContent = overBudget === 0 ? `9 objects · max ${worstTris.toLocaleString()} tris · all within budget` : `${overBudget} OBJECT(S) OVER BUDGET`
    measured.style.color = overBudget === 0 ? '' : '#b00020'
  }

  /* eslint-disable no-console */
  console.info(
    '[products dev] ' +
      PRODUCTS_ORDERED.map((s) => {
        const p = builtAll[PRODUCT_IDS.indexOf(s.id)]
        return p ? `${s.id}:${trianglesOf(p.root)}t/${drawCallsOf(p.root)}dc` : `${s.id}:—`
      }).join(' '),
  )

  window.addEventListener('resize', () => stage.resize())

  /* keep the pipeline honest: everything the page made is disposable */
  window.addEventListener('beforeunload', () => {
    built.forEach((p) => p.dispose())
    shadows.forEach((s) => {
      s.geometry.dispose()
      const m = s.material as THREE.MeshBasicMaterial
      m.map?.dispose()
      m.dispose()
    })
    floorGeo.dispose()
    floorMat.dispose()
    envTex.dispose()
    stage.dispose()
  })
  void PRODUCTS
}

void main()
