/// <reference types="vitest/config" />
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { generateAssetHashesFile } from './scripts/generate-asset-hashes.mjs'

const COMPRESSIBLE_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
}

function previewGzipPlugin(): Plugin {
  const cache = new Map<string, Buffer>()
  return {
    name: 'chill-window-preview-gzip',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method === 'GET' || req.method === 'HEAD') {
          const [rawUrl, search = ''] = (req.url || '/').split('?')
          if (rawUrl === '/about' || rawUrl === '/about/') {
            req.url = `/about/index.html${search ? `?${search}` : ''}`
          } else if (rawUrl.endsWith('.ktx2')) {
            res.setHeader('Content-Type', 'image/ktx2')
          }
        }
        next()
      })
    },
    configurePreviewServer(server) {
      const distDir = resolve(__dirname, 'dist')
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next()
        const [rawUrl, search = ''] = (req.url || '/').split('?')
        if (rawUrl === '/about' || rawUrl === '/about/') {
          req.url = `/about/index.html${search ? `?${search}` : ''}`
        } else if (rawUrl.endsWith('.ktx2')) {
          res.setHeader('Content-Type', 'image/ktx2')
        }
        const accept = String(req.headers['accept-encoding'] ?? '')
        if (!accept.includes('gzip')) return next()

        const relPath =
          rawUrl === '/'
            ? '/index.html'
            : rawUrl === '/about' || rawUrl === '/about/'
              ? '/about/index.html'
              : rawUrl
        const extMatch = relPath.match(/\.[a-z0-9]+$/i)
        const ext = extMatch ? extMatch[0].toLowerCase() : ''
        const contentType = COMPRESSIBLE_MIME[ext]
        if (!contentType) return next()

        const filePath = resolve(distDir, relPath.replace(/^\/+/, ''))
        if (!filePath.startsWith(distDir) || !existsSync(filePath)) return next()

        let gz = cache.get(filePath)
        if (!gz) {
          gz = gzipSync(readFileSync(filePath), { level: 6 })
          cache.set(filePath, gz)
        }
        res.setHeader('Content-Type', contentType)
        res.setHeader('Content-Encoding', 'gzip')
        res.setHeader('Vary', 'Accept-Encoding')
        res.setHeader('Content-Length', String(gz.byteLength))
        res.statusCode = 200
        if (req.method === 'HEAD') {
          res.end()
        } else {
          res.end(gz)
        }
      })
    }
  }
}

function assetHashManifestPlugin(): Plugin {
  return {
    name: 'chill-window-asset-hashes',
    buildStart() {
      generateAssetHashesFile(__dirname)
    },
    configureServer() {
      generateAssetHashesFile(__dirname)
    }
  }
}

const BASIS_DIR = resolve(__dirname, 'node_modules/three/examples/jsm/libs/basis')
const BASIS_FILES: Record<string, string> = {
  'basis_transcoder.js': 'application/javascript; charset=utf-8',
  'basis_transcoder.wasm': 'application/wasm'
}

function basisTranscoderPlugin(): Plugin {
  return {
    name: 'chill-window-basis-transcoder',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url || '').split('?')[0].replace(/^\/basis\//, '')
        if (!req.url?.startsWith('/basis/') || !BASIS_FILES[name]) return next()
        res.setHeader('Content-Type', BASIS_FILES[name])
        res.end(readFileSync(resolve(BASIS_DIR, name)))
      })
    },
    generateBundle() {
      for (const name of Object.keys(BASIS_FILES)) {
        this.emitFile({ type: 'asset', fileName: `basis/${name}`, source: readFileSync(resolve(BASIS_DIR, name)) })
      }
    }
  }
}

/** Data of one leg: `legDownload.ts` loads it one leg ahead. */
const LINE_DATA = /\/src\/(generated\/lines\/[^/]+\/(towns|roads|landmarks)\.ts|world\/boston\/portland\/(towns|stationPlans)\/|world\/stations\/us(TownLots|HouseKit|Yards|UrbanKit)\.ts)/

/** Lists the code files of this build in index.html, for `keepRideCode`. */
function rideCodePlugin(): Plugin {
  return {
    name: 'chill-window-ride-code',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, { bundle }) => [{
        tag: 'script',
        attrs: { type: 'application/json', id: 'ride-code' },
        children: JSON.stringify(Object.values(bundle ?? {})
          .filter((f) => f.fileName.endsWith('.js') && !(f.type === 'chunk' && (LINE_DATA.test(f.facadeModuleId ?? '') || f.name === 'usUrbanKit')))
          .map((f) => `/${f.fileName}`)),
        injectTo: 'body'
      }]
    }
  }
}

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as {
  version?: string
}
const APP_VERSION = pkg.version || '2.4.19'

const LOCAL_VENDOR_FILE = resolve(__dirname, 'vendor/grassworks/grassworks.min.js')
const localVendorReal = existsSync(LOCAL_VENDOR_FILE) ? resolve(realpathSync(LOCAL_VENDOR_FILE), '..') : null

export default defineConfig({
  ...(localVendorReal
    ? {
        resolve: { preserveSymlinks: true, alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
        server: { fs: { allow: [__dirname, localVendorReal] } }
      }
    : {}),
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION)
  },
  // Preserve the package-relative worker URL used by the tree variant generator in dev.
  optimizeDeps: { entries: ['index.html'], exclude: ['@casmo/tree.js'] },
  plugins: [assetHashManifestPlugin(), basisTranscoderPlugin(), react(), rideCodePlugin(), previewGzipPlugin()],
  test: {
    // Geometry suites and Git subprocess fixtures contend heavily on shared developer hosts.
    maxWorkers: Math.max(1, Math.min(4, availableParallelism() - 1)),
    // Many geometry tests need more than the default 5 s when the machine is busy.
    testTimeout: 60_000,
    // Node 26 has a localStorage global that only warns; the app runs without it in tests.
    poolOptions: { forks: { execArgv: ['--no-experimental-webstorage'] } },
    setupFiles: ['src/__tests__/setup/realTrack.ts', 'src/__tests__/setup/yieldBetweenTests.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '.verify/**']
  },
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 3500,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three/webgpu', 'three/tsl'],
          vendor: ['react', 'react-dom', 'zustand', 'simplex-noise']
        }
      }
    }
  }
})
