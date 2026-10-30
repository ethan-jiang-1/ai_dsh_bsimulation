import fs from 'node:fs';
import path from 'node:path';

/**
 * The two research shelves keep the same shape: one directory per research
 * thread, one title page per thread, one index per shelf. The shape is what
 * makes "the last consumer left" decidable — the consumers are written on the
 * title page, so a title page that drifts from disk destroys the archive
 * criterion. `checkOpenSpec` owns this rule set (it already owns the `_backlog`
 * card shape) and `pnpm verify` runs that gate, so both entry points agree.
 *
 * Not checked here: material frontmatter, evidence quality, binary assets
 * (often local-only, absent in a fresh clone), and `candidates/` drafts (the
 * `backlog:status` audit reports those separately).
 */
export const RESEARCH_SHELVES = ['_backlog/research', '_backlog/_archive/research'];

/** Header lines a title page must carry, in this spelling. */
export const TITLE_LINES = ['问题：', '消费者：', '产出的卡：'];

const INDEX = 'README.md';

function listThreads(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
}

function readTitlePage(file) {
  return fs.readFileSync(file, 'utf8');
}

/**
 * Validate both research shelves. Returns `{ ok, errors }`; every error names
 * the shelf-relative path and the single rule it broke.
 */
export function checkResearchShape(root) {
  const errors = [];

  for (const shelf of RESEARCH_SHELVES) {
    const dir = path.join(root, shelf);
    if (!fs.existsSync(dir)) continue;

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.md') && entry.name !== INDEX) {
        errors.push(`${shelf}: shelf root may only hold README.md; found ${entry.name}`);
      }
    }

    const indexFile = path.join(dir, INDEX);
    const index = fs.existsSync(indexFile) ? readTitlePage(indexFile) : null;
    if (index === null) errors.push(`${shelf}: missing shelf README.md (the thread index)`);

    for (const thread of listThreads(dir)) {
      if (index !== null && !index.includes(thread)) {
        errors.push(`${shelf}/README.md: index does not name thread ${thread}`);
      }

      const threadDir = path.join(dir, thread);
      const titleFile = path.join(threadDir, INDEX);
      if (!fs.existsSync(titleFile)) {
        errors.push(`${shelf}/${thread}: missing title page README.md`);
        continue;
      }

      const title = readTitlePage(titleFile);
      for (const line of TITLE_LINES) {
        if (!new RegExp(`^>\\s*${line}`, 'm').test(title)) {
          errors.push(`${shelf}/${thread}/README.md: missing "> ${line}" line`);
        }
      }

      const materials = fs
        .readdirSync(threadDir)
        .filter((name) => name.endsWith('.md') && name !== INDEX)
        .sort();
      for (const material of materials) {
        if (!title.includes(material)) {
          errors.push(`${shelf}/${thread}/README.md: title page does not name material ${material}`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
