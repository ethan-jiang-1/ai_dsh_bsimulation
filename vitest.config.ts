import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'
import { standardDecoratorPlugin, vitestExecArgv } from './vendor/dsh/vitest.shared.ts'

const ROOT = fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)))
const DSH = fs.realpathSync(path.join(ROOT, 'vendor/dsh'))

const pathsPlugin = () => tsconfigPaths({ projects: [path.join(DSH, 'tsconfig.base.json')] })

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
  plugins: [pathsPlugin(), standardDecoratorPlugin()],
  resolve: sharedResolve,
  server: sharedServer,
  test: {
    execArgv: vitestExecArgv,
    pool: 'forks',
    projects: [
      {
        plugins: [pathsPlugin(), standardDecoratorPlugin()],
        resolve: sharedResolve,
        server: sharedServer,
        test: {
          name: 'whole-client',
          environment: 'jsdom',
          execArgv: vitestExecArgv,
          pool: 'forks',
          testTimeout: 60000,
          include: [
            'tests/contracts/dsh-whole-client.vitest.ts',
            'tests/contracts/dsh-slot-runtime.vitest.ts',
          ],
        },
      },
      {
        plugins: [pathsPlugin(), standardDecoratorPlugin()],
        resolve: sharedResolve,
        server: sharedServer,
        test: {
          name: 'unit',
          execArgv: vitestExecArgv,
          pool: 'forks',
          testTimeout: 30000,
          include: ['tests/**/*.vitest.{ts,tsx}'],
          exclude: [
            'tests/contracts/dsh-whole-client.vitest.ts',
            'tests/contracts/dsh-slot-runtime.vitest.ts',
          ],
        },
      },
    ],
  },
})
