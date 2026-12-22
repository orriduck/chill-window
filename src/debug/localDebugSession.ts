export function localDebugRequested(dev: boolean, hostname: string, search: string): boolean {
  return dev && ['localhost', '127.0.0.1', '[::1]'].includes(hostname) &&
    new URLSearchParams(search).get('debugControls') === '1'
}

// Pin this at boot so changing the URL cannot turn persistence back on mid-session.
export const LOCAL_DEBUG_SESSION = import.meta.env.DEV && typeof window !== 'undefined' &&
  localDebugRequested(true, window.location.hostname, window.location.search)

const writes = new Map<string, string>()

/** Debug writes stay in this tab; reads initially see the rider's existing save. */
export function rideStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (typeof localStorage === 'undefined') return null
  if (!LOCAL_DEBUG_SESSION) return localStorage
  return {
    getItem: (key) => writes.has(key) ? writes.get(key)! : localStorage.getItem(key),
    setItem: (key, value) => { writes.set(key, value) }
  }
}
