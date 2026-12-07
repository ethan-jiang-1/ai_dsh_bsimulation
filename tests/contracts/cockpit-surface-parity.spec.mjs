import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { readCases } from '../../packages/bizsim-pack/src/cockpit/cases.mjs';
import { buildProcessDetail } from '../../packages/bizsim-pack/src/cockpit/process.mjs';
import { buildProjection } from '../../packages/bizsim-pack/src/cockpit/projection.mjs';
import { buildStudioDetail } from '../../packages/bizsim-pack/src/cockpit/studio.mjs';
import { rowNeedsHuman, sessionLivenessOf } from '../../packages/bizsim-pack/src/client/cases.mjs';
import { ZH } from '../../packages/bizsim-pack/src/client/dictionaries-zh.mjs';
import { EN } from '../../packages/bizsim-pack/src/client/dictionaries-en.mjs';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import { briefDocument, briefNotReady } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { CaseCard } from '../../packages/bizsim-pack/src/client/surfaces/case-card.mjs';
import { decisionDocument } from '../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs';
import { processDocument } from '../../packages/bizsim-pack/src/client/surfaces/process.mjs';
import { writeBrief } from '../../packages/bizsim-pack/src/lib/brief.mjs';
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { readState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { advance as advanceCmd } from '../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs';
import { decide as decideCmd } from '../../packages/bizsim-pack/scripts/bsim/commands/ledger.mjs';
import { ensureBrief, sampleBrief, writeBriefFile } from '../helpers/brief.mjs';
import { BP, confirmFrame, syncEvidenceHeaders, writeAssessment, writeBasis, writeCandidate, writePanel, writePevLane, writeScenarios } from '../helpers/run.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(ROOT, 'package.json'));

function resolveRealReact() {
  const findPkg = (store, prefix) => {
    if (!fs.existsSync(store)) return null;
    const hit = fs.readdirSync(store).find((name) => name.startsWith(prefix));
    return hit ? path.join(store, hit, 'node_modules', prefix.replace(/@.*$/, '')) : null;
  };
  const stores = [path.join(ROOT, 'node_modules/.pnpm'), path.join(ROOT, 'vendor/dsh/node_modules/.pnpm')];
  const reactDir = stores.map((s) => findPkg(s, 'react@')).find(Boolean);
  const reactDomDir = stores.map((s) => findPkg(s, 'react-dom@')).find(Boolean);
  assert.ok(reactDir && reactDomDir, 'react and react-dom must exist under node_modules/.pnpm or vendor/dsh');
  const React = require(reactDir);
  const { renderToStaticMarkup } = require(path.join(reactDomDir, 'server.js'));
  return { React, renderToStaticMarkup };
}

const { React, renderToStaticMarkup } = resolveRealReact();
const DICTS = {
  zh: ZH,
  en: EN,
};

function makeTranslator(locale) {
  const dict = DICTS[locale];
  return (key, fallback) => (Object.hasOwn(dict, key) ? dict[key] : (fallback ?? key));
}

function quietInProcess(fn) {
  const origOut = process.stdout.write;
  const origErr = process.stderr.write;
  process.stdout.write = () => true;
  process.stderr.write = () => true;
  try {
    return fn();
  } finally {
    process.stdout.write = origOut;
    process.stderr.write = origErr;
  }
}

function stripTags(html) {
  return String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function createCanonicalWorkspace() {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-parity-ws-'));
  const runs = path.join(ws, 'runs');
  fs.mkdirSync(runs, { recursive: true });

  const makeRun = (slug, runType = 'quick_review') => {
    const dir = path.join(runs, slug);
    initRun({ runDir: dir, bpPath: BP, runType });
    return dir;
  };

  // 1. case-intake-h0: intake, not_ready, pending frame_run
  makeRun('case-intake-h0');

  // 2. case-basis-auth: framed + basis, not_ready, pending basis_authorize
  const basisDir = makeRun('case-basis-auth');
  confirmFrame(basisDir);
  quietInProcess(() => advanceCmd.run({ positional: ['advance', basisDir], flags: { to: 'framed' } }));
  writeBasis(basisDir);
  quietInProcess(() => advanceCmd.run({ positional: ['advance', basisDir], flags: { to: 'basis' } }));

  // Helper to seed a reviewed run cleanly in-process
  const seedReviewedDir = (slug, runType = 'decision_review') => {
    const dir = makeRun(slug, runType);
    confirmFrame(dir);
    quietInProcess(() => advanceCmd.run({ positional: ['advance', dir], flags: { to: 'framed' } }));
    writeBasis(dir);
    quietInProcess(() => advanceCmd.run({ positional: ['advance', dir], flags: { to: 'basis' } }));
    quietInProcess(() => decideCmd.run({
      positional: ['decide', dir],
      flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(dir), owner: 'operator' },
    }));
    writeScenarios(dir);
    quietInProcess(() => advanceCmd.run({ positional: ['advance', dir], flags: { to: 'simulated' } }));
    writeAssessment(dir);
    writePanel(dir);
    writePevLane(dir, 'pev/a', 1, 'pass');
    quietInProcess(() => advanceCmd.run({ positional: ['advance', dir], flags: { to: 'reviewed' } }));
    return dir;
  };

  // 3. case-direct-pev-pass: direct-lane pev/a pass, validated skipped
  const directDir = seedReviewedDir('case-direct-pev-pass');
  ensureBrief(directDir);

  // 4. case-h1-illegal-opt: pending review_route with illegal rework/abandon options in brief.ask
  const h1Dir = seedReviewedDir('case-h1-illegal-opt');
  const h1Brief = sampleBrief(h1Dir, {
    ask: {
      question: 'Choose route?',
      options: [
        { label: 'Rework analysis', consequence: 'illegal route', protocol_option: 'rework' },
        { label: 'Abandon project', consequence: 'illegal stop', protocol_option: 'abandon' },
        { label: 'Finalize brief', consequence: 'emit FINAL', protocol_option: 'finalize' },
      ],
      recommended: 'Finalize brief',
    },
  });
  writeBriefFile(h1Dir, h1Brief);
  ensureBrief(h1Dir);

  // 5. case-h2-pending: candidates route at validated BEFORE candidate_disposition, while brief.ask has Recommended
  const h2PendingDir = seedReviewedDir('case-h2-pending');
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2PendingDir],
    flags: { type: 'review_route', option: 'candidates', owner: 'operator' },
  }));
  writeCandidate(h2PendingDir, 'C1');
  writeCandidate(h2PendingDir, 'C2');
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2PendingDir],
    flags: { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'human' },
  }));
  quietInProcess(() => advanceCmd.run({ positional: ['advance', h2PendingDir], flags: { to: 'candidates' } }));
  writePevLane(h2PendingDir, 'candidates/C1/pev/c', 1, 'pass');
  syncEvidenceHeaders(h2PendingDir);
  quietInProcess(() => advanceCmd.run({ positional: ['advance', h2PendingDir], flags: { to: 'validated' } }));
  const h2PendingBrief = sampleBrief(h2PendingDir, {
    ask: {
      question: 'Adopt candidate?',
      options: [
        { label: 'Proceed capped', consequence: 'cap spend', protocol_option: 'finalize' },
        { label: 'Defer', consequence: 'wait', protocol_option: 'stop' },
      ],
      recommended: 'Proceed capped',
    },
  });
  writeBriefFile(h2PendingDir, h2PendingBrief);
  ensureBrief(h2PendingDir);

  // 5b. case-h2-recorded: validated AFTER candidate_disposition=adopt (unrelated brief options)
  const h2Dir = seedReviewedDir('case-h2-recorded');
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2Dir],
    flags: { type: 'review_route', option: 'candidates', owner: 'operator' },
  }));
  writeCandidate(h2Dir, 'C1');
  writeCandidate(h2Dir, 'C2');
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2Dir],
    flags: { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'human' },
  }));
  quietInProcess(() => advanceCmd.run({ positional: ['advance', h2Dir], flags: { to: 'candidates' } }));
  writePevLane(h2Dir, 'candidates/C1/pev/c', 1, 'pass');
  syncEvidenceHeaders(h2Dir);
  quietInProcess(() => advanceCmd.run({ positional: ['advance', h2Dir], flags: { to: 'validated' } }));
  quietInProcess(() => decideCmd.run({
    positional: ['decide', h2Dir],
    flags: { type: 'candidate_disposition', option: 'adopt', candidate: 'C1', owner: 'human' },
  }));
  const h2Brief = sampleBrief(h2Dir, {
    ask: {
      question: 'Adopt candidate?',
      options: [
        { label: 'Proceed capped', consequence: 'cap spend', protocol_option: 'proceed_capped' },
        { label: 'Defer', consequence: 'wait', protocol_option: 'defer' },
      ],
      recommended: 'Proceed capped',
    },
  });
  writeBriefFile(h2Dir, h2Brief);
  ensureBrief(h2Dir);

  // 6. case-open-condition: open major PEV condition in VALIDATE.md + brief
  const condDir = seedReviewedDir('case-open-condition');
  ensureBrief(condDir);
  const condValidate = path.join(condDir, 'pev/a/iter-1/VALIDATE.md');
  fs.writeFileSync(condValidate, `${fs.readFileSync(condValidate, 'utf8')}\n\n## Conditions\n\n| id | severity | status | owner | text |\n|---|---|---|---|---|\n| PEV-C-1 | major | open | lead | Cap period requires proof |\n`);

  // 7. case-human-review: status=human_review_needed without protocol HITL (framed after frame_run confirm)
  const hrDir = makeRun('case-human-review');
  confirmFrame(hrDir);
  quietInProcess(() => advanceCmd.run({ positional: ['advance', hrDir], flags: { to: 'framed' } }));
  const hrStatePath = path.join(hrDir, 'state.json');
  const hrState = JSON.parse(fs.readFileSync(hrStatePath, 'utf8'));
  hrState.status = 'human_review_needed';
  fs.writeFileSync(hrStatePath, JSON.stringify(hrState, null, 2));

  // 8. case-legacy: v8 legacy run carrying a draft DECISION.json
  const legacyDir = makeRun('case-legacy');
  const legacyStatePath = path.join(legacyDir, 'state.json');
  const legacyState = JSON.parse(fs.readFileSync(legacyStatePath, 'utf8'));
  legacyState.run_schema_version = 8;
  fs.writeFileSync(legacyStatePath, JSON.stringify(legacyState, null, 2));
  writeBriefFile(legacyDir, sampleBrief(legacyDir));

  // 9. case-degraded-errors: ready brief + symlink FINAL.md + corrupt panel verdict & studio model.json
  const errDir = seedReviewedDir('case-degraded-errors');
  ensureBrief(errDir);
  const finalTarget = path.join(ws, 'outside-final.md');
  fs.writeFileSync(finalTarget, '# Outside\n');
  fs.mkdirSync(path.join(errDir, 'deliverables'), { recursive: true });
  fs.symlinkSync(finalTarget, path.join(errDir, 'deliverables/FINAL.md'));
  fs.writeFileSync(path.join(errDir, 'panel/verdicts/corrupt.json'), '{not-json');
  fs.writeFileSync(path.join(errDir, 'scenarios/model.json'), '{not-json');

  // 10. case-dead-link: state.session_id points to dead session absent from live DSH snapshot
  const deadDir = seedReviewedDir('case-dead-link');
  ensureBrief(deadDir);
  const deadStatePath = path.join(deadDir, 'state.json');
  const deadState = JSON.parse(fs.readFileSync(deadStatePath, 'utf8'));
  deadState.session_id = 'session-dead-1';
  fs.writeFileSync(deadStatePath, JSON.stringify(deadState, null, 2));

  return ws;
}

test('real buildProjection() disk matrix enforces cross-surface invariants under real React in zh and en', () => {
  setReact(React);
  const ws = createCanonicalWorkspace();
  try {
    const casesResp = readCases([ws]);
    const rowsBySlug = new Map(casesResp[0].runs.map((r) => [r.slug, r]));
    assert.equal(rowsBySlug.size, 11, 'expected all 11 canonical cases on disk');

    const liveSessionSnap = { byId: { 'sess-live-other': { id: 'sess-live-other', blank: false } } };
    const wsSnap = { items: [{ workspaceId: 'ws-parity', path: ws, title: 'Parity WS', sessionIds: ['sess-live-other'] }], archivedSessionIds: [] };

    for (const locale of ['zh', 'en']) {
      const t = makeTranslator(locale);
      const workspaceMeta = { workspaceId: 'ws-parity', path: ws, title: 'Parity WS' };

      const renderAll = (slug) => {
        const runDir = path.join(ws, 'runs', slug);
        const row = rowsBySlug.get(slug);
        const p = buildProjection(runDir);
        let d = null;
        let studio = null;
        try {
          const st = readState(runDir);
          d = buildProcessDetail(runDir, st);
          studio = buildStudioDetail(runDir, st);
        } catch {
          d = null;
          studio = null;
        }
        const liveness = sessionLivenessOf(row, liveSessionSnap, wsSnap);

        const cardHtml = renderToStaticMarkup(React.createElement(CaseCard, {
          t, row, workspace: workspaceMeta, locale, sessionLiveness: liveness, open: () => {},
        }));
        const cardText = stripTags(cardHtml);
        const briefEl = p.legacy
          ? React.createElement('div', null, t('brief.legacy'))
          : p.readiness?.state === 'not_ready'
            ? briefNotReady({ t, p, cwd: runDir, locale })
            : briefDocument({ t, p, cwd: runDir, locale });
        const briefHtml = renderToStaticMarkup(briefEl);
        const briefText = stripTags(briefHtml);
        const studioHtml = studio
          ? renderToStaticMarkup(React.createElement(decisionDocument, {
            t, p, studio, cwd: runDir, locale,
          }))
          : '';
        const studioText = stripTags(studioHtml);
        const processHtml = d
          ? renderToStaticMarkup(React.createElement(processDocument, {
            t, p, d, cwd: runDir, locale,
          }))
          : '';
        const processText = stripTags(processHtml);
        return { row, p, d, studio, liveness, cardHtml, cardText, briefHtml, briefText, studioHtml, studioText, processHtml, processText };
      };

      // Invariant 1: not_ready and legacy never leak recommendation labels on CaseCard/Brief/Studio
      for (const slug of ['case-intake-h0', 'case-basis-auth', 'case-legacy']) {
        const r = renderAll(slug);
        assert.equal(r.row.recommendation, null, `${slug}: Cases row must suppress recommendation`);
        const nogoLabel = t('recommendation.no_go');
        assert.equal(r.cardText.includes(nogoLabel), false, `${slug} (${locale}): CaseCard leaked recommendation`);
        assert.equal(r.briefText.includes(nogoLabel), false, `${slug} (${locale}): Brief leaked recommendation`);
      }

      // Invariant 2: pending HITL appears on Cases (needsYou), not_ready Brief, AND Decision Studio;
      // pending-H0 cases display commercial pendingQuestion rather than raw case-* slug.
      for (const [slug, hitlKey] of [['case-intake-h0', 'hitl.frame_run'], ['case-basis-auth', 'hitl.basis_authorize']]) {
        const r = renderAll(slug);
        assert.equal(rowNeedsHuman(r.row), true, `${slug}: must be grouped as needing human`);
        assert.ok(r.briefText.includes(t(hitlKey)), `${slug} (${locale}): not_ready Brief missing pending HITL cue`);
        assert.ok(r.studioText.includes(t(hitlKey)), `${slug} (${locale}): Decision Studio missing pending HITL cue`);
        assert.ok(r.briefText.includes(t('brief.next')), `${slug} (${locale}): Brief missing next-step label`);
        assert.ok(r.studioText.includes(t('brief.next')), `${slug} (${locale}): Decision Studio missing next-step label`);
        if (slug === 'case-intake-h0') {
          assert.ok(r.studioText.includes(t('cases.pendingQuestion')), `${slug} (${locale}): Decision Studio must display pendingQuestion`);
          assert.equal(r.studioText.includes(slug), false, `${slug} (${locale}): Decision Studio must not leak raw slug in visible text`);
          assert.ok(r.studioHtml.includes(`title="${slug}"`), `${slug} (${locale}): Decision Studio keeps raw slug on title tooltip`);
        }
      }

      // Invariant 3: H1 review_route filters illegal rework/abandon options
      const h1 = renderAll('case-h1-illegal-opt');
      assert.equal(h1.briefText.includes('Rework analysis'), false, `H1 (${locale}) Brief must drop illegal rework`);
      assert.equal(h1.briefText.includes('Abandon project'), false, `H1 (${locale}) Brief must drop illegal abandon`);
      assert.equal(h1.studioText.includes('Rework analysis'), false, `H1 (${locale}) Studio must drop illegal rework`);
      assert.ok(h1.briefText.includes('Finalize brief'), `H1 (${locale}) Brief must keep legal finalize option`);

      // Invariant 4: H2 pending candidate_disposition suppresses Recommended & renders adopt/revise/alternative/reject;
      // recorded candidate_disposition=adopt renders recorded badge even with unmatched brief options
      const h2p = renderAll('case-h2-pending');
      const recBadgeTag = `>${t('view.recommended')}<`;
      assert.equal(h2p.briefHtml.includes(recBadgeTag), false, `H2 pending (${locale}) Brief must never show Recommended tag`);
      assert.equal(h2p.studioHtml.includes(recBadgeTag), false, `H2 pending (${locale}) Studio must never show Recommended tag`);
      assert.ok(h2p.briefText.includes(t('ask.noRecommendation')), `H2 pending (${locale}) Brief must state noRecommendation`);
      assert.ok(h2p.briefText.includes(t('hitl.option.adopt')), `H2 pending (${locale}) Brief must render adopt option`);
      assert.ok(h2p.studioText.includes(t('hitl.option.adopt')), `H2 pending (${locale}) Studio must render adopt option`);

      const h2 = renderAll('case-h2-recorded');
      const recordedBadge = t('view.recorded');
      assert.ok(h2.briefText.includes(recordedBadge), `H2 (${locale}) Brief must render recorded badge`);
      assert.ok(h2.studioText.includes(recordedBadge), `H2 (${locale}) Studio must render recorded badge`);

      // Invariant 5: open major PEV condition renders in BOTH Brief and Process
      const cond = renderAll('case-open-condition');
      assert.ok(cond.briefText.includes('PEV-C-1'), `Brief (${locale}) must render open major PEV-C-1`);
      assert.ok(cond.processText.includes('PEV-C-1'), `Process (${locale}) must render open major PEV-C-1`);

      // Invariant 6: direct-lane PEV-A pass never contradicts validatedSkipped
      const direct = renderAll('case-direct-pev-pass');
      assert.equal(direct.processText.includes(t('process.validatedSkipped')), false, `direct-lane (${locale}) must not claim validation skipped`);

      // Invariant 7: human_review_needed grouped as needing human attention
      const hr = renderAll('case-human-review');
      assert.equal(rowNeedsHuman(hr.row), true, 'human_review_needed must be grouped in needsYou');
      assert.ok(hr.cardText.includes(t('cases.humanReview')), `CaseCard (${locale}) must label humanReview`);

      // Invariant 8: detail errors in Process and Studio render degraded banners instead of silent swallow
      const err = renderAll('case-degraded-errors');
      assert.ok(err.d.errors.length > 0, 'fixture must produce real process errors');
      assert.ok(err.studio.errors.length > 0, 'fixture must produce real studio errors');
      assert.ok(err.processText.includes(t('process.degraded')), `Process (${locale}) must render degraded error banner`);
      assert.ok(err.studioText.includes(t('studio.partialError')), `Studio (${locale}) must render partialError banner`);

      // Invariant 9: dead session_id is never labelled linked
      const dead = renderAll('case-dead-link');
      assert.equal(dead.liveness, 'stale', 'dead session_id must resolve to stale');
      assert.equal(dead.cardText.includes(t('cases.linked')), false, `CaseCard (${locale}) must not label dead session linked`);
      assert.ok(dead.cardText.includes(t('cases.sessionStale')), `CaseCard (${locale}) must label stale session`);

      // Invariant 10: structural a11y parity across all rendered surfaces in both locales
      for (const slug of ['case-intake-h0', 'case-h1-illegal-opt', 'case-h2-pending', 'case-degraded-errors']) {
        const s = renderAll(slug);
        assertAccessibleMarkup(s.cardHtml, `${slug} (${locale}) CaseCard`);
        assertAccessibleMarkup(s.briefHtml, `${slug} (${locale}) Brief`);
        assertAccessibleMarkup(s.studioHtml, `${slug} (${locale}) DecisionStudio`);
        assertAccessibleMarkup(s.processHtml, `${slug} (${locale}) Process`);
      }
    }
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

/**
 * Pure structural accessibility oracle over rendered HTML:
 * - Zero nested interactive controls (<button> inside <button>/<a href>, or <a href> inside <button>)
 * - Every <button> has an accessible name (text, aria-label, aria-labelledby, or title)
 * - Every <input> (excluding hidden), <select>, and <textarea> has an associated label or aria-label
 * - Any present aria-expanded uses strictly "true" or "false"
 */
export function assertAccessibleMarkup(html, surfaceLabel = 'surface') {
  const src = String(html ?? '');
  const tagRe = /<\/?([a-zA-Z0-9-]+)\b([^>]*)>/g;
  const buttonStack = [];
  const anchorStack = [];
  const labelStack = [];
  const explicitForIds = new Set(
    [...src.matchAll(/<label\b[^>]*\bfor\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]),
  );
  const attr = (attrs, name) => {
    const m = String(attrs).match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
    return m ? (m[1] ?? m[2] ?? '') : null;
  };
  const VOID_TAGS = new Set(['input', 'img', 'br', 'hr', 'meta', 'link', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon']);

  for (const match of src.matchAll(tagRe)) {
    const raw = match[0];
    const tag = match[1].toLowerCase();
    const attrs = match[2] ?? '';
    const isClose = raw.startsWith('</');
    const selfClose = raw.endsWith('/>') || VOID_TAGS.has(tag);

    if (isClose) {
      if (tag === 'button' && buttonStack.length > 0) {
        const opened = buttonStack.pop();
        const innerText = stripTags(src.slice(opened.contentStart, match.index));
        const hasName = Boolean(
          innerText
          || opened.ariaLabel?.trim()
          || opened.ariaLabelledBy?.trim()
          || opened.title?.trim(),
        );
        assert.ok(hasName, `${surfaceLabel}: <button> missing accessible name (text, aria-label, aria-labelledby, or title): ${src.slice(opened.tagStart, Math.min(src.length, opened.tagStart + 160))}`);
      } else if (tag === 'a' && anchorStack.length > 0) {
        anchorStack.pop();
      } else if (tag === 'label' && labelStack.length > 0) {
        labelStack.pop();
      }
      continue;
    }

    const ariaExpanded = attr(attrs, 'aria-expanded');
    if (ariaExpanded !== null) {
      assert.ok(
        ariaExpanded === 'true' || ariaExpanded === 'false',
        `${surfaceLabel}: invalid aria-expanded="${ariaExpanded}" on <${tag}>`,
      );
    }

    const isHrefAnchor = tag === 'a' && attr(attrs, 'href') !== null;
    if (tag === 'button' || isHrefAnchor || tag === 'input' || tag === 'select' || tag === 'textarea') {
      if (buttonStack.length > 0) {
        assert.fail(`${surfaceLabel}: nested interactive <${tag}> inside <button>`);
      }
      if ((tag === 'button' || isHrefAnchor) && anchorStack.length > 0) {
        assert.fail(`${surfaceLabel}: nested interactive <${tag}> inside <a href>`);
      }
    }

    if (tag === 'input' || tag === 'select' || tag === 'textarea') {
      const inputType = (attr(attrs, 'type') ?? '').toLowerCase();
      if (tag === 'input' && inputType === 'hidden') continue;
      const ariaLabel = attr(attrs, 'aria-label');
      const ariaLabelledBy = attr(attrs, 'aria-labelledby');
      const id = attr(attrs, 'id');
      const labelled = Boolean(
        ariaLabel?.trim()
        || ariaLabelledBy?.trim()
        || (id && explicitForIds.has(id))
        || labelStack.length > 0,
      );
      assert.ok(labelled, `${surfaceLabel}: <${tag}> missing label (aria-label, aria-labelledby, or <label>): ${raw}`);
    }

    if (!selfClose) {
      if (tag === 'button') {
        buttonStack.push({
          tagStart: match.index,
          contentStart: match.index + raw.length,
          ariaLabel: attr(attrs, 'aria-label'),
          ariaLabelledBy: attr(attrs, 'aria-labelledby'),
          title: attr(attrs, 'title'),
        });
      } else if (isHrefAnchor) {
        anchorStack.push(match.index);
      } else if (tag === 'label') {
        labelStack.push(match.index);
      }
    }
  }
}

test('assertAccessibleMarkup negative controls catch nested interactive buttons, unlabelled inputs, icon-only nameless buttons, and bad aria-expanded', () => {
  assert.throws(
    () => assertAccessibleMarkup('<button type="button">Outer <button type="button">Inner</button></button>', 'neg'),
    /nested interactive <button> inside <button>/,
  );
  assert.throws(
    () => assertAccessibleMarkup('<input type="text" placeholder="Only placeholder">', 'neg'),
    /<input> missing label/,
  );
  assert.throws(
    () => assertAccessibleMarkup('<button type="button"><svg></svg></button>', 'neg'),
    /<button> missing accessible name/,
  );
  assert.throws(
    () => assertAccessibleMarkup('<button type="button" aria-expanded="open">Menu</button>', 'neg'),
    /invalid aria-expanded="open"/,
  );
  assertAccessibleMarkup('<label for="f1">Burn</label><input id="f1" type="number"><button type="button" aria-expanded="false">Save</button>', 'pos');
});

test('Decision Desk WhatIfLab never nests interactive BasisRefChip buttons inside slider label elements', () => {
  const { React, renderToStaticMarkup } = resolveRealReact();
  setReact(React);
  const t = (key, fallback) => ZH[key] ?? fallback ?? key;
  const studio = {
    schema: 'bizsim-studio/1',
    basis: {
      counts: { total: 2, usable: 2, conditional: 0, missing: 0, conflicting: 0 },
      items: [
        { id: 'B-1', label: 'Initial cash', value: '600000', unit: 'CNY', status: 'usable', materiality: 'decision_critical' },
        { id: 'B-2', label: 'Monthly burn', value: '50000', unit: 'CNY', status: 'usable', materiality: 'decision_critical' },
      ],
    },
    sources: [],
    model: {
      numericBasis: { 'B-1': 600000, 'B-2': 50000 },
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' }, output: 12, unit: 'months' }],
    },
    scenarios: [],
    verdicts: [],
    criteria: [],
    errors: [],
  };
  const p = {
    run: { id: 'case-whatif-a11y', path: '/ws/runs/case-whatif-a11y', question: 'Runway?', phase: 'reviewed', as_of: '2026-12-07T00:00:00Z' },
    readiness: { state: 'ready', missing: [], errors: [] },
    brief: { call: { recommendation: 'go', confidence: 'high', confidence_reason: 'ok' }, change: [], crux: [], gaps: [], against: {}, ask: null },
    process: { level: 'standard', steps: [{ id: 'basis', state: 'ran' }] },
    final: { exists: false },
  };
  const html = renderToStaticMarkup(React.createElement(decisionDocument, {
    t,
    p,
    studio,
    cwd: '/ws/runs/case-whatif-a11y',
    locale: 'zh',
  }));
  const labelBlocks = [...html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/gi)].map((m) => m[0]);
  assert.ok(labelBlocks.length >= 2, 'WhatIfLab renders dedicated <label for="..."> elements for numeric drivers');
  for (const block of labelBlocks) {
    assert.doesNotMatch(block, /<button\b/i, 'slider <label> must never nest interactive <button> such as BasisRefChip');
    assert.match(block, /\bfor="bsim-whatif-/i, 'slider <label> must associate to range input via for/id');
  }
  assert.match(html, /class="bsim-ref-chip"/, 'BasisRefChip still renders alongside slider label');
});
