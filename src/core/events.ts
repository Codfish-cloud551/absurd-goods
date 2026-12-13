/** Minimal typed event emitter. No dependencies, no wildcards, no magic. */
export type Unsubscribe = () => void

export class Emitter<E extends Record<string, unknown>> {
  private listeners = new Map<keyof E, Set<(payload: never) => void>>()

  on<K extends keyof E>(event: K, fn: (payload: E[K]) => void): Unsubscribe {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(fn as (payload: never) => void)
    return () => set!.delete(fn as (payload: never) => void)
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    const set = this.listeners.get(event)
    if (!set) return
    for (const fn of Array.from(set)) {
      try {
        ;(fn as (p: E[K]) => void)(payload)
      } catch (err) {
        console.error(`[emitter] listener for "${String(event)}" threw`, err)
      }
    }
  }

  clear(): void {
    this.listeners.clear()
  }
}
