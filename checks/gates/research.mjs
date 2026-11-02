import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '../backlog/frontmatter.mjs';

/**
 * The two research shelves keep the same thread/index shape. The live shelf
 * now carries frontmatter (`status: 调研中|已定性`, `opened`) and a title banner
 * (`问题 / 消费者 / 产出的卡 / 结论 / 归档`); the archive shelf accepts legacy
 * threads with the three-line header so history is not rewritten.
 *
 * Not checked here: evidence quality, binary assets (often local-only), and
 * `candidates/` drafts (the `backlog:status` audit reports those separately).
 */
export const RESEARCH_SHELVES = ['_backlog/research', '_backlog/_archive/research'];

/** Legacy header lines a title page must carry; still checked on the archive shelf. */
export const TITLE_LINES = ['问题：', '消费者：', '产出的卡：'];

/** The live title banner. `> 状态：` is deliberately absent: status is frontmatter. */
export const BANNER_LINES = ['问题：', '消费者：', '产出的卡：', '结论：', '归档：'];

export const RESEARCH_STATES = ['调研中', '已定性'];

const INDEX = 'README.md';
const LIVE_SHELF = '_backlog/research';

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

function lineValue(text, label) {
  return text.match(new RegExp(`^>\\s*${label}\\s*(.*)$`, 'm'))?.[1]?.trim() ?? null;
}

function materialsOf(threadDir) {
  return fs
    .readdirSync(threadDir)
    .filter((name) => name.endsWith('.md') && name !== INDEX)
    .sort();
}

/**
 * Validate both research shelves. Returns `{ ok, errors }`; every error names the
 * shelf-relative path and the single rule it broke.
 */
export function checkResearchShape(root) {
  const errors = [];

  for (const shelf of RESEARCH_SHELVES) {
    const dir = path.join(root, shelf);
    if (!fs.existsSync(dir)) continue;
    const live = shelf === LIVE_SHELF;

    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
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
      const parsed = parseFrontmatter(title);
      const materials = materialsOf(threadDir);

      if (live || parsed) {
        if (!parsed) {
          errors.push(`${shelf}/${thread}/README.md: missing frontmatter (status, opened)`);
          continue;
        }
        const data = parsed.data;
        if (!RESEARCH_STATES.includes(data.status)) {
          errors.push(`${shelf}/${thread}/README.md: status "${data.status ?? 'missing'}" is not one of ${RESEARCH_STATES.join('|')}`);
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.opened ?? '').trim())) {
          errors.push(`${shelf}/${thread}/README.md: opened must be YYYY-MM-DD`);
        }
        for (const label of BANNER_LINES) {
          if (!new RegExp(`^>\\s*${label}`, 'm').test(title)) {
            errors.push(`${shelf}/${thread}/README.md: missing "> ${label}" line`);
          }
        }
        if (data.status === '已定性') {
          const conclusion = lineValue(title, '结论：');
          if (!conclusion || conclusion === '—' || conclusion === '-') {
            errors.push(`${shelf}/${thread}/README.md: 已定性 needs a real > 结论： line`);
          }
        }
        const archivedAt = lineValue(title, '归档：');
        if (live && archivedAt && archivedAt !== '—' && archivedAt !== '-') {
          errors.push(`${shelf}/${thread}/README.md: a live thread must keep > 归档：—`);
        }
        if (!live && !/^\d{4}-\d{2}-\d{2}$/.test(archivedAt ?? '')) {
          errors.push(`${shelf}/${thread}/README.md: an archived thread needs > 归档：YYYY-MM-DD`);
        }
        if (live) {
          for (const material of materials) {
            const body = fs.readFileSync(path.join(threadDir, material), 'utf8');
            const materialFm = parseFrontmatter(body)?.data;
            if (!materialFm) {
              errors.push(`${shelf}/${thread}/${material}: missing frontmatter (topic, intent)`);
              continue;
            }
            if (!materialFm.topic) errors.push(`${shelf}/${thread}/${material}: missing topic`);
            if (!materialFm.intent) errors.push(`${shelf}/${thread}/${material}: missing intent`);
            if (materialFm.status) errors.push(`${shelf}/${thread}/${material}: materials carry no status`);
          }
        }
      } else {
        for (const line of TITLE_LINES) {
          if (!new RegExp(`^>\\s*${line}`, 'm').test(title)) {
            errors.push(`${shelf}/${thread}/README.md: missing "> ${line}" line`);
          }
        }
      }

      for (const material of materials) {
        if (!title.includes(material)) {
          errors.push(`${shelf}/${thread}/README.md: title page does not name material ${material}`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
