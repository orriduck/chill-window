export type RenderFlag = 'gtao' | 'hex' | 'aerial'

const KNOWN: readonly RenderFlag[] = ['gtao', 'hex', 'aerial']

export function parseRenderFlags(search: string): ReadonlySet<RenderFlag> {
  const raw = new URLSearchParams(search).get('fx') ?? ''
  return new Set(raw.split(',').map((s) => s.trim()).filter((s): s is RenderFlag => (KNOWN as readonly string[]).includes(s)))
}

let cached: ReadonlySet<RenderFlag> | null = null

export function renderFlag(flag: RenderFlag): boolean {
  if (!cached) cached = parseRenderFlags(typeof window !== 'undefined' && window.location ? window.location.search : '')
  return cached.has(flag)
}
