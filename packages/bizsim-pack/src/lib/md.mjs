export function has(text, needle) {
  return text.toLowerCase().includes(needle.toLowerCase());
}

/** Split a table row on unescaped pipes, dropping the outer edges. */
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

/** Read the first Markdown table under a `## <heading>` section. */
export function sectionTable(text, heading) {
  const lines = text.split('\n');
  const flags = fenceFlags(lines);
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line, index) => !flags[index] && pattern.test(line.trim()));
  if (start < 0) return null;
  let index = start + 1;
  while (index < lines.length && (flags[index] || !lines[index].trim().startsWith('|'))) {
    if (!flags[index] && /^##\s+/.test(lines[index].trim())) return null;
    index += 1;
  }
  const tableLines = [];
  while (index < lines.length && lines[index].trim().startsWith('|')) {
    tableLines.push(lines[index].trim());
    index += 1;
  }
  if (tableLines.length < 2) return null;
  const cells = (line) => splitRow(line);
  return {
    headers: cells(tableLines[0]).map((cell) => cell.toLowerCase()),
    data: tableLines.slice(1).filter((line) => !/^\|[\s:|-]+\|$/.test(line)).map(cells),
  };
}

/** True for each line that is a fence marker or inside a fenced code block. */
function fenceFlags(lines) {
  let marker = null;
  return lines.map((line) => {
    const match = line.match(/^\s*(`{3,}|~{3,})/);
    if (match) {
      const char = match[1][0];
      if (marker === null) {
        marker = char;
        return true;
      }
      if (char === marker) {
        marker = null;
        return true;
      }
    }
    return marker !== null;
  });
}

const escapeHeading = (heading) => heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when a real `## <heading>` line exists outside fenced code. */
export function hasSection(text, heading) {
  const name = String(heading ?? '').replace(/^#+\s*/, '').trim();
  if (name === '') return false;
  const lines = String(text ?? '').split('\n');
  const flags = fenceFlags(lines);
  const pattern = new RegExp(`^##\\s+${escapeHeading(name)}\\s*$`, 'i');
  return lines.some((line, index) => !flags[index] && pattern.test(line.trim()));
}

/** True when `needle` occurs on a line outside fenced code. */
export function hasLine(text, needle) {
  const target = String(needle ?? '').toLowerCase();
  if (target === '') return false;
  const lines = String(text ?? '').split('\n');
  const flags = fenceFlags(lines);
  return lines.some((line, index) => !flags[index] && line.toLowerCase().includes(target));
}

/** Body of one `## <heading>` section, or null when the heading is absent. */
export function sectionBody(text, heading) {
  const lines = text.split('\n');
  const flags = fenceFlags(lines);
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line, index) => !flags[index] && pattern.test(line.trim()));
  if (start < 0) return null;
  const body = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (!flags[index] && /^##\s+/.test(lines[index])) break;
    body.push(lines[index]);
  }
  return body.join('\n').trim();
}

/**
 * Value of a `- key: value` line in the document's top identity block — before
 * the first real `##` heading and outside fenced code. A section body cannot
 * supply a top-level field.
 */
export function topHeaderValue(text, key) {
  const lines = String(text ?? '').split('\n');
  const flags = fenceFlags(lines);
  const pattern = new RegExp(`^\\s*-\\s*${key}:\\s*(\\S+)\\s*$`, 'i');
  for (let index = 0; index < lines.length; index += 1) {
    if (!flags[index] && /^##\s+/.test(lines[index].trim())) return null;
    if (flags[index]) continue;
    const match = lines[index].match(pattern);
    if (match) return match[1];
  }
  return null;
}

/** Value of a `- key: value` header line, or null when it is absent. */
export function headerValue(text, key) {
  const match = text.match(new RegExp(`^\\s*-\\s*${key}:\\s*(\\S+)\\s*$`, 'im'));
  return match?.[1] ?? null;
}

export function columnIndex(headers, ...needles) {
  return headers.findIndex((header) => needles.every((needle) => header.includes(needle)));
}
