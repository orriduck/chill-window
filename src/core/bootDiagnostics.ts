import { APP_VERSION_TAG } from './assetVersion'

export const BOOT_ERROR_MESSAGE = 'Graphics initialization paused. Please try again.'

export const BOOT_BACKENDS = ['webgpu', 'webgl2', 'webgl', 'unknown'] as const
export type BootBackend = (typeof BOOT_BACKENDS)[number]

export const BOOT_STAGES = [
  'GRAPHICS ENGINE',
  'ASSET FOUNDRY',
  'WORLD CORRIDOR',
  'ROLLING STOCK',
  'TSL PIPELINES',
  'STATION SURROUNDINGS',
  'READY FOR BOARDING'
] as const
export type BootStage = (typeof BOOT_STAGES)[number] | 'UNKNOWN'

export interface BootErrorDiagnostics {
  readonly version: string
  readonly backend: BootBackend
  readonly stage: BootStage
  readonly frame: string | null
}

const BOOT_STAGE_SET = new Set<string>(BOOT_STAGES)
const VERSION_RE = /^v\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?$/
const MAX_STACK_LINES = 32
const MAX_LINE_COL = 9_999_999

const REJECTED_LINE_RE =
  /<anonymous>|\[native code\]|(?:^|[\s(@])eval(?:\s*\(|\s+code\b|\s*@)/i
const REJECTED_SCHEME_PREFIX_RE =
  /^(?:blob|data|chrome-extension|safari-web-extension|moz-extension|webkit-masked-url|file|javascript):/i
const V8_PAREN_FRAME_RE = /^at\s+[^()]+\(([^()]+)\)$/
const V8_BARE_FRAME_RE = /^at\s+(\S+)$/
const URL_LINE_COL_RE = /^(.+):(\d{1,7}):(\d{1,7})$/
const SAFE_ASSET_PATH_RE =
  /^\/(?:assets\/[A-Za-z0-9._-]+\.(?:m?js)|src\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:m?js|tsx?))$/
const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]{1,120}\.(?:m?js|tsx?)$/

export function normalizeBootBackend(raw: unknown): BootBackend {
  if (typeof raw !== 'string') return 'unknown'
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (normalized === 'webgpu') return 'webgpu'
  if (normalized === 'webgl2') return 'webgl2'
  if (normalized === 'webgl') return 'webgl'
  return 'unknown'
}

export function normalizeBootStage(raw: unknown): BootStage {
  if (typeof raw !== 'string') return 'UNKNOWN'
  const normalized = raw.trim().toUpperCase()
  return BOOT_STAGE_SET.has(normalized) ? (normalized as BootStage) : 'UNKNOWN'
}

function normalizeBuildVersion(raw: unknown): string {
  if (typeof raw === 'string' && VERSION_RE.test(raw.trim())) {
    return raw.trim()
  }
  return VERSION_RE.test(APP_VERSION_TAG) ? APP_VERSION_TAG : 'v0.0.0'
}

function resolveAllowedOrigin(originOverride?: string): string | null {
  const candidate =
    typeof originOverride === 'string'
      ? originOverride
      : typeof window !== 'undefined' && window.location
        ? window.location.origin
        : ''
  if (!candidate || candidate === 'null') return null
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.origin
  } catch {
    return null
  }
}

function extractFrameTarget(line: string): string | null {
  const parenMatch = V8_PAREN_FRAME_RE.exec(line)
  if (parenMatch) return parenMatch[1].trim()

  const bareMatch = V8_BARE_FRAME_RE.exec(line)
  if (bareMatch) return bareMatch[1].trim()

  const atIdx = line.lastIndexOf('@')
  if (atIdx >= 0) {
    const afterAt = line.slice(atIdx + 1).trim()
    return afterAt || null
  }

  return line
}

export function extractSameOriginBuildFrame(
  stack: unknown,
  originOverride?: string
): string | null {
  if (typeof stack !== 'string' || stack.length === 0) return null
  const expectedOrigin = resolveAllowedOrigin(originOverride)
  if (!expectedOrigin) return null

  const lines = stack.split(/\r?\n/, MAX_STACK_LINES)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || REJECTED_LINE_RE.test(line)) continue

    const target = extractFrameTarget(line)
    if (!target || /\s/.test(target) || target.startsWith('<') || target.startsWith('[')) {
      continue
    }
    if (REJECTED_SCHEME_PREFIX_RE.test(target)) continue

    const locMatch = URL_LINE_COL_RE.exec(target)
    if (!locMatch) continue

    const [, rawUrl, lineStr, colStr] = locMatch
    const lineNo = Number(lineStr)
    const colNo = Number(colStr)
    if (
      !Number.isInteger(lineNo) ||
      !Number.isInteger(colNo) ||
      lineNo < 1 ||
      colNo < 1 ||
      lineNo > MAX_LINE_COL ||
      colNo > MAX_LINE_COL
    ) {
      continue
    }

    let parsed: URL
    try {
      parsed = new URL(rawUrl)
    } catch {
      continue
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue
    if (parsed.username || parsed.password) continue
    if (parsed.origin !== expectedOrigin) continue

    const pathname = parsed.pathname
    if (
      !pathname ||
      pathname.includes('..') ||
      pathname.includes('%') ||
      pathname.includes('\\') ||
      !SAFE_ASSET_PATH_RE.test(pathname)
    ) {
      continue
    }

    const filename = pathname.slice(pathname.lastIndexOf('/') + 1)
    if (!SAFE_FILENAME_RE.test(filename)) continue

    return `${filename}:${lineNo}:${colNo}`
  }

  return null
}

export function buildBootErrorDiagnostics(input: {
  err: unknown
  backend?: unknown
  stage?: unknown
  version?: string
  origin?: string
}): BootErrorDiagnostics {
  const stack =
    input.err && typeof input.err === 'object' && 'stack' in input.err
      ? (input.err as { stack?: unknown }).stack
      : null

  return {
    version: normalizeBuildVersion(input.version),
    backend: normalizeBootBackend(input.backend),
    stage: normalizeBootStage(input.stage),
    frame: extractSameOriginBuildFrame(stack, input.origin)
  }
}
