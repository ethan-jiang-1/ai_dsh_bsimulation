#!/usr/bin/env node
import { repoRoot } from '../gates/lib.ts'
import { checkOpenSpecAsync } from '../gates/openspec.ts'

async function main(): Promise<void> {
  const result = await checkOpenSpecAsync(repoRoot())
  for (const error of result.errors) process.stdout.write(`FAIL ${error}\n`)
  for (const warning of result.warnings) process.stdout.write(`WARN ${warning}\n`)
  if (result.ok) process.stdout.write('openspec: PASS\n')
  else process.stdout.write(`openspec: FAIL (${result.errors.length} errors)\n`)
  process.exitCode = result.ok ? 0 : 1
}

void main()
