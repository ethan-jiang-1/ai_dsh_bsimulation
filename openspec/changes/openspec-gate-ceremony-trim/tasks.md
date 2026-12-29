# Tasks

## 1. Gate ceremony trim & test dedup

- [x] 1.1 Document the Keep vs Trim table in `design.md` and trim ceremony checks + deduplicate helpers in `checks/gates/openspec.ts` (keeping all 9 core checks, `protected` human approval, `unrunEvidenceErrors`, `SUBTRACTION_FIELD`, and `LADDER_FIELDS`/`LADDER_RUNGS` exports intact).
- [x] 1.2 Remove mirrored ceremony tests and deduplicate repeated inline fixtures in `tests/checks/gates/openspec-flow.test.ts` (keeping `a missing proposal section is reported` and all core negative tests), confirming >= 500 LOC combined net reduction.
- [x] 1.3 Run targeted suites + `pnpm openspec:check` + `pnpm verify:fast`, generate review packet, and complete fresh-context dual-axis `subagent` review (`Spec` + `Standards`).
- [x] 1.4 Run `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout` and verify clean closeout receipt before commit & archive (without `--issue`).

## Delivery Record

- 外部行为: `checks/gates/openspec.ts` drops zero-product-protection template-prose/taxonomy checks while keeping all 9 core product/charter checks, `protected` human approval, `unrunEvidenceErrors`, `SUBTRACTION_FIELD`, and external exports intact; `tests/checks/gates/openspec-flow.test.ts` mirrors the trim and removes duplicated inline fixtures.
- 影响面: `checks/gates/openspec.ts`, `tests/checks/gates/openspec-flow.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / accidental weakening of governance guards
- 选层理由: `tests/checks/gates/openspec-flow.test.ts` and sibling gate/openspec tests exercise `checkChangeShape`, `checkCardShape`, and every core guard directly in-process; `pnpm openspec:check` and `pnpm verify:fast` verify live repo shape and complexity.
- 台阶: n/a (repo governance gate trim)
- 实际跑了什么: `vitest run` on 10 targeted suites (136/136 passed: `openspec-flow.test.ts` 58/58 + 9 sibling suites 78/78); `pnpm openspec:check` PASS; `pnpm verify:fast` PASS (30/30); dual-axis fresh-context review APPROVED (`346476bb-bf80-4df5-a5e6-c52370fd033c` Spec, `392ccb9e-9523-4a6c-8296-2a603700ac12` Standards); `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout` full profile PASS (`verify --strict-warnings` 32/32, report `runtime/reports/verify/2026-12-29T09-23-13-562Z.json`; `test` 400/400 files, 3,814/3,814 tests: checks=125, spec=197, e2e=77, entry=1, 733.5s).
- 证据坐标: `checks/gates/openspec.ts` (2,057 → 1,924 LOC, -133), `tests/checks/gates/openspec-flow.test.ts` (1,834 → 1,430 LOC, -404; combined 3,891 → 3,354 LOC, -537 LOC net cut)
- 先红检查: restored placeholder detection caught `openspec-gate-ceremony-trim` `tasks.md` pending values on `pnpm openspec:check`; `openspec-flow.test.ts` retained negative tests prove all 9 core checks, `protected` human approval, anchored `isPlaceholderValue` (`<button> submits form` accepted), and outer-pair `stripWrappingBackticks` (unbalanced/internal backticks rejected) remain red-green coupled.
- 未执行的检查: none
- 删除项: `checks/gates/openspec.ts` (-133 LOC net): removed `OBSERVABLE_FIELDS` / `## 可观察断言` rev-2 loop, `PROOF_FIELDS` / `LADDER_FIELDS` runtime loops (kept exported `LADDER_FIELDS`/`LADDER_RUNGS`), `landingEvidenceErrors`, `uncollectedEvidenceErrors` + `UNCOLLECTED`, `ACCEPTANCE_FACES`/`EVIDENCE_CLASSES`, `nonScope()` / `明确不做`, `Impact.{Compatibility,Acceptance}`, `Routing.{discovery entry,earliest capture layer}`, `Change Focus.{bounded question,adjacent contracts,evidence seam,not in scope,triggered policies}`, duplicate `Decomposition.{why_this_many,not_split_because,landing_order}`, and non-`pending`/non-`0` prose rationale checks in `mapErrors`; deduped `isAppliedTasks` and `requireField` while preserving anchored `isPlaceholderValue` and outer-pair `stripWrappingBackticks`. `tests/checks/gates/openspec-flow.test.ts` (-404 LOC net): removed mirrored ceremony tests and merged duplicate inline card/bug/guarded-issue fixtures (total -537 LOC net).

## Deviation Register

- none: no deviation
