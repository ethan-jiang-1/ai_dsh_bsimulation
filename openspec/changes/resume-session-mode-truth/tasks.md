# Tasks

## 1. isResumed session mode

- [x] 1.1 `deriveSessionMode` / `deriveCaseViewModel` accept `isResumed`; blank+run-bound+resumed → live_case
- [x] 1.2 `viewer-lock.ts` resumedSessions + mark/isResumedSession + localStorage; resume success marks; lock sync passes isResumed
- [x] 1.3 UI call sites (ambient, brief, decision-studio, canShowBlankIntake) pass isResumed; brief isHistoricalDossier excludes resumed
- [x] 1.4 tests: cockpit-view-model resumed row; strict-context matrix asserts resumed mark

## 2. Sighting

- [x] 2.1 Real entry: sandbox GUI → `case-story-draft` → 「在新建对话中继续回答」 → composer has draft and is editable; no readonly banner
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-1201-resume-blank-session-locked-readonly` → RED → GREEN

## Delivery Record

- 外部行为: resumed blank run-bound session 变为可编辑（live_case）；viewer 仍只读。
- 影响面: `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `tests/contracts/cockpit-view-model.spec.ts`, `tests/contracts/client-strict-context-matrix.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: session mode 分类 / composer lock
- 选层理由: 纯客户端 predicate；view-model spec 能直接看见，浏览器只做复验。
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/contracts/cockpit-view-model.spec.ts tests/contracts/client-strict-context-matrix.spec.ts`（9 passed）；`pnpm build:client`；真实 sandbox GUI 复验（composer 有 draft、aria-disabled 为 null、无 warning）
- 证据坐标: `tests/contracts/cockpit-view-model.spec.ts`
- 先红检查: 新 resumed 用例在未修复代码上返回 readonly_viewer（见红绿证据）
- 未执行的检查: `test:spec`, `test:e2e`, `test:checks`, `test:entry`, `test:client:whole`, `test:page`, `test:coverage`, `test:mutants`
- 删除项: `deriveSessionMode` 的 blank+run-bound 一律只读假设被 `isResumed` 例外删除；viewer 语义保留。
- 归属文件: `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `tests/contracts/cockpit-view-model.spec.ts`, `tests/contracts/client-strict-context-matrix.spec.ts`

## Deviation Register

- none: no deviation.
