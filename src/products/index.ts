/**
 * ABSURD GOODS® — src/products
 *
 * `buildProduct(id)` returns the retail object (origin at base centre, ~0.16
 * units tall) and a campaign hero variant. Nine objects, nine silhouettes, four
 * material classes — metal, glass, paperboard and plastic — separated by
 * measurable physical properties rather than by colour.
 */
import * as THREE from 'three'
import type { BuiltProduct, ProductId, ProductSpec } from '../types'
import { PRODUCTS } from '../data/catalog'
import { Kit, heroClone } from './core'
import { build001, build002, build003 } from './products-a'
import { build004, build005, build006 } from './products-b'
import { build007, build008, build009 } from './products-c'

export type Builder = (kit: Kit, spec: ProductSpec) => THREE.Group

export const BUILDERS: Record<ProductId, Builder> = {
  '001': build001,
  '002': build002,
  '003': build003,
  '004': build004,
  '005': build005,
  '006': build006,
  '007': build007,
  '008': build008,
  '009': build009,
}

/**
 * The hero is the same geometry under better light: material instances are
 * cloned (never shared) and pushed toward their ideal state — glass loses
 * roughness, metal loses frosting, plastic gains coat. Retail keeps the more
 * forgiving finish, which is what a vending machine would actually stock.
 */
const heroise = (kit: Kit, hero: THREE.Group): void => {
  hero.traverse((n) => {
    const m = n as THREE.Mesh
    if (!m.isMesh) return
    const clone = (mat: THREE.Material): THREE.Material => {
      const c = mat.clone() as THREE.MeshStandardMaterial
      kit.mat(c)
      const role = (mat.userData.role as string | undefined) ?? ''
      if (role === 'glass') {
        const p = c as THREE.MeshPhysicalMaterial
        p.roughness = Math.max(0.02, (p.roughness ?? 0.1) * 0.82)
        p.clearcoat = Math.min(1, (p.clearcoat ?? 0) + 0.1)
        p.envMapIntensity = (p.envMapIntensity ?? 1) * 1.25
      } else if (role === 'metal') {
        c.roughness = Math.max(0.04, (c.roughness ?? 0.3) * 0.78)
        c.envMapIntensity = (c.envMapIntensity ?? 1) * 1.2
      } else if (role === 'plastic') {
        const p = c as THREE.MeshPhysicalMaterial
        if ('clearcoat' in p) p.clearcoat = Math.min(1, (p.clearcoat ?? 0) + 0.14)
        c.envMapIntensity = (c.envMapIntensity ?? 1) * 1.12
      } else {
        c.envMapIntensity = (c.envMapIntensity ?? 1) * 1.06
      }
      return c
    }
    m.material = Array.isArray(m.material) ? m.material.map(clone) : clone(m.material)
  })
}

export const buildProduct = (id: ProductId): BuiltProduct => {
  const spec = PRODUCTS[id]
  const build = BUILDERS[id]
  if (!build) throw new Error(`Unknown product id: ${id}`)

  const kit = new Kit()
  const root = build(kit, spec)
  const hero = heroClone(kit, root)
  heroise(kit, hero)

  return {
    id,
    root,
    hero,
    dispose: () => kit.dispose(),
  }
}

export { Kit } from './core'
export { trianglesOf, drawCallsOf, heightOf } from './core'
