import path from 'node:path';
import { findSection, parseDocument, splitRow, tableOf } from './document.mjs';
import { readState, sha256 } from './state.mjs';
import { caseFiles, describeReadFailure, parseJsonObject, readJsonObject, readTextResult } from './read.mjs';

/** The digest of one candidate PLAN, used by PEV-C binding. */
export function planDigest(runDir, candidateId) {
  const file = path.join(runDir, 'candidates', candidateId, 'PLAN.md');
  return sha256(caseFiles(runDir).read(file));
}

/** The ledger identity for the digest: readiness/review are review state, not material identity. */
function canonicalLedger(text) {
  const parsed = parseJsonObject(text, 'basis/sources.json');
  if (!parsed.ok) throw new Error(parsed.error.message);
  const data = parsed.value;
  if (data.sources !== undefined && !Array.isArray(data.sources)) {
    throw new Error('basis/sources.json sources must be an array');
  }
  const sources = (data.sources ?? []).map((source) => {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      throw new Error('basis/sources.json source entry must be a JSON object');
    }
    const { readiness, reviewed_by, ...identity } = source;
    return identity;
  });
  return JSON.stringify({ schema: data.schema, sources });
}

/**
 * Blank the readiness cell in the human Sources table for the same reason.
 * Version 1 is the historical positional rule (8+ cells, index 5); version 2
 * locates the `readiness` column by header name through the artifact grammar.
 */
function canonicalBasisText(text, version = 1) {
  const doc = parseDocument(text);
  let table = null;
  try {
    table = tableOf(findSection(doc, 'Sources'));
  } catch {
    return text;
  }
  if (!table) return text;
  const lines = [...doc.lines];
  const readinessIndex = version >= 2 ? table.headers.indexOf('readiness') : -1;
  for (let i = table.startLine + 2; i < table.endLine; i += 1) {
    const cells = splitRow(lines[i]);
    if (version >= 2 && readinessIndex >= 0 && /^SRC-\d+$/.test(cells[0])) {
      cells[readinessIndex] = '<readiness>';
      lines[i] = `| ${cells.join(' | ')} |`;
    } else if (/^SRC-\d+$/.test(cells[0]) && cells.length >= 8) {
      cells[5] = '<readiness>';
      lines[i] = `| ${cells.join(' | ')} |`;
    }
  }
  return lines.join('\n');
}

/** Canonical digest for the frozen Basis pair, plus the source ledger when present. */
export function basisDigest(runDir) {
  let version = 1;
  const stateRes = readJsonObject(runDir, 'state.json');
  if (stateRes.status !== 'absent') {
    if (!stateRes.ok) {
      throw new Error(describeReadFailure(/** @type {import('./read.mjs').ReadFailure} */ (stateRes)));
    }
    version = readState(runDir).basis_digest_version ?? 1;
  }
  const files = caseFiles(runDir);
  const basisRes = readTextResult(runDir, 'basis/BASIS.md');
  if (!basisRes.ok) {
    throw new Error(basisRes.status === 'absent'
      ? 'basis/BASIS.md is missing; this run has not reached the basis phase'
      : `basis/BASIS.md: ${describeReadFailure(/** @type {any} */ (basisRes))}`);
  }
  const jsonRes = readTextResult(runDir, 'basis/basis.json');
  if (!jsonRes.ok) {
    throw new Error(jsonRes.status === 'absent'
      ? 'basis/basis.json is missing; this run has not reached the basis phase'
      : `basis/basis.json: ${describeReadFailure(/** @type {any} */ (jsonRes))}`);
  }
  const text = canonicalBasisText(basisRes.value, version);
  const json = jsonRes.value;
  const sources = path.join(runDir, 'basis/sources.json');
  const ledger = files.exists(sources) ? canonicalLedger(files.read(sources)) : '';
  return sha256(`${text}\n${json}\n${ledger}\n`);
}
