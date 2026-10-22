# Issue: gate/spec conformance — FINAL, panel, and scenario

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

Four specs describe checks the gates do not perform:

- `decision-brief` requires “open gaps” in FINAL; `checkFinal` omits it.
- `expert-panel` requires top strengths and must-answer questions;
  `checkPanel` requires neither `top_strengths` nor `must_answer`.
- `scenario-model` says “THEN the scenario gate fails”, but no `scenario` gate
  exists and `scenario` is absent from the reviewed gate set.
- `50-run-state` says `closed` requires a `present` record; nothing checks it.

The first three are conformance gaps: the behavior is already specified and the
run templates and real runs already carry the fields. The `present` record is a
sequencing decision (present happens after `publish`), so it stays a separate
change.

Expected: the gates enforce what the specs already promise, and a run cannot
reach `reviewed` without a filled scenario model.

## 当前情况

- `checkFinal` requires 11 sections; `runs/sample-1/FINAL.md` already has
  `## Open gaps`.
- `checkPanel` requires `verdict, confidence, top_risks, kill_criteria,
  basis_refs`; the real verdicts in `runs/sample-1/panel/verdicts/` also carry
  `top_strengths` and `must_answer`, as does the template.
- No `checkScenario`; `GATES` has no `scenario`; `phaseGates('reviewed')` has
  no scenario gate.
- `NODES.md` already requires base + one alternative, a formula and `B-*` refs
  per driver, and a trigger + human owner per scenario.

## 未决问题

- Should the `scenario` gate apply to `quick_review` too? (Yes: every run builds
  scenarios; the run type only changes panel/PEV needs.)
- Should `present` be enforced at `publish` rather than `advance --to closed`?
  (Yes, because `present` happens after `publish`; separate change.)
- Should a base-only scenario be legal when uncertainty is not decision
  relevant? (The gate enforces the `NODES` minimum of base + one alternative for
  v1; revisit with a real base-only run.)

## 下一步

One `run-protocol` change (`gate-spec-conformance`): add `scenario` to the
reviewed gate set, implement `checkScenario`, add the missing FINAL/panel keys,
red tests first, then update the run manual and `50-run-state` matrix.

## 方案与取舍

- Enforce the existing specs, do not rewrite them downward. A gate that cannot
  check “computed, not narrated” fully still checks the declared formula and
  `B-*` refs; numeric correctness remains PEV work.
- Parse the Markdown tables with a small shared helper rather than one-off
  regexes; the same helper can serve future artifact gates.
- Keep `present` out of this change to avoid mixing two acceptance models.

## 验收标准

- A FINAL without `Open gaps` fails; with it passes.
- A verdict without `top_strengths` or `must_answer` fails.
- A fresh run’s blank scenario template fails the `scenario` gate; a filled
  Driver Tree + Scenario Matrix passes; a missing formula, missing `B-*` ref,
  missing trigger, or missing owner fails.
- `stress_test`/`decision_review` cannot reach `reviewed` without a valid
  scenario model; `quick_review` also requires it.
- `pnpm verify`, `pnpm test`, `openspec validate --strict` green.

## Change map

- change_count: 1
- changes: gate-spec-conformance
- why_this_many: one conformance seam (artifact gates catch up to the specs);
  only `run-protocol` needs a delta because the reviewed gate set changes; the
  FINAL/panel/scenario checks implement existing text.
- not_split_because: splitting FINAL/panel/scenario would create three tiny
  changes around one acceptance seam; `present` is the only independent piece
  and is deferred.
- landing_order: 1/1

## 落地关联

- change: gate-spec-conformance
  (archived as `2026-10-22-gate-spec-conformance`)
- evidence: `tests/lib/artifact-gates.test.mjs`, `tests/lib/scenario.test.mjs`;
  `pnpm verify` 9/9; `pnpm test` 54/54; `openspec validate --strict` and
  `--archived` green; real runs `sample-1` scenario/panel/final PASS
- still open: the `present` record at publish (separate change)
- audit: `_backlog/research/2026-10-22-repo-hygiene-audit.md` finding S3
