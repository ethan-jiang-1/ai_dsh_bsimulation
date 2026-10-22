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
  const cells = (line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  return {
    headers: cells(tableLines[0]).map((cell) => cell.toLowerCase()),
    data: tableLines.slice(1).filter((line) => !/^\|[\s:|-]+\|$/.test(line)).map(cells),
  };
}

export function columnIndex(headers, ...needles) {
  return headers.findIndex((header) => needles.every((needle) => header.includes(needle)));
}
