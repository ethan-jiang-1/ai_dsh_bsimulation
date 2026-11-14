import fs from 'node:fs';
import path from 'node:path';
import { readState, sha256 } from './state.mjs';

/** The digest of one candidate PLAN, used by PEV-C binding. */
export function planDigest(runDir, candidateId) {
  const file = path.join(runDir, 'candidates', candidateId, 'PLAN.md');
  return sha256(fs.readFileSync(file, 'utf8'));
}

/** The ledger identity for the digest: readiness/review are review state, not material identity. */
function canonicalLedger(text) {
  try {
    const data = JSON.parse(text);
    const sources = (data.sources ?? []).map((source) => {
      const { readiness, reviewed_by, ...identity } = source;
      return identity;
    });
    return JSON.stringify({ schema: data.schema, sources });
  } catch {
    return text;
  }
}

/**
 * Blank the readiness cell in the human Sources table for the same reason.
 * Version 1 is the historical positional rule (8+ cells, index 5); version 2
 * locates the `readiness` column by header name, so the 7-column table the
 * `sources` gate requires is canonicalized too.
 */
function canonicalBasisText(text, version = 1) {
  const lines = text.split('\n');
  let inSources = false;
  let readinessIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^##\s+Sources\s*$/i.test(line.trim())) {
      inSources = true;
      readinessIndex = -1;
      continue;
    }
    if (inSources && /^##\s+/.test(line)) {
      inSources = false;
      continue;
    }
    if (!inSources || !line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    if (version >= 2 && readinessIndex < 0) {
      const headerIndex = cells.map((cell) => cell.trim().toLowerCase()).indexOf('readiness');
      if (headerIndex >= 0) {
        readinessIndex = headerIndex;
        continue;
      }
    }
    if (version >= 2 && readinessIndex >= 0 && /^SRC-\d+$/.test(cells[0])) {
      cells[readinessIndex] = '<readiness>';
      lines[i] = `| ${cells.join(' | ')} |`;
      continue;
    }
    if (/^SRC-\d+$/.test(cells[0]) && cells.length >= 8) {
      cells[5] = '<readiness>';
      lines[i] = `| ${cells.join(' | ')} |`;
    }
  }
  return lines.join('\n');
}

/** Canonical digest for the frozen Basis pair, plus the source ledger when present. */
export function basisDigest(runDir) {
  let version = 1;
  try {
    version = readState(runDir).basis_digest_version ?? 1;
  } catch {
    version = 1;
  }
  const text = canonicalBasisText(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'), version);
  const json = fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8');
  const sources = path.join(runDir, 'basis/sources.json');
  const ledger = fs.existsSync(sources) ? canonicalLedger(fs.readFileSync(sources, 'utf8')) : '';
  return sha256(`${text}\n${json}\n${ledger}\n`);
}
