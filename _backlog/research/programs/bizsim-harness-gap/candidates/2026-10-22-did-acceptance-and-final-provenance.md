# Issue: Make D-ID settlement and FINAL outcome real

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old Harness principle P2 is explicit: only accepted or revised D-IDs support
settled conclusions, and FINAL is a source-mapped projection of state, Basis,
judgments, and human decisions with a deterministic outcome map. The current
assessment gate only checks that a D-* row has some claim text; a draft, rejected,
or unsupported D-ID can still appear in FINAL, and a `reject` disposition can
still unlock a FINAL that looks adopted.

Expected: a D-* row carries status, evidence refs, confidence, impact, and review
owner; the assessment gate rejects a settled conclusion backed only by a draft
or rejected row; FINAL's outcome is derived from the recorded decision option;
FINAL's key judgments and evidence map name accepted/revised D-IDs; the FINAL
source map names the B-*/D-*/DEC-* it uses.

## 当前情况

- `packages/bizsim-pack/src/lib/gates/assessment.mjs` reads D-* rows and checks
  only that `row[1]` (claim) is non-empty. Status, evidence, confidence, and
  impact are not checked.
- `packages/bizsim-pack/workspace/templates/run/assessment/DECISIONS.md` has a
  header for D-ID/claim/evidence/confidence/impact/review status/plan effect, but
  no gate enforces the values.
- `packages/bizsim-pack/src/lib/gates/final.mjs` checks sections, the evidence
  map, and a real DEC reference, but not the decision option or the candidate
  identity; a `candidate_disposition` row with `--option reject` unlocks the
  same FINAL path as `adopt`.
- `packages/bizsim-pack/workspace/templates/run/deliverables/FINAL.template.md`
  still says FINAL is copied when the run is closed, while the spec allows it
  from `reviewed`; the two stories need one owner.
- The old evidence is `<old-harness>/charter/HARNESS_CHARTER.md`
  P2, `ops/ASSESSMENT_GENERATION_PROTOCOL.md`, and
  `charter/FINAL_DELIVERABLE.md` (deterministic outcome map, source map,
  candidate identity).
- The archived blueprint §1.1 says D-ID provenance and FINAL provenance are kept.

## 未决问题

- New capability `assessment`, or extend `run-protocol`? D-IDs are not currently
  a capability; a new `assessment` owner is cleaner but adds a seventh
  capability.
- Status enum: `draft | accepted | revised | rejected`. Does `revised` need a
  predecessor ref?
- Should FINAL require one accepted/revised D-ID per key judgment, or only that
  every cited D-ID is accepted/revised? The latter is mechanical; the former
  needs prose parsing.
- Outcome map: `finalize` -> assessment finalized; `adopt` -> candidate adopted;
  `reject`/`close` -> superseded/blocked. Should the FINAL header carry
  `outcome_kind` and `source_decision`, or only the section text?
- Source map: a table of `claim | B-* | D-* | DEC-* | evidence` in FINAL, or a
  separate `deliverables/SOURCE_MAP.md`? Keep one terminal deliverable; a section
  is enough.

## 下一步

One OpenSpec change for an `assessment` capability (D-ID schema + gate), with a
small `decision-brief` delta for FINAL outcome/citation. Red tests first:

- D-* with status `draft` used as a settled key judgment fails;
- D-* with no evidence ref fails;
- FINAL key judgment citing an unknown/rejected D-ID fails;
- a `reject` disposition cannot satisfy the adopted outcome;
- a valid accepted/revised set passes.

## 方案与取舍

- Do not copy the old 2,000-line assessment protocol. Keep a small D-* schema and
  a deterministic gate; the prose protocol stays in the `synthesize` skill.
- A source map is valuable; the full 15-field terminal metadata block is
  overkill until the run model grows. A five-line header is enough.
- `accepted` must be a human or a named reviewer decision, not the Lead's
  self-assessment; record the reviewer/owner in the row.
- Finish the FINAL-at-reviewed story: either the template and docs say
  "reviewed onward after H2" or the structure gate is narrowed; one owner.

## 验收标准

- D-* rows carry id, claim, evidence refs, confidence, impact, status, and
  reviewer/owner.
- The assessment gate rejects a settled conclusion from a non-accepted/revised
  D-ID and names the row.
- FINAL key judgments/evidence map cite only accepted/revised D-IDs; a rejected
  or unknown D-ID fails.
- FINAL's outcome matches the recorded `candidate_disposition` option; a reject
  cannot produce an adopted FINAL.
- FINAL has a source map that names the B-*/D-*/DEC-* used by the settled claims.
- The FINAL-at-reviewed contradiction is resolved in the template, spec, and
  docs.
- Negative tests cover each rule; `pnpm verify`, `pnpm test`,
  `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: 2026-10-22-assessment-did-settlement
- why_this_many: one assessment contract plus an adjacent FINAL outcome rule;
  they land as one evidence-to-brief seam
- not_split_because: the FINAL rule cannot be verified without the D-ID status
  schema, and the D-ID schema is empty without a downstream consumer
- landing_order: 1/1

## 落地关联

- change: none yet
