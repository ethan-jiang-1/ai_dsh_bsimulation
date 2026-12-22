#!/usr/bin/env node
/**
 * Path-scoped local closeout runner backed by `lane-router.ts` and
 * `closeout-receipt.ts`.
 *
 *   pnpm verify:closeout [--print|--dry-run] [--full] [--no-cache]
 *                        [--base <ref>] [--files <csv>]
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertSupportedNode } from './require-node.ts'
import { runRoutedCli } from './closeout-receipt.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function main(): void {
  assertSupportedNode()
  const status = runRoutedCli(process.argv.slice(2), { cwd: ROOT, label: 'verify:closeout', mode: 'closeout' })
  if (status !== 0) process.exit(status)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
