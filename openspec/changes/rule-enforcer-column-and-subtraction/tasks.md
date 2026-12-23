# Tasks

## 1. Rule ↔ enforcer column (derived)

- [x] 1.1 Red first: `tests/checks/gates/repo-gates.test.ts` process fixtures now carry a minimal
      charter, and `charterDetectorProblems` returns errors for a prose-only detector, an unresolved
      reference, and an empty `无（）` before the reader existed.
- [x] 1.2 `checks/gates/charter-detectors.ts`: `charterDetectorRows`, `charterDetectorProblems`,
      wired into `checks/gates/process.ts` (no new gate).
- [x] 1.3 Rewrite 6 `CHARTER.md` detector lines in place (same 134-line count) and fix 3 stale
      references; §6 declares `无（…）` with a reason.
- [x] 1.4 `probes/analyze/rule-enforcement.ts` (`show`) + `probe:rule-enforcement` in `package.json`
      + its README entry.

## 2. Exemption locks and relax grants

- [x] 2.1 `checks/quality/coverage-gate.ts`: `owner` + `expires` on ignore/exempt entries, a shared
      `exemptionLockErrors`, an injected `now` clock.
- [x] 2.2 `checks/quality/baseline-guard.ts`: static checks for the same fields; a pushed-out expiry
      counts as a relaxation; `parseRelaxGrants` makes the relax grant per-baseline
      (`<path>: <reason>[; …]`); unknown path = error.
- [x] 2.3 `checks/gates/complexity.ts` + `checks/quality/complexity-budget.json`: allowlist entries are
      `{limit, reason, owner, expires}`; the one live debt is rewritten with `owner: human:bowhead`,
      `expires: 2027-03-31`.

## 3. Subtraction obligation

- [x] 3.1 `checks/gates/openspec.ts`: `Delivery Record.删除项` required (non-placeholder) for
      `x-schema-rev: 4` changes; template `openspec/schemas/bizsim/templates/tasks.md` gets the field.
- [x] 3.2 The two iron rules (escalate a `无` rule that fails again; delete a rule the structure
      made unnecessary) are written in `docs/engineering/dev-loop.md` next to the warrant/refute
      paragraph.

## 4. Sighting

- [x] 4.1 Real entry: `pnpm probe:rule-enforcement` prints 17 invariants — 16 enforced by a resolving
      detector, 1 `无` (§6) — with the two iron rules.
- [x] 4.2 Falsifier: change a `Detector:` line to prose only and `pnpm verify` (`process`) goes red;
      set `expires: 2020-01-01` on an exemption and `pnpm check:baseline-guard`/`coverage-gate` goes
      red naming the date; set `BSIM_ALLOW_BASELINE_RELAX` to free text and the relaxation is not
      waived; restore and it passes.

## Delivery Record

- 外部行为: `pnpm verify`'s process gate now requires every charter invariant's detector to resolve
  (or declare `无` with a reason); exemptions need owner + expiry and expire red; baseline relaxations
  are granted per baseline; a rev-4 change must answer `Delivery Record.删除项`.
- 影响面: `CHARTER.md`, `checks/gates/charter-detectors.ts`, `checks/gates/complexity.ts`, `checks/gates/openspec.ts`, `checks/gates/process.ts`, `checks/quality/baseline-guard.ts`, `checks/quality/complexity-budget.json`, `checks/quality/coverage-gate.ts`, `docs/engineering/dev-loop.md`, `openspec/schemas/bizsim/templates/tasks.md`, `package.json`, `probes/analyze/README.md`, `probes/analyze/rule-enforcement.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/gates/complexity.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/openspec/rejected-workflow.test.ts`, `tests/checks/quality/coverage-gate.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift — a rule can silently lose its detector; an exemption can outlive its reason.
- 选层理由: the column is read by the existing `process` gate at `pnpm verify` (cheapest lane that
  sees `CHARTER.md`), and the exemption locks by the gates that already own the baseline files; one
  rung lower (a unit test over the parser) cannot see that a real change is in flight; one rung
  higher (a live E2E) would see nothing new.
- 台阶: n/a
- 实际跑了什么: `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:spec`,
  `pnpm test:docs`, `pnpm openspec:check`, `pnpm lint`, `pnpm typecheck`,
  `pnpm probe:rule-enforcement`, `pnpm check:baseline-guard`.
- 证据坐标: `tests/checks/gates/repo-gates.test.ts` (charter fixtures + detector problems),
  `tests/checks/gates/complexity.test.ts` (allowlist locks), `tests/checks/gates/baseline-guard.test.ts`
  (relax grants), `tests/checks/quality/coverage-gate.test.ts` (exemption locks),
  `tests/checks/openspec/rejected-workflow.test.ts` (删除项 on rev-4 fixtures);
  `pnpm probe:rule-enforcement` output (17 invariants, 16 enforced, 1 `无`).
- 先红检查: `tests/checks/gates/repo-gates.test.ts` process fixtures failed with
  `CHARTER.md §1 ... no **Detector:** line names anything that resolves` before the reader landed;
  the exemption-lock assertions in `coverage-gate.test.ts` and `complexity.test.ts` failed with
  `needs an owner` / `must be { limit, reason, owner, expires }` before the clocks landed.
- 未执行的检查: `pnpm test:e2e` (no `.e2e.ts` file in 影响面), `pnpm test:client:whole`
  (no client file), `pnpm test:mutants` (no pack source), `pnpm test:coverage` (tools/docs-only change).
- 删除项: deleted the six prose-only `Detector:` restatements in `CHARTER.md` (each replaced by a real
  reference or a reasoned `无`); the `_backlog/AGENTS.md` old cluster-only family duty (change A) was
  removed then, and this change removed the last stale claim in `probes/analyze/README.md` that a
  bare `live` row is acceptable; `docs/engineering/dev-loop.md`'s "register every new family slug"
  sentence was deleted in change A.
- 归属文件: `CHARTER.md`, `checks/gates/charter-detectors.ts`, `checks/gates/complexity.ts`, `checks/gates/openspec.ts`, `checks/gates/process.ts`, `checks/quality/baseline-guard.ts`, `checks/quality/complexity-budget.json`, `checks/quality/coverage-gate.ts`, `docs/engineering/dev-loop.md`, `openspec/schemas/bizsim/templates/tasks.md`, `package.json`, `probes/analyze/README.md`, `probes/analyze/rule-enforcement.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/gates/complexity.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/openspec/rejected-workflow.test.ts`, `tests/checks/quality/coverage-gate.test.ts`

## Deviation Register

- none: the change landed as designed.
