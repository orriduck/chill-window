export async function loadSourceModules(paths) {
  const { createServer } = await import('vite')
  const server = await createServer({
    configFile: false,
    root: process.cwd(),
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    define: { __APP_VERSION__: JSON.stringify('node') }
  })
  const modules = await Promise.all(paths.map((p) => server.ssrLoadModule(p)))
  return { server, modules }
}
