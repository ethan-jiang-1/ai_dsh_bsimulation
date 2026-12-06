# Proposal: desk-commercial-language-and-closures

## Why

UX v8 (`2026-12-06-ux-v8-zero-confusion-decision-desk`) has already purified DSH host chrome (`1/3`, `desk-native-purification`) and converged the three orthogonal desktop zones plus live in-progress surfaces (`2/3`, `desk-orthogonal-ia-and-live-run`). Two final user-facing confusion classes remain across the expression and projection layer:

1. **14 commercial vocabulary leaks & missing projection labels**: `/bizsim/projection` omits `run.question` and `run.phase` (forcing topbars, chips, and live cards to fall back to raw `case-*` slugs), `detail=studio` omits human-readable `label` on `model.derived` (exposing raw `M-RUNWAY (calc.runway.v1)` in What-If), and client surfaces leak internal tokens (`BizSim Cockpit`, `FINAL`, `BASIS.md`, `D-ID:`/`DEC:`, `这个 run`, `（Criteria）`, `（不直接写 state）`, `H0 待填写`, `PEV-A`/`PEV-C`, raw JSON paths like `panel/verdicts/cfo.json`, `查看子会话`, and misdirected `点击右上` read-only banner copy).
2. **Card/Process clutter & HITL return-to-chat closure**: `CaseCard` piles up 9 metadata fields (including workspace pills on single-workspace setups, raw slug, readiness pill, and noisy `会话已挂接` on healthy cards); `Process` duplicates `gaps` and `trigger` already presented in `Brief` and `DecisionView`; and active `Brief` HITL asks lack a clear read-only return-to-chat cue.

## 可观察断言

- 入口: 在 DSH 中打开商业推演案件的右侧「商业决策简报 / 过程」面板、主画布「决策台」、左栏「案件」总览及专家工具卡片（以及 `/bizsim/projection` 与 `detail=studio` 接口）
- 看到: `/bizsim/projection` 返回只读 `run.question` 与 `run.phase`，`detail=studio` 为 `model.derived` 提供可读 `label`；全界面 14 处词条完成中英对称商业人话化（技术文件名/公式 ID 下沉 `title` tooltip）；`Cases` 卡片收敛为 4 核心要素（单工作区隐藏空间标签，健康态隐藏 `会话已挂接`）；`Process` 去除重复 `gaps`/`trigger`；右栏活跃 HITL 显示只读「回到对话拍板 →」线索；只读复盘提示修正错位方向词。
- 反例: 删除 `projection.mjs` 中的 `question`/`phase` 字段、恢复 `dictionaries-zh.mjs` 中 `BizSim Cockpit`/`（不直接写 state）`、或在 `case-card.mjs` 中把 `cases.linked` 塞回健康卡片，对应 `tests/lib/cockpit/cockpit.e2e.mjs`、`tests/contracts/cockpit-client.spec.mjs`、`tests/contracts/cockpit-cases-client.spec.mjs`、`tests/contracts/cockpit-studio.spec.mjs`、`tests/contracts/cockpit-documents.spec.mjs` 与 `tests/contracts/cockpit-expert-onboarding.spec.mjs` 立即变红。

## What Changes

- **Host projection enrichments (`cockpit/projection`)**:
  - Expose read-only `run.question` (via `readQuestionSafe`) and `run.phase` (`state.phase`) in `buildProjection` (`src/cockpit/projection.mjs`) without touching disk.
  - Expose readable `label` on `model.derived[]` in `buildStudioDetail` (`src/cockpit/studio.mjs`), preferring authored labels (`model.json` or `SCENARIOS.md` `Derived Metrics` label column) with clean formula/metric fallbacks while keeping `metric_id` and `formula_ref` intact.
- **14-item bilingual commercial vocabulary purification (`cockpit/ui`)**:
  - Update `dictionaries-zh*.mjs` & `dictionaries-en*.mjs` with 100% key parity (zero CJK literals outside `zh`, zero retired `新建推演` / `New simulation` carriers): `tab.guide` (`商业决策简报`/`Decision Brief`), `view.decision` (`决策台`/`Decision Desk`), `brief.final` (`完整决策简报`/`Full Decision Brief`) + `doc.previewFinal`, core evidence docs (`doc.basis/scenarios/assessment/panel` + `title: doc.rel` tooltip), `view.instrument`, `studio.criteriaTitle`, `studio.whatIfTitle/whatIfDraft/metric.*`, localized `D-ID`/`DEC` (`view.settledJudgments`/`view.recordedDecisions` + `title`), `cases.newSession` (`开始新推演`/`Start simulation`), `cases.pendingQuestion` + `validatedDirectOnly` + `hitl.consequence.{select,finalize}` + `settings.localeUnrecorded`, `tool.openSubagent`/`process.openSubagent` + `tool.artifact.*` path-mapped commercial labels with `title: artifactRel` + localized `Process` subagent roles, `settings.note`/`dshDefaultWorkspace`, corrected `viewer.composerBlocked`/`ambient.readonly*`, and `brief.legacy`.
  - Prefer `p.run.question` in `DecisionView` topbar (keeping `p.run.id` on `title`) and render friendly KPI labels in `WhatIfLab` + `buildWhatIfDraft` (keeping `metric_id (formula_ref)` on `title`).
- **Card, Process, and HITL read-only closures (`cockpit/ui`)**:
  - Converge `CaseCard` to 4 commercial cues (business question with `title: row.slug`, recommendation/attention/current + abnormal `stale`/`unlinked` only, phase + relative time, single `Open` CTA) and hide the workspace pill when only one workspace is registered (`showWorkspace`).
  - Remove duplicated `gaps` and `trigger` sections from `processDocument` (`surfaces/process.mjs`) so `Process` stays focused on phases, reliability, checks, verdicts, PEV, HITL ledger, and evidence.
  - Add a strictly read-only return-to-chat guidance cue (`brief.answerInChat`, `R-037`) in `briefDocument` when an active non-readonly HITL ask awaits the user.
- Rebuild `packages/bizsim-pack/client/client.js`, update client/architecture docs & E2E probes, and align contract/projection/DOM tests.
- 明确不做：不修改 `vendor/dsh/`（`R-001`）；不破坏只读契约或写入 `human/ANSWERS.json`（`R-037`）；不新增独立表单页或引入已退役的 `新建推演` / `New simulation` 入口词（`R-039`）；不改写内部文件格式、`state.json` schema 或已归档的切片 1/2 契约。

## Capabilities

### New Capabilities

- none: all changes refine existing `cockpit/projection` and `cockpit/ui` contracts.

### Modified Capabilities

- `cockpit/projection`: expose read-only `run.question` and `run.phase` in `/bizsim/projection` and readable `label` on `detail=studio` `model.derived` entries.
- `cockpit/ui`: lock 14-item bilingual commercial language purification, friendly KPI/artifact/audit labels with hover tooltips, `Cases` 4-cue card declutter, `Process` deduplication, and read-only `Brief` HITL return-to-chat guidance.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/{projection,studio}.mjs`, `packages/bizsim-pack/src/client/{dictionaries-zh,dictionaries-zh-intake,dictionaries-en,dictionaries-en-intake,primitives,what-if-calc}.mjs`, `packages/bizsim-pack/src/client/surfaces/{brief,case-card,cases,decision-studio,process,tool-views}.mjs`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/client/README.md`, `docs/architecture/cockpit.md`, `probes/e2e/{page-replay,dsh-page,cockpit-shot}.mjs`, `tests/lib/cockpit/{cockpit,retired-entry-carrier}.e2e.mjs`, `tests/contracts/cockpit-{client,cases-client,documents,studio,expert-onboarding}.spec.mjs`, `checks/test/suite-census.json`.
- Compatibility: backward-compatible additive fields (`run.question`, `run.phase`, `model.derived[].label`); existing run bundles (`schema 7..11`) continue projecting read-only without migration; `R-037`/`R-039`/`R-042` preserved.
- Acceptance: AC4, AC5, AC6 in `_backlog/issues/2026-12-06-ux-v8-zero-confusion-decision-desk.md`.

## Decomposition

- source_issue: `2026-12-06-ux-v8-zero-confusion-decision-desk`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: 平台 bundle 声明净化（`platform/deployment` + `platform/host-boundary`）、客户端三域正交结构与活态收敛（`cockpit/ui`）、以及商业语言/投影标签/卡片与复盘收口（`cockpit/ui` + `cockpit/projection`）分属清晰独立的能力域与验证边界，拆为 3 个 `contract` 变更严守 `R-049`（每变更 ≤ 2 能力域）且每切片均可独立验证、独立归档与安全回滚。
- not_split_because: 切片 3 内投影问题/KPI 标签补齐、14 处商业词表净化、案件卡 4 要素降噪、过程去重与 HITL/只读闭环同属表达层商业化收口闭环，客户端主标题与试算器标签直接消费投影新增字段。
- landing_order: 1. desk-native-purification -> 2. desk-orthogonal-ia-and-live-run -> 3. desk-commercial-language-and-closures

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/` & `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: How do we eliminate all remaining engineering vocabulary leaks, surface commercial headlines and KPI labels from read-only projections, declutter `Cases` cards and `Process`, and close the read-only HITL return-to-chat and historical viewer copy loop without violating `R-001`/`R-037`/`R-039`/`R-042`?
- adjacent contracts: `cockpit/projection` (`buildProjection`, `buildStudioDetail`), `cockpit/ui` (bilingual dictionaries, `Brief`, `DecisionView`, `WhatIfLab`, `Cases`, `Process`, `ExpertToolCard`, `EvidenceFooter`, `viewer-lock`).
- evidence seam: host projection e2e + client contract specs + real filtered-roster `dsh-whole-client.vitest.ts` + real Chrome `dom-replay` (`390×820` & `1280×800`).
- not in scope: `vendor/dsh/` modifications, case-writing HITL forms, `cordis.patch.yml` plugin roster changes (already landed in `1/3`), right-sidebar tab/dock layout changes (already landed in `2/3`).
- triggered policies: `openspec/policies/human-decision-boundaries.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/` + `packages/bizsim-pack/src/client/`
- discovery entry: `AGENTS.md` -> `openspec/CAPABILITIES.md` -> `cockpit/projection` & `cockpit/ui`
- earliest capture layer: `tests/lib/cockpit/cockpit.e2e.mjs` + `tests/contracts/cockpit-{client,cases-client,documents,studio,expert-onboarding}.spec.mjs` + `pnpm test:client:whole` + `pnpm test:page`
