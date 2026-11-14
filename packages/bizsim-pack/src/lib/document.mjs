/**
 * The artifact grammar: one parser for every document a gate reads.
 *
 * Norm: docs/design/85-artifact-grammar.md (rules G1-G16). G17-G20 are executed
 * by `paths.mjs` and the write layer, not here. A grammar violation is an
 * `issue` with a rule id; callers fail the read (never skip the document).
 */
export const RULE = Object.freeze({
  ENCODING: 'G1',
  EOL: 'G2',
  BLOCK: 'G3',
  FENCE: 'G4',
  HEADING: 'G5',
  SECTION: 'G6',
  NORMALIZE: 'G7',
  DUPLICATE: 'G8',
  FENCED: 'G9',
  TABLE: 'G10',
  WIDTH: 'G11',
  DELIMITER: 'G12',
  ONE_TABLE: 'G13',
  KEY: 'G14',
  KEY_CASE: 'G15',
  KEY_SCOPE: 'G16',
});

/** G10: split a table row on unescaped pipes, dropping the outer edges. */
export function splitRow(line) {
  const cells = [];
  let current = '';
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      current += '\\|';
      i += 1;
      continue;
    }
    if (trimmed[i] === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += trimmed[i];
  }
  cells.push(current.trim());
  return cells;
}

export class GrammarError extends Error {
  constructor(rule, message) {
    super(`${rule}: ${message}`);
    this.name = 'GrammarError';
    this.rule = rule;
  }
}

/** G1/G2: strip a BOM and normalise every line ending to LF. */
export function normalizeLines(text) {
  const raw = String(text ?? '').replace(/^\uFEFF/, '');
  return raw.split(/\r\n|\r|\n/);
}

export function normalizeHeading(name) {
  return String(name ?? '').replace(/^#+\s*/, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** G4/G9: mark fence markers and fenced content. An unclosed fence is an issue. */
export function scanFences(lines) {
  const flags = new Array(lines.length).fill(false);
  const issues = [];
  let open = null;
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (match) {
      const char = match[1][0];
      const length = match[1].length;
      if (open === null) {
        open = { char, length, index };
        flags[index] = true;
        continue;
      }
      if (char === open.char && length >= open.length) {
        open = null;
        flags[index] = true;
        continue;
      }
      flags[index] = true;
      continue;
    }
    if (open !== null) flags[index] = true;
  }
  if (open !== null) {
    issues.push({ rule: RULE.FENCE, message: `fence opened at line ${open.index + 1} is never closed` });
  }
  return { flags, issues };
}

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const DELIMITER = /^\s*\|?[\s:|-]+\|?\s*$/;
const DELIMITER_CELL = /^:?-+:?$/;
const KEY_LINE = /^\s*[-*]\s+([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/;

function isTableLine(line) {
  return line.trim().startsWith('|');
}

/**
 * Parse a document into blocks, sections, tables, and keys. Never throws: the
 * caller decides whether an issue fails the read, which keeps the parser usable
 * by the corpus and by diagnostics.
 */
export function parseDocument(text) {
  const lines = normalizeLines(text);
  const { flags, issues } = scanFences(lines);

  const sections = [];
  const byName = new Map();
  let title = null;

  for (let index = 0; index < lines.length; index += 1) {
    if (flags[index]) continue;
    const match = lines[index].match(HEADING);
    if (!match) continue;
    const level = match[1].length;
    const name = match[2].trim();
    if (level === 1) {
      if (title === null) title = name;
      continue;
    }
    sections.push({
      level,
      name,
      normalized: normalizeHeading(name),
      start: index,
      end: lines.length,
      bodyStart: index + 1,
      bodyEnd: lines.length,
      parent: null,
      tables: [],
      tableIssues: [],
      ambiguous: false,
      ambiguousIssue: null,
    });
  }

  // G6: a section body ends at the next heading of level <= its own.
  for (let index = 0; index < sections.length; index += 1) {
    const section = sections[index];
    for (let next = index + 1; next < sections.length; next += 1) {
      if (sections[next].level <= section.level) {
        section.end = sections[next].start;
        section.bodyEnd = sections[next].start;
        break;
      }
    }
    // Parent: the nearest preceding section with a smaller level.
    for (let back = index - 1; back >= 0; back -= 1) {
      if (sections[back].level < section.level) {
        section.parent = sections[back].normalized;
        break;
      }
    }
  }

  // G8: duplicate sibling headings are ambiguous.
  const seen = new Map();
  for (const section of sections) {
    const key = `${section.parent ?? ''}|${section.level}|${section.normalized}`;
    if (seen.has(key)) {
      const first = seen.get(key);
      const message = `heading "${section.name}" appears more than once at the same level`;
      // Scoped: only a read of this section fails; another section still reads.
      if (!first.ambiguousIssue) first.ambiguousIssue = { rule: RULE.DUPLICATE, message };
      first.ambiguous = true;
      section.ambiguous = true;
      section.ambiguousIssue = section.ambiguousIssue ?? { rule: RULE.DUPLICATE, message };
    } else {
      seen.set(key, section);
    }
    if (!byName.has(section.normalized)) byName.set(section.normalized, section);
  }

  const documentTables = [];
  // G10-G13: tables, scoped to their section.
  const sectionOfLine = (line) => sectionAt({ sections }, line);
  for (let index = 0; index < lines.length; index += 1) {
    if (flags[index] || !isTableLine(lines[index])) continue;
    if (index > 0 && isTableLine(lines[index - 1]) && !flags[index - 1]) continue;
    const start = index;
    const rows = [];
    while (index < lines.length && !flags[index] && isTableLine(lines[index])) {
      rows.push(lines[index].trim());
      index += 1;
    }
    const section = sectionOfLine(start);
    const cells = rows.map((row) => splitRow(row));
    if (cells.length < 2) continue;
    if (!section) {
      // A table before the first section is still a register (baseline frame).
      if (DELIMITER.test(rows[1]) && cells[1].every((cell) => DELIMITER_CELL.test(cell.trim()))) {
        documentTables.push({ headers: cells[0].map((cell) => cell.toLowerCase()), data: cells.slice(2) });
      }
      continue;
    }
    if (!DELIMITER.test(rows[1]) || !cells[1].every((cell) => DELIMITER_CELL.test(cell.trim()))) {
      section.tableIssues.push({ rule: RULE.DELIMITER, message: `table under "${section.name}" has no delimiter row` });
      continue;
    }
    const width = cells[0].length;
    for (let row = 2; row < cells.length; row += 1) {
      if (cells[row].length !== width) {
        section.tableIssues.push({ rule: RULE.WIDTH, message: `table under "${section.name}" row ${row - 1} has ${cells[row].length} cells, header has ${width}` });
      }
    }
    const table = { headers: cells[0].map((cell) => cell.toLowerCase()), data: cells.slice(2) };
    if (section.tables.length > 0) {
      section.tableIssues.push({ rule: RULE.ONE_TABLE, message: `section "${section.name}" holds more than one table` });
    }
    section.tables.push(table);
  }

  // G14-G16: key lines. The document header (before the first section) is the
  // one key scope; a section's bullets repeat keys by design and are not a scope.
  const header = new Map();
  const headerKeys = [];
  const headerIssues = [];
  for (let index = 0; index < lines.length; index += 1) {
    const section = sectionOfLine(index);
    if (section) break;
    if (flags[index]) continue;
    const match = lines[index].match(KEY_LINE);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (header.has(key)) {
      headerIssues.push({ rule: RULE.KEY_CASE, message: `document header repeats "${key}"` });
    } else {
      header.set(key, value);
      headerKeys.push({ key, value, line: index });
    }
  }

  return { lines, fences: flags, issues, sections, byName, documentTables, header, headerKeys, headerIssues, title };
}

/**
 * The innermost section containing a line. A table under a ### subsection
 * belongs to that subsection, not to its parent.
 */
export function sectionAt(doc, line) {
  return doc.sections
    .filter((section) => line > section.start && line < section.end)
    .sort((a, b) => b.start - a.start)[0] ?? null;
}

/**
 * Every table row in the document, with the section that owns it. This is the
 * one way a gate reads a row register (D-*, B-*): the text is scanned by the
 * grammar, not by a per-gate `/^\|\s*D-\d+/` regex.
 */
export function tableRows(doc) {
  const rows = [];
  for (const table of doc.documentTables ?? []) {
    for (const cells of table.data) rows.push({ section: null, cells });
  }
  for (const section of doc.sections) {
    for (const table of section.tables) {
      for (const cells of table.data) rows.push({ section: section.normalized, cells });
    }
  }
  return rows;
}

/**
 * Rows of every table whose first cell matches `id`, with trimmed cells. This
 * is the one row-register read: a gate selects rows by id, never by scanning
 * raw lines for a `| D-… |` pattern.
 */
export function registerRows(doc, id) {
  return tableRows(doc)
    .map(({ cells }) => cells.map((cell) => cell.trim()))
    .filter((cells) => id.test((cells[0] ?? '').trim()));
}

/** Every key line outside fences, with its scope (null = document header). */
export function keyLines(doc) {
  const rows = [];
  for (let index = 0; index < doc.lines.length; index += 1) {
    if (doc.fences[index]) continue;
    const match = doc.lines[index].match(KEY_LINE);
    if (!match) continue;
    const section = sectionAt(doc, index);
    rows.push({ key: match[1].toLowerCase(), value: match[2].trim(), section: section ? section.normalized : null });
  }
  return rows;
}

/** G8: the section, or null; an ambiguous name throws. */
export function findSection(doc, heading) {
  const name = normalizeHeading(heading);
  const section = doc.byName.get(name);
  if (!section) return null;
  if (section.ambiguous) {
    const issue = section.ambiguousIssue ?? { rule: RULE.DUPLICATE, message: `heading "${section.name}" appears more than once at the same level` };
    throw new GrammarError(issue.rule, issue.message);
  }
  return section;
}

/** G10/G11/G12/G13: the one table of a section, or null. */
export function tableOf(section) {
  if (!section) return null;
  if (section.tableIssues.length > 0) {
    const issue = section.tableIssues[0];
    throw new GrammarError(issue.rule, issue.message);
  }
  return section.tables[0] ?? null;
}

/** G14/G15: the first key line outside fences, case-insensitive. */
export function keyOf(doc, key) {
  const wanted = String(key ?? '').toLowerCase();
  for (let index = 0; index < doc.lines.length; index += 1) {
    if (doc.fences[index]) continue;
    const match = doc.lines[index].match(KEY_LINE);
    if (match && match[1].toLowerCase() === wanted) return match[2].trim();
  }
  return null;
}

/** The first issue a read would surface, or null. */
export function grammarIssue(doc) {
  return doc.issues[0] ?? null;
}
