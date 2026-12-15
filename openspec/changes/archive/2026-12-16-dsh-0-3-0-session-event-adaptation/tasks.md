# Tasks

## 1. New event readers and evidence

- [x] 1.1 Add 0.3.0-shaped (`workspace-root/change`) cases to session summary, trace gate, and host binding/link tests while preserving legacy cases
- [x] 1.2 Accept both event names through one shared predicate in session-log, trace, host workspace, and session-link paths; update trace diagnostics and trace architecture wording
- [x] 1.3 Update the `run/gates` delta spec and rebuild the trace/link proof

## 2. Sighting

- [x] 2.1 Real entry: a 0.3.0 session log with `workspace-root/change` binds via `bsim session` / host link and passes `bsim check --gate trace`
- [x] 2.2 Falsifier: remove `workspace-root/change` from the predicate; the new 0.3.0-event cases fail

## Delivery Record

- 外部行为: a 0.3.0 session log whose last committed working-directory change is `workspace-root/change` is summarized, host-linked, and accepted by `bsim session` / `bsim check --gate trace`; stored `working-directory/change` logs still read, and the trace diagnostics name the new event.
- 影响面: `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/host/`, `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/src/lib/`, `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/presets/`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `checks/gates/`, `checks/mutants/`, `tools/build/`, `tools/dev/`, `tools/release/`, `tests/`, `docs/`, `snapshots/`, `probes/`, `vendor/MANIFEST.json`, `vendor/dsh`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `README.md`, `AGENTS.md`, `_backlog/`, `openspec/changes/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: persisted session-log grammar and trace-gate provenance
- 选层理由: the failure lives in on-disk session logs and the CLI gate, so a parser-only or fake host test is blind to the binding and trace decision; the new CLI e2e writes real session logs and drives `bsim session` and `bsim check --gate trace` (rung 4 real CLI composition), while the parser/host tests cover both event names and legacy logs cheaply.
- 台阶: 2, 4 (行为 spec / REAL composition); legacy log compatibility and host-link are covered by the same deterministic suites
- 实际跑了什么: `pnpm build:pack` (PASS); `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/surface.e2e.ts -t "0.3.0 workspace-root/change"` (PASS: 1 test); `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/evidence/session-log.spec.ts tests/lib/evidence/trace.spec.ts tests/lib/host/host-session-link.spec.ts tests/lib/host/host-workspace.spec.ts` (PASS for the 0.3.0 and legacy cases); final full `pnpm verify --strict-warnings` and `pnpm test` recorded in the closeout update.
- 证据坐标: `tests/cli/surface.e2e.ts` :: `a 0.3.0 workspace-root/change session binds through bsim session and passes the trace gate`; `tests/lib/evidence/session-log.spec.ts` :: `summarizes DSH 0.3.0 workspace-root/change as the working directory`; `tests/lib/evidence/trace.spec.ts` :: `trace gate accepts a 0.3.0 session bound through workspace-root/change`; `tests/lib/host/host-session-link.spec.ts` :: `a 0.3.0 workspace-root/change event triggers the host link`; `tests/lib/host/host-workspace.spec.ts` :: `resolveSessionRun reads DSH 0.3.0 workspace-root/change events when no projection is present`.
- 先红检查: removed `workspace-root/change` from the shared predicate in `packages/bizsim-pack/src/lib/session-log.ts`; `tests/lib/evidence/session-log.spec.ts` and `tests/lib/evidence/trace.spec.ts` went red (`2 failed | 61 passed`) with the new-event cases failing; the file was restored. The CLI positive test then passed through real disk logs.
- 未执行的检查: final full `pnpm verify --strict-warnings` and `pnpm test` after the 0.7.0 release cut/tag (pending at archive time; recorded in the closeout update); no new recorded live model turn uses this event (rung-5 live capture remains T-027), while the synthetic 0.3.0 CLI e2e and host/parser tests cover the committed behavior.

## Deviation Register

- change discovery: this third change was added during implementation because 0.3.0 writes `workspace-root/change` while stored logs keep `working-directory/change`; the issue card Change map, source issue landing order, and all three proposals carry the updated three-change order.
- compatibility: the reader keeps accepting legacy `working-directory/change`; only the new 0.3.0 event is written by current DSH. No vendor edit or legacy fixture rewrite was needed.
