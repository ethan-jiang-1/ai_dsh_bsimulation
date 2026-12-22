#!/usr/bin/env node
/**
 * Path-scoped local pre-push router.
 *
 * The full coverage/mutants matrix is the CI and release proof, not the cost of
 * every daily push. Routing logic lives in `tools/dev/lane-router.ts` (shared
 * with `tools/dev/verify-closeout.ts`); this entry adds push-time receipt reuse
 * and `--full` CI matrix invocation.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertSupportedNode } from './require-node.ts'
import {
  changedBase,
  changedPaths,
  packageJsonScriptsOnly,
  runPlan,
  selectPrePushPlan,
  type PrePushPlan,
  type PrePushProfile,
} from './lane-router.ts'
import { runRoutedCli } from './closeout-receipt.ts'

export {
  changedBase,
  changedPaths,
  packageJsonScriptsOnly,
  runPlan,
  selectPrePushPlan,
  type PrePushPlan,
  type PrePushProfile,
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function main(): void {
  assertSupportedNode()
  const status = runRoutedCli(process.argv.slice(2), { cwd: ROOT, label: 'pre-push', mode: 'pre-push' })
  if (status !== 0) process.exit(status)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
