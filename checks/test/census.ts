#!/usr/bin/env node
/**
 * Regenerate the tracked suite census after a deliberate add or move.
 *
 *   tsx checks/test/census.ts
 */
import { repoRoot } from '../gates/lib.ts'
import { SUITE_CENSUS, writeCensus } from './lanes.ts'

const { count } = writeCensus(repoRoot())
process.stdout.write(`suite census: ${count} suite(s) -> ${SUITE_CENSUS}\n`)
