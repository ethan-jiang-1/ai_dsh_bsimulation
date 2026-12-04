import { isRecord } from '../lib/value.mjs';
import { readJsonObject } from '../lib/read.mjs';

const ANSWERS_FILE = 'human/ANSWERS.json';

/**
 * Read one complete operator answer batch for the given questions.
 *
 * Returns null on any missing, malformed, incomplete, or ambiguous input. The
 * caller must delegate to the next answerer; this function never guesses.
 */
export function readOperatorAnswerBatch(runDir, questions) {
  if (typeof runDir !== 'string' || !Array.isArray(questions) || questions.length === 0) return null;
  const res = readJsonObject(runDir, ANSWERS_FILE);
  if (!res.ok) return null;
  const data = res.value;
  if (!isRecord(data) || data.schema !== 1 || data.operatorSupplied !== true || !isRecord(data.answers)) return null;

  const answers = [];
  for (const question of questions) {
    if (!isRecord(question) || typeof question.id !== 'string' || question.id.length === 0) return null;
    const entry = data.answers[question.id];
    if (!isRecord(entry)) return null;
    let selected = [];
    if (entry.selected !== undefined) {
      if (!Array.isArray(entry.selected) || entry.selected.some((item) => typeof item !== 'string')) return null;
      selected = entry.selected;
    }
    if (new Set(selected).size !== selected.length) return null;
    const custom = typeof entry.custom === 'string' && entry.custom.trim() !== '' ? entry.custom : undefined;
    if (selected.length === 0 && custom === undefined) return null;
    if (selected.length > 0) {
      if (!Array.isArray(question.options) || question.options.some((opt) => !isRecord(opt) || typeof opt.label !== 'string')) {
        return null;
      }
      const labels = new Set(question.options.map((option) => option.label));
      if (selected.some((label) => !labels.has(label))) return null;
      if (question.multiSelect !== true && selected.length !== 1) return null;
    }
    answers.push({
      id: question.id,
      selected,
      ...(custom !== undefined ? { custom } : {}),
    });
  }
  return { answers };
}


/** Read the phase from the run state; null when absent or invalid. */
function readRunPhase(runDir) {
  const res = readJsonObject(runDir, 'state.json');
  if (!res.ok) return null;
  return typeof res.value.phase === 'string' ? res.value.phase : null;
}

/**
 * Headless H0-only answer batch. H1/H2 stay human-owned; a run at any later
 * phase delegates even when an answer file exists.
 */
export function readHeadlessAnswerBatch(runDir, questions) {
  const phase = readRunPhase(runDir);
  if (!phase || !['intake', 'framed'].includes(phase)) return null;
  return readOperatorAnswerBatch(runDir, questions);
}
