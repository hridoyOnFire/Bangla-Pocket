import { useSyncExternalStore } from 'react'

export interface PersistedStore<T> {
  get: () => T
  set: (next: T) => void
  subscribe: (listener: () => void) => () => void
}

/** A tiny localStorage-backed store that stays in sync across components. */
export function createPersistedStore<T>(key: string, initial: T): PersistedStore<T> {
  let cache: T | undefined
  const listeners = new Set<() => void>()

  const get = (): T => {
    if (cache !== undefined) return cache
    try {
      const raw = localStorage.getItem(key)
      cache = raw ? (JSON.parse(raw) as T) : initial
    } catch {
      cache = initial
    }
    return cache
  }

  const set = (next: T) => {
    cache = next
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* storage unavailable: keep in memory only */
    }
    listeners.forEach((listener) => listener())
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  return { get, set, subscribe }
}

export function useStore<T>(store: PersistedStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get)
}
