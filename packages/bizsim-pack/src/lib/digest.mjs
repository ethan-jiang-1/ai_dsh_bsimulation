import fs from 'node:fs';
import path from 'node:path';
import { sha256 } from './state.mjs';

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

/** Blank the readiness cell in the human Sources table for the same reason. */
function canonicalBasisText(text) {
  const lines = text.split('\n');
  let inSources = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^##\s+Sources\s*$/i.test(line.trim())) {
      inSources = true;
      continue;
    }
    if (inSources && /^##\s+/.test(line)) {
      inSources = false;
      continue;
    }
    if (!inSources || !line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
    if (/^SRC-\d+$/.test(cells[0]) && cells.length >= 8) {
      cells[5] = '<readiness>';
      lines[i] = `| ${cells.join(' | ')} |`;
    }
  }
  return lines.join('\n');
}

/** Canonical digest for the frozen Basis pair, plus the source ledger when present. */
export function basisDigest(runDir) {
  const text = canonicalBasisText(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'));
  const json = fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8');
  const sources = path.join(runDir, 'basis/sources.json');
  const ledger = fs.existsSync(sources) ? canonicalLedger(fs.readFileSync(sources, 'utf8')) : '';
  return sha256(`${text}\n${json}\n${ledger}\n`);
}
