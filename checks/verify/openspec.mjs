#!/usr/bin/env node
import { repoRoot } from '../gates/lib.mjs';
import { checkOpenSpec } from '../gates/openspec.mjs';

const result = checkOpenSpec(repoRoot());
for (const error of result.errors) process.stdout.write(`FAIL ${error}\n`);
for (const warning of result.warnings ?? []) process.stdout.write(`WARN ${warning}\n`);
if (result.ok) process.stdout.write('openspec: PASS\n');
else process.stdout.write(`openspec: FAIL (${result.errors.length} errors)\n`);
process.exitCode = result.ok ? 0 : 1;
