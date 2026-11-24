import path from 'node:path';
import { sectionBody } from './md.mjs';
import { caseFiles } from './read.mjs';
import { latestDecision } from './ledger.mjs';

/** The exact H0 question from RUN.md, or the pending marker. */
export function readQuestion(runDir) {
  const file = path.join(runDir, 'RUN.md');
  const files = caseFiles(runDir);
  if (!files.exists(file)) return '(H0 pending)';
  const confirmation = latestDecision(runDir, 'frame_run', ['intake']);
  if (confirmation?.option !== 'confirm') return '(H0 pending)';
  const body = sectionBody(files.read(file), 'Decision question');
  if (!body) return '(H0 pending)';
  const text = body.replace(/\s+/g, ' ').trim();
  if (!text || /^(TBD in H0\.?|<.*>)$/i.test(text)) return '(H0 pending)';
  return text;
}

/** The decision question, or null when the run cannot answer (unreadable state). */
export function readQuestionSafe(runDir) {
  try {
    return readQuestion(runDir);
  } catch (error) {
    if (error?.name === 'GrammarError' || error?.name === 'SyntaxError'
      || error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EISDIR' || error?.code === 'EACCES') {
      return null;
    }
    throw error;
  }
}
