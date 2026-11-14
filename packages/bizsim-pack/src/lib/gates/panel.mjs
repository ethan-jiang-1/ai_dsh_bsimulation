import fs from 'node:fs';
import path from 'node:path';
import { exists, read } from '../read.mjs';

const VERDICT_KEYS = ['verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];

/** Fields where content is the point; `kill_criteria` may honestly be empty. */
const NON_EMPTY_ARRAYS = ['top_strengths', 'top_risks', 'must_answer', 'basis_refs'];
const ARRAY_KEYS = [...NON_EMPTY_ARRAYS, 'kill_criteria'];

/** A string with words, a finite number, or a container with content. */
function hasContent(value) {
  if (typeof value === 'string') return value.trim() !== '';
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.some(hasContent);
  if (value !== null && typeof value === 'object') return Object.values(value).some(hasContent);
  return false;
}

function checkBrief(text) {
  const errors = [];
  let fields = 0;
  for (const line of text.split('\n')) {
    const match = /^-\s*([^:]+):\s*(.*)$/.exec(line.trim());
    if (!match) continue;
    fields += 1;
    if (match[2].trim() === '') errors.push(`brief.md: unfilled field "${match[1].trim()}"`);
  }
  if (fields === 0) errors.push('brief.md: no labeled fields; copy the template and fill it');
  if (!/B-\d+/.test(text)) errors.push('brief.md: does not name a B-* Basis input');
  if (!/S-\d+|\bbase\b|\bupside\b|\bdownside\b/i.test(text)) {
    errors.push('brief.md: does not name a scenario input');
  }
  return errors;
}

const PANEL_REPORTS = ['consensus', 'dissent', 'conditions', 'unanswered'];
const PLACEHOLDER_REPORT = /^(tbd|todo|pending|n\/a|<.*>|-|—)$/i;

/** The content of one report: a heading section or an inline `label: text`. */
function reportContent(lines, label) {
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const heading = new RegExp(`^#{1,6}\\s+${escape(label)}\\b`, 'i');
  const headingIndex = lines.findIndex((line) => heading.test(line.trim()));
  if (headingIndex >= 0) {
    for (let i = headingIndex + 1; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (line === '') continue;
      if (/^#{1,6}\s+/.test(line)) return '';
      return line;
    }
    return '';
  }
  const inline = new RegExp(`^\\s*(?:[-*]\\s*)?${escape(label)}\\s*[:：]`, 'i');
  const inlineIndex = lines.findIndex((line) => inline.test(line));
  if (inlineIndex < 0) return null;
  return lines[inlineIndex].replace(inline, '').trim();
}

/** The chair must report the four things the spec names, not just create the file. */
function checkPanelReport(text) {
  const errors = [];
  const lines = String(text ?? '').split('\n');
  for (const label of PANEL_REPORTS) {
    const content = reportContent(lines, label);
    if (content === null) errors.push(`PANEL.md does not report ${label}`);
    else if (content === '' || PLACEHOLDER_REPORT.test(content)) errors.push(`PANEL.md ${label} is empty or a placeholder`);
  }
  return errors;
}

function checkVerdict(file, verdict) {
  const errors = [];
  for (const key of VERDICT_KEYS) {
    if (!(key in verdict)) errors.push(`${file} missing ${key}`);
  }
  if (typeof verdict.verdict !== 'string' || verdict.verdict.trim() === '') {
    errors.push(`${file}: verdict is empty`);
  }
  if (typeof verdict.confidence !== 'number' || !Number.isFinite(verdict.confidence)) {
    errors.push(`${file}: confidence is not a finite number`);
  }
  for (const key of ARRAY_KEYS) {
    if (key in verdict && !Array.isArray(verdict[key])) {
      errors.push(`${file}: ${key} must be an array`);
    }
  }
  for (const key of NON_EMPTY_ARRAYS) {
    if (Array.isArray(verdict[key]) && !verdict[key].some(hasContent)) {
      errors.push(`${file}: ${key} has no content`);
    }
  }
  if (Array.isArray(verdict.kill_criteria) && verdict.kill_criteria.length > 0 && !verdict.kill_criteria.some(hasContent)) {
    errors.push(`${file}: kill_criteria has no content`);
  }
  return errors;
}

export function checkPanel(runDir) {
  const errors = [];
  for (const rel of ['panel/RUBRIC.md', 'panel/brief.md', 'panel/PANEL.md']) {
    if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
  }
  const briefPath = path.join(runDir, 'panel/brief.md');
  if (exists(briefPath)) errors.push(...checkBrief(read(briefPath)));
  const panelPath = path.join(runDir, 'panel/PANEL.md');
  if (exists(panelPath)) errors.push(...checkPanelReport(read(panelPath)));
  const dir = path.join(runDir, 'panel/verdicts');
  if (!exists(dir)) {
    errors.push('missing panel/verdicts/');
  } else {
    const files = fs.readdirSync(dir).filter((file) => file.endsWith('.json'));
    if (files.length < 3) errors.push(`panel needs >=3 verdicts, found ${files.length}`);
    for (const file of files) {
      try {
        errors.push(...checkVerdict(file, JSON.parse(read(path.join(dir, file)))));
      } catch (error) {
        errors.push(`${file}: ${error.message}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
