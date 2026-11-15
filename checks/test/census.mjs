#!/usr/bin/env node
/**
 * Regenerate the tracked suite census after a deliberate add or move.
 *
 *   node checks/test/census.mjs
 *
 * The census is a baseline, not a derived report: the runner and the
 * suite-discovery test fail when the live tree and the JSON disagree.
 */
import { repoRoot } from '../gates/lib.mjs';
import { SUITE_CENSUS, writeCensus } from './lanes.mjs';

const { count } = writeCensus(repoRoot());
process.stdout.write(`suite census: ${count} suite(s) -> ${SUITE_CENSUS}\n`);
