import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { at } from '../helpers/paths.ts'
import { elementReact, jsxRuntimeFor } from '../helpers/client-bundle.ts'
import { apply, inject } from '../../packages/bizsim-pack/src/client/index.ts'
import { hasDshPrimitives, setDshPrimitives } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'
import { buildClient } from '../../tools/build/client.ts'

const DIR = at('packages/bizsim-pack/src/client')
const BUNDLE = at('packages/bizsim-pack/lib/client.js')

interface LoadedClientModule {
  apply?: () => unknown
  inject?: readonly string[]
}

interface MockBundleWindow {
  __ModuleLoader__: {
    load: (opts: { factory: (req: (id: string) => unknown) => LoadedClientModule }) => void
  }
}

function evalBundle(code: string, win: MockBundleWindow): void {
  const fn = vm.runInThisContext(`(function(window) {\n${code}\n})`) as (windowObj: MockBundleWindow) => void
  fn(win)
}

function clientFiles(dir = DIR, prefix = '', out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      clientFiles(path.join(dir, entry.name), rel, out)
    } else if (/\.(?:ts|tsx|css)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(rel)
    }
  }
  return out.sort()
}

test('client.js is the fresh rolldown AST build of the module graph and compiles multiline ESM syntax', async () => {
  assert.equal(fs.existsSync(path.join(DIR, 'client.js')), false, 'generated client.js must not sit inside src/client/')
  assert.equal(fs.existsSync(BUNDLE), true, 'packages/bizsim-pack/lib/client.js must exist')
  assert.equal(fs.readFileSync(BUNDLE, 'utf8'), await buildClient(), 'lib/client.js is stale; run pnpm build:pack')

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-rolldown-ast-'))
  try {
    fs.writeFileSync(
      path.join(tmp, 'a.ts'),
      'const localCollision = "alpha";\nexport function computeA(\n  x: number,\n): string {\n  return localCollision + ":" + x;\n}\n',
    )
    fs.writeFileSync(
      path.join(tmp, 'b.ts'),
      'const localCollision = "beta";\nfunction computeB(y: number): string { return localCollision + ":" + y; }\nexport {\n  computeB as aliasedB,\n};\n',
    )
    fs.writeFileSync(
      path.join(tmp, 'entry.ts'),
      [
        'import {',
        '  computeA,',
        "} from './a.ts';",
        'import {',
        '  aliasedB,',
        "} from './b.ts';",
        "export const inject = ['slots'] as const;",
        'export function apply() {',
        '  return computeA(1) + "|" + aliasedB(2);',
        '}',
        '',
      ].join('\n'),
    )
    const bundled = await buildClient({ entryFile: path.join(tmp, 'entry.ts') })
    let loaded: LoadedClientModule | undefined
    evalBundle(bundled, {
      __ModuleLoader__: {
        load: ({ factory }) => {
          loaded = factory(() => null)
        },
      },
    })
    assert.ok(loaded && typeof loaded.apply === 'function')
    assert.deepEqual(Object.keys(loaded).sort(), ['apply', 'inject'])
    assert.equal(loaded.apply(), 'alpha:1|beta:2')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('rolldown + lightningcss bundle compiles synthetic TSX + CSS Modules + inline CSS with scoped classes', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-tsx-cssm-'))
  try {
    fs.writeFileSync(
      path.join(tmp, 'card.module.css'),
      '.root { display: flex; gap: 8px; }\n.badge { color: red; }\n',
    )
    fs.writeFileSync(
      path.join(tmp, 'global.css'),
      '.bsim-synthetic-marker { padding: 4px; }\n',
    )
    fs.writeFileSync(
      path.join(tmp, 'entry.tsx'),
      [
        "import styles from './card.module.css';",
        "import globalCss from './global.css?inline';",
        "export const inject = ['slots'] as const;",
        'export function apply() {',
        '  return { styles, globalCss, view: <div className={styles.root}><span className={styles.badge}>ok</span></div> };',
        '}',
        '',
      ].join('\n'),
    )
    const bundled = await buildClient({ entryFile: path.join(tmp, 'entry.tsx') })
    let loaded: LoadedClientModule | undefined
    const jsxRuntime = jsxRuntimeFor()
    evalBundle(bundled, {
      __ModuleLoader__: {
        load: ({ factory }) => {
          loaded = factory((id: string) => (id === 'react/jsx-runtime' ? jsxRuntime : elementReact))
        },
      },
    })
    assert.ok(loaded && typeof loaded.apply === 'function')
    const out = loaded.apply() as {
      styles: { root: string; badge: string }
      globalCss: string
      view: { props: { className: string } }
    }
    assert.ok(out.styles.root && out.styles.root !== 'root', `CSS module .root should be scoped, got ${out.styles.root}`)
    assert.ok(out.styles.badge && out.styles.badge !== 'badge', `CSS module .badge should be scoped, got ${out.styles.badge}`)
    assert.match(out.globalCss, /\.bsim-synthetic-marker/)
    assert.equal(out.view.props.className, out.styles.root)
    assert.equal(bundled.includes(out.styles.root), true, 'CSS module style injector must embed scoped class selector')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('every refactored client module and stylesheet is named in the client map', () => {
  const map = fs.readFileSync(path.join(DIR, 'README.md'), 'utf8')
  const lines = map.split('\n')
  const files = clientFiles()
  assert.ok(files.length >= 25, `expected refactored 3-layer client modules, got ${files.length}`)
  for (const rel of files) {
    const dir = path.posix.dirname(rel)
    const base = path.posix.basename(rel)
    if (dir === '.') {
      assert.ok(map.includes(`\`${base}\``), `${rel} is not in src/client/README.md`)
    } else {
      const row = lines.find(line => line.includes(`\`${dir}/\``) && line.includes(`\`${base}\``))
      assert.ok(row, `${rel} is not mapped under \`${dir}/\` in src/client/README.md`)
    }
  }
})

test('the module namespace has no default export, and the client survives the real Loader unwrap', async () => {
  const ns = await import('../../packages/bizsim-pack/src/client/index.ts')
  assert.equal('default' in ns, false, 'a default export makes Loader.unwrapExports discard inject (postmortem 0001)')
  assert.deepEqual(Object.keys({ apply, inject }).sort(), ['apply', 'inject'], 'client entry must export only { apply, inject }')
  assert.ok(Array.isArray(inject) && inject.length > 0)
  assert.equal(typeof apply, 'function')
  const loader = Object.create(Loader.prototype) as Loader
  assert.equal(loader.unwrapExports(ns), ns, 'unwrapExports must round-trip the client namespace')
})

test('the shipped artifact is the client object, not a default-export wrapper', () => {
  let exported: LoadedClientModule | undefined
  const requested: string[] = []
  const jsxRuntime = jsxRuntimeFor()
  const fakeWindow: MockBundleWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory((id) => {
          requested.push(id)
          if (id === 'react') return elementReact
          if (id === 'react/jsx-runtime') return jsxRuntime
          if (id === '@deepseek-ai/dsh-client-ui-primitives/client') throw new Error('absent in keyless node')
          throw new Error(`unexpected require: ${id}`)
        })
      },
    },
  }
  evalBundle(fs.readFileSync(BUNDLE, 'utf8'), fakeWindow)
  assert.equal(requested.includes('react'), true)
  assert.equal(requested.includes('react/jsx-runtime'), true)
  assert.equal(requested.includes('@deepseek-ai/dsh-client-ui-primitives/client'), false,
    'the shipped client uses its local controls; the host package was a build-time-only seam')
  assert.ok(exported)
  assert.equal('default' in exported, false, 'the loader would drop inject if the artifact exposed default')
  assert.deepEqual(Object.keys(exported).sort(), ['apply', 'inject'], 'shipped client factory must export only { apply, inject }')
  assert.equal(typeof exported.apply, 'function')
  assert.ok(Array.isArray(exported.inject))
  const loader = Object.create(Loader.prototype) as Loader
  assert.equal(loader.unwrapExports(exported), exported)

  const mockPrimitives = {
    Tag: (p: Record<string, unknown>) => ({ type: 'mock-dsh-tag', props: p }),
    Button: { $$typeof: Symbol.for('react.forward_ref'), render: (p: Record<string, unknown>) => ({ type: 'mock-dsh-button', props: p }) },
  }
  let withPrimitives: LoadedClientModule | undefined
  evalBundle(fs.readFileSync(BUNDLE, 'utf8'), {
    __ModuleLoader__: {
      load: ({ factory }) => {
        withPrimitives = factory((id) => {
          if (id === 'react') return elementReact
          if (id === 'react/jsx-runtime') return jsxRuntime
          return mockPrimitives
        })
      },
    },
  })
  assert.ok(withPrimitives)
  assert.deepEqual(Object.keys(withPrimitives).sort(), ['apply', 'inject'])
  setDshPrimitives(mockPrimitives)
  assert.equal(hasDshPrimitives(), true, 'resolved host primitives must activate the adapter')
  setDshPrimitives(null)
  assert.equal(hasDshPrimitives(), false, 'missing primitives must fall back gracefully')
})
