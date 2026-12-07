import { isBuiltin } from 'node:module'
import { defineConfig, type UserConfig } from 'tsdown'

const DSH_EXTERNAL = /^@deepseek-ai\//

function createNodeEntryConfig(name: string, entryPath: string): UserConfig {
  return {
    name,
    entry: { [name]: entryPath },
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: false,
    clean: false,
    deps: {
      neverBundle: [DSH_EXTERNAL],
      alwaysBundle: (specifier: string) => !isBuiltin(specifier) && !DSH_EXTERNAL.test(specifier),
    },
  }
}

export default defineConfig([
  createNodeEntryConfig('index', 'src/index.ts'),
  createNodeEntryConfig('bsim-cli', 'scripts/bsim/cli-main.ts'),
])
