import fs from 'node:fs';

export function exists(p) {
  return fs.existsSync(p);
}

export function read(p) {
  return fs.readFileSync(p, 'utf8');
}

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
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return null;
  let index = start + 1;
  while (index < lines.length && !lines[index].trim().startsWith('|')) {
    if (/^##\s+/.test(lines[index].trim())) return null;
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

/** Body of one `## <heading>` section, or null when the heading is absent. */
export function sectionBody(text, heading) {
  const lines = text.split('\n');
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return null;
  const body = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index])) break;
    body.push(lines[index]);
  }
  return body.join('\n').trim();
}

/** Value of a `- key: value` header line, or null when it is absent. */
export function headerValue(text, key) {
  const match = text.match(new RegExp(`^\\s*-\\s*${key}:\\s*(\\S+)\\s*$`, 'im'));
  return match?.[1] ?? null;
}

export function columnIndex(headers, ...needles) {
  return headers.findIndex((header) => needles.every((needle) => header.includes(needle)));
}
