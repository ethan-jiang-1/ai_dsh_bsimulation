/**
 * Small, read-only view of the profile's block-YAML patch.
 *
 * The pack only needs the `workspace-controller` row and a few id-presence
 * checks. It deliberately does not grow into a YAML parser: unsupported shapes
 * fail loudly instead of silently appending a second row.
 */

function stripScalar(raw) {
  let value = String(raw ?? '').trim();
  if (value.startsWith('"') || value.startsWith("'")) {
    const quote = value[0];
    let escaped = false;
    for (let i = 1; i < value.length; i += 1) {
      const char = value[i];
      if (quote === '"' && char === '\\' && !escaped) {
        escaped = true;
        continue;
      }
      if (char === quote && !escaped) {
        value = value.slice(1, i);
        return value.replaceAll('\\"', '"').replaceAll("\\'", "'").replaceAll('\\\\', '\\');
      }
      escaped = false;
    }
    return value.slice(1);
  }
  return value.replace(/\s+#.*$/, '').trim();
}

function indentation(line) {
  return line.match(/^\s*/)[0].length;
}

function topLevelEntryLines(patch) {
  return String(patch ?? '')
    .split('\n')
    .map((line, index) => ({ line, index, indent: indentation(line) }))
    .filter(({ line, indent }) => indent === 0 && /^-\s+/.test(line));
}

function entryId(line) {
  const match = /^-\s+id\s*:\s*(.*)$/.exec(line.trim());
  return match ? stripScalar(match[1]) : null;
}

function flowWorkspaceRow(patch) {
  return String(patch ?? '')
    .split('\n')
    .some((line) => /^\s*-\s*\{[^\n]*\bid\s*:\s*['"]?workspace-controller\b/.test(line));
}

function nonEmptyFlowArray(patch) {
  const text = String(patch ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .join('\n');
  return text.startsWith('[') && text !== '[]' && !text.startsWith('[]');
}

/** Parse the last top-level row carrying `id`. */
export function findBlockRow(patch, id) {
  if (nonEmptyFlowArray(patch)) {
    return { found: false, unsupported: 'flow-style root array' };
  }
  if (flowWorkspaceRow(patch) && id === 'workspace-controller') {
    return { found: false, unsupported: 'flow-style workspace-controller row' };
  }
  const lines = String(patch ?? '').split('\n');
  let current = null;
  let result = null;
  for (const line of lines) {
    const indent = indentation(line);
    if (indent === 0 && /^-\s+/.test(line)) {
      current = entryId(line) === id ? { id, documentsDirectory: null, disabled: false } : null;
      if (current) result = current;
      continue;
    }
    if (!current) continue;
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (indent === 0) {
      current = null;
      continue;
    }
    const docs = /^\s+documentsDirectory\s*:\s*(.*)$/.exec(line);
    if (docs) current.documentsDirectory = stripScalar(docs[1]);
    const disabled = /^\s+disabled\s*:\s*(.*)$/.exec(line);
    if (disabled) current.disabled = /^(true|yes|on)$/i.test(stripScalar(disabled[1]));
  }
  return { found: Boolean(result), ...(result ?? {}), unsupported: null };
}

/** True when a top-level block row names `id` (quoted or unquoted). */
export function hasBlockRow(patch, id) {
  return findBlockRow(patch, id).found;
}

/** True when the patch has user content after comments and the empty `[]`. */
export function hasPatchContent(patch) {
  return String(patch ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line !== '[]')
    .length > 0;
}

/** Append block entries, removing the template's lone `[]` root. */
export function appendRows(patch, rows) {
  if (nonEmptyFlowArray(patch)) throw new Error('unsupported profile patch: root is a non-empty flow array; use block entries');
  let text = String(patch ?? '');
  text = text.replace(/^\s*\[\]\s*$/m, '');
  text = text.trimEnd();
  return `${text}${text ? '\n\n' : ''}${String(rows).trimEnd()}\n`;
}
