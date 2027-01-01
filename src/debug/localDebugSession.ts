export const FIXED_SPEED_MAX_KMH = 300

export function localDebugRequested(dev: boolean, hostname: string, search: string): boolean {
  return dev && ['localhost', '127.0.0.1', '[::1]'].includes(hostname) &&
    new URLSearchParams(search).get('debugControls') === '1'
}

// Pin this at boot so changing the URL cannot turn persistence back on mid-session.
export const LOCAL_DEBUG_SESSION = import.meta.env.DEV && typeof window !== 'undefined' &&
  localDebugRequested(true, window.location.hostname, window.location.search)

let inMemory = LOCAL_DEBUG_SESSION

/** From here until the next page load nothing of this ride reaches the rider's save. */
export function keepSaveUntouched(): void {
  inMemory = true
}

const writes = new Map<string, string>()

/** Debug writes stay in this tab; reads initially see the rider's existing save. */
export function rideStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (typeof localStorage === 'undefined') return null
  if (!inMemory) return localStorage
  return {
    getItem: (key) => writes.has(key) ? writes.get(key)! : localStorage.getItem(key),
    setItem: (key, value) => { writes.set(key, value) }
  }
}
