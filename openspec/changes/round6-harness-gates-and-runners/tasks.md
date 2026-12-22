# Tasks

## 1. Harness gates and runners

- [x] 1.1 Add targeted regression tests for `BUG-1049..1060` across `tests/checks/**`
- [x] 1.2 Harden `host-boundary.ts`, `verify-client-domain-graph.ts`, `verify-plugin-entry-exports.ts`, `document-only.ts`, `static-shapes.ts`, `dev-isolation.ts`, `baseline-guard.ts`, `mutants/run.ts`, `lane-router.ts`, and `run-silent.sh`
- [ ] 1.3 Collect per-card reverse patches, `prove-red --batch`, and independent review

## 2. Sighting

- [x] 2.1 Real entry: live repo passes `checkHostBoundary`, `checkClientDomainGraph`, `checkPluginEntryExports`, `checkDevIsolation`, and `checkDocumentOnly` with 0 errors
- [ ] 2.2 Falsifier: `pnpm exec tsx tools/backlog/prove-red.ts --batch` verifies RED→GREEN on all 12 cards

## Delivery Record

- 外部行为: 仓库静态门禁与开发 runner 拦截此前漏过的语法绕过、路径截断、错误假杀与 watchdog 孤儿进程。
- 影响面: `checks/gates/host-boundary.ts`, `checks/gates/document-only.ts`, `checks/gates/verify-client-domain-graph.ts`, `checks/gates/verify-plugin-entry-exports.ts`, `checks/gates/static-shapes.ts`, `checks/gates/dev-isolation.ts`, `checks/quality/baseline-guard.ts`, `checks/mutants/run.ts`, `tools/dev/lane-router.ts`, `tools/dev/run-silent.sh`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/gates/ts-structural-guards.test.ts`, `tests/checks/gates/document-only.test.ts`, `tests/checks/gates/static-shapes.test.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/checks/dev/pre-push-route.test.ts`, `tests/checks/dev/run-silent.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / silent gate bypass / runner misrouting / false kill / process leak
- 选层理由: `tests/checks/**/*.test.ts` exercises the exact gate and runner entry functions in-process/via real bash & git with zero mock layer
- 台阶: n/a
- 实际跑了什么: targeted `vitest run` across 8 `tests/checks/` suites (135/135 passed) + live gate sweep (5/5 passed)
- 证据坐标: `tests/checks/gates/repo-gates.test.ts`, `tests/checks/gates/ts-structural-guards.test.ts`, `tests/checks/gates/document-only.test.ts`, `tests/checks/gates/static-shapes.test.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/checks/dev/pre-push-route.test.ts`, `tests/checks/dev/run-silent.test.ts`
- 先红检查: reverse-patch + `tools/backlog/prove-red.ts --batch` running after checkpoint commit
- 未执行的检查: `pnpm verify:closeout` (pending checkpoint + review); `test:spec`/`test:e2e` (not required — zero `packages/bizsim-pack/` edits)

## Deviation Register

- none: all changes remain strictly inside repo checks/tools and their tests.
