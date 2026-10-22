# Issue: Make D-ID settlement and FINAL outcome real

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The old Harness principle P2 is explicit: only accepted or revised D-IDs support
settled conclusions, and FINAL is a source-mapped projection of state, Basis,
judgments, and human decisions with a deterministic outcome map. The current
assessment gate only checks that a D-* row has some claim text; a draft, rejected,
or unsupported D-ID can still appear in FINAL, and a `reject` disposition can
still unlock a FINAL that looks adopted.

Expected: a D-* row carries status, evidence refs, confidence, impact, and review
owner; the assessment gate rejects a settled conclusion backed only by a draft
or rejected row; FINAL’s outcome is derived from the recorded decision option;
FINAL’s key judgments and source map name accepted/revised D-IDs; the FINAL
source map names the B-*/D-*/DEC-* it uses.

## 当前情况

- `packages/bizsim-pack/src/lib/gates/assessment.mjs` reads D-* rows and checks
  only that `row[1]` (claim) is non-empty. Status, evidence, confidence, and
  impact are not checked.
- `packages/bizsim-pack/workspace/templates/run/assessment/DECISIONS.md` has a
  header for D-ID/claim/evidence/confidence/impact/review status/plan effect, but
  no gate enforces the values; there is no reviewer field.
- `packages/bizsim-pack/src/lib/gates/final.mjs` checks sections, the evidence
  map, and a real DEC reference, but not the decision option or the candidate
  identity; a `candidate_disposition` row with `--option reject` unlocks the
  same FINAL path as `adopt`.
- `packages/bizsim-pack/workspace/templates/run/deliverables/FINAL.template.md`
  still says FINAL is copied when the run is closed, while
  `openspec/specs/decision-brief/spec.md` and D12 allow it from `reviewed`; the
  template is the outlier.
- `presets/lead/skills/synthesize/SKILL.md` already says “Only accepted/revised
  D-IDs support settled conclusions”; the gate does not enforce it.
- The old evidence is `<old-harness>/charter/HARNESS_CHARTER.md`
  P2, `ops/ASSESSMENT_GENERATION_PROTOCOL.md`, and
  `charter/FINAL_DELIVERABLE.md` (deterministic outcome map, source map,
  candidate identity).
- The archived blueprint §1.1 says D-ID provenance and FINAL provenance are kept.

## 决议

**Create an `assessment` capability for the D-ID register and its gate; add a
`decision-brief` delta for the FINAL outcome and source map. One change, two
capabilities, one evidence-to-brief seam.**

Decisions:

- **Capability:** new `assessment`; `run-protocol` remains phases/state/HITL.
  `decision-brief` owns the terminal artifact and gets the outcome/source-map
  delta. No seventh-in-`run-protocol` dumping ground.
- **D-ID schema:** `id | claim | evidence_refs | confidence | impact | status |
  reviewer | plan_effect`. `evidence_refs` are `SRC-*` ids from I2; `status` is
  `draft | accepted | revised | rejected`; `reviewer` is `DEC-*` or
  `human:<name>` for accepted/revised, and `lead`/`none` for a draft.
- **Status semantics:** `accepted`/`revised` require a real reviewer (`DEC-*` in
  the ledger or a named human) and all evidence refs `evidence_ready`; `draft`
  may cite `reference_only`; `rejected` is never cited as settled. No
  predecessor field in v1: a revision is the same row’s new status; the H1
  decision ledger records the review. A full revision history is deferred.
- **Assessment gate:** all fields non-empty; evidence refs resolve; accepted/
  revised satisfy readiness/reviewer; `## Core conclusion` cites only
  accepted/revised D-IDs; a draft/rejected D-ID cited there fails. A D-ID with no
  evidence fails. The gate names the row and the failing rule.
- **FINAL outcome:** a header line `- outcome_kind: adopted | revised |
  alternative | rejected` derived from the latest `candidate_disposition`:
  `adopt→adopted`, `revise→revised`, `alternative→alternative`, `reject→rejected`.
  The final gate compares the header to the ledger; a mismatch fails. A `reject`
  cannot produce an adopted FINAL.
- **FINAL citations:** `## Key judgments` cites only accepted/revised D-IDs;
  unknown/rejected fails. `## Evidence map` is a source map table
  `claim | B-* | D-* | DEC-* | evidence`; at least one row, every cited id
  resolves. One terminal deliverable; no separate `SOURCE_MAP.md`.
- **Human record:** `## Human decision record` cites a real `DEC-*` and names the
  same option as `outcome_kind`.
- **FINAL-at-reviewed:** update `FINAL.template.md` to “write FINAL at `reviewed`
  or later once the H2 `candidate_disposition` row exists; `closed` is
  terminal.” The spec (D12) is already right; the template and docs follow it.
  The structure gate stays as is.
- **No 15-field metadata block** and no 2,000-line protocol; a five-line header
  plus the source map table is the terminal provenance.

## 方案与取舍

- Do not copy the old 2,000-line assessment protocol. Keep a small D-* schema and
  a deterministic gate; the prose protocol stays in the `synthesize` skill.
- A source map is valuable; the full 15-field terminal metadata block is
  overkill until the run model grows. A short header plus the table is enough.
- `accepted` must be a human or a named reviewer decision, not the Lead’s
  self-assessment; the reviewer field is mechanical, not prose.
- New `assessment` vs extending `run-protocol`: the D-ID register, its status,
  and its gate are an assessment contract; `run-protocol` owns phases and
  decisions. Rejected: a spec that owns both HITL and assessment content.
- `revised_from` is rejected for v1: the H1 decision row and the source map
  already show what changed; a per-row revision history is a second store.
- A separate `deliverables/SOURCE_MAP.md` is rejected: FINAL is the sole terminal
  deliverable; a section is the source map.

## 未决问题

None blocking. The change design owns the exact source-map column widths and the
`outcome_kind` parsing. The reviewer rule is fixed: a `DEC-*` that exists or a
named human, never the Lead alone.

## 下一步

One OpenSpec change for an `assessment` capability (D-ID schema + gate), with a
`decision-brief` delta for FINAL outcome/citation. Red tests first:

- a D-* missing a field (evidence, status, reviewer) fails;
- an accepted/revised D-ID with a `reference_only` source fails;
- an accepted/revised D-ID with no `DEC-*`/human reviewer fails;
- a draft/rejected D-ID cited in `## Core conclusion` fails;
- FINAL key judgment citing an unknown/rejected D-ID fails;
- a `reject` disposition cannot satisfy `outcome_kind: adopted`;
- a valid accepted/revised set with a matching outcome passes;
- FINAL at `reviewed` with an H2 row passes (template and gate agree).

Update the skills/templates: `synthesize` (D-ID fields/status/reviewer),
`deliver` (outcome/source map), `assessment/DECISIONS.md`,
`deliverables/FINAL.template.md`, and any `docs/design/50`/playbook wording that
still says “closed only”.

## 验收标准

- D-* rows carry id, claim, evidence refs, confidence, impact, status, and
  reviewer/owner; the assessment gate enforces every field.
- Only accepted/revised D-IDs with `evidence_ready` sources and a real reviewer
  support a settled conclusion; a draft/rejected/unsupported D-ID in the core
  conclusion fails and the row is named.
- FINAL’s `outcome_kind` matches the recorded `candidate_disposition`; a reject
  cannot produce an adopted FINAL.
- FINAL key judgments/source map cite only accepted/revised D-IDs; an unknown or
  rejected D-ID fails; the source map names the B-*/D-*/DEC-* used.
- The FINAL-at-reviewed contradiction is resolved in the template, spec, and docs;
  a reviewed run with H2 can write FINAL.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests cover
  each rule.

## 依赖与顺序

- Depends on: I2 (source ids and readiness), I3 (review route and human record),
  I4 (iteration binding and the disposition vocabulary).
- Unlocks: I10 (a stable FINAL shape for the cockpit); closes the evidence and
  settlement rows of the inventory.
- Must follow I4. The FINAL outcome needs the disposition options; the D-ID
  readiness rule needs the source ledger.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§4.

## Change map

- change_count: 1
- changes: 2026-10-22-assessment-did-settlement
- why_this_many: one assessment contract plus an adjacent FINAL outcome rule;
  they land as one evidence-to-brief seam
- not_split_because: the FINAL rule cannot be verified without the D-ID status
  schema, and the D-ID schema is empty without a downstream consumer
- landing_order: 1/1 (after I4)

## 落地关联

- change: `2026-10-22-assessment-did-settlement` (archived 2026-10-22)
