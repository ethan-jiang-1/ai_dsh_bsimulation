import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isSuiteFile } from '../../../checks/test/lanes.ts'

const root = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)))
const URL_PATHNAME_AFTER_IMPORT_META = new RegExp('new URL\\([^)]*import\\.meta\\.url[^)]*\\)\\.pathname')

/**
 * A URL built from `import.meta.url` must not be resolved through its
 * `pathname`: on Windows it returns `/C:/...`, and a path with spaces is
 * percent-encoded. Test and probe roots must use `fileURLToPath`; this catches
 * the pattern at the source level, where a unit test cannot see it.
 */
test('test, check, and probe roots do not use URL.pathname', () => {
  const failures: string[] = []
  const walk = (rel: string): void => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(child)
      } else if (/\.(?:mjs|js|ts|tsx)$/.test(entry.name)) {
        // This file builds the pattern as a regex literal, so it matches itself.
        if (child === path.join('tests', 'checks', 'test', 'portable-paths.test.ts')) continue
        const text = fs.readFileSync(path.join(root, child), 'utf8')
        if (URL_PATHNAME_AFTER_IMPORT_META.test(text)) failures.push(child)
      }
    }
  }
  // The scope used to stop at the dev tooling, which is why the product CLI kept
  // a `new URL(import.meta.url).pathname` in `bsim init`: the rule existed and the
  // code that mattered was outside it.
  for (const rel of ['tests', 'checks', 'probes', 'packages']) walk(rel)
  assert.deepEqual(failures, [], `URL.pathname roots break on Windows or a path with spaces:\n${failures.join('\n')}`)
})

const REPO_PATH_FROM_CWD = new RegExp('path\\.resolve\\(\\s*[\'"]?(packages|tests|checks|probes|docs|openspec|_backlog)[/\\\\]')

/**
 * A repo path resolved against `process.cwd()` passes from the repository root
 * and fails from an IDE/temp cwd, which is exactly the "works from any cwd"
 * promise in tests/README. Use `at(...)` from tests/helpers/paths.mjs.
 */
test('tests do not resolve repo paths from the process cwd', () => {
  const failures: string[] = []
  const walk = (rel: string): void => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name)
      if (entry.isDirectory()) walk(child)
      else if (isSuiteFile(entry.name)) {
        const text = fs.readFileSync(path.join(root, child), 'utf8')
        if (REPO_PATH_FROM_CWD.test(text)) failures.push(child)
      }
    }
  }
  walk('tests')
  assert.deepEqual(failures, [], `repo paths resolved from cwd:\n${failures.join('\n')}`)
})
