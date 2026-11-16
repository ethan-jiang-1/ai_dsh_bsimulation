import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '../../tools/backlog/frontmatter.mjs';

/**
 * The two research shelves keep the same thread/index shape. The live shelf
 * now carries frontmatter (`status: 调研中|已定性`, `opened`) and a title banner
 * (`问题 / 消费者 / 产出的卡 / 结论 / 归档`); the archive shelf accepts legacy
 * threads with the three-line header so history is not rewritten.
 *
 * The thread tree is closed at one optional level: `candidates/` drafts,
 * `diagrams/`, and `ux/` assets. Any other directory, a Markdown file inside an
 * asset group, a nested group directory, or a single-file asset group is an
 * error. The shelf index and the directory are checked two ways.
 *
 * Not checked here: evidence quality, binary asset content (often local-only),
 * and what a `candidates/` draft says (it is not a material).
 */
export const RESEARCH_SHELVES = ['_backlog/research', '_backlog/_archive/research'];

/** Legacy header lines a title page must carry; still checked on the archive shelf. */
export const TITLE_LINES = ['问题：', '消费者：', '产出的卡：'];

/** The live title banner. `> 状态：` is deliberately absent: status is frontmatter. */
export const BANNER_LINES = ['问题：', '消费者：', '产出的卡：', '结论：', '归档：'];

export const RESEARCH_STATES = ['调研中', '已定性'];

const INDEX = 'README.md';
const LIVE_SHELF = '_backlog/research';

/**
 * The only subdirectories a thread may carry. `candidates/` holds drafts and is
 * not a material; the two asset groups hold visual files. A new group is a
 * deliberate act: it must edit this set and the shelf README together, or the
 * file would be invisible to the shape contract.
 */
const THREAD_GROUPS = ['candidates', 'diagrams', 'ux'];
const ASSET_GROUPS = new Set(['diagrams', 'ux']);
const MARKDOWN = /\.md$/;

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
 * A thread has exactly one optional directory level. The set is closed, asset
 * groups are flat and need two non-hidden files, and Markdown is a material or
 * a `candidates/` draft, never an asset. Hidden files are ignored everywhere.
 */
function threadTreeErrors(shelf, thread, threadDir) {
  const errors = [];
  for (const entry of fs.readdirSync(threadDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || !entry.isDirectory()) continue;
    const group = entry.name;
    if (!THREAD_GROUPS.includes(group)) {
      errors.push(`${shelf}/${thread}: unknown thread subdirectory: ${group}`);
      continue;
    }
    const groupDir = path.join(threadDir, group);
    const entries = fs
      .readdirSync(groupDir, { withFileTypes: true })
      .filter((child) => !child.name.startsWith('.'));
    for (const child of entries) {
      if (child.isDirectory()) {
        errors.push(`${shelf}/${thread}: nested directory is not allowed under ${group}/: ${child.name}`);
      }
    }
    const files = entries.filter((child) => child.isFile());
    if (!ASSET_GROUPS.has(group)) continue;
    for (const file of files) {
      if (MARKDOWN.test(file.name)) {
        errors.push(`${shelf}/${thread}: asset group ${group}/ may not contain Markdown: ${file.name}`);
      }
    }
    if (files.length < 2) {
      errors.push(`${shelf}/${thread}: asset group ${group}/ needs at least two non-hidden files`);
    }
  }
  return errors;
}

/** Thread names a shelf index points at with a relative `name/` or `name/README.md` link. */
function indexedThreads(index) {
  const names = new Set();
  for (const match of String(index).matchAll(/\]\(([A-Za-z0-9._-]+)\/(?:README\.md)?\)/g)) {
    names.add(match[1]);
  }
  return names;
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
    if (index !== null) {
      for (const name of indexedThreads(index)) {
        const target = path.join(dir, name);
        if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
          errors.push(`${shelf}/README.md: index names a missing thread: ${name}`);
        }
      }
    }

    for (const thread of listThreads(dir)) {
      if (index !== null && !index.includes(thread)) {
        errors.push(`${shelf}/README.md: index does not name thread ${thread}`);
      }

      const threadDir = path.join(dir, thread);
      for (const error of threadTreeErrors(shelf, thread, threadDir)) errors.push(error);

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
