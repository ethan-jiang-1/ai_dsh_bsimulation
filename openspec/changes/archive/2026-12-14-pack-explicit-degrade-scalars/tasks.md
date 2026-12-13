# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression in `tests/lib/delivery/pack.e2e.ts` (empty brief, illegal enum + `TBD`, `-`/`#`/`>` scalar markers, and the `>50%`/`-10%` boundary).
- [x] 1.2 Degrade on every `validateBrief` error and strip leading block syntax in `scalar()` (`src/lib/pack.ts`); author a gate-valid fixture and make the mutated-brief tests assert the honest verdict.
- [x] 1.3 Record the decisions in `design.md`; no spec delta (`x-conforms-to` covers the pack degrade/rendering requirements).

## 2. Sighting

- [x] 2.1 Real entry: `renderDecisionPack` (and the `bsim pack` CLI via the suite) over real briefs; an invalid brief degrades with reasons and no injected structure, and a legal comparison sign stays literal.
- [x] 2.2 Falsifier: the reverse patch restores the `single line` filter and the fold-only scalar; the named regression must go red.

## Delivery Record

- 外部行为: an incomplete or gate-rejected brief renders as `degraded: true` with its validation errors named, and a case scalar can no longer inject a heading, quote, bullet, or fence into the page.
- 影响面: `packages/bizsim-pack/src/lib/pack.ts`, `tests/lib/delivery/pack.e2e.ts`; window also names the neighbouring changes' files: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/hitl/egress.spec.ts`, `packages/bizsim-pack/src/README.md`
- 验收面: none
- 证据等级: deterministic test
- 失败类: rule drift (a degrade filter that hides errors) / structure injection (a scalar starting page syntax)
- 选层理由: the defect is the renderer's own verdict, so the regression calls `renderDecisionPack` over real case directories; a unit test on `scalar()` alone would miss the degrade filter.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/delivery/pack.e2e.ts` (20 tests); the broader delivery/contract suites; `pnpm verify:fast`.
- 证据坐标: `tests/lib/delivery/pack.e2e.ts` (`renderDecisionPack sets degraded=true ...`)
- 先红检查: `an empty brief must degrade` failed before the fix; the same command passes after; `pnpm backlog:prove-red BUG-742` RED → GREEN recorded in the card.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- fixture: the pack suite's `BRIEF` was not gate-valid (`instrument`, `gaps[].impact/route_kind`, `change[].effect_kind`, `provenance`); it was completed, and the two tests that mutate it now assert `degraded: true` instead of the silent clean page the card reports.
- card path: the card named `tests/lib/cockpit/brief-readiness.spec.ts`, which covers readiness rather than the pack; the regression landed in the pack suite and the card's `永久回归` line was corrected.
