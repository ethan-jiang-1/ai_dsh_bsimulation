#!/usr/bin/env node
/**
 * Build the browser client artifact from the ES module graph using rolldown.
 *
 * `packages/bizsim-pack/src/client/` is a standard ES module graph; DSH's Web
 * client loader expects one classic script at `packages/bizsim-pack/lib/client.js`
 * calling `window.__ModuleLoader__.load({ id, factory })`. We compile the graph
 * with the pinned workspace `rolldown` AST bundler (no regex stripping, no
 * manual file ordering, full multiline import/export & scope-collision safety).
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { assertSupportedNode } from '../dev/require-node.ts'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const ENTRY = path.join(ROOT, 'packages/bizsim-pack/src/client/index.ts')

const FALLBACK_PLATFORM_MODULES: readonly string[] = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

/**
 * Single source of truth for DSH Web client platform modules: reads the pinned
 * `vendor/dsh/packages/client/web/src/platform.ts` and falls back to the pinned
 * baseline list only when the submodule source is unavailable (e.g. partial test root).
 */
export function readPlatformModules(root: string = ROOT): Set<string> {
  const candidates = [
    path.join(root, 'vendor/dsh/packages/client/web/src/platform.ts'),
    path.join(ROOT, 'vendor/dsh/packages/client/web/src/platform.ts'),
  ]
  for (const file of candidates) {
    try {
      if (!fs.statSync(file).isFile()) continue
    } catch {
      continue
    }
    const text = fs.readFileSync(file, 'utf8')
    const block = /export const PLATFORM_MODULES\s*=\s*\[([\s\S]*?)\]/m.exec(text)?.[1]
    if (!block) continue
    const parsed = [...block.matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1] ?? '').filter(Boolean)
    if (parsed.length > 0) return new Set(parsed)
  }
  return new Set(FALLBACK_PLATFORM_MODULES)
}


/**
 * The bundler dependencies resolve through `tsdown`'s own install (see
 * `resolveBundlerDep`), so their package roots are not importable types from
 * here. These interfaces name exactly the surface this build uses; anything
 * else the packages export is deliberately out of view.
 */
interface LightningCssTransformResult {
  code: Buffer
  exports?: Record<string, { name: string }>
}

interface LightningCss {
  transform(options: {
    filename: string
    code: Buffer
    cssModules: false | { pattern: string }
    minify: boolean
  }): LightningCssTransformResult
}

interface RolldownPlugin {
  name: string
  resolveId(this: void, id: string, importer: string | undefined): string | { id: string; external: boolean } | null
  load(this: void, id: string): string | { code: string; moduleType: string } | null
}

interface RolldownBundle {
  generate(options: { format: 'cjs'; minify: boolean }): Promise<{ output: Array<{ code: string }> }>
  close(): Promise<void>
}

type RolldownBuild = (options: {
  input: string
  cwd: string
  tsconfig: false
  treeshake: boolean
  transform: { target: string; jsx: { runtime: string; importSource: string } }
  plugins: RolldownPlugin[]
}) => Promise<RolldownBundle>

/**
 * Resolve one bundler dependency from the closest install that has it: the
 * repository root, `tsdown`'s own dependency tree, or the vendored DSH checkout.
 * `shape` names the part of the module this build calls, so the caller states
 * the contract instead of the resolver guessing it.
 */
function resolveBundlerDep<T>(
  pkgName: 'rolldown' | 'lightningcss',
  shape: (value: unknown) => T,
): T {
  const rootRequire = createRequire(path.join(ROOT, 'package.json'))
  // `require` is untyped; the resolver boundary takes the loaded value as
  // `unknown` and `shape` decides what the caller gets.
  const load = (req: NodeJS.Require, name: string): unknown => req(name)
  const resolvers: Array<() => unknown> = [
    () => load(rootRequire, pkgName),
    () => load(createRequire(rootRequire.resolve('tsdown/package.json')), pkgName),
  ]
  const vendorPkg = path.join(ROOT, 'vendor/dsh/package.json')
  if (fs.existsSync(vendorPkg)) {
    const vendorRequire = createRequire(vendorPkg)
    resolvers.push(
      () => load(vendorRequire, pkgName),
      () => load(createRequire(vendorRequire.resolve('tsdown/package.json')), pkgName),
    )
  }
  let lastErr: unknown
  for (const load of resolvers) {
    try {
      const value = load()
      if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
        return shape(value)
      }
      lastErr = new Error(`${pkgName} resolved to a ${typeof value}`)
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`unable to resolve ${pkgName}`)
}

function createClientBuildPlugins(
  entryDir: string,
  lightningcss: LightningCss,
  platformModules: ReadonlySet<string>,
): RolldownPlugin[] {
  return [
    {
      name: 'bizsim-client-externals-and-styles',
      resolveId(id, importer) {
        if (platformModules.has(id)) {
          return { id, external: true }
        }
        const [filePart, query] = id.split('?') as [string, string | undefined]
        if ((filePart.endsWith('.css') || filePart.endsWith('.module.css')) && importer && !importer.startsWith('\0')) {
          const abs = path.resolve(path.dirname(importer), filePart)
          if (query === 'inline') return `${abs}?inline`
          if (!query) return abs
        }
        return null
      },
      load(id) {
        if (id.endsWith('.css?inline')) {
          const abs = id.slice(0, -'?inline'.length)
          const key = path.relative(entryDir, abs).split(path.sep).join('/')
          const rawCss = fs.readFileSync(abs, 'utf8')
          lightningcss.transform({
            filename: `packages/bizsim-pack/src/client/${key}`,
            code: Buffer.from(rawCss),
            cssModules: false,
            minify: false,
          })
          return {
            code: `export default ${JSON.stringify(rawCss)};`,
            moduleType: 'js',
          }
        }
        if (id.endsWith('.module.css')) {
          const key = path.relative(entryDir, id).split(path.sep).join('/')
          const result = lightningcss.transform({
            filename: `packages/bizsim-pack/src/client/${key}`,
            code: fs.readFileSync(id),
            cssModules: { pattern: '[hash]_[local]' },
            minify: true,
          })
          const classMap: Record<string, string> = {}
          const exports = result.exports ?? {}
          for (const name of Object.keys(exports).sort()) {
            classMap[name] = exports[name]?.name ?? name
          }
          const cssText = result.code.toString('utf8')
          return {
            code: [
              `if (typeof __registerStyle === 'function') __registerStyle(${JSON.stringify(key)}, ${JSON.stringify(cssText)});`,
              `export default ${JSON.stringify(classMap)};`,
            ].join('\n'),
            moduleType: 'js',
          }
        }
        if (id.endsWith('.css')) {
          const key = path.relative(entryDir, id).split(path.sep).join('/')
          const result = lightningcss.transform({
            filename: `packages/bizsim-pack/src/client/${key}`,
            code: fs.readFileSync(id),
            cssModules: false,
            minify: true,
          })
          const cssText = result.code.toString('utf8')
          return {
            code: [
              `if (typeof __registerStyle === 'function') __registerStyle(${JSON.stringify(key)}, ${JSON.stringify(cssText)});`,
              'export default {};',
            ].join('\n'),
            moduleType: 'js',
          }
        }
        return null
      },
    },
  ]
}

/**
 * Compile the client ES module graph into the `window.__ModuleLoader__.load`
 * wrapper string. Pure: does not write to disk.
 *
 * @param entryFile - the client entry module; defaults to the pack's `src/client/index.ts`.
 */
export async function buildClient({ entryFile = ENTRY }: { entryFile?: string } = {}): Promise<string> {
  if (!fs.existsSync(entryFile)) {
    throw new Error(`client entry module missing: ${entryFile}`)
  }
  const rolldown = resolveBundlerDep('rolldown', (value): RolldownBuild => (value as { rolldown: RolldownBuild }).rolldown)
  const lightningcss = resolveBundlerDep('lightningcss', value => value as LightningCss)
  // Pin NODE_ENV during rolldown compilation so Vitest (NODE_ENV=test) and CLI builds produce byte-identical output.
  const prevNodeEnv = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  let body: string
  const resolvedEntryDir = fs.realpathSync(path.dirname(entryFile))
  const candidateRoot = path.resolve(resolvedEntryDir, '../../../..')
  const isPackLayout = path.relative(candidateRoot, resolvedEntryDir).split(path.sep).join('/') === 'packages/bizsim-pack/src/client'
  const cwd = isPackLayout ? fs.realpathSync(candidateRoot) : ROOT
  const platformModules = readPlatformModules(cwd)
  try {
    const bundle = await rolldown({
      input: entryFile,
      cwd,
      tsconfig: false,
      treeshake: true,
      transform: {
        target: 'es2024',
        jsx: {
          runtime: 'automatic',
          importSource: 'react',
        },
      },
      plugins: createClientBuildPlugins(resolvedEntryDir, lightningcss, platformModules),
    })
    try {
      const { output } = await bundle.generate({
        format: 'cjs',
        minify: false,
      })
      const chunk = output[0]
      if (!chunk) throw new Error('rolldown produced no output chunk')
      body = chunk.code.trimEnd()
    } finally {
      await bundle.close()
    }
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv
  }
  const hasCssRegistry = body.includes('__registerStyle')
  const styleRuntime = hasCssRegistry
    ? [
      '    const __cssEntries = [];',
      '    function __mountStyle(key, css) {',
      "      if (typeof document === 'undefined' || !document.head) return;",
      "      const attr = 'dsh-bizsim-pack/' + key;",
      '      const sel = \'style[data-plugin="dsh-bizsim-pack"][data-plugin-css="\' + attr + \'"]\';',
      '      let el = document.head.querySelector(sel) || document.querySelector(sel);',
      '      if (!el) {',
      "        el = document.createElement('style');",
      "        el.setAttribute('data-plugin', 'dsh-bizsim-pack');",
      "        el.setAttribute('data-plugin-css', attr);",
      '        el.textContent = css;',
      '        document.head.appendChild(el);',
      '      } else if (el.textContent !== css) {',
      '        el.textContent = css;',
      '      }',
      '    }',
      '    function __unmountStyle(key) {',
      "      if (typeof document === 'undefined' || !document.head) return;",
      "      const attr = 'dsh-bizsim-pack/' + key;",
      '      const sel = \'style[data-plugin="dsh-bizsim-pack"][data-plugin-css="\' + attr + \'"]\';',
      '      const el = document.head.querySelector(sel) || document.querySelector(sel);',
      '      if (el && typeof el.remove === \'function\') el.remove();',
      '    }',
      '    function __registerStyle(key, css) {',
      '      __cssEntries.push([key, css]);',
      '      __mountStyle(key, css);',
      '    }',
    ].join('\n')
    : ''
  const applyWrap = hasCssRegistry
    ? [
      "    if (_plugin && typeof _plugin.apply === 'function' && __cssEntries.length > 0) {",
      '      const _origApply = _plugin.apply;',
      '      return Object.assign({}, _plugin, {',
      '        apply(ctx) {',
      '          if (ctx && typeof ctx.effect === \'function\') {',
      '            ctx.effect(() => {',
      '              for (const [key, css] of __cssEntries) __mountStyle(key, css);',
      '              return () => {',
      '                for (const [key] of __cssEntries) __unmountStyle(key);',
      '              };',
      "            }, 'bizsim: css modules');",
      '          } else {',
      '            for (const [key, css] of __cssEntries) __mountStyle(key, css);',
      '          }',
      '          return _origApply.call(this, ctx);',
      '        },',
      '      });',
      '    }',
    ].join('\n')
    : ''
  return [
    '// GENERATED FILE — do not edit. Source: src/client/**; run pnpm build:pack.',
    'window.__ModuleLoader__.load({',
    "  id: 'dsh-bizsim-pack',",
    '  factory: function (require) {',
    '    const exports = {};',
    styleRuntime,
    body,
    '    const _plugin = exports;',
    applyWrap,
    '    return _plugin;',
    '  },',
    '});',
    '',
  ].filter((line, i, arr) => !(line === '' && i > 0 && i < arr.length - 1)).join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  assertSupportedNode()
  const argv = process.argv.slice(2)
  const checkOnly = argv.includes('--check')
  const rootFlagIndex = argv.indexOf('--root')
  let targetRoot = ROOT
  if (rootFlagIndex >= 0) {
    const rawRoot = argv[rootFlagIndex + 1]
    if (!rawRoot || rawRoot.startsWith('--')) {
      process.stderr.write('client: --root requires a directory path\n')
      process.exit(1)
    }
    targetRoot = path.resolve(rawRoot)
  }
  const targetEntry = path.join(targetRoot, 'packages/bizsim-pack/src/client/index.ts')
  const targetOut = path.join(targetRoot, 'packages/bizsim-pack/lib/client.js')
  const text = await buildClient({ entryFile: targetEntry })
  if (checkOnly) {
    let isFile = false
    try {
      isFile = fs.statSync(targetOut).isFile()
    } catch {
      isFile = false
    }
    if (!isFile) {
      process.stderr.write(`client: missing regular file ${path.relative(targetRoot, targetOut)}; run pnpm build:client\n`)
      process.exit(1)
    }
    const disk = fs.readFileSync(targetOut, 'utf8')
    if (disk !== text) {
      process.stderr.write(`client: ${path.relative(targetRoot, targetOut)} is stale against src/client/**; run pnpm build:client\n`)
      process.exit(1)
    }
    process.stdout.write(`client: fresh (${path.relative(targetRoot, targetOut)})\n`)
    process.exit(0)
  }
  fs.mkdirSync(path.dirname(targetOut), { recursive: true })
  fs.writeFileSync(targetOut, text)
  process.stdout.write(`client: wrote ${path.relative(targetRoot, targetOut)} via rolldown (${text.split('\n').length - 1} lines)\n`)
}
