#!/usr/bin/env node
import { checkStaticShapesAsync } from '../gates/static-shapes.ts'
import { repoRoot } from '../gates/lib.ts'
import { assertSupportedNode } from '../../tools/dev/require-node.ts'

async function main(): Promise<void> {
  assertSupportedNode()
  const root = repoRoot()
  const noWrite = process.argv.includes('--no-write')
  const result = await checkStaticShapesAsync(root, { noWrite })
  for (const error of result.errors) process.stderr.write(`${error}\n`)
  process.stdout.write(result.ok ? 'typecheck: PASS\n' : `typecheck: FAIL (${result.errors.length} error(s))\n`)
  process.exitCode = result.ok ? 0 : 1
}

void main()
