---
status: 已结
opened: 2026-12-28
type: Task
review: user
reviewed: 2026-12-28
reviewer: human:bowhead
review_note: AC1: tests/lib/cockpit/cockpit-process.spec.ts; AC2: tests/lib/cockpit/cockpit-process.spec.ts + tests/contracts/cockpit-client-surfaces.spec.ts; AC3: tests/contracts/cockpit-studio.spec.ts; AC4: tests/contracts/cockpit-client-surfaces.spec.ts + tests/contracts/cockpit-studio.spec.ts; AC5: 6-case read-only v11 audit + pnpm verify:closeout lanes (32/32 verify, spec 199/199, e2e 76/77 + snapshot-scenarios 4/4, evidence 8/8, checks 126/126, client:whole 7/7, page PASS)
---

# Issue: 修复 Cockpit 终态过程页、历史降噪、交互缺陷与中文化收口（Wave 4）

> 来源调研：[_backlog/_archive/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md](../research/2026-12-28-output-schema-compat-and-legacy-audit/README.md)

## 问题与期望结果

存量 6 个 `v11` 业务案例在 Cockpit 各视图仍存在以下后端投影与前端呈现问题：
1. `process.ts`：`advance:closed PASS` 未清除 `check:trace FAIL`；`stageOf` 对历史闭案在 `blockedByGate` 之前未优先返回 `'done'`；`exceptionOf` 在 `closed`/`superseded` 终态仍报 `pev.verdict === 'fail'`。
2. `projection-enrichment.ts` & `dossier-sections.tsx`：`closed`/`superseded` 终态案仍产生 `compatible_drift` blocker 与可点击适配按钮；`DossierDeliverySection` 将 `superseded` 误标为 `draft`；`surface.css` 缺 `.bsim-dot--superseded` / `.bsim-dot--idle`；`LiveStepStrip` 将 `superseded` 降级为 `pending`。
3. `studio.ts`：`matchSubagentForLens` 未过滤 `available === true`，可能挂出死子会话链接。
4. `iteration-diff-card.tsx`：`if (iteration < 2)` off-by-one 永久隐藏第一次重跑对比，且直接渲染英文 `diff.basis.note` 盖掉中文文案。
5. `contract/cases.ts`、`brief.tsx`、`dossier-sections.tsx`、`charts.tsx`、`trust-proof.ts`、`process.tsx`、`dictionaries-{zh,en}.ts`、`cashflow-lab.tsx`、`clean-export.ts`：`Cases` 误把可选文件损坏归因于 `state.json`；`gateFileNames`/`gateArtifactList` 透传整段非文件名英文错误；`seat.*` 词典缺失且未归一化 `-`/空格；`PanelSpectrumMatrix` 漏计 `other`；`CashflowLab` AR 滑块跨策略污染；`clean-export.ts` 剥离 digest 后遗留孤立 `-` 列表符。

期望结果：
- 两个已发布历史 `v11` 闭案（`case-coffee-pilot-c2c3`、`case-mindsleap-5m`）在零改盘前提下于过程页显示 `closed.stage === 'done'`、`closed.exception === null`，且零 `pack_compat` blocker。
- `superseded` 拥有独立状态与灰点样式；死子会话链接不再挂出；第一次重跑对比卡片正常显示；AR 滑块仅作用于选中策略；英文透传与误归因修复。

## 当前情况

Wave 1（`8b17571a`、`a9b98446`）、Wave 2（`8897a2fc`、`f8344955`）与 Wave 3（`532cf1ad`）均已完成归档提交。

## 未决问题

无。

## 下一步

落地 `cockpit-readonly-ux-and-process-polish`（`class: contract`），并执行 6 个 `v11` 存量案只读投影实测。

## 方案与取舍

- 已核查 `openspec/rejected/`：`R-028`（零原地改盘历史案）、`R-039`（保持统一入口体验）。
- 保留 `POST /bizsim/run-settings` HTTP `500`（已被 `routes-adversarial.spec.ts` 显式锁定）以及当前 `v14` 闭案后篡改报告 `blocked` 的契约（`cockpit-process.spec.ts:496`）。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/projection`, `openspec/specs/cockpit/decision-ui`
- 入口: `GET /bizsim/projection`, `GET /bizsim/projection?detail=process|studio`, `DecisionView`, `ProcessTab`, `Cases`
- 看到: 历史 `v11` 已发布闭案显示 `done` 无告警、终态案无 `compatible_drift` 噪音、`superseded` 独立展示、首次重跑 diff 可见、AR 滑块仅改选中策略、席位与状态中文化
- 反例: 若在 `process.ts` 移除 `check:trace` 清除或恢复 `iteration < 2`，对应 `cockpit-process.spec.ts` / `cockpit-studio.spec.ts` 立即变红
- 证据面: `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-client.spec.ts`
- 明确不做: 不原地修改 `runtime/default-bsim-workspace/runs/`、不改 `POST /bizsim/run-settings` 状态码、不上调 `SUPPORTED_SCHEMA_MIN`（最终 `T-028` 退场变更）

## 验收标准

- AC1: `advance:closed PASS` 清除 `check:trace FAIL`；历史（`< RUN_SCHEMA_VERSION`）闭案在事后外部 `FAIL` 日志下保持 `closed.stage === 'done'`、`closed.exception === null`；终态案豁免 `pev.verdict === 'fail'` 异常（当前 `v14` 闭案篡改仍报 `blocked`）。
- AC2: 终态案（`closed`/`superseded`）零 `compatible_drift` blocker 且 `recoverable: false`，`CompatBreakerBanners` 隐藏适配按钮，`DossierDeliverySection` 展示 `superseded` 状态，CSS 补齐 `.bsim-dot--superseded` / `.bsim-dot--idle`，`LiveStepStrip` 映射 `'superseded'`。
- AC3: `matchSubagentForLens` 过滤 `available === true`；`IterationDiffCard` 在 `iteration === 1` 可见且使用中文 `studio.iterDiffBasisUnavailable`；`CashflowLab` AR 滑块仅作用于选中策略。
- AC4: `unreadableRowHint` 区分可选产物损坏与 `state.json`；`gateFileNames`/`gateArtifactList` 过滤非文件名英文句子；`canonicalSeatLabel` 归一化 `-`/空格并补齐 `seat.*` 词典；`PanelSpectrumMatrix` 计入 `other`；`clean-export.ts` 不留孤立 `-` 列表符。
- AC5: 零改盘只读实测全部 6 个 `v11` 存量案，2 个已发布闭案均呈现 `closed.stage === 'done'`、`closed.exception === null`、零 `pack_compat` blocker。

## Change map
- change_count: 1
- changes: cockpit-readonly-ux-and-process-polish
- why_this_many: 单一契约家族（Cockpit 只读投影与 UI 历史降噪/本地化/交互修复），覆盖 2 个 cockpit capability
- not_split_because: 投影语义与 UI 呈现共用同一组回归套与 6 案实测验收
- landing_order: 1. cockpit-readonly-ux-and-process-polish

## 落地关联

- change: `cockpit-readonly-ux-and-process-polish` (archived 2026-12-28)
