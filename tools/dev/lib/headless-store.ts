#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * `dsh --profile headless` composes base + the headless bundle. That bundle
 * deliberately has no Host and does **not** mount the local credential store,
 * so a one-shot task reports MISSING_CREDENTIAL even when the Web Models page
 * saved a key. This helper mounts `@deepseek-ai/dsh-credentials-local` into the
 * user's headless profile patch, idempotently. The profile itself is created by
 * DSH; this only edits its patch layer under the isolated DSH_HOME.
 */
export const STORE = '@deepseek-ai/dsh-credentials-local'
export const FRAGMENT = `- insert:\n    - id: credentials\n      name: '${STORE}'\n`

/** What mounting the credential store did, or why it could not. */
export type HeadlessStoreResult =
  | { ok: true; changed: boolean; file: string }
  | { ok: false; changed: false; reason: string }

export function ensureHeadlessStore(home: string): HeadlessStoreResult {
  const dir = path.join(home, 'profiles', 'headless')
  const file = path.join(dir, 'cordis.patch.yml')
  if (!fs.existsSync(path.join(dir, 'package.json'))) {
    return { ok: false, changed: false, reason: `headless profile is not installed at ${dir}; run \`pnpm dsh --version\` once to create it` }
  }
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '[]\n'
  if (text.includes(STORE)) return { ok: true, changed: false, file }
  const comments = text.split('\n').filter(line => line.trimStart().startsWith('#')).join('\n')
  const body = text.replace(/^#.*$/gm, '').trim()
  const next = body === '' || body === '[]'
    ? `${comments ? `${comments}\n` : ''}${FRAGMENT}`
    : `${text.replace(/\s*$/, '')}\n${FRAGMENT}`
  fs.writeFileSync(file, next, 'utf8')
  return { ok: true, changed: true, file }
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invoked) {
  const index = process.argv.indexOf('--home')
  const home = index >= 0 ? process.argv[index + 1] : process.env.DSH_HOME
  if (!home) {
    process.stderr.write('headless-store: pass --home <dir> or set DSH_HOME\n')
    process.exit(2)
  }
  const result = ensureHeadlessStore(path.resolve(home))
  if (!result.ok) {
    process.stderr.write(`headless-store: ${result.reason}\n`)
    process.exit(1)
  }
  process.stdout.write(`headless-store: ${result.changed ? 'mounted' : 'already mounted'} ${STORE}\n`)
}
