#!/usr/bin/env node
import { runAllGates, repoRoot } from '../gates/index.mjs';

const root = repoRoot();
const result = runAllGates(root);

for (const gate of result.results) {
  const status = gate.ok ? 'PASS' : 'FAIL';
  process.stdout.write(`${status} ${gate.name}\n`);
  for (const error of gate.errors) process.stdout.write(`  - ${error}\n`);
  for (const warning of gate.warnings ?? []) process.stdout.write(`  ! ${warning}\n`);
}

if (result.ok) {
  process.stdout.write(`\nverify: PASS (${result.results.length} gates)\n`);
  process.exitCode = 0;
} else {
  process.stdout.write(`\nverify: FAIL (${result.errors.length} errors)\n`);
  process.exitCode = 1;
}
