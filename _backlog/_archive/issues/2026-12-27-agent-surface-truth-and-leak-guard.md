---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:8d519143-cb8d-4b6d-b048-2692316e5e81
review_note: AC1: packages/bizsim-pack/scaffold/templates/run/reference/{OWNERS,OPERATIONS-HITL,COMMUNICATION-RULES,COMMUNICATION-ZH,COMMUNICATION-EN}.md + packages/bizsim-pack/src/hitl/egress.ts + packages/bizsim-pack/presets/lead/preset.patch.yml + packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md + packages/bizsim-pack/scaffold/AGENTS.md; AC2: packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md + packages/bizsim-pack/scaffold/templates/run/reference/{OPERATIONS-STATE,EVIDENCE,OPERATIONS,PHASES}.md + packages/bizsim-pack/src/host/typed-tools.ts + openspec/specs/agent/orchestration/spec.md + snapshots/surface/assembled.json + snapshots/session/{lead-short,lead-bsim-init}/ + tests/evidence/{recorded-turn-replay,snapshot-scenarios}.e2e.ts; AC3: tests/contracts/carrier-consistency.spec.ts + tests/contracts/preset-instruction-truth.spec.ts + packages/bizsim-pack/src/hitl/egress.ts; AC4: tools/evidence/surface.ts + checks/gates/surface-source.ts + tests/contracts/presets.spec.ts + checks/release/profile-smoke.ts + tests/checks/gates/surface-source.test.ts + docs/reference/extension-catalog.generated.md
---

# Issue: 运行态模型可见面真冲突清零、预算单源与闭集防泄漏

> 来源研究：[2026-12-27-ai-era-comment-prose-and-agent-control](../research/2026-12-27-ai-era-comment-prose-and-agent-control/README.md) · 对抗裁决与验真门槛：[2026-12-27-red-blue-adjudication-and-validation.md](../research/2026-12-27-ai-era-comment-prose-and-agent-control/2026-12-27-red-blue-adjudication-and-validation.md)

## 问题与期望结果

历史逃逸缺陷考古（`probes/analyze/defect-families.json` 与 `_backlog/_archive/escape-stats.json`）表明：传统代码低质量注释导致的逃逸为 **0 起**，而模型可见提示词/手册与运行态硬围栏脱节已累计造成 **22+ 起真实逃逸**（`doc-command-truth` 12、`preset-instruction-truth` 8、`BUG-1061`、`BUG-1211`）。红蓝对抗与源码逐行核查确认，`HEAD` 的发版运行态面仍存在 6 处活体矛盾、6 处仓内符号外泄与常驻预算双轨分裂。

期望结果同时覆盖 **(a) 存量真问题修复** 与 **(b) 往后机械防复发**：

### (a) 存量真问题修复

1. **a1. 6 处运行态活体矛盾清零**：
   - `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`（L17–21）：补列 `assessment/DECISION.json`，修正 `decisions/DECISIONS.md` 与 `journal.md` 写归属（消除与 `packages/bizsim-pack/src/hitl/egress.ts` L219–237 中 `DECISIONS_WRITE_DENIED` / `JOURNAL_WRITE_DENIED` 的正面冲突）。
   - `packages/bizsim-pack/src/hitl/egress.ts`（L228–229）与 `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-HITL.md`（L20）：去掉诱导代理执行被 `egress.ts` L539–546 硬拒的 `bsim research approve` 的提示，对齐 `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md` 的人工审批边界。
   - `packages/bizsim-pack/presets/lead/preset.patch.yml`（L21）：修正交付工序为先过 `brief`/`final` 门禁 → `advance --to closed` → `present` → `publish`，对齐 `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`（L42–46）与 `publish.ts`。
   - `packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md`（L8）：去掉建案前不存在的 `./bin/bsim init`，对齐 `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` 建案入口。
   - `packages/bizsim-pack/scaffold/AGENTS.md`（L17–18）：对齐 `packages/bizsim-pack/presets/lead/preset.patch.yml`（L19，H2 不标 `(Recommended)`）与 4 张治理问卡（含 `basis_authorize`）。
   - `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-ZH.md`（L35, L48）与 `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-EN.md`（L57）：去掉用户示范文本中违背 `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-RULES.md`（L14）的内部词 `H2`，统一半角 `(Recommended)`。
2. **a2. 6 处发版包仓内符号外泄清理 & Spec 对齐**：
   - `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`（L11）：去除 `(R-033)`。
   - `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-STATE.md`（L38）：去除旧账本 `D89/D90` 与 `T-006`。
   - `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md`（L11）：去除内部函数签名 `comparisonSet(runDir)`。
   - `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`（L18）：去除仓内 spec 引用 `the decision-brief spec`。
   - `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`（L73）：将过期 `check.mjs` 对齐现行 `bsim check` 契约，并同步 `tests/contracts/doc-contract.spec.ts`（L66）。
   - `packages/bizsim-pack/src/host/typed-tools.ts`（L888, L898）：面向运行态模型的拒绝理由去除 `(R-014)`。
   - 同步 `openspec/specs/agent/orchestration/spec.md`（L218 补齐 `bizsim_enter_case`），并一次性无 key 重刷 `snapshots/surface/assembled.json`、`snapshots/session/lead-short/`（`BSIM_SNAPSHOT_REFRESH=1`）与 `snapshots/session/lead-bsim-init/workspace.expected/`。

### (b) 往后机械防复发（零新增 `GATE_LIST` 门禁，全部合入既有契约测试与 `surface-source.ts`）

1. 在 `tests/contracts/carrier-consistency.spec.ts` 直接导入 `packages/bizsim-pack/src/hitl/egress.ts` 的 `PROTECTED_WRITE_FILES`，机械对账 `OWNERS.md` 与围栏报错文本（禁止宣称 Lead 可直写受保护文件，禁止围栏提示推荐被禁子命令）。
2. 扩强 `tests/contracts/carrier-consistency.spec.ts` 既有的 `REPO_LEAK_RE`：扫描面从 `.md` 扩到 `presets/`（`.yml` + `.md`）、`scaffold/` 与宿主工具拒绝提示，封闭拦截 `\b(?:R-\d{3}|T-\d{3}|BUG-\d+|D\d{2,3})\b`、`check.mjs`、`./bin/bsim init`、`comparisonSet(`（经 `PM-3` 全量标定，对合法 `B-*`/`D-*`/`SRC-*` 0 误报）。
3. 在 `tests/contracts/carrier-consistency.spec.ts` 扫描 `COMMUNICATION-ZH.md` / `COMMUNICATION-EN.md` 的 `text` 示范围栏块，禁止出现 `H0/H1/H2`、`PEV`、`gate`、`schema`、`fixture`。
4. 抽离单一常驻预算常量源（`LEAD_PATCH_MAX = 6200`、`TOTAL_PATCH_MAX = 16500`、`SKILL_CATALOG_MAX = 2200`），同步驱动 `checks/gates/surface-source.ts`、`tests/contracts/presets.spec.ts`、`checks/release/profile-smoke.ts`（消灭 `checks/gates/surface-source.ts` L40 的 `6800` vs `6200` 双轨分裂与过时 `basis/SKILL.md: 4730` 豁免）。

## 当前情况

- `PM-1` 已确认无 key 刷新路径：`snapshots/session/lead-short/` 支持 `BSIM_SNAPSHOT_REFRESH=1` 无 key 重刷 3 个 sidecar；`snapshots/session/lead-bsim-init/workspace.expected/` 拷贝整棵 `scaffold/`，可随本次原子变更一并刷新。
- `PM-3` 已在全量 `presets/` + `scaffold/` + `packages/bizsim-pack/specimens/cafe-payback/` 标定封闭泄漏模式与模板禁词：精确命中全部 7 处真实外泄/自违，对合法 `B-*`/`D-*`/`SRC-*` 0 误报。
- 当前 5 角色常驻总预算为 `totals.patchBytes = 16,404 / 16,500 B`（仅余 96 B），`checks/gates/surface-source.ts` L40（`6800`）与 `tests/contracts/presets.spec.ts` L259（`6200`）分裂。
- 涉及 `gate-hints.ts` 字段枚举升级与热路径提示词减压的 Track 3 已刻意隔离，未获带 key L3.5 `repeat >= 3` 对照消融前不进入本卡。

## 未决问题

- none（红蓝对抗、ACH 证伪与 `PM-1`/`PM-3` 标定已在来源研究中定性）

## 下一步

通过 `pnpm openspec:new agent-surface-truth-and-leak-guard --issue 2026-12-27-agent-surface-truth-and-leak-guard` 开单个 OpenSpec change（`class: contract`；因触碰 `checks/gates/surface-source.ts` 须独立审查 `reviewer: subagent:<id>` 或 `review: user`），按 RED→GREEN 落地并一次性刷新 `snapshots/surface/assembled.json` 与 keyless 快照，收口归档。建议在 `2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync` 之后顺序落地（一次仅开一个活跃 change）。

## 方案与取舍

- 已核对 `openspec/rejected/` 相关域禁区（`platform` / `agent` / `repo`）：
  - `R-001`：严守 `vendor/dsh/` 只读边界，零改动宿主源码。
  - `R-014`：维持 5 角色最小权限拓扑，不新增预设或下放特权工具。
  - `R-015`：严守常驻字节上限（`lead <= 6200 B`、`totals <= 16500 B`、`skillCatalog <= 2200 B`）与渐进披露，收口预算单源而不放宽上限。
  - `R-017`：保持单卡检查点边界（H0 / Basis / H1 / H2 分离），对齐 `scaffold/AGENTS.md` 与 `lead/preset.patch.yml`。
  - `R-018`：契约测试直接导入 `PROTECTED_WRITE_FILES` 与共享预算常量，不手抄影子名单。
  - `R-049`：单 change 覆盖 2 个 capability（`agent/orchestration`、`platform/host-runtime`），满足 `<= 2 capabilities` 上限。
  - `R-050`：仅扩强封闭仓内标识符与明确禁词检查，不新增自然语言正则门禁。
  - `R-054`：无带 key L3.5 `repeat >= 3` 对照消融前，不删减任何既有合法提示词护栏。
- 已核对 `openspec/triggers.md`：`T-027`、`T-034`、`T-036` 均不因本卡提前触发。
- `GATE_LIST <= 32`：所有防复发校验合入既有 `tests/contracts/carrier-consistency.spec.ts` 与 `checks/gates/surface-source.ts`，不新增第 33 道门禁。

## OpenSpec 落点

- capability: `agent/orchestration`, `platform/host-runtime`
- 入口: `packages/bizsim-pack/presets/lead/preset.patch.yml`、`packages/bizsim-pack/presets/lead/skills/`、`packages/bizsim-pack/scaffold/`、`ctx.tools.guard()` 拒绝提示、`pnpm verify`（`surface-source` 门禁）
- 看到: 6 处活体矛盾与 6 处仓内符号外泄清零；`OWNERS.md` 与 `egress.ts` 围栏一致；`COMMUNICATION-ZH.md` / `COMMUNICATION-EN.md` 示范模板不含内部词；`surface-source.ts` 与 `presets.spec.ts` 共用单一预算常量（6200/16500/2200）；`assembled.json` 与 keyless 快照同步全绿
- 反例: 若 `OWNERS.md` 声称 Lead 可写受保护文件、围栏报错推荐被禁子命令、发版包出现 `R-033` / `D89` / `T-006` / `check.mjs` / `./bin/bsim init` / `comparisonSet(`、或用户示范块印出 `H2`，`carrier-consistency.spec.ts` 必须变红；`lead/preset.patch.yml` 超 6200 B 时 `surface-source` 必须变红
- 证据面: tests/contracts/carrier-consistency.spec.ts, tests/contracts/presets.spec.ts, tests/contracts/doc-contract.spec.ts, tests/checks/gates/surface-source.test.ts, tests/hitl/egress.spec.ts, tests/evidence/recorded-turn-replay.e2e.ts, tests/evidence/snapshot-scenarios.e2e.ts
- 明确不做: 不改 `vendor/dsh`；不新增第 33 道门禁；不在无带 key L3.5 `repeat >= 3` 消融前删减既有合法提示词护栏或重写千字技能（Track 3 另议）；不升级 `gate-hints.ts` 字段结构

## 验收标准

- AC1: 6 处 Plane 2 活体矛盾（`OWNERS.md`、`egress.ts` L228–229 + `OPERATIONS-HITL.md` L20、`lead/preset.patch.yml` L21、`multi-period-cashflow/SKILL.md` L8、`scaffold/AGENTS.md` L17–18、`COMMUNICATION-ZH.md` / `COMMUNICATION-EN.md`）全部修正并与硬代码/同载规则一致。
- AC2: 6 处发版仓内符号外泄全部清除，`openspec/specs/agent/orchestration/spec.md` 同步 `bizsim_enter_case`，`snapshots/surface/assembled.json`、`snapshots/session/lead-short/` 与 `snapshots/session/lead-bsim-init/workspace.expected/` 无 key 刷新并通过回放测试。
- AC3: `tests/contracts/carrier-consistency.spec.ts` 落地 `PROTECTED_WRITE_FILES` ↔ `OWNERS.md` 与围栏文案自动对账、扩强封闭 `REPO_LEAK_RE`（含正反标定夹具，对 `B-*`/`D-*`/`SRC-*` 0 误报）及用户模板禁词检查。
- AC4: 常驻预算常量单一事实源驱动 `checks/gates/surface-source.ts`（`6800→6200` 且移除过时 `basis/SKILL.md` 豁免）、`tests/contracts/presets.spec.ts` 与 `checks/release/profile-smoke.ts`，`GATE_LIST` 保持 32，独立审查与 `pnpm verify:closeout` 全绿。

## Change map

- change_count: 1
- changes: agent-surface-truth-and-leak-guard
- why_this_many: 单一运行态模型可见面纠偏与防泄漏契约（跨越 `agent/orchestration` 与 `platform/host-runtime` 两个 capability，满足 <= 2 capabilities 上限），需与 `assembled.json` 及 keyless 快照原子同步。
- not_split_because: 围栏报错（`egress.ts`）、手册（`OWNERS.md` / `OPERATIONS-HITL.md`）、常驻预设（`lead/preset.patch.yml`）与契约对账测试必须同次落盘，拆分会导致中间态对账测试与快照失配。
- landing_order: agent-surface-truth-and-leak-guard

## 落地关联

- change: `agent-surface-truth-and-leak-guard` (archived 2026-12-27)
