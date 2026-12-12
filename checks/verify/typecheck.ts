#!/usr/bin/env node
import { checkStaticShapes } from '../gates/static-shapes.ts'
import { repoRoot } from '../gates/lib.ts'
import { assertSupportedNode } from '../../tools/dev/require-node.ts'

assertSupportedNode()
const root = repoRoot()
const result = checkStaticShapes(root)
for (const error of result.errors) process.stderr.write(`${error}\n`)
process.stdout.write(result.ok ? 'typecheck: PASS\n' : `typecheck: FAIL (${result.errors.length} error(s))\n`)
process.exitCode = result.ok ? 0 : 1
