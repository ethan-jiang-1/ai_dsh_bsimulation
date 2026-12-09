import fs from 'node:fs'
import path from 'node:path'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { createRequire } from 'node:module'
import { errorMessage, repoRoot } from './lib.ts'
import { checkedFiles, productFiles, SOURCE_ROOTS } from './product-files.ts'

const require = createRequire(import.meta.url)

export { checkedFiles, productFiles }

/** Every shipped host, CLI, and client module is checked under `--strictNullChecks`. */
export const STRICT_FILES: string[] = checkedFiles(repoRoot())

function resolveTsc(tscPath: string | null): { ok: boolean; errors: string[]; tsc: string | null } {
  let tsc = tscPath
  if (!tsc) {
    try {
      tsc = require.resolve('typescript/bin/tsc')
    } catch (error) {
      return { ok: false, errors: [`static-shapes: cannot resolve typescript: ${errorMessage(error)}`], tsc: null }
    }
  }
  if (!fs.existsSync(tsc)) {
    return { ok: false, errors: [`static-shapes: cannot run tsc: ${tsc} does not exist`], tsc: null }
  }
  return { ok: true, errors: [], tsc }
}

function collectTscErrors(result: SpawnSyncReturns<string>, prefix = ''): string[] {
  if (result.error) {
    return [`static-shapes: cannot run tsc: ${result.error.message}`]
  }
  const output = `${result.stdout}\n${result.stderr}`
  const errors = output
    .split('\n')
    .map(line => line.trim())
    .filter(line => /error TS\d+/.test(line))
    .map(line => (prefix ? `${prefix} ${line}` : line))
  if (result.status !== 0 && errors.length === 0) {
    errors.push(`static-shapes: tsc exited ${String(result.status ?? 'null')}: ${output.trim() || '(no output)'}`)
  }
  return errors
}

function runTsc(
  root: string,
  tsc: string,
  files: readonly string[],
  { types = ['node'], strictNullChecks = false }: { types?: readonly string[]; strictNullChecks?: boolean } = {},
): string[] {
  const args = [
    tsc,
    '--ignoreConfig',
    '--noEmit',
    '--allowJs',
    '--checkJs',
    '--strict', 'false',
    ...(strictNullChecks ? ['--strictNullChecks', 'true'] : []),
    '--noImplicitAny', 'false',
    '--noUnusedLocals',
    '--noUnusedParameters',
    '--skipLibCheck',
    '--allowImportingTsExtensions',
    '--module', 'nodenext',
    '--moduleResolution', 'nodenext',
    '--target', 'es2022',
  ]
  if (types.length > 0) args.push('--types', types.join(','))
  args.push(...files)

  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  return collectTscErrors(result)
}

function runTscProject(root: string, tsc: string, projectArgs: readonly string[], prefix: string): string[] {
  const result = spawnSync(process.execPath, [tsc, ...projectArgs], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  return collectTscErrors(result, prefix)
}

/**
 * Inline escape hatches this repo does not allow. A waiver belongs in a ledger
 * (`coverage-baseline.json` `ignore`, `complexity-budget.json`, the closed-set
 * baselines), where it is reviewable as data — never as a comment that silences
 * a rule the author does not have to name.
 */
const FORBIDDEN_SUPPRESSION = new RegExp(
  [
    String.raw`\/\/\s*@ts-(?:ignore|expect-error|nocheck)\b`,
    String.raw`\/\*\s*eslint-disable\b`,
    String.raw`\/\/\s*eslint-disable(?:-next-line|-line)?\b`,
    String.raw`\/\*\s*oxlint-disable\b`,
    String.raw`\/\/\s*oxlint-disable(?:-next-line|-line)?\b`,
    String.raw`\/\*\s*v8\s+ignore\b`,
    String.raw`\/\/\s*v8\s+ignore\b`,
    String.raw`(?:\/\/|\/\*)\s*jscpd:ignore-(?:start|stop)\b`,
  ].join('|'),
)

function findSuppressionErrors(root: string, files: readonly string[]): string[] {
  const errors: string[] = []
  for (const rel of files) {
    const abs = path.resolve(root, rel)
    if (!fs.existsSync(abs)) continue
    const lines = fs.readFileSync(abs, 'utf8').split('\n')
    for (let i = 0; i < lines.length; i += 1) {
      if (FORBIDDEN_SUPPRESSION.test(lines[i] ?? '')) {
        errors.push(
          `static-shapes: forbidden type/lint suppression at ${rel}:${i + 1}`
          + ' (a waiver belongs in a ledger entry with a reason, not an inline directive)',
        )
      }
    }
  }
  return errors
}

function isJsScript(rel: string): boolean {
  return /\.(?:mjs|js)$/.test(rel)
}

function sameFileSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const setA = new Set(a)
  return b.every(item => setA.has(item))
}

export function checkStaticShapes(
  root: string,
  {
    files,
    strictFiles,
    types = ['node'],
    tscPath = null,
  }: {
    files?: string[] | undefined
    strictFiles?: string[] | undefined
    types?: string[] | undefined
    tscPath?: string | null | undefined
  } = {},
): { ok: boolean; errors: string[] } {
  const checked = files ?? checkedFiles(root)
  if (checked.length === 0) {
    const roots = SOURCE_ROOTS.join(', ')
    return { ok: false, errors: [`static-shapes: no product files under ${roots}; an empty input proves nothing`] }
  }

  const resolved = resolveTsc(tscPath)
  if (!resolved.ok || !resolved.tsc) return { ok: false, errors: resolved.errors }

  const errors = [...findSuppressionErrors(root, checked)]
  const explicitMode = files !== undefined || strictFiles !== undefined

  if (!explicitMode) {
    const jsChecked = checked.filter(isJsScript)
    if (jsChecked.length > 0) {
      for (const err of runTsc(root, resolved.tsc, jsChecked, { types, strictNullChecks: true })) {
        errors.push(`[strictNullChecks] ${err}`)
      }
    }
    if (fs.existsSync(path.join(root, 'packages/bizsim-pack/tsconfig.json'))) {
      errors.push(...runTscProject(root, resolved.tsc, ['-b', 'packages/bizsim-pack'], '[tsc -b]'))
    }
    if (fs.existsSync(path.join(root, 'tsconfig.scripts.json'))) {
      errors.push(...runTscProject(root, resolved.tsc, ['--noEmit', '-p', 'tsconfig.scripts.json'], '[tsconfig.scripts]'))
    }
    return { ok: errors.length === 0, errors }
  }

  const strictTargets = strictFiles ?? checked
  const jsStrict = strictTargets.filter(isJsScript)
  const jsChecked = checked.filter(isJsScript)

  const missing = strictTargets.filter(rel => !fs.existsSync(path.resolve(root, rel)))
  if (missing.length > 0) {
    for (const rel of missing) errors.push(`static-shapes: missing strict file ${rel}`)
    if (jsChecked.length > 0) {
      errors.push(...runTsc(root, resolved.tsc, jsChecked, { types, strictNullChecks: false }))
    }
    return { ok: false, errors }
  }

  if (jsStrict.length > 0 && sameFileSet(jsChecked, jsStrict)) {
    for (const err of runTsc(root, resolved.tsc, jsStrict, { types, strictNullChecks: true })) {
      errors.push(`[strictNullChecks] ${err}`)
    }
  } else {
    const strictSet = new Set(jsStrict)
    const nonStrict = jsChecked.filter(rel => !strictSet.has(rel))
    if (nonStrict.length > 0) {
      errors.push(...runTsc(root, resolved.tsc, nonStrict, { types, strictNullChecks: false }))
    }
    if (jsStrict.length > 0) {
      for (const err of runTsc(root, resolved.tsc, jsStrict, { types, strictNullChecks: true })) {
        errors.push(`[strictNullChecks] ${err}`)
      }
    }
  }

  const tsTargets = [...new Set([...checked, ...strictTargets])].filter(rel => !isJsScript(rel))
  if (tsTargets.length > 0) {
    for (const err of runTsc(root, resolved.tsc, tsTargets, { types, strictNullChecks: true })) {
      errors.push(`[strict] ${err}`)
    }
  }

  return { ok: errors.length === 0, errors }
}
