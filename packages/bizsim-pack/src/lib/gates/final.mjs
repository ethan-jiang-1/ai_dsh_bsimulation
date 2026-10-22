import path from 'node:path';
import { exists, has, read } from '../md.mjs';
import { hasDecisionType } from '../ledger.mjs';

export const FINAL_SECTIONS = [
  'One-minute summary',
  'Decision question',
  'BP basis and fragile assumptions',
  'Scenario table',
  'Key judgments',
  'Expert panel',
  'Red team',
  'Risks and triggers',
  '90-day actions',
  'Evidence map',
  'Human decision record',
  'Open gaps',
];

/** Body of one `## <heading>` section, or null when the heading is absent. */
function sectionBody(text, heading) {
  const lines = text.split('\n');
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n').trim();
}

const EVIDENCE_REFERENCE = /B-\d+|D-\d+|DEC-\d+|`[^`]+`|[\w./-]+\.(md|json|ya?ml|csv)/;

export function checkFinal(runDir) {
  const errors = [];
  const final = path.join(runDir, 'deliverables/FINAL.md');
  if (!exists(final)) return { ok: false, errors: ['missing deliverables/FINAL.md'] };
  const text = read(final);
  for (const section of FINAL_SECTIONS) {
    if (!has(text, section)) errors.push(`FINAL missing section: ${section}`);
  }
  if (/\b(TBD|TODO)\b/i.test(text)) errors.push('FINAL contains TBD/TODO');
  const evidenceMap = sectionBody(text, 'Evidence map');
  if (evidenceMap === null) {
    errors.push('FINAL missing section: Evidence map');
  } else if (!evidenceMap.split('\n').some((line) => line.trim() && EVIDENCE_REFERENCE.test(line))) {
    errors.push('FINAL Evidence map is empty; cite a B-*, a D-*, or a named file');
  }
  if (!hasDecisionType(runDir, 'candidate_disposition')) {
    errors.push('decisions/DECISIONS.md has no candidate_disposition (H2) row');
  }
  return { ok: errors.length === 0, errors };
}
