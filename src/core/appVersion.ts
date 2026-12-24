import { scheduleIdleWork } from './mobileCompat'

const RELOAD_KEY = 'cw-chunk-reload'
/** Longer than a slow start, else a file that stays away reloads the page again and again. */
const RELOAD_GUARD_MS = 5 * 60_000

/**
 * After a deploy the code files of this page are gone from the server. Before the ride, a reload takes the
 * new version. During a ride the page keeps its version: the import fails and its caller tries again later.
 */
export function onMissingCode(
  event: Pick<Event, 'preventDefault'>,
  { riding, reload, storage, now = Date.now() }: {
    riding: boolean
    reload: () => void
    storage: Pick<Storage, 'getItem' | 'setItem'>
    now?: number
  }
): void {
  if (riding || now - Number(storage.getItem(RELOAD_KEY) ?? 0) < RELOAD_GUARD_MS) return
  storage.setItem(RELOAD_KEY, String(now))
  event.preventDefault()
  reload()
}

/** Puts the code of this version in the browser cache, one file at a time, so the ride never needs the server for it. */
export function keepRideCode(): () => void {
  const list = document.getElementById('ride-code')?.textContent
  if (!list) return () => {}
  let stopped = false
  const cancel = scheduleIdleWork(() => {
    void (async () => {
      for (const file of JSON.parse(list) as string[]) {
        if (stopped) return
        await fetch(file, { priority: 'low' }).then((res) => res.arrayBuffer()).catch(() => {})
      }
    })()
  }, { timeoutMs: 5000, fallbackDelayMs: 2000 })
  return () => {
    stopped = true
    cancel()
  }
}
