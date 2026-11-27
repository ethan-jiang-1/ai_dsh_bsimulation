/**
 * The maintenance-surface contract is a promise about the tree, so it needs a
 * detector (CHARTER §3). Four things can silently break it:
 *
 *  1. a root's README and the contract state different positions, or a README
 *     names a face without saying what it holds and what it refuses;
 *  2. a group appears in a face directory with no classification, or with a verb
 *     that belongs to another face — `checks/` quietly becoming mixed again;
 *  3. a redirect row rots, points at nothing, or is never referenced;
 *  4. an input is missing or empty, which must fail rather than pass by scanning
 *     nothing — the lesson `dev-isolation` taught during this migration.
 *
 * The contract is the source of truth for faces; this module holds the retired
 * prefix list as a gate input, the way `doc-maps` holds MAPS. The two must agree.
 */
import fs from 'node:fs';
import path from 'node:path';
import { exists, git, globFiles, walk } from './lib.mjs';
import { splitLedgerRow } from './ledger-routing.mjs';

export const ROOT_FACES = { checks: 'judge', probes: 'show', tools: 'operate' };
export const CONTRACT_FILE = 'docs/engineering/surfaces.md';
export const REDIRECT_FILE = 'docs/reference/surface-redirects.md';

/** Paths the 2026-11-16 surface migration retired. Mirrors the redirect table. */
export const RETIRED_PREFIXES = [
  'dev/',
  'checks/audit/',
  'checks/backlog/',
  'checks/openspec/',
  'checks/build/',
  'checks/evidence/',
  'checks/release/export-dist.mjs',
  'checks/release/dist-refresh.mjs',
  'checks/release/dist-cleanup.mjs',
  'checks/release/market-index.mjs',
  'checks/release/manual-facts.mjs',
  'checks/release/dirty-guard.mjs',
  'tools/openspec/status-audit.mjs',
  'probes/e2e/acceptance-setup.mjs',
];

/**
 * Same-basename file rows: the declared current product. The gate holds this the way it
 * holds `RETIRED_PREFIXES` — the ledger must name exactly this target (BUG-136).
 */
export const RETIRED_TARGETS = {
  'checks/release/export-dist.mjs': 'tools/release/export-dist.mjs',
  'checks/release/dist-refresh.mjs': 'tools/release/dist-refresh.mjs',
  'checks/release/dist-cleanup.mjs': 'tools/release/dist-cleanup.mjs',
  'checks/release/market-index.mjs': 'tools/release/market-index.mjs',
  'checks/release/manual-facts.mjs': 'tools/release/manual-facts.mjs',
  'checks/release/dirty-guard.mjs': 'tools/release/dirty-guard.mjs',
  'probes/e2e/acceptance-setup.mjs': 'tools/dev/acceptance-setup.mjs',
};

const FROZEN_ROOTS = ['openspec/changes/archive', '_backlog/_archive'];
const FIRST_SCREEN_LINES = 12;
const NOT_A_FACE = '非面';
const SEPARATOR = /^:?-{3,}:?$/;

const trimSlash = (value) => String(value).replace(/\/$/, '');
/** A path cell keeps `*`: a glob is a shape, not emphasis to be stripped. */
const pathCell = (cell) => trimSlash(String(cell ?? '').replaceAll('`', '').trim());
/** A face cell may be emphasised (`**judge**`), so there `*` is decoration. */
const faceCell = (cell) => String(cell ?? '').replaceAll('`', '').replaceAll('*', '').trim();

/** Read a file as data: an unreadable or wrong-type input is an error, not a throw. */
function readText(root, rel) {
  const file = path.join(root, rel);
  try {
    if (!fs.statSync(file).isFile()) return { error: `${rel}: not a regular file` };
    return { text: fs.readFileSync(file, 'utf8') };
  } catch (error) {
    return { error: `${rel}: unreadable (${error.code ?? 'unknown'})` };
  }
}

/**
 * Rows of the table under `## <heading>`. Fence-aware (a fenced example is not a
 * section), separator-required, and pipe-split through the shared ledger parser
 * so an escaped `\|` stays inside its cell instead of shifting the columns.
 */
export function sectionRows(text, heading) {
  const lines = String(text ?? '').split('\n');
  let fenced = false;
  let start = -1;
  for (const [index, line] of lines.entries()) {
    if (/^\s*(?:```|~~~)/.test(line)) fenced = !fenced;
    if (!fenced && line.trim() === `## ${heading}`) { start = index; break; }
  }
  if (start < 0) return null;
  const rows = [];
  fenced = false;
  for (const line of lines.slice(start + 1)) {
    if (/^\s*(?:```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    if (/^##\s/.test(line)) break;
    if (!line.trim().startsWith('|')) {
      if (rows.length > 0) break;
      continue;
    }
    rows.push(splitLedgerRow(line));
  }
  if (rows.length < 2) return null;
  if (!rows[1].every((cell) => SEPARATOR.test(cell))) return null;
  return rows.slice(2);
}

/** One positioning row per face root, with a face, a holds and a refuses column. */
function positioningErrors(rows) {
  if (rows === null) return [`${CONTRACT_FILE}: no '## Root positioning' table (heading, header and separator required)`];
  const errors = [];
  const seen = new Map();
  for (const cells of rows) {
    const root = pathCell(cells[0]);
    if (!root) continue;
    if (seen.has(root)) errors.push(`${CONTRACT_FILE}: duplicate positioning row for ${root}/`);
    seen.set(root, cells);
  }
  for (const [root, face] of Object.entries(ROOT_FACES)) {
    const cells = seen.get(root);
    if (!cells) {
      errors.push(`${CONTRACT_FILE}: positioning table does not name ${root}/`);
      continue;
    }
    if (faceCell(cells[1]) !== face) errors.push(`${CONTRACT_FILE}: ${root}/ is declared '${faceCell(cells[1])}', expected '${face}'`);
    if (!faceCell(cells[2])) errors.push(`${CONTRACT_FILE}: ${root}/ positioning has an empty Holds column`);
    if (!faceCell(cells[3])) errors.push(`${CONTRACT_FILE}: ${root}/ positioning has an empty 'Must not hold' column`);
  }
  for (const root of seen.keys()) {
    if (!ROOT_FACES[root]) errors.push(`${CONTRACT_FILE}: positioning names ${root}/, which is not a face root`);
  }
  return errors;
}

/** The README first screen must repeat the face and say what it holds/refuses. */
function readmeErrors(root, positioning) {
  const errors = [];
  for (const [dir, face] of Object.entries(ROOT_FACES)) {
    const rel = `${dir}/README.md`;
    const read = readText(root, rel);
    if (read.error) { errors.push(read.error); continue; }
    const screen = read.text.split('\n').slice(0, FIRST_SCREEN_LINES).join('\n');
    const match = /^>\s*面：\s*([a-z]+)/m.exec(screen);
    if (!match) {
      errors.push(`${rel}: first screen has no '> 面：' declaration`);
      continue;
    }
    const declared = (positioning ?? []).find((cells) => pathCell(cells[0]) === dir);
    const authority = declared ? faceCell(declared[1]) : face;
    if (match[1] !== authority) errors.push(`${rel}: declares 面 '${match[1]}', contract says '${authority}'`);
    // Emphasis is legitimate copy, but `不装：` contains `装：`, so the holds
    // marker must not be satisfied by the refuses marker.
    const plain = screen.replaceAll('*', '');
    if (!/(?<!不)装：/.test(plain)) errors.push(`${rel}: first screen does not say 装： (what it holds)`);
    if (!plain.includes('不装：')) errors.push(`${rel}: first screen does not say 不装： (what it refuses)`);
    if (!/\]\([^)]*surfaces\.md[^)]*\)/.test(screen)) errors.push(`${rel}: first screen does not link the surface contract`);
  }
  return errors;
}

function diskGroups(root, dir) {
  const base = path.join(root, dir);
  try {
    if (!fs.statSync(base).isDirectory()) return { error: `${dir}/: not a directory` };
    return {
      groups: fs.readdirSync(base, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
        .map((entry) => `${dir}/${entry.name}`)
        .sort(),
    };
  } catch (error) {
    return { error: `${dir}/: unreadable (${error.code ?? 'unknown'})` };
  }
}

/**
 * Does an exception row cover a group? A glob covers its own directory and
 * anything below it; a file row covers the group that contains it.
 */
export function exceptionCovers(row, group) {
  const target = pathCell(row);
  const head = trimSlash(target.split('*')[0]);
  if (head === group || head.startsWith(`${group}/`)) return true;
  return target.includes('*') && head !== '' && group.startsWith(head);
}

/** An entry is a file you start: its first line is a shebang. */
export function isEntry(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buffer = Buffer.alloc(2);
    return fs.readSync(fd, buffer, 0, 2, 0) === 2 && buffer[0] === 0x23 && buffer[1] === 0x21;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/**
 * The exception table lists entries, not a copy of the tree. A file row must
 * name an existing entry (a shebang file); a glob row must match at least one
 * **file** — a directory is not a match, or a row could cover a group by naming
 * its directory while the entry it claims to explain is gone. A library, helper,
 * config or data file needs no row: its group already says what it is. Without
 * this, the table drifts into a parallel tree of supporting files and the one
 * real exception gets lost in it.
 */
function entryRowErrors(root, rows) {
  const errors = [];
  for (const cells of rows ?? []) {
    const target = pathCell(cells[0]);
    if (!target) {
      errors.push(`${CONTRACT_FILE}: an exception row has an empty path`);
      continue;
    }
    const abs = path.join(root, target);
    if (target.includes('*')) {
      if (globFiles(abs).length === 0) errors.push(`${CONTRACT_FILE}: exception row ${target} matches no file`);
      continue;
    }
    if (!exists(abs)) {
      errors.push(`${CONTRACT_FILE}: exception row ${target} does not resolve`);
      continue;
    }
    if (fs.statSync(abs).isDirectory()) continue;
    if (!isEntry(abs)) errors.push(`${CONTRACT_FILE}: exception row ${target} names a non-entry; a library or data file needs no row`);
  }
  return errors;
}

/** Every group is classified, and its verb is its root's verb unless it is plumbing. */
function groupErrors(root, rows, exceptionPaths) {
  if (rows === null) return [`${CONTRACT_FILE}: no '## Groups' table (heading, header and separator required)`];
  const declared = new Map();
  for (const cells of rows) {
    const group = pathCell(cells[0]);
    if (group) declared.set(group, faceCell(cells[1]));
  }
  if (declared.size === 0) return [`${CONTRACT_FILE}: Groups table is empty; an empty classification proves nothing`];
  const errors = [];
  for (const [dir, face] of Object.entries(ROOT_FACES)) {
    const found = diskGroups(root, dir);
    if (found.error) { errors.push(found.error); continue; }
    for (const group of found.groups) {
      const got = declared.get(group);
      if (got === undefined) {
        errors.push(`${CONTRACT_FILE}: group ${group}/ is not classified in the Groups table`);
        continue;
      }
      if (got === face) continue;
      if (got !== NOT_A_FACE) {
        errors.push(`${group}/: declared '${got}' inside the ${face} root; one verb per directory`);
        continue;
      }
      if (!exceptionPaths.some((row) => exceptionCovers(row, group))) {
        errors.push(`${group}/: 非面 needs an exception row naming it`);
      }
    }
  }
  for (const group of declared.keys()) {
    const full = path.join(root, group);
    if (!exists(full) || !fs.statSync(full).isDirectory()) {
      errors.push(`${CONTRACT_FILE}: Groups table names ${group}/, which is not a directory`);
    }
  }
  return errors;
}

/**
 * A redirect row names the retired path's **current product**, not any path that
 * happens to exist: a directory row needs a directory, a file row needs a file with
 * the retired name, and a row that changes the name must declare a replacement and
 * name the command that does the work now. Existence alone let `dev/` point at
 * `tools/README.md` and the status-audit row at a module with no CLI (BUG-101).
 */
/** The current path a redirect cell names: its first backticked token, or null. */
function redirectPath(cell) {
  const match = String(cell ?? '').match(/`([^`]+)`/);
  return match ? trimSlash(match[1].trim()) : null;
}

function redirectTargetErrors(root, from, cell, dirRow, groups) {
  const raw = String(cell ?? '');
  const match = raw.match(/`([^`]+)`/);
  const target = redirectPath(cell);
  const note = match ? raw.replace(match[0], '') : '';
  if (!target) return [];
  const abs = path.join(root, target);
  if (!exists(abs)) return []; // the existence check reports its own error
  const stat = fs.statSync(abs);
  if (dirRow && !stat.isDirectory()) {
    return [`${from}/ redirects to a file; a directory row needs a directory`];
  }
  if (dirRow) {
    // The row names the retired directory's current product, which the contract
    // declares as a group: `tools/dev/` is a product, `tools/` is only a face root.
    const targetPath = trimSlash(target);
    if (groups !== null && !groups.some((group) => targetPath === group || targetPath.startsWith(`${group}/`))) {
      return [`${from}/ redirects to ${target}, which is not a declared surface group; a directory row names the product`];
    }
    return [];
  }
  if (!stat.isFile()) return [`${from} redirects to a directory; a file row needs a file`];
  if (path.basename(from) === path.basename(target)) {
    // A name match is a coincidence; the row must name the declared product.
    const declared = RETIRED_TARGETS[from];
    const named = path.posix.normalize(String(target)).replace(/^\.\//, '');
    if (!declared) {
      return [`${from} keeps its name, but the gate declares no current product; add it to RETIRED_TARGETS`];
    }
    if (declared !== named) {
      return [`${from} redirects to ${target}, which is not its declared current product (${declared})`];
    }
    return [];
  }
  if (!/\b(retired|replaced)\b/i.test(note)) {
    return [`${from} redirects to ${target}, which does not keep its name; declare it retired/replaced and name the successor command`];
  }
  const script = note.match(/`pnpm\s+([A-Za-z0-9:_-]+)`/)?.[1] ?? null;
  if (!script) return [`${from} declares a replacement but names no \`pnpm <script>\``];
  let scripts = {};
  try {
    scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts ?? {};
  } catch {
    scripts = {};
  }
  if (!scripts[script]) return [`${from} names \`pnpm ${script}\`, which package.json does not define`];
  const targetRel = path.relative(root, abs).split(path.sep).join('/');
  if (!scriptClosure(root, script).has(targetRel)) {
    return [`${from} names \`pnpm ${script}\`, but that script does not run ${target}`];
  }
  return [];
}

/**
 * The files a package.json script runs, plus their static relative imports. A script
 * whose command is `node <entry>` and whose closure reaches the target really runs it;
 * a dynamic runner (`pnpm test`) does not statically reach a successor. The read is
 * deliberately static: `node --test`, a flag before the path, or `pnpm -r` yields no
 * entry, so such a row is a false negative the reviewer resolves by editing the row.
 */
function scriptClosure(root, script) {
  let scripts = {};
  try {
    scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts ?? {};
  } catch {
    scripts = {};
  }
  const command = String(scripts[script] ?? '');
  const queue = command
    .split(/&&|\|\|/)
    .map((part) => part.trim())
    .map((part) => /^node\s+(\S+\.m?js)/.exec(part)?.[1])
    .filter(Boolean)
    .map((entry) => String(entry).replace(/^\.\//, ''));
  const seen = new Set();
  while (queue.length > 0) {
    const rel = path.posix.normalize(String(queue.shift()));
    if (seen.has(rel)) continue;
    seen.add(rel);
    let text = '';
    try {
      text = fs.readFileSync(path.join(root, rel), 'utf8');
    } catch {
      continue;
    }
    for (const match of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      queue.push(path.posix.join(path.posix.dirname(rel), match[1]));
    }
  }
  return seen;
}

/** A redirect row must point from a path that is gone to that path's current product. */
function redirectErrors(root, rows, groups) {
  if (rows === null) return [`${REDIRECT_FILE}: no '## Redirects' table (heading, header and separator required)`];
  const errors = [];
  const olds = [];
  for (const cells of rows) {
    const from = pathCell(cells[0]);
    if (!from || !pathCell(cells[1])) {
      errors.push(`${REDIRECT_FILE}: a redirect row has an empty column`);
      continue;
    }
    olds.push(from);
    if (exists(path.join(root, from))) errors.push(`${REDIRECT_FILE}: ${from} still exists; it is not retired`);
    const to = redirectPath(cells[1]);
    if (!to) {
      errors.push(`${REDIRECT_FILE}: ${from}'s current path is not a backticked path`);
      continue;
    }
    if (!exists(path.join(root, to))) errors.push(`${REDIRECT_FILE}: ${from} redirects to ${to}, which does not exist`);
    // The retired path's kind comes from the gate input, not the table's typography:
    // `dev` and `dev/` name the same retired directory.
    const dirRow = RETIRED_PREFIXES.some((prefix) => prefix.endsWith('/') && trimSlash(prefix) === from);
    for (const error of redirectTargetErrors(root, from, cells[1], dirRow, groups)) {
      errors.push(`${REDIRECT_FILE}: ${error}`);
    }
  }
  const rowSet = new Set(olds);
  const gateSet = new Set(RETIRED_PREFIXES.map(trimSlash));
  // A prefix counts as led while some row sits at or below it. Narrowing a
  // directory row is then a coverage defect (the siblings lost their row), not a
  // second copy of the same "no row for this prefix" error.
  for (const prefix of gateSet) {
    if (!olds.some((old) => old === prefix || old.startsWith(`${prefix}/`))) {
      errors.push(`${REDIRECT_FILE}: no row leads to retired ${prefix} (gate input)`);
    }
  }
  for (const old of rowSet) {
    if (![...gateSet].some((prefix) => old === prefix || old.startsWith(`${prefix}/`))) {
      errors.push(`checks/gates/surface.mjs: RETIRED_PREFIXES does not list ${old} from the redirect table`);
    }
  }
  // The declared-target map is a second gate input; a stale key would otherwise
  // never be read (the same-basename branch only looks up rows it sees).
  for (const key of Object.keys(RETIRED_TARGETS)) {
    if (!gateSet.has(key)) {
      errors.push(`checks/gates/surface.mjs: RETIRED_TARGETS lists ${key}, which is not a retired prefix in the ledger`);
    }
  }
  return errors;
}

/**
 * Paths the frozen layer names that this migration did not retire, so the ledger
 * does not own them. Naming them keeps the coverage scan independent of
 * RETIRED_PREFIXES instead of circular with it: without this list the scan would
 * only ever restate the prefix agreement.
 */
const OLDER_DRIFT = new Set([
  // Retired by an earlier era: the pre-0.4 tool scripts, the retired terminology
  // gate, and a workspace probe that a later change replaced.
  'tools/sync-vendor.mjs',
  'tools/check-openspec-version.mjs',
  'tools/export-dist.mjs',
  'probes/e2e/workspace-session.mjs',
  'checks/gates/terminology.mjs',
  // A research note describing the sibling repo's layout, not this repo's tree.
  'tools/lib/',
]);

/**
 * Did this tree ever have this path? A frozen record may quote a synthetic path —
 * a probe fixture, a wrong-target example — that was never in the tree; it has no
 * "where it went", so it is not a retired-path claim (issue
 * 2026-11-17-frozen-example-path-scope). Git is the only mechanical answer; a
 * tree without `.git`, or an unreadable history, keeps the claim rather than
 * silently dropping a real coverage error.
 */
function everTracked(root, rel) {
  if (!exists(path.join(root, '.git'))) return true;
  try {
    // A shallow checkout (CI often uses one) has no deletion commit to see, and
    // would fail open on a real retired path; keep the claim there.
    if (git(root, ['rev-parse', '--is-shallow-repository']).trim() === 'true') return true;
    return git(root, ['log', '--all', '--format=%H', '-n', '1', '--', rel]) !== '';
  } catch {
    return true;
  }
}

const FILE_TOKEN = /`((?:checks|probes|tools|dev)\/[A-Za-z0-9_./-]+\.[a-z]{2,5})`/g;
const DIR_TOKEN = /`((?:checks|probes|tools|dev)\/[A-Za-z0-9_./-]*\/)`/g;

function frozenTokens(root) {
  const errors = [];
  const files = [];
  for (const rel of FROZEN_ROOTS) {
    const found = [];
    walk(path.join(root, rel), found);
    const markdown = found.filter((file) => file.endsWith('.md'));
    if (markdown.length === 0) {
      errors.push(`${rel}: no frozen Markdown found; the redirect ledger cannot be checked against nothing`);
      continue;
    }
    files.push(...markdown);
  }
  const tokens = new Map();
  for (const file of files) {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (error) {
      errors.push(`${path.relative(root, file)}: unreadable (${error.code ?? 'unknown'})`);
      continue;
    }
    for (const re of [FILE_TOKEN, DIR_TOKEN]) {
      for (const match of text.matchAll(re)) {
        if (!tokens.has(match[1])) tokens.set(match[1], path.relative(root, file));
      }
    }
  }
  return { errors, tokens };
}

/**
 * Two facts about the ledger, over backticked file and directory tokens in the
 * frozen layer. Coverage: a reference to a path this migration retired needs a
 * row. Load-bearing: every row must actually be referenced, so a speculative or
 * mistyped row cannot sit in the table looking authoritative. Prose and Markdown
 * links in the frozen layer are out of scope; the layer is history, not a carrier.
 */
function ledgerUseErrors(root, rows) {
  const { errors, tokens } = frozenTokens(root);
  const warnings = [];
  const olds = (rows ?? []).map((cells) => pathCell(cells[0])).filter(Boolean);
  const used = new Set();
  for (const [token, where] of tokens) {
    if (exists(path.join(root, token))) continue;
    const covering = olds.find((old) => token === old || token.startsWith(`${old}/`));
    if (covering) {
      used.add(covering);
      continue;
    }
    if (OLDER_DRIFT.has(token)) continue;
    // An example, not a claim: the path was never tracked, so there is no row to want.
    if (!everTracked(root, token)) continue;
    errors.push(`${REDIRECT_FILE}: frozen ${where} names retired ${token}, which no row covers`);
  }
  // A moved file no archived document happens to name is still a real move, so
  // an unreferenced row is a warning to check, never a failure.
  for (const old of olds) {
    if (!used.has(old)) warnings.push(`${REDIRECT_FILE}: row ${old} has no frozen reference; confirm the move happened`);
  }
  return { errors, warnings };
}

export function checkSurface(root) {
  const contract = readText(root, CONTRACT_FILE);
  if (contract.error) return { ok: false, errors: [contract.error] };
  const redirects = readText(root, REDIRECT_FILE);
  if (redirects.error) return { ok: false, errors: [redirects.error] };
  const positioning = sectionRows(contract.text, 'Root positioning');
  const groups = sectionRows(contract.text, 'Groups');
  const exceptions = sectionRows(contract.text, 'Exceptions') ?? [];
  const redirectRows = sectionRows(redirects.text, 'Redirects');
  const ledgerUse = ledgerUseErrors(root, redirectRows);
  const errors = [
    ...positioningErrors(positioning),
    ...readmeErrors(root, positioning),
    ...groupErrors(root, groups, exceptions.map((cells) => cells[0])),
    ...entryRowErrors(root, exceptions),
    ...redirectErrors(root, redirectRows, groups === null ? null : groups.map((cells) => trimSlash(pathCell(cells[0])))),
    ...ledgerUse.errors,
  ];
  return { ok: errors.length === 0, errors, warnings: ledgerUse.warnings };
}
