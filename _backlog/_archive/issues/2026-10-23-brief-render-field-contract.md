# Issue: brief renderer prints `undefined` for `against` and `change` rows

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Bug | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

A valid v9 decision brief can render `undefined` in the published FINAL /
ASSESSMENT. The validator checks that `against.dissent` and `against.red_team`
are non-empty arrays, but not their row fields; the renderer reads a different
set of field names; the spec names `against` but not its subfields. A brief that
passes `bsim brief` and `--gate brief` can therefore ship a decision brief whose
"case against" is a column of `undefined`.

Expected: either the brief is rejected with a field-level error, or every row
renders its authored content. A published deliverable must never contain a bare
`undefined` / `n/a` placeholder.

## 当前情况

- `packages/bizsim-pack/src/lib/brief.mjs:416` `renderAgainst` reads
  `dissent[].claim`, `dissent[].what_would_resolve|resolved_by`,
  `red_team[].failure_mode`, `red_team[].kill_criterion`.
- `renderChange` (`brief.mjs:411`) reads `change[].current` and
  `change[].source|reason`; `validateBrief` requires `variable`, `unit`,
  `period`, `effect`, `effect_kind` and a `threshold`/`verification_step`, but
  not `current` or `source`.
- `openspec/specs/decision-brief/spec.md` names the top-level blocks and the
  run-type depth; it does not name `dissent[].claim`, `red_team[].failure_mode`,
  `red_team[].kill_criterion`, or `change[].current`.
- Real evidence: `runs/case-acme-lead` (published 2026-10-23, T-016) authored
  `assessment/DECISION.json` with `dissent:[{lens,dissent,position,refs}]` and
  `red_team:[{id,source,criterion,refs}]`, `change[].unit:"probe"` and no
  `current`. The rendered `deliverables/FINAL.md` shows:
  `- dissent finance: undefined — resolve: not stated` (x3) and
  `- red team: undefined — kill: undefined` (x4); the change table shows
  `current: undefined`, `source: n/a`, `unit: probe`.
- The `brief` and `final` gates pass because they check the brief digest and
  the presence/shape of the region, not the rendered tokens. The defect is
  therefore invisible to every gate.

Evidence snapshots:
`_backlog/_archive/research/2026-10-23-t016-publish-evidence/2026-10-23-t016-publish-evidence.md`
(`FINAL.snapshot.md`, `publish.log`).

## 未决问题

- Should the validator require the renderer's subfields (new briefs) while the
  renderer tolerates the old shapes (`legacy`/`not provided`) so published v9
  runs do not start failing a re-check?
- Is `change[].current` always knowable? A deliberately unmeasured baseline is
  honest; the renderer should say "not measured", not `undefined`.
- Should `unit: "probe"` be rejected? The effect kind is the real axis; `unit`
  should name the variable's unit (CNY, person, month, rate).
- Should the brief gate add a render guard (`undefined` / unresolved template
  tokens in the region), or is an output-token check too brittle for prose?

## 下一步

1. Red test: a `decision_review` brief with `dissent:[{lens,dissent}]`,
   `red_team:[{criterion}]`, and no `change[].current`; assert either a
   validator error naming `against.dissent[0].claim` etc., or a render with no
   `undefined`.
2. Pick the contract: prefer (A) validator + spec name the row fields for new
   briefs, with (B) renderer aliases and explicit "not provided" for existing
   runs.
3. Add a regression over the published `case-acme-lead` brief and a fresh
   fixture; do not re-render the published run.
4. Land via one change; archive.

## 方案与取舍

- **(A) strict validator + spec delta (preferred for new briefs).** Prevents
  recurrence at the authoring seam; requires legacy tolerance so a published
  v9 brief is not retroactively invalidated.
- **(B) renderer aliases + explicit fallback only.** No breakage, but authors
  can still author unrenderable rows; weaker contract.
- **(C) both.** Strict for new writes, tolerant reads for old runs, plus a
  render regression. Costs a small compatibility branch, but closes the hole.

## 验收标准

- A brief with `dissent[].claim` / `what_would_resolve`,
  `red_team[].failure_mode` / `kill_criterion`, and `change[].current` /
  `source` renders every value.
- A brief missing a render field fails validation with a field-level error
  (new) or renders an explicit "not provided" (legacy) — never `undefined`.
- `bsim brief --write` output contains no `undefined` token; a regression test
  covers both a valid and an incomplete row.
- The published `case-acme-lead` FINAL is not retro-edited; the fix is
  forward-looking and a re-read of the old region is documented.

## Change map

- change_count: 1
- changes: 2026-10-23-brief-render-contract
- why_this_many: one contract at one seam — the brief row schema shared by the
  validator, renderer, and spec.
- not_split_because: a test without the field contract is vacuous; a contract
  without the render guard still ships `undefined`.
- landing_order: red test -> choose (A/B/C) -> validator/spec and renderer
  fallback -> regression on the published brief + a fixture -> archive.

## 落地关联

- change: `2026-10-23-brief-render-contract` (archived 2026-10-23)
- evidence: `_backlog/_archive/research/2026-10-23-t016-publish-evidence/2026-10-23-t016-publish-evidence.md`;
  `runs/case-acme-lead/{deliverables/FINAL.md,assessment/DECISION.json}`
- related: T-016 (publish provenance is unaffected); F-10 digest guard is a
  separate product defect, recorded in `runs/case-acme-lead/basis/DIGEST.md`.
