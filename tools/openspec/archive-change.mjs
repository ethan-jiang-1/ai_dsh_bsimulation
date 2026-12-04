#!/usr/bin/env node
/**
 * Close one change through the repository gate, the OpenSpec archive, the
 * generated archive index, and (optionally) the owning backlog card.
 *
 *   node tools/openspec/archive-change.mjs <change-id> [--skip-specs] \
 *     [--issue <card-id>] [--close --review agent|user|skipped \
 *      --reviewer <who> --note <why>] [--reviewed YYYY-MM-DD]
 *
 * `--issue` only links the card; `--close` requires a review record, archives
 * the change, and closes/archives the card in the same closeout. An already
 * archived change still supports `--close` for the card (idempotent). See
 * `openspec/AGENTS.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { localDate, repoRoot, resolveChange } from '../../checks/gates/lib.mjs';
import { assertDocMapsGreen } from './map-guard.mjs';
import {
  checkOpenSpec,
  conformsToErrors,
  designRejectedErrors,
  impactReconciliationErrors,
  proposalDeclaredSupersedes,
  resolveChangeModifiedFiles,
  resolveCli,
  skipSpecsRuntimeErrors,
} from '../../checks/gates/openspec.mjs';
import { renderArchiveIndex } from './archive-index.mjs';
import { checkHygiene } from '../../checks/gates/hygiene.mjs';
import { checkRejected } from '../../checks/gates/rejected.mjs';
import { checkTerms } from '../../checks/gates/terms.mjs';
import { statusAuditErrors } from '../../checks/gates/archive-status.mjs';
import { findCard, linkCard, moveCard } from '../backlog/move.mjs';
import { field, namedChangesOf, readCard, reviewErrors, section } from '../backlog/card.mjs';

function defaultArchive(root, id, { skipSpecs = false } = {}) {
  const args = ['archive', id, '--yes'];
  if (skipSpecs) args.push('--skip-specs');
  execFileSync(resolveCli(root), args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
}

function defaultIndex(root) {
  fs.writeFileSync(path.join(root, 'openspec/changes/archive/INDEX.md'), renderArchiveIndex(root), 'utf8');
}

/** The active change's own closeout must be complete before the rename. */
function assertNoOpenTasks(root, id) {
  const file = path.join(root, 'openspec/changes', id, 'tasks.md');
  if (!fs.existsSync(file)) throw new Error(`cannot archive ${id}: missing tasks.md`);
  const open = fs.readFileSync(file, 'utf8').split('\n').filter((line) => /^\s*-\s*\[ \]/.test(line));
  if (open.length > 0) throw new Error(`cannot archive ${id}: ${open.length} open task box(es)`);
}

function archivedCard(card) {
  return String(card?.file ?? '').includes(`${path.sep}_archive${path.sep}`);
}

function carriedCards(root, changeId) {
  const dir = path.join(root, '_backlog/issues');
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.md') || name === 'README.md') continue;
    const card = readCard(root, name.replace(/\.md$/, ''));
    const by = String(card?.map?.carriedBy ?? '').replaceAll('`', '').trim();
    if (!by) continue;
    if (by === changeId || resolveChange(root, by)?.id === changeId) out.push(card);
  }
  return out;
}

function defaultStructureCheck(root) {
  const checks = [
    ['hygiene', checkHygiene(root)],
    ['terms', checkTerms(root)],
    ['rejected', checkRejected(root)],
  ];
  const errors = [];
  for (const [name, out] of checks) {
    if (out?.ok === false) {
      for (const err of out.errors ?? []) errors.push(`${name}: ${err}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function closeout(root, {
  id,
  skipSpecs = false,
  issue = null,
  close = false,
  review = null,
  reviewed = null,
  reviewer = null,
  note = null,
  date = null,
  now = new Date(),
  gateFn = checkOpenSpec,
  structureFn = undefined,
  archiveFn = defaultArchive,
  indexFn = defaultIndex,
  reviewFn = reviewErrors,
  changedFiles = undefined,
} = {}) {
  if (!id) throw new Error('missing change id');
  if (close && !issue) throw new Error('--close needs --issue <card-id>');
  const located = issue ? findCard(root, issue) : null;
  if (issue && !located) throw new Error(`card not found: ${issue}`);
  const card = issue ? readCard(root, issue) : null;
  if (close && archivedCard(card)) {
    return { id, issue, closed: false, already: true };
  }

  const change = resolveChange(root, id);
  const activeChange = Boolean(change && !change.archived);
  const today = date ?? localDate(now);

  if (close) {
    const expected = card.pool === 'bugs' ? '已落修' : '待落地';
    if (card.header.status !== expected) {
      throw new Error(`${issue} is ${card.header.status ?? 'missing'}; expected ${expected} before --close`);
    }
    if (!review) throw new Error('--close needs --review agent|user|skipped');
    const fields = {
      review,
      reviewed: reviewed ?? today,
      reviewer: reviewer ?? null,
      review_note: note ?? null,
    };
    const errors = reviewFn(root, card, fields);
    if (errors.length > 0) throw new Error(`review for ${issue}: ${errors.join('; ')}`);
    const named = namedChangesOf(card);
    const missing = named.filter((changeId) => !resolveChange(root, changeId));
    if (missing.length > 0) throw new Error(`cannot close ${issue}: change not found: ${missing.join(', ')}`);
    const activeOther = named.filter((changeId) => {
      const found = resolveChange(root, changeId);
      return found && !found.archived && found.id !== change?.id;
    });
    if (activeOther.length > 0) {
      throw new Error(`cannot close ${issue}: archive the other changes first: ${activeOther.join(', ')}`);
    }
  }

  // When archiving an active change, `indexFn(root)` regenerates INDEX.md
  // immediately after `archiveFn`. Skipping only the pre-archive staleness
  // check avoids a Catch-22 when the author just updated `openspec/rejected/`
  // (e.g. moving an entry to `## Superseded` before archiving).
  const gate = activeChange && gateFn === checkOpenSpec
    ? checkOpenSpec(root, { skipArchiveIndex: true })
    : gateFn(root);
  if (!gate.ok) throw new Error(`repository gate failed: ${(gate.errors ?? []).join('; ')}`);

  const runStructure = structureFn === undefined ? (gateFn === checkOpenSpec ? defaultStructureCheck : null) : structureFn;
  if (runStructure) {
    const structure = runStructure(root);
    if (!structure?.ok) throw new Error(`repository structure failed: ${(structure?.errors ?? []).join('; ')}`);
  }

  let settlementNotice = null;
  if (activeChange) {
    assertNoOpenTasks(root, id);
    const activeDir = path.join(root, 'openspec/changes', id);
    const tasksText = fs.readFileSync(path.join(activeDir, 'tasks.md'), 'utf8');
    const proposalFile = path.join(activeDir, 'proposal.md');
    const proposalText = fs.existsSync(proposalFile) ? fs.readFileSync(proposalFile, 'utf8') : '';
    const metaFile = path.join(activeDir, '.openspec.yaml');
    const metaText = fs.existsSync(metaFile) ? fs.readFileSync(metaFile, 'utf8') : '';
    const diffFiles = changedFiles !== undefined ? changedFiles : resolveChangeModifiedFiles(root, activeDir);
    const conformsErrors = conformsToErrors(root, metaText, tasksText, { applied: true, changedFiles: diffFiles ?? [] });
    if (conformsErrors.length > 0) throw new Error(`cannot archive ${id}: ${conformsErrors.join('; ')}`);
    if (skipSpecs || /^skip_specs:\s*true/m.test(metaText)) {
      const skipErrors = skipSpecsRuntimeErrors(proposalText, tasksText, diffFiles ?? [], { root, metadata: metaText });
      if (skipErrors.length > 0) throw new Error(`cannot archive ${id}: ${skipErrors.join('; ')}`);
    }
    const impactErrors = impactReconciliationErrors(tasksText, diffFiles, { force: true, root });
    if (impactErrors.length > 0) throw new Error(`cannot archive ${id}: ${impactErrors.join('; ')}`);
    const designFile = path.join(activeDir, 'design.md');
    const designText = fs.existsSync(designFile) ? fs.readFileSync(designFile, 'utf8') : '';
    const revision = Number(/^x-schema-rev:\s*(\d+)/m.exec(metaText)?.[1] ?? 1);
    const stripHtml = (value) => String(value ?? '').replace(/<!--[\s\S]*?-->/g, '');
    const focus = stripHtml(section(proposalText, 'Change Focus') ?? '');
    const routing = stripHtml(section(proposalText, 'Routing') ?? '');
    const seam = field(focus, 'seam');
    const changeClass = field(routing, 'class');
    const rejectedErrors = designRejectedErrors(root, designText, {
      changeId: id,
      revision,
      seam,
      changeClass,
      skipSpecs: skipSpecs || /^skip_specs:\s*true/m.test(metaText),
      enforcingArchive: true,
      proposalSupersededIds: proposalDeclaredSupersedes(proposalText),
    });
    if (rejectedErrors.length > 0) throw new Error(`cannot archive ${id}: ${rejectedErrors.join('; ')}`);
    if ((diffFiles ?? []).some((file) => String(file).startsWith('packages/bizsim-pack/'))) {
      settlementNotice = 'pack changed: verify `pnpm test:coverage && pnpm posttest:coverage`, commit cleanly, then run `pnpm export-dist && pnpm test:mutants --record-baseline`';
    }
    archiveFn(root, id, { skipSpecs });
    indexFn(root);
    const statusFile = path.join(root, 'openspec/changes/archive/STATUS.md');
    if (fs.existsSync(statusFile)) {
      const gaps = statusAuditErrors(root);
      if (gaps.length > 0) {
        process.stderr.write(`archive status: update openspec/changes/archive/STATUS.md — ${gaps.join('; ')}\n`);
      }
    }
  }

  if (issue) {
    if (close) {
      const status = card.pool === 'bugs' ? '已修' : '已结';
      moveCard(root, {
        id: issue,
        status,
        change: id,
        archive: true,
        review,
        reviewed: reviewed ?? today,
        reviewer,
        note,
        date: today,
      });
      for (const carried of carriedCards(root, id)) {
        if (archivedCard(carried)) continue;
        try {
          moveCard(root, {
            id: carried.id,
            status: '已结',
            change: id,
            archive: true,
            review,
            reviewed: reviewed ?? today,
            reviewer,
            note,
            date: today,
          });
        } catch (error) {
          process.stderr.write(`carried card ${carried.id} not closed: ${error.message}\n`);
        }
      }
    } else {
      linkCard(root, { id: issue, change: id, date: today });
    }
  }
  return { id, issue, closed: Boolean(close), settlementNotice };
}

function main() {
  const [id, ...rest] = process.argv.slice(2);
  const flag = (name) => {
    const index = rest.indexOf(name);
    return index >= 0 ? rest[index + 1] ?? null : null;
  };
  if (!id || id.startsWith('-')) {
    console.error('usage: node tools/openspec/archive-change.mjs <change-id> [--skip-specs] [--issue <card-id>] [--close --review agent|user|skipped --reviewer <who> --note <why>]');
    process.exit(2);
  }
  try {
    const root = repoRoot();
    // A change may add a source module or a requirement; the archive must not
    // rename it while its map row is missing (the tree would be red afterwards,
    // when the author has moved on).
    assertDocMapsGreen({ root });
    const result = closeout(root, {
      id,
      skipSpecs: rest.includes('--skip-specs'),
      issue: flag('--issue'),
      close: rest.includes('--close'),
      review: flag('--review'),
      reviewed: flag('--reviewed'),
      reviewer: flag('--reviewer'),
      note: flag('--note'),
    });
    process.stdout.write(`archived ${result.id}${result.issue ? `; card ${result.issue} ${result.closed ? 'closed' : 'linked'}` : ''}${result.already ? ' (already archived)' : ''}\n`);
    if (result.settlementNotice) process.stdout.write(`note: ${result.settlementNotice}\n`);
  } catch (error) {
    process.stderr.write(`openspec:archive: ${error.message}\n`);
    process.exitCode = 2;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
