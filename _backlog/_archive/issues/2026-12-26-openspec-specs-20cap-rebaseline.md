---
status: 已结
opened: 2026-12-26
type: Task
review: user
reviewed: 2026-12-26
reviewer: human:bowhead
review_note: User approved 5-domain 20-capability controlled rebaseline. AC1: openspec/specs/ (20 caps, 164 reqs <= 13/25, cockpit/ui removed, 274/274 scenarios intact); AC2: openspec/CAPABILITIES.md, docs/reference/spec-trace.md, CHARTER.md, openspec/changes/archive/STATUS.md, 6待落地 cards; AC3: runtime/reports/verify/2026-12-26T07-43-49-708Z.json (32/32 PASS, 0 warnings), openspec validate --specs --strict (20/20), test:spec 187/187, test:checks 119/119, zero packages/bizsim-pack or vendor/dsh diffs; AC4: auditor subagent:1f547601-d7fe-4c50-be1c-14fec0491806 VERDICT APPROVED on c9c60b74.
---

# Issue: OpenSpec 规格体系长线 Controlled Rebaseline（5 域 / 20 Capability）

## 问题与期望结果

自 `2026-11-30` 重基线（`04611805`，5 域 / 17 capability / 138 条需求）以来，主规格已增至 17 个 capability / 179 条需求（`2,322` 行），触发了 [triggers.md](../../openspec/triggers.md) 的 `T-028` 体检线：
1. `platform/host-boundary` 达 `22/25` 条（且自 11-30 累积 15 次变更），混装了静态/启动期宿主边界、6 条碎片 `cordis.patch.yml` 开关与运行期安全围栏/工具/熔断/锚点/回执；
2. `cockpit/ui` 达 `18/25` 条（`28.4 KB`，自 11-30 累积 16 次变更），且后续待落地卡 `01`/`05`/`06`/`07` 仍有 6 个变更会集中压入；
3. `run/protocol`（18 条）与 `agent/orchestration`（15 条）存在可无损合并的碎片需求；
4. 存在 4 处跨 capability 历史串门：`platform/deployment` #14（23 条 chrome 开关）、`artifacts/basis` #9（`restricted` shell 围栏）、`run/gates` #14（同构仿真方法注册表与 v12 `state.simulation`）、`run/protocol` #18（`archive`/`restore`/`purge` 持锁搬移）。

期望结果：在 `openspec/changes/` 零活跃变更的前提下，严格按 [CAPABILITIES.md](../../openspec/CAPABILITIES.md) 的 9 步 Controlled Rebaseline 清单执行一次**零运行时代码改动**的长线重基线（`17 → 20` capabilities，`179 → 164` requirements，所有 capability `<= 13/25`），无损归位 4 处串门，并同步 Catalog、`spec-trace.md`、`CHARTER.md`、架构文档、驳回卷、`STATUS.md` 与 6 张受影响待落地卡。

## 当前情况

- `ingest-coverage-contract`（卡 `01` 1/3）已归档至 `b9e09a30`，`openspec/changes/` 已清零；归档热窗已由 `f6d0d229` 完成 `pnpm openspec:gc --apply`（`openspec:check` 0 warnings）。
- 用户已在当前会话明确批准按长线 5 域 / 20 Capability 蓝图打整（`class: protected`），完成后交用户做 `review: user` 终审归档。

## 未决问题

- 无（方案与次序已由用户明确批准；仅归档前需人类 `review: user` 终审）。

## 下一步

通过 `pnpm backlog:move` 移至 `待落地`，创建 `class: protected` 变更 `openspec-specs-20cap-rebaseline`（`--no-spec`），完成 20 个 capability 重建与全量门禁/测试及独立 `research` subagent 无损审计后，呈请用户 `review: user` 归档。

## 方案与取舍

- **两处外科拆分 + 三处原地瘦身 + 四处串门归位**（零新增域，严守 [R-048](../../openspec/rejected/repo.md#r-048)）：
  - `platform/host-boundary`（22 → 10）+ 新建 `platform/host-runtime`（8，吸收运行期服务/工具/围栏/锚点/熔断/`present` 回执/零审批与收回 `artifacts/basis` #9）；合并 6+1 条 `cordis.patch.yml` 开关为 2 条内聚需求；`platform/deployment` 移出 #14（14 → 13）；
  - 拆分 `cockpit/ui`（18）→ `cockpit/workspace-ui`（7）+ `cockpit/live-ui`（5）+ `cockpit/decision-ui`（6），删除 `openspec/specs/cockpit/ui/`；`cockpit/projection` 合并 2 条 `intake/import`（14 → 13）；
  - `run/protocol`（18 → 12，合并 #5–#13 并移出 #18 至 `run/lifecycle` #7）、`run/gates`（14 → 13，移出 #14 至 `artifacts/scenarios`）、`artifacts/basis`（9 → 8）、`artifacts/scenarios`（5 → 6）、`agent/orchestration`（15 → 13，合并 #6→#2、#10→#1）。
- **防反弹纪律**：在 `CAPABILITIES.md` 固化开关默认 `MODIFIED`、18 条软体检线与未来两个自然扩张锚点（`run/ingest`、`agent/evaluation`）。
- **禁区核对**：严守 [R-001](../../openspec/rejected/platform.md#r-001)、[R-048](../../openspec/rejected/repo.md#r-048)、[R-049](../../openspec/rejected/repo.md#r-049)、[R-058](../../openspec/rejected/repo.md#r-058)；零运行时文件改动。

## OpenSpec 落点

- capability: `openspec/specs/`, `openspec/CAPABILITIES.md`, `docs/reference/spec-trace.md`, `CHARTER.md`
- 入口: `openspec list --specs --json`、`openspec validate --specs --strict`、`pnpm openspec:check`、`pnpm verify --strict-warnings`
- 看到: `openspec/specs/` 精准包含 5 域 20 个 capability（164 条需求，全员 `<= 13/25`，`cockpit/ui` 已移除）；`CAPABILITIES.md` 与 `spec-trace.md` 1:1 严格对齐；6 张受影响待落地卡落点同步完成；零 `packages/bizsim-pack/` 与 `vendor/dsh/` 改动
- 反例: 出现 `cockpit/ui` 残留或扁平路径；任一需求正文 > 500 字符或任一 `spec-trace.md` 测试标题失配；`CHARTER.md` 超 135 行；规范文档泄露静态数量词触发 `doc-contract.spec.ts` 失败；出现任何运行时代码 diff
- 证据面: `openspec list --specs --json`、`openspec validate --specs --strict`、`pnpm openspec:check`、`pnpm verify --strict-warnings`、`pnpm test:spec`、`pnpm test:checks`、`pnpm test:e2e`、独立 `research` subagent 无损审计
- 明确不做: 不改 `packages/bizsim-pack/` 下任何文件、不改 `vendor/dsh/`、不改产品运行时行为、不提前新增 `run/ingest` 或 `agent/evaluation` 空壳、不在本次归档中跳过人类 `review: user`

## 验收标准

- **AC1**：`openspec/specs/` 重建为 5 域 20 个 capability（164 条需求，全部 `<= 13/25`，每条正文 `<= 500` 字符），4 处串门全部归位，`openspec/specs/cockpit/ui/` 已彻底移除，所有存活场景与不变量无损保留。
- **AC2**：`openspec/CAPABILITIES.md`（含三条防反弹纪律）、`docs/reference/spec-trace.md`（164 条 1:1 精确标题）、`CHARTER.md`（`<= 135` 行）、`docs/architecture/{cockpit,overview}.md`、`openspec/rejected/{cockpit,platform}.md`、`openspec/changes/archive/STATUS.md` 与 6 张受影响待落地卡全部同步完成。
- **AC3**：`openspec validate --specs --strict`、`pnpm openspec:check`（0 warnings）、`pnpm verify --strict-warnings`（32/32 PASS，0 warnings）与 `pnpm test:spec` / `test:checks` / `test:e2e` 全绿；`git diff` 零 `packages/bizsim-pack/` 与 `vendor/dsh/` 改动。
- **AC4**：独立 `research` subagent 完成无损映射审计并给出 `VERDICT: APPROVED`；提交后等待人类 `review: user` 确认再归档。

## Change map

- change_count: 1
- changes: openspec-specs-20cap-rebaseline
- why_this_many: 按 `CAPABILITIES.md` Controlled Rebaseline 纪律，路径拆分/迁移动作、Catalog、`spec-trace.md`、文档与锚点必须在 1 个原子 `class: protected` 变更内完成，避免半旧半新断裂态。
- not_split_because: spec 路径、Catalog 1:1、spec-trace 1:1 和文档链接互为不变量。
- landing_order: 1/1

## 落地关联

- change: `openspec-specs-20cap-rebaseline` (archived 2026-12-26)
