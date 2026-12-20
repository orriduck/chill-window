import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('zustand', async () => {
  const actual = await vi.importActual<typeof import('zustand')>('zustand')
  return {
    ...actual,
    create: <T,>(createState: import('zustand').StateCreator<T, [], []>) => {
      const store = actual.create<T>(createState)
      const wrapped = ((selector?: (s: T) => unknown) =>
        selector ? selector(store.getState()) : store.getState()) as typeof store
      Object.assign(wrapped, store)
      return wrapped
    }
  }
})

import {
  BOOT_ERROR_MESSAGE,
  buildBootErrorDiagnostics,
  extractSameOriginBuildFrame,
  normalizeBootBackend,
  normalizeBootStage
} from '../core/bootDiagnostics'
import { APP_VERSION_TAG } from '../core/assetVersion'
import { INITIAL_TRAIN_STATE, useTrainStore } from '../store/trainStore'
import { App } from '../ui/App'

const ORIGIN = 'https://chill-window.orriduck.workers.dev'

afterEach(() => {
  useTrainStore.setState({
    ...INITIAL_TRAIN_STATE,
    actions: {}
  })
})

describe('bootDiagnostics strict allowlist & sanitizer', () => {
  it('normalizes render backend strictly to the allowlisted enum', () => {
    expect(normalizeBootBackend('WebGPU')).toBe('webgpu')
    expect(normalizeBootBackend('webgpu')).toBe('webgpu')
    expect(normalizeBootBackend('WebGL 2')).toBe('webgl2')
    expect(normalizeBootBackend('webgl2')).toBe('webgl2')
    expect(normalizeBootBackend('WebGL')).toBe('webgl')
    expect(normalizeBootBackend('WebGPU (Apple M4 Max GPU)')).toBe('unknown')
    expect(normalizeBootBackend('ANGLE (Metal, Apple M3 Pro)')).toBe('unknown')
    expect(normalizeBootBackend('Mozilla/5.0 iPhone OS 26')).toBe('unknown')
    expect(normalizeBootBackend('')).toBe('unknown')
    expect(normalizeBootBackend(null)).toBe('unknown')
    expect(normalizeBootBackend(undefined)).toBe('unknown')
    expect(normalizeBootBackend(42)).toBe('unknown')
  })

  it('normalizes boot stage strictly to known startup stages', () => {
    expect(normalizeBootStage('GRAPHICS ENGINE')).toBe('GRAPHICS ENGINE')
    expect(normalizeBootStage('ASSET FOUNDRY')).toBe('ASSET FOUNDRY')
    expect(normalizeBootStage('WORLD CORRIDOR')).toBe('WORLD CORRIDOR')
    expect(normalizeBootStage('ROLLING STOCK')).toBe('ROLLING STOCK')
    expect(normalizeBootStage('TSL PIPELINES')).toBe('TSL PIPELINES')
    expect(normalizeBootStage('STATION SURROUNDINGS')).toBe('STATION SURROUNDINGS')
    expect(normalizeBootStage('READY FOR BOARDING')).toBe('READY FOR BOARDING')
    expect(normalizeBootStage('tsl pipelines')).toBe('TSL PIPELINES')
    expect(normalizeBootStage('TSL PIPELINES ?token=secret')).toBe('UNKNOWN')
    expect(normalizeBootStage('Loading https://evil.example/?id=123')).toBe('UNKNOWN')
    expect(normalizeBootStage('RangeError: out of bounds')).toBe('UNKNOWN')
    expect(normalizeBootStage(null)).toBe('UNKNOWN')
    expect(normalizeBootStage(undefined)).toBe('UNKNOWN')
  })

  it('extracts ONLY filename:line:col from same-origin V8 and JavaScriptCore frames, stripping origin, query, hash and function names', () => {
    const v8Stack = [
      'RangeError: Range consisting of offset and length are out of bounds',
      `    at secretFunctionName (${ORIGIN}/assets/index-CF55oX93.js?token=DO_NOT_LEAK&u=alice#hash_secret:123:45)`
    ].join('\n')
    expect(extractSameOriginBuildFrame(v8Stack, ORIGIN)).toBe('index-CF55oX93.js:123:45')

    const v8BareStack = `    at ${ORIGIN}/assets/three-CfgfhbHY.js?v=999:88:12`
    expect(extractSameOriginBuildFrame(v8BareStack, ORIGIN)).toBe('three-CfgfhbHY.js:88:12')

    const jscStack = [
      'subarray@[native code]',
      `internalLoader@${ORIGIN}/assets/WorldStreamer-ChrG2i8R.js?probe=DO_NOT_LEAK#frag:456:78`
    ].join('\n')
    expect(extractSameOriginBuildFrame(jscStack, ORIGIN)).toBe('WorldStreamer-ChrG2i8R.js:456:78')

    const devSrcStack = `    at init (http://localhost:5173/src/core/Engine.ts?t=1700000:1095:42)`
    expect(extractSameOriginBuildFrame(devSrcStack, 'http://localhost:5173')).toBe(
      'Engine.ts:1095:42'
    )
  })

  it('skips cross-origin, extension, blob, data, eval, anonymous, userinfo, traversal, and malformed frames', () => {
    const mixedRejectedThenValid = [
      'RangeError: DO_NOT_LEAK device_id=FAKE-DEV-99999 Apple M99 FakeGPU',
      '    at tracker (https://evil.example/assets/index-CF55oX93.js?secret=DO_NOT_LEAK:1:2)',
      '    at chrome-extension://abcdef123456/content.js:10:20',
      '    at safari-web-extension://987654/inject.js:5:6',
      '    at moz-extension://abc/script.js:1:1',
      '    at webkit-masked-url://hidden/:1:1',
      `    at blob:${ORIGIN}/1234-5678:10:20`,
      '    at data:text/javascript,alert(1):1:1',
      `    at eval (eval at foo (${ORIGIN}/assets/index-CF55oX93.js:1:2), <anonymous>:1:1)`,
      `eval code@${ORIGIN}/assets/index-CF55oX93.js:2:3`,
      '    at new Promise (<anonymous>)',
      `    at https://user:pass@chill-window.orriduck.workers.dev/assets/index-CF55oX93.js:3:4`,
      `    at ${ORIGIN}/assets/../secret.js:5:6`,
      `    at ${ORIGIN}/not-assets/other.js:7:8`,
      `    at ${ORIGIN}/assets/index-CF55oX93.js:notnum:10`,
      `    at realAppFrame (${ORIGIN}/assets/index-CF55oX93.js:210:19)`
    ].join('\n')

    expect(extractSameOriginBuildFrame(mixedRejectedThenValid, ORIGIN)).toBe(
      'index-CF55oX93.js:210:19'
    )

    // Only bad frames -> returns null cleanly
    const onlyBad = [
      '    at https://evil.example/assets/index-CF55oX93.js:1:2',
      '    at chrome-extension://abcdef/script.js:10:20',
      '    at safari-web-extension://1234/script.js:10:20',
      '    at webkit-masked-url://hidden/:1:1',
      `    at blob:${ORIGIN}/uuid:1:2`,
      '    at data:text/javascript,void 0:1:2',
      '    at eval (<anonymous>:1:1)',
      `    at ${ORIGIN}/assets/index-CF55oX93.js:999:0`,
      `    at ${ORIGIN}/assets/index-CF55oX93.js:12:34?after=secret`
    ].join('\n')
    expect(extractSameOriginBuildFrame(onlyBad, ORIGIN)).toBeNull()
    expect(extractSameOriginBuildFrame(undefined, ORIGIN)).toBeNull()
    expect(extractSameOriginBuildFrame(null, ORIGIN)).toBeNull()
    expect(extractSameOriginBuildFrame('', ORIGIN)).toBeNull()
    expect(extractSameOriginBuildFrame('not a stack', 'null')).toBeNull()
  })

  it('handles missing/non-Error thrown values and never leaks message, stack, URL params, device IDs, UA, or GPU info', () => {
    const errNoStack = new RangeError(
      'Range out of bounds https://evil.example/?token=DO_NOT_LEAK device=FAKE-DEV-99'
    )
    delete errNoStack.stack

    expect(
      buildBootErrorDiagnostics({
        err: errNoStack,
        backend: 'WebGPU',
        stage: 'TSL PIPELINES',
        origin: ORIGIN
      })
    ).toEqual({
      version: APP_VERSION_TAG,
      backend: 'webgpu',
      stage: 'TSL PIPELINES',
      frame: null
    })

    for (const thrown of ['raw secret string ?x=1', null, undefined, 123, { foo: 'bar' }]) {
      expect(
        buildBootErrorDiagnostics({
          err: thrown,
          backend: 'Apple M99 FakeGPU',
          stage: 'Mozilla/5.0 iPhone secret',
          version: 'bad-version?secret=1',
          origin: ORIGIN
        })
      ).toEqual({
        version: APP_VERSION_TAG,
        backend: 'unknown',
        stage: 'UNKNOWN',
        frame: null
      })
    }
  })

  it('renders only allowlisted diagnostic fields on the Renderer Unavailable screen', () => {
    const diagnostics = buildBootErrorDiagnostics({
      err: Object.assign(
        new RangeError('DO_NOT_LEAK https://evil.example/?probe_secret=DO_NOT_LEAK'),
        {
          stack: [
            'RangeError: DO_NOT_LEAK device_id=FAKE-DEV-99999 Apple M99 FakeGPU',
            '    at https://evil.example/leak.js?secret=DO_NOT_LEAK:9:9',
            `    at buildPass (${ORIGIN}/assets/index-CF55oX93.js?probe_secret=DO_NOT_LEAK#frag:123:45)`
          ].join('\n')
        }
      ),
      backend: 'WebGL 2',
      stage: 'TSL PIPELINES',
      origin: ORIGIN
    })

    useTrainStore.getState().setBootError(BOOT_ERROR_MESSAGE, diagnostics)
    const html = renderToStaticMarkup(React.createElement(App))

    expect(html).toContain('Renderer Unavailable')
    expect(html).toContain('Chill Window')
    expect(html).toContain(BOOT_ERROR_MESSAGE)
    expect(html).toContain(APP_VERSION_TAG)
    expect(html).toContain('webgl2')
    expect(html).toContain('TSL PIPELINES')
    expect(html).toContain('index-CF55oX93.js:123:45')
    expect(html).toContain('Retry Journey')

    expect(html).not.toContain('DO_NOT_LEAK')
    expect(html).not.toContain('evil.example')
    expect(html).not.toContain('FAKE-DEV-99999')
    expect(html).not.toContain('FakeGPU')
    expect(html).not.toContain('buildPass')
    expect(html).not.toContain('probe_secret')
    expect(html).not.toContain(ORIGIN)
  })

  it('omits the Frame row cleanly when no safe same-origin frame is available', () => {
    useTrainStore.getState().setBootError(BOOT_ERROR_MESSAGE, {
      version: APP_VERSION_TAG,
      backend: 'unknown',
      stage: 'GRAPHICS ENGINE',
      frame: null
    })
    const html = renderToStaticMarkup(React.createElement(App))
    expect(html).toContain('data-testid="boot-diag-version"')
    expect(html).toContain('data-testid="boot-diag-backend"')
    expect(html).toContain('data-testid="boot-diag-stage"')
    expect(html).not.toContain('data-testid="boot-diag-frame"')
  })
})
