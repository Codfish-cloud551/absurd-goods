/**
 * FROZEN STORE — the single authority over session state.
 * Owned by the dispatcher; every module reads through it, nobody else writes.
 */
import type { PanelName, Phase, ProductId, ReceiptRecord } from '../types'
import { PRODUCT_IDS } from '../types'
import { PRODUCTS } from '../data/catalog'
import { Emitter } from './events'

export const MAX_STOCK = 3

export interface StoreSnapshot {
  phase: Phase
  selected: ProductId | null
  /** Digits currently on the keypad display, e.g. "00" */
  typed: string
  stock: Record<ProductId, number>
  collection: ReceiptRecord[]
  soundOn: boolean
  panel: PanelName | null
  /** True when every SKU is exhausted. */
  soldOut: boolean
}

export interface Store {
  get(): Readonly<StoreSnapshot>
  subscribe(fn: (s: Readonly<StoreSnapshot>) => void): () => void
  onPurchase(fn: (r: ReceiptRecord) => void): () => void
  setPhase(p: Phase): void
  setSelected(id: ProductId | null): void
  pushDigit(d: string): void
  popDigit(): void
  clearTyped(): void
  setSound(on: boolean): void
  toggleSound(): boolean
  setPanel(p: PanelName | null): void
  stockOf(id: ProductId): number
  isSoldOut(id: ProductId): boolean
  /** Commits a transaction. Returns null when the SKU has no stock left. */
  purchase(id: ProductId): ReceiptRecord | null
  restock(): void
  takeAll(): ReceiptRecord[]
}

const emptyStock = (): Record<ProductId, number> => {
  const out = {} as Record<ProductId, number>
  for (const id of PRODUCT_IDS) out[id] = MAX_STOCK
  return out
}

/** Deterministic-looking, session-unique transaction reference. */
const makeTxn = (serial: number): string => {
  const alphabet = '0123456789ABCDEF'
  let seed = (serial * 2654435761 + 0x9e3779b9) >>> 0
  let out = ''
  for (let i = 0; i < 4; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    out += alphabet[(seed >>> 24) & 0xf]
  }
  seed = (seed * 22695477 + 1) >>> 0
  return `AG-${out}-${alphabet[(seed >>> 8) & 0xf]}${alphabet[(seed >>> 12) & 0xf]}`
}

export const createStore = (): Store => {
  const bus = new Emitter<{ change: StoreSnapshot; purchase: ReceiptRecord }>()

  const state: StoreSnapshot = {
    phase: 'boot',
    selected: null,
    typed: '',
    stock: emptyStock(),
    collection: [],
    soundOn: false,
    panel: null,
    soldOut: false,
  }

  const snapshot = (): Readonly<StoreSnapshot> => ({
    ...state,
    stock: { ...state.stock },
    collection: state.collection.slice(),
    soldOut: PRODUCT_IDS.every((id) => state.stock[id] <= 0),
  })

  const commit = (): void => bus.emit('change', snapshot() as StoreSnapshot)

  return {
    get: snapshot,
    subscribe(fn) {
      const off = bus.on('change', fn)
      fn(snapshot())
      return off
    },
    onPurchase(fn) {
      return bus.on('purchase', fn)
    },
    setPhase(p) {
      if (state.phase === p) return
      state.phase = p
      commit()
    },
    setSelected(id) {
      if (state.selected === id) return
      state.selected = id
      state.typed = id ?? ''
      commit()
    },
    pushDigit(d) {
      if (state.typed.length >= 3) return
      state.typed += d
      commit()
    },
    popDigit() {
      if (!state.typed.length) return
      state.typed = state.typed.slice(0, -1)
      commit()
    },
    clearTyped() {
      if (!state.typed.length) return
      state.typed = ''
      commit()
    },
    setSound(on) {
      if (state.soundOn === on) return
      state.soundOn = on
      commit()
    },
    toggleSound() {
      state.soundOn = !state.soundOn
      commit()
      return state.soundOn
    },
    setPanel(p) {
      if (state.panel === p) return
      state.panel = p
      commit()
    },
    stockOf(id) {
      return state.stock[id]
    },
    isSoldOut(id) {
      return state.stock[id] <= 0
    },
    purchase(id) {
      if (state.stock[id] <= 0) return null
      const spec = PRODUCTS[id]
      const record: ReceiptRecord = {
        serial: state.collection.length + 1,
        productId: id,
        name: spec.name,
        price: spec.price,
        txn: makeTxn(state.collection.length + 1),
        date: new Date().toISOString(),
      }
      state.stock[id] -= 1
      state.collection.push(record)
      commit()
      bus.emit('purchase', record)
      return record
    },
    restock() {
      for (const id of PRODUCT_IDS) state.stock[id] = MAX_STOCK
      commit()
    },
    takeAll() {
      return state.collection.slice()
    },
  }
}
