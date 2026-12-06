# Tasks

## 1. Projection Enrichments & Commercial Language Closures (TDD RED -> GREEN)

- [x] 1.1 Write failing RED tests covering `/bizsim/projection` (`run.question`, `run.phase`), `buildStudioDetail` (`model.derived[].label`) + `WhatIfLab` friendly KPI labels with tooltips + localized `D-ID`/`DEC`, `ExpertToolCard` commercial artifact labels with `title`, `CaseCard` 4-cue declutter + single-workspace pill hiding + healthy `cases.linked` omission, `Process` deduplication + localized subagent roles + `Brief` read-only HITL return cue + `EvidenceFooter`/`FinalLink` tooltips, and 14-item commercial vocabulary purification.
- [x] 1.2 Implement host projection enrichments in `packages/bizsim-pack/src/cockpit/projection.mjs` and `packages/bizsim-pack/src/cockpit/studio.mjs`, plus client updates across `dictionaries-{zh,zh-intake,en,en-intake}.mjs`, `what-if-calc.mjs`, `primitives.mjs`, and `surfaces/{brief,case-card,cases,decision-studio,process,tool-views}.mjs`.
- [x] 1.3 Rebuild `packages/bizsim-pack/client/client.js`, update `packages/bizsim-pack/src/client/README.md`, `docs/architecture/cockpit.md`, `probes/e2e/{page-replay,dsh-page,cockpit-shot}.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`, `tests/contracts/{cockpit-settings-client.spec.mjs,dsh-whole-client.vitest.ts}`, and `checks/test/suite-census.json`.

## 2. Sighting

- [x] 2.1 Real entry: verified across 196 projection/cockpit/carrier tests, 35 settings tests, 6/6 real filtered-roster `pnpm test:client:whole`, and real Chrome `pnpm test:page` (`390×820` + `1280×800`: zero overflow, pairwise zero button overlap, Enter/Escape focus retention, zero page errors).
- [x] 2.2 Falsifier: observed 12 RED failures before implementation across all 6 new/updated suites, then turned all 196 targeted tests + 6/6 whole-client + Chrome DOM replay GREEN after landing and verified client coverage floor on `tool-views.mjs`.

## Delivery Record

- 外部行为: `/bizsim/projection` 新增只读 `run.question`（自动滤除 `(H0 pending)` 占位符）与 `run.phase`，`detail=studio` 为 `model.derived` 补齐可读 `label`（优先手写，默认公式回退）；全界面完成 14 项中英对称商业语言净化并将原始路径/公式/审计前缀（`deliverables/FINAL.md`、`basis/BASIS.md`、`M-RUNWAY (calc.runway.v1)`、`panel/verdicts/cfo.json`、`D-ID`/`DEC`）下沉至 `title` tooltip；`Cases` 卡片收敛为 4 核心商业要素（单工作区隐藏空间标签，健康态隐藏 `会话已挂接` 并保留异常 `会话已失效`/`会话未挂接`）；`Process` 去除与 `Brief` 重复的 `gaps`/`trigger` 并本地化子角色名；`Brief` 活跃 HITL 增加严格只读「请回到左侧对话区拍板 →」线索；只读复盘提示修正错位方向词。
- 影响面: `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/case-card.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/client/README.md`, `docs/architecture/cockpit.md`, `probes/e2e/page-replay.mjs`, `probes/e2e/dsh-page.mjs`, `probes/e2e/cockpit-shot.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/test/suite-census.json`
- 验收面: L0, L1, L2
- 证据等级: deterministic test
- 失败类: projection payload contract drift, dictionary parity / CJK literal leak / retired-carrier regression, What-If KPI or artifact tooltip regression, CaseCard/Process/Brief DOM layout or focus regression
- 选层理由: 投影字段与词表/组件行为先由最低成本的同进程 `cockpit.e2e.mjs` 与 `cockpit-*.spec.mjs` 锁死（更廉价的静态 grep 无法验证运行态组件渲染与真实投影输出），再用真实 DSH 客户端运行时 `dsh-whole-client.vitest.ts` 与真实 Chrome `dom-replay` 验证端到端组装与响应式视口。
- 台阶: 4 (REAL composition)
- 实际跑了什么: `pnpm build:client`, `pnpm test:census`, `node --test tests/lib/cockpit/{cockpit,retired-entry-carrier}.e2e.mjs tests/contracts/{client-modules,cockpit-studio,cockpit-expert-onboarding,cockpit-cases-client,cockpit-documents,cockpit-client,cockpit-surface-parity,cockpit-settings-client}.spec.mjs` (231/231 PASS), `pnpm test:client:whole` (6/6 PASS), `pnpm test:page` (`390×820` & `1280×800` PASS), `pnpm openspec:check`, `pnpm verify:fast`
- 证据坐标: `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/contracts/cockpit-{studio,expert-onboarding,cases-client,documents,client,settings-client}.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `runtime/e2e/dom/report.json`
- 先红检查: 实现前实跑 6 套新增/更新测试共报 12 处预期红灯（缺少 `run.question`/`run.phase`、`model.derived[].label`、14 处旧词表、未降噪 `CaseCard`、重复 `Process` `gaps`/`trigger`、裸路径按钮）；实现后全部转绿，且全量客户端与 Chrome DOM 复放均通过。
- 未执行的检查: `pnpm export-dist`, `pnpm test:mutants --record-baseline`, `pnpm verify --strict-warnings` 及结算后的全量 `pnpm test` / `pnpm test:coverage`（将在 3/3 归档并结算 dist 与变异基线后整套实跑）

## Deviation Register

- none: 按 `2026-12-06-ux-v8-zero-confusion-decision-desk` 既定 3/3 切片范围完成，无偏离。
