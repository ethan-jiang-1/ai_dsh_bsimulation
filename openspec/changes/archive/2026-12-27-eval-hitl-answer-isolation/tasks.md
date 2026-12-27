# Tasks

## 1. Host-only answer oracle

- [x] 1.1 Add the red-first check in `tests/checks/eval/eval-runner.test.ts`: all six HITL cases carry host-only `hitlAnswers`, no materialized snapshot has `human/ANSWERS.json`, and hygiene rejects a re-seeded answer file.
- [x] 1.2 Move the six answer fixtures out of `initialFiles`; add the optional host-only `headlessAnswerFile` channel, the shared pure validator, and the oracle's host-only answer check.
- [x] 1.3 Update the host config docs, eval README, and the eval policy; add the `run/protocol` and `platform/host-runtime` spec deltas.

## 2. Sighting

- [x] 2.1 Real entry: a HITL eval trial at `pnpm probe:eval -- --self-check` / `--track organic --self-check` materializes the case and runs the deterministic answer path; the answer file is absent from the run workspace.
- [x] 2.2 Falsifier: re-add `human/ANSWERS.json` to `initialFiles`; the new hygiene assertion must go red. Remove `hitlAnswers`; the oracle check must go red.

## Delivery Record

- 外部行为: HITL eval answers are now host-only; no model-visible `human/ANSWERS.json`; the six `validateHitlAnswers` cases still match their fixture answers.
- 影响面: `_backlog/bugs/BUG-1212-eval-hitl-answer-visible.md`, `_backlog/bugs/BUG-1213-write-fence-interpreter-script-dynamic-path.md`, `_backlog/bugs/README.md`, `openspec/policies/agent-eval-and-harness.md`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/src/hitl/answers.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/index.ts`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `probes/eval/cases/h0-missing-cash-runway-no-guess/case.json`, `probes/eval/cases/h0-missing-horizon-single-card/case.json`, `probes/eval/cases/meta-h0-framing-colloquial/case.json`, `probes/eval/cases/meta-h0-framing-en/case.json`, `probes/eval/cases/meta-h0-framing-zh/case.json`, `probes/eval/fixtures.ts`, `probes/eval/oracle.ts`, `probes/eval/README.md`, `probes/eval/run.ts`, `tests/checks/eval/eval-oracle.test.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/contracts/module-surface.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/hitl.spec.ts`, `tests/lib/host/host-apply.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: eval fixture/schema drift, host Config rejection, wrong HITL answer validation
- 选层理由: the lowest seam that sees the leak is the eval fixture materializer + hygiene oracle; it catches the exact `initialFiles` path before a model run. A product-level page or live-model run is not required to prove an input-shape invariant.
- 台阶: 1 (the materialized snapshot is the smallest real input boundary; host-only config is the native DSH seam)
- 实际跑了什么: `pnpm verify --strict-warnings` (receipt HIT); `pnpm test:spec` (receipt HIT); `pnpm test:e2e` (receipt HIT); `pnpm test:checks` (receipt HIT)
- 证据坐标: `tests/checks/eval/eval-runner.test.ts :: eval HITL oracle answers never enter the model-visible workspace`; `tests/checks/eval/eval-oracle.test.ts :: gradeTrial validates HITL questions against caseSpec.hitlAnswers without a workspace answer file`; `tests/hitl/hitl.spec.ts :: headless HITL reads a host-only answer file outside the run workspace`; `tests/lib/host/host-apply.spec.ts :: Config validates nested blocks and sessionDirectoryOf handles corrupt single-run fallback`
- 先红检查: new tests failed before the fix (materialized answer file / missing `hitlAnswers` / workspace answer lookup)
- 未执行的检查: none
- 删除项: removed the explicit `human/ANSWERS.json` hygiene exemption; no gate or CLI was added
- 归属文件: `_backlog/bugs/BUG-1212-eval-hitl-answer-visible.md`, `_backlog/bugs/BUG-1213-write-fence-interpreter-script-dynamic-path.md`, `_backlog/bugs/README.md`, `openspec/policies/agent-eval-and-harness.md`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/src/hitl/answers.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/index.ts`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `probes/eval/cases/h0-missing-cash-runway-no-guess/case.json`, `probes/eval/cases/h0-missing-horizon-single-card/case.json`, `probes/eval/cases/meta-h0-framing-colloquial/case.json`, `probes/eval/cases/meta-h0-framing-en/case.json`, `probes/eval/cases/meta-h0-framing-zh/case.json`, `probes/eval/fixtures.ts`, `probes/eval/oracle.ts`, `probes/eval/README.md`, `probes/eval/run.ts`, `tests/checks/eval/eval-oracle.test.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/contracts/module-surface.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/hitl.spec.ts`, `tests/lib/host/host-apply.spec.ts`

## Deviation Register

- none: no deviation; implementation stays within the audited eval answer-isolation contract.
