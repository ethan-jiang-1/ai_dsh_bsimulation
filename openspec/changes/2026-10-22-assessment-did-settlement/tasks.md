# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/did-settlement.test.mjs`: a valid accepted/revised set
  passes; a draft/rejected D-ID in the core conclusion fails; a settled D-ID
  citing `reference_only` evidence fails; a reviewer without a DEC/human prefix
  fails; a missing evidence id fails.
- [x] 1.2 FINAL: an `outcome_kind` mismatch fails; a reject cannot be adopted; a
  key judgment/source-map `D-*` that is unknown/rejected fails; a missing source
  map table fails; a reviewed FINAL with H2 passes.
- [x] 1.3 Legacy v0–v4 keeps the old assessment/final checks.

## 2. Implementation

- [x] 2.1 `state.mjs`: v5.
- [x] 2.2 `gates/assessment.mjs`: v5 D-ID schema, status/reviewer, evidence
  readiness, core-conclusion citation check.
- [x] 2.3 `gates/final.mjs`: v5 `outcome_kind`, key judgments, source-map table,
  human DEC; keep the old path for legacy.
- [x] 2.4 Templates: ASSESSMENT/DECISIONS, FINAL (outcome + source map + reviewed
  wording).
- [x] 2.5 Shared test helper: D-ID schema and FINAL shape.
- [x] 2.6 Skills: synthesize (D-ID settlement) and deliver (outcome/source map).

## 3. Docs

- [x] 3.1 `docs/design/30`/`50`, `docs/guides/61`,
  `workspace/AGENTS.md`, `workspace/NODES.md`, `docs/decisions.md` (D23).
- [x] 3.2 `docs/spec-trace.md`: rows after the archive.

## Delivery Record

- 外部行为: v5+ D-ID rows carry status/reviewer/plan effect; accepted/revised
  need a `DEC-*`/`human:<name>` reviewer and `evidence_ready` `SRC-*`; the core
  conclusion cannot cite a draft/rejected row. FINAL carries `outcome_kind`
  matching H2, a source-map table, and key judgments that cite only settled
  D-IDs; FINAL is allowed from `reviewed`; a reject cannot be adopted.
- 影响面: assessment/final gates, state (v5), templates, skills, docs, tests. A
  new `assessment` capability + a `decision-brief` delta. v0–v4 runs keep the old
  checks; no migration.
- 实际跑了什么: `pnpm test` — 250 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; the did-settlement tests cover each negative.
- 未执行的检查: no live run/migration; the prose quality of a D-ID claim or a
  constraint is a human/validator judgment, not a keyless check.

## Deviation Register

- Accepted/revised D-IDs require at least one `SRC-*`; a free-text note alone is
  not evidence. The test fixture moved from `BP §3` to `SRC-1`. This is the
  settled-evidence rule the source ledger was built for.
- The source-map table is required for v5; a legacy run keeps the old evidence
  line. The table is the minimum map; no separate `SOURCE_MAP.md`.
- The human record may cite any real `DEC-*`; the outcome check compares the
  header to the latest disposition, not the cited id. The card left the
  outcome/record split open; this keeps one decision seam.
