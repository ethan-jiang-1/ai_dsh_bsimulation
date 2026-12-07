import fs from 'node:fs'
import { availableParallelism } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'
import { discoverVitestSuites } from './checks/test/lanes.mjs'
import { standardDecoratorPlugin, vitestExecArgv } from './vendor/dsh/vitest.shared.ts'

const ROOT = fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)))
const DSH = fs.realpathSync(path.join(ROOT, 'vendor/dsh'))

if (!process.env.BSIM_REPO_ROOT) process.env.BSIM_REPO_ROOT = ROOT

const pathsPlugin = () => tsconfigPaths({ projects: [path.join(DSH, 'tsconfig.base.json')] })

const vendorSourcePlugin = () => ({
  name: 'bsim-vendor-dsh-types-to-src',
  enforce: 'pre' as const,
  resolveId(source: string, importer?: string) {
    if (!importer || !source.includes('/lib/types/') || !source.endsWith('.js')) return null
    const baseDir = fs.existsSync(importer) ? path.dirname(fs.realpathSync(importer)) : path.dirname(importer)
    const resolved = source.startsWith('.') ? path.resolve(baseDir, source) : source
    const normalized = resolved.split(path.sep).join('/')
    const dshNorm = DSH.split(path.sep).join('/')
    const prefix = `${dshNorm}/packages/`
    if (!normalized.startsWith(prefix)) return null
    const rest = normalized.slice(prefix.length)
    const marker = '/lib/types/'
    const idx = rest.indexOf(marker)
    if (idx < 0) return null
    const pkgRel = rest.slice(0, idx)
    const subRel = rest.slice(idx + marker.length, -3)
    for (const ext of ['.ts', '.tsx']) {
      const candidate = path.join(DSH, 'packages', pkgRel, 'src', `${subRel}${ext}`)
      if (fs.existsSync(candidate)) return candidate
    }
    return null
  },
})

const sharedResolve = {
  dedupe: ['react', 'react-dom'],
  alias: [
    { find: /^react$/, replacement: path.join(ROOT, 'node_modules/react/index.js') },
    { find: /^react\/jsx-runtime$/, replacement: path.join(ROOT, 'node_modules/react/jsx-runtime.js') },
    { find: /^react\/jsx-dev-runtime$/, replacement: path.join(ROOT, 'node_modules/react/jsx-dev-runtime.js') },
    { find: /^react-dom$/, replacement: path.join(ROOT, 'node_modules/react-dom/index.js') },
    { find: /^react-dom\/client$/, replacement: path.join(ROOT, 'node_modules/react-dom/client.js') },
    { find: /^react-dom\/server$/, replacement: path.join(ROOT, 'node_modules/react-dom/server.node.js') },
  ],
}

const sharedServer = {
  fs: {
    allow: [ROOT, DSH],
  },
}

export default defineConfig({
  plugins: [vendorSourcePlugin(), pathsPlugin(), standardDecoratorPlugin()],
  resolve: sharedResolve,
  server: sharedServer,
  test: {
    execArgv: vitestExecArgv,
    pool: 'forks',
    coverage: {
      provider: 'v8',
      reporter: ['lcovonly'],
      reportsDirectory: 'runtime/reports/test/vitest-coverage',
      include: ['packages/bizsim-pack/src/{client,shared}/**/*.{mjs,js,ts,tsx}'],
      exclude: ['packages/bizsim-pack/client/**', '**/bsim-data-*/**', '**/*.d.ts', '**/*.css'],
    },
    projects: [
      {
        plugins: [vendorSourcePlugin(), pathsPlugin(), standardDecoratorPlugin()],
        resolve: sharedResolve,
        server: sharedServer,
        test: {
          name: 'client',
          environment: 'jsdom',
          css: true,
          setupFiles: ['tests/helpers/vitest-client-setup.ts'],
          execArgv: vitestExecArgv,
          pool: 'forks',
          testTimeout: 60000,
          include: discoverVitestSuites(ROOT),
        },
      },
      {
        plugins: [vendorSourcePlugin(), pathsPlugin(), standardDecoratorPlugin()],
        resolve: sharedResolve,
        server: sharedServer,
        test: {
          name: 'whole-client',
          environment: 'jsdom',
          css: { include: /packages\/bizsim-pack\/src\/client\// },
          execArgv: vitestExecArgv,
          pool: 'forks',
          maxWorkers: Math.min(3, availableParallelism()),
          testTimeout: 60000,
          include: [
            'tests/contracts/dsh-whole-client*.vitest.ts',
            'tests/contracts/dsh-slot-runtime.vitest.ts',
          ],
        },
      },
      {
        plugins: [vendorSourcePlugin(), pathsPlugin(), standardDecoratorPlugin()],
        resolve: sharedResolve,
        server: sharedServer,
        test: {
          name: 'unit',
          execArgv: vitestExecArgv,
          pool: 'forks',
          testTimeout: 30000,
          include: ['tests/**/*.vitest.{ts,tsx}'],
          exclude: [
            'tests/contracts/dsh-whole-client*.vitest.ts',
            'tests/contracts/dsh-slot-runtime.vitest.ts',
          ],
        },
      },
    ],
  },
})
