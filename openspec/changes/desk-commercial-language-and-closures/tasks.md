# Tasks

## 1. Projection Enrichments & Commercial Language Closures (TDD RED -> GREEN)

- [ ] 1.1 Write failing RED tests covering: `/bizsim/projection` returning `run.question` & `run.phase` (`tests/lib/cockpit/cockpit.e2e.mjs`), `buildStudioDetail` returning readable `model.derived[].label` + `WhatIfLab` friendly KPI labels with hover `title` + localized `D-ID`/`DEC` + commercial `whatIfDraft` (`tests/contracts/cockpit-studio.spec.mjs`), `ExpertToolCard` path-mapped commercial artifact labels with `title` (`tests/contracts/cockpit-expert-onboarding.spec.mjs`), `CaseCard` 4-cue declutter + single-workspace pill hiding + healthy `cases.linked` omission while keeping `cases.sessionStale` (`tests/contracts/cockpit-cases-client.spec.mjs`), `Process` deduplication (no duplicate `gaps`/`trigger`) + localized subagent roles + `Brief` read-only HITL return-to-chat cue + `EvidenceFooter`/`FinalLink` `title` tooltips (`tests/contracts/cockpit-documents.spec.mjs`), and 14-item commercial vocabulary purification with zero engineering jargon regressions & `zh`/`en` key parity (`tests/contracts/cockpit-client.spec.mjs`).
- [ ] 1.2 Implement host projection enrichments in `packages/bizsim-pack/src/cockpit/projection.mjs` (`run.question`, `run.phase`) and `packages/bizsim-pack/src/cockpit/studio.mjs` (`model.derived[].label`), plus client updates across `dictionaries-{zh,zh-intake,en,en-intake}.mjs`, `what-if-calc.mjs`, `primitives.mjs`, and `surfaces/{brief,case-card,cases,decision-studio,process,tool-views}.mjs`.
- [ ] 1.3 Rebuild `packages/bizsim-pack/client/client.js`, update `packages/bizsim-pack/src/client/README.md`, `docs/architecture/cockpit.md`, `probes/e2e/{page-replay,dsh-page,cockpit-shot}.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`, and `checks/test/suite-census.json`.

## 2. Sighting

- [ ] 2.1 Real entry: run real-runtime client/projection suites (`pnpm test`), real filtered-roster `pnpm test:client:whole`, and real Chrome `pnpm test:page` (`390×820` + `1280×800`) to confirm commercial labels, tooltips, 4-cue cards, deduplicated Process, and HITL guidance render cleanly with zero overflow or overlap.
- [ ] 2.2 Falsifier: verify RED before implementation (missing `run.question`/`model.derived[].label`, unpurified jargon keys, noisy `cases.linked`, duplicated `Process` `gaps`/`trigger`) and GREEN after landing, then reconcile `Delivery Record` and `design.md` checklist.

## Delivery Record

- 外部行为: （开卡提案阶段）待落地 `/bizsim/projection` `run.question`/`run.phase` 与 `detail=studio` `model.derived[].label`，完成全界面 14 处商业语言双语净化、`Cases` 4 要素降噪、`Process` 去重与 `Brief` HITL 只读引导。
- 影响面: （开卡提案阶段）`packages/bizsim-pack/src/cockpit/{projection,studio}.mjs`, `packages/bizsim-pack/src/client/{dictionaries-zh,dictionaries-zh-intake,dictionaries-en,dictionaries-en-intake,primitives,what-if-calc}.mjs`, `packages/bizsim-pack/src/client/surfaces/{brief,case-card,cases,decision-studio,process,tool-views}.mjs`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/client/README.md`, `docs/architecture/cockpit.md`, `probes/e2e/{page-replay,dsh-page,cockpit-shot}.mjs`, `tests/lib/cockpit/{cockpit,retired-entry-carrier}.e2e.mjs`, `tests/contracts/cockpit-{client,cases-client,documents,studio,expert-onboarding}.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0, L1, L2
- 证据等级: deterministic test
- 失败类: projection payload contract drift, dictionary parity / CJK literal leak / retired-carrier regression, What-If KPI or artifact tooltip regression, CaseCard/Process/Brief DOM layout or focus regression
- 选层理由: 投影字段与词表/组件行为先由最低成本的同进程 `cockpit.e2e.mjs` 与 `cockpit-*.spec.mjs` 锁死（更廉价的静态 grep 无法验证运行态组件渲染与真实投影输出），再用真实 DSH 客户端运行时 `dsh-whole-client.vitest.ts` 与真实 Chrome `dom-replay` 验证端到端组装与响应式视口。
- 台阶: 4 (REAL composition)
- 实际跑了什么: （开卡提案阶段）`pnpm openspec:check`
- 证据坐标: （开卡提案阶段）`openspec/changes/desk-commercial-language-and-closures/`
- 先红检查: （开卡提案阶段）将在步骤 1.1 先写失败用例并记录红灯输出
- 未执行的检查: `pnpm test`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:coverage`, `pnpm test:mutants`, `pnpm verify --strict-warnings`

## Deviation Register

- none: 按 `2026-12-06-ux-v8-zero-confusion-decision-desk` 既定 3/3 切片范围执行，无偏离。
