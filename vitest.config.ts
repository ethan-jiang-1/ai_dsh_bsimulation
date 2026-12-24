import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'
import { discoverVitestSuitesByProjects } from './checks/test/lanes.ts'
import { vendorSourcePlugin } from './checks/test/vendor-source.ts'
import { vitestWorkerBudget } from './checks/test/worker-budget.ts'
import { standardDecoratorPlugin, vitestExecArgv } from './vendor/dsh/vitest.shared.ts'

const ROOT = fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)))
const DSH = fs.realpathSync(path.join(ROOT, 'vendor/dsh'))
const UI_PRIMITIVES_CLIENT = path.join(DSH, 'packages/client/ui-primitives/src/client/index.ts')

if (!process.env.BSIM_REPO_ROOT) process.env.BSIM_REPO_ROOT = ROOT
const vitestSuites = discoverVitestSuitesByProjects(ROOT)

const pathsPlugin = () => tsconfigPaths({ projects: [path.join(DSH, 'tsconfig.base.json')] })

const sharedResolve = {
  dedupe: ['react', 'react-dom'],
  alias: [
    // DSH 0.3.0's package root is an empty Host entry and `/client` is the browser
    // bundle; tests resolve the `/client` specifier to the real source module.
    { find: /^@deepseek-ai\/dsh-client-ui-primitives\/client$/, replacement: UI_PRIMITIVES_CLIENT },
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

const coverageScopeAll = process.env.BSIM_COVERAGE_SCOPE === 'all'
const vitestCoverageInclude = coverageScopeAll
  ? [
    'packages/bizsim-pack/src/**/*.{mjs,js,ts,tsx}',
    'packages/bizsim-pack/scripts/bsim/**/*.{mjs,js,ts,tsx}',
  ]
  : ['packages/bizsim-pack/src/{client,shared}/**/*.{mjs,js,ts,tsx}']
const vitestCoverageExclude = [
  'packages/bizsim-pack/lib/**',
  ...(coverageScopeAll ? ['packages/bizsim-pack/scaffold/**', 'packages/bizsim-pack/scripts/bsim/cli.mjs'] : []),
  '**/bsim-data-*/**',
  '**/*.d.ts',
  '**/*.css',
]

export default defineConfig({
  plugins: [vendorSourcePlugin(DSH), pathsPlugin(), standardDecoratorPlugin()],
  resolve: sharedResolve,
  server: sharedServer,
  test: {
    execArgv: vitestExecArgv,
    pool: 'forks',
    maxWorkers: vitestWorkerBudget(),
    coverage: {
      provider: 'v8',
      reporter: ['lcovonly'],
      reportsDirectory: 'runtime/reports/test/vitest-coverage',
      include: vitestCoverageInclude,
      exclude: vitestCoverageExclude,
    },
    projects: [
      {
        plugins: [vendorSourcePlugin(DSH), pathsPlugin(), standardDecoratorPlugin()],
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
          include: vitestSuites.client,
        },
      },
      {
        plugins: [vendorSourcePlugin(DSH), pathsPlugin(), standardDecoratorPlugin()],
        resolve: sharedResolve,
        server: sharedServer,
        test: {
          name: 'node',
          environment: 'node',
          setupFiles: ['tests/helpers/vitest-node-setup.ts'],
          execArgv: vitestExecArgv,
          pool: 'forks',
          testTimeout: 60000,
          include: vitestSuites.node,
        },
      },
      {
        plugins: [vendorSourcePlugin(DSH), pathsPlugin(), standardDecoratorPlugin()],
        resolve: sharedResolve,
        server: sharedServer,
        test: {
          name: 'whole-client',
          environment: 'jsdom',
          css: { include: /packages\/bizsim-pack\/src\/client\// },
          execArgv: vitestExecArgv,
          pool: 'forks',
          testTimeout: 60000,
          include: [
            'tests/contracts/dsh-whole-client*.vitest.ts',
            'tests/contracts/dsh-slot-runtime.vitest.ts',
          ],
        },
      },
      {
        plugins: [vendorSourcePlugin(DSH), pathsPlugin(), standardDecoratorPlugin()],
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
