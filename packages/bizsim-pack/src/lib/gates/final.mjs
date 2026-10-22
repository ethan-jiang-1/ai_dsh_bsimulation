import path from 'node:path';
import { exists, read } from '../md.mjs';
import { hasDecisionTypeAt } from '../ledger.mjs';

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

function decisionExists(runDir, id) {
  const file = path.join(runDir, 'decisions/DECISIONS.md');
  if (!exists(file)) return false;
  return new RegExp(`^\\|\\s*${id}\\s*\\|`, 'm').test(read(file));
}

export function checkFinal(runDir) {
  const errors = [];
  const final = path.join(runDir, 'deliverables/FINAL.md');
  if (!exists(final)) return { ok: false, errors: ['missing deliverables/FINAL.md'] };
  const text = read(final);
  for (const section of FINAL_SECTIONS) {
    if (section === 'Evidence map') continue;
    if (sectionBody(text, section) === null) errors.push(`FINAL missing section: ${section}`);
  }
  if (/\b(TBD|TODO)\b/i.test(text)) errors.push('FINAL contains TBD/TODO');
  const evidenceMap = sectionBody(text, 'Evidence map');
  if (evidenceMap === null) {
    errors.push('FINAL missing section: Evidence map');
  } else if (!evidenceMap.split('\n').some((line) => line.trim() && EVIDENCE_REFERENCE.test(line))) {
    errors.push('FINAL Evidence map is empty; cite a B-*, a D-*, or a named file');
  }
  const human = sectionBody(text, 'Human decision record');
  if (human !== null) {
    const ids = [...new Set([...human.matchAll(/DEC-\d+/g)].map((match) => match[0]))];
    if (ids.length === 0) errors.push('FINAL Human decision record has no DEC-* reference');
    for (const id of ids) {
      if (!decisionExists(runDir, id)) errors.push(`FINAL Human decision record cites ${id}, which is not in decisions/DECISIONS.md`);
    }
  }
  const openGaps = sectionBody(text, 'Open gaps');
  if (openGaps !== null && openGaps === '') errors.push('FINAL Open gaps is empty; disclose a gap or write "none"');
  if (!hasDecisionTypeAt(runDir, 'candidate_disposition', ['reviewed', 'validated'])) {
    errors.push('decisions/DECISIONS.md has no candidate_disposition (H2) row recorded at reviewed or validated');
  }
  return { ok: errors.length === 0, errors };
}
