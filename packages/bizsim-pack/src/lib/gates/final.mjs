import path from 'node:path';
import { exists, has, read } from '../md.mjs';

const FINAL_SECTIONS = [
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

export function checkFinal(runDir) {
  const errors = [];
  const final = path.join(runDir, 'deliverables/FINAL.md');
  if (!exists(final)) return { ok: false, errors: ['missing deliverables/FINAL.md'] };
  const text = read(final);
  for (const section of FINAL_SECTIONS) {
    if (!has(text, section)) errors.push(`FINAL missing section: ${section}`);
  }
  if (/\b(TBD|TODO)\b/i.test(text)) errors.push('FINAL contains TBD/TODO');
  const decisions = path.join(runDir, 'decisions/DECISIONS.md');
  if (!exists(decisions) || !/\|\s*DEC-\d+/.test(read(decisions))) {
    errors.push('decisions/DECISIONS.md has no human decision row');
  }
  return { ok: errors.length === 0, errors };
}
