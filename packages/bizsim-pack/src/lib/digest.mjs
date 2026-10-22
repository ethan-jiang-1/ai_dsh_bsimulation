import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from './state.mjs';

/** Canonical digest for the frozen Basis pair, plus the source ledger when present. */
export function basisDigest(runDir) {
  const text = fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8');
  const json = fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8');
  const sources = path.join(runDir, 'basis/sources.json');
  const ledger = fs.existsSync(sources) ? fs.readFileSync(sources, 'utf8') : '';
  return sha256(`${text}\n${json}\n${ledger}\n`);
}
