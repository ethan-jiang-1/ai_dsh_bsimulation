# Tasks

## 1. Shell guard and host-boundary truth fixes

- [x] 1.1 Red tests landed in `tests/hitl/round8-shell-guard.spec.ts`
- [x] 1.2 Fixes landed in `packages/bizsim-pack/src/lib/shell.ts`, `src/host/workspace.ts`, `src/lib/workspace.ts`
- [x] 1.3 Existing shell/egress/host-workspace suites stay green (11 files, 153 passed)

## 2. Sighting

- [x] 2.1 Real entry: `evaluateHostToolGuard` denies the substituted/awk/find/curl/tilde writes; `shellHeredocParts` reads the bash-identical body; `resolveSessionRun` returns no foreign bound run
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1153 … BUG-1160` shows per-card RED→GREEN

## Delivery Record

- 外部行为: the host shell fence reads heredocs/substitutions and writer forms like bash, expands `~`, and keeps persisted run bindings inside their session workspace; `resolveTarget` keeps both-qualifying directories as workspaces.
- 影响面: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/workspace.ts`, `tests/hitl/round8-shell-guard.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: shell parse-gap fence bypass / path identity / session boundary / workspace classifier
- 选层理由: the in-process shell/role-guard spec exercises the same tokenizer and guard the host tool-call path uses; a CLI spawn adds no assertion face for the fence predicate.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/hitl/round8-shell-guard.spec.ts` (8 passed), `pnpm exec vitest run … tests/hitl/{round1-host-guard-boundary,egress,egress-edge-paths,shell-parser-edge-cases,write-fence-matrix,guard-contract}.spec.ts tests/hitl/bash-differential.e2e.ts tests/lib/host/{host-workspace,host-workspace-edge-paths,round7-host-fences}.spec.ts` (11 files, 153 passed), `pnpm test:spec` (183 files, 1858 passed), `pnpm test:e2e` (69 files, 664 passed), `pnpm verify:fast` (PASS), `pnpm backlog:prove-red --batch` (8/8)
- 证据坐标: `tests/hitl/round8-shell-guard.spec.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `test:checks`, `test:entry`, `pack-artifact`, `pack-install`, `test:coverage`, `test:mutants` (targeted shell/host suites + verify:fast are this change's evidence)
- 删除项: the independent heredoc marker scanner (`HEREDOC_MARKER` + line loop) is deleted in favor of the `shellStatements` tokenizer callback; the unconditional bound early-return is deleted.
- 归属文件: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/workspace.ts`, `tests/hitl/round8-shell-guard.spec.ts`

## Deviation Register

- ~ complexity ceiling: the new writer models were extracted into `appendOutputFlagTargets` / `appendFindDeleteTargets` / `appendAwkProgramTargets` to keep `appendStatementTargets` ≤ 40.
- none: all eight cards land inside their planned owner files without expanding scope.
