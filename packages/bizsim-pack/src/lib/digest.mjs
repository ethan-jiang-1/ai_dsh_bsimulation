import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from './state.mjs';

/** Canonical digest for the frozen Basis pair. */
export function basisDigest(runDir) {
  const text = fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8');
  const json = fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8');
  return sha256(`${text}\n${json}\n`);
}
