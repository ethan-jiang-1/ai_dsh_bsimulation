import fs from 'node:fs';
import path from 'node:path';

export const ANSWERS_FILE = 'human/ANSWERS.json';

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Read one complete operator answer batch for the given questions.
 *
 * Returns null on any missing, malformed, incomplete, or ambiguous input. The
 * caller must delegate to the next answerer; this function never guesses.
 */
export function readOperatorAnswerBatch(runDir, questions) {
  if (typeof runDir !== 'string' || !Array.isArray(questions) || questions.length === 0) return null;
  const file = path.join(runDir, ANSWERS_FILE);
  if (!fs.existsSync(file)) return null;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
  if (!isRecord(data) || data.schema !== 1 || data.operatorSupplied !== true || !isRecord(data.answers)) return null;

  const answers = [];
  for (const question of questions) {
    if (!isRecord(question) || typeof question.id !== 'string' || question.id.length === 0) return null;
    const entry = data.answers[question.id];
    if (!isRecord(entry)) return null;
    const selected = Array.isArray(entry.selected)
      ? entry.selected.filter((item) => typeof item === 'string')
      : [];
    const custom = typeof entry.custom === 'string' && entry.custom.trim() !== '' ? entry.custom : undefined;
    if (selected.length === 0 && custom === undefined) return null;
    if (selected.length > 0) {
      if (!Array.isArray(question.options)) return null;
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
export function readRunPhase(runDir) {
  try {
    const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
    return typeof state.phase === 'string' ? state.phase : null;
  } catch {
    return null;
  }
}

/**
 * Headless H0-only answer batch. H1/H2 stay human-owned; a run at any later
 * phase delegates even when an answer file exists.
 */
export function readHeadlessAnswerBatch(runDir, questions) {
  if (!['intake', 'framed'].includes(readRunPhase(runDir))) return null;
  return readOperatorAnswerBatch(runDir, questions);
}
