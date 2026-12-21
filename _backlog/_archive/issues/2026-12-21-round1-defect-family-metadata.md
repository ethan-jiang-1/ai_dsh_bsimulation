---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-21
reviewer: subagent:reviewer-family-metadata
review_note: 独立 review subagent:reviewer-family-metadata APPROVED (no blocking findings; 5 wording/owner-scope nits fixed); acceptance evidence itemized in 落地关联
---

# Issue: 给 Round 1 的 10 个缺陷家族补 owner/asset/status 元数据

## 问题与期望结果

`probes/analyze/defect-families.json` 的 scope 仍是 `BUG-337..BUG-424`（9 个 family 有 owner/asset/status 元数据）。Round 1 的 10 个 family 已经通过卡片 frontmatter 的 `family` 被 `escape-rate --families` 读到，但只是 `live`、`owner: -`、`label` 等于 slug 的裸条目，`firstAsset` 也只能从永久回归推。缺的是这些新家族的 owner、asset、status 元数据，以及「每波结束把家族登记完整」的结账动作；否则 `--families` 只能列名字，无法直接当下一轮探针地图。

期望：把 BUG-810–856 的 10 个 family 补进 `defect-families.json` 的 `families` 元数据（不改已有 337–424 的 bugs 映射，也不必重复 frontmatter 已有的 membership）；补一条 `escape-rate --families` 的 Round 1 fixture，确认 label/owner/asset 取自账本且不会出现裸 `live`。

这是 [Round 1 复盘](../../_archive/research/2026-12-20-round1-retro-early-prevention/README.md) §5.6 的候选。

## 当前情况

- `probes/analyze/defect-families.json`：`scope` = `BUG-337..BUG-424 (2026-12-02 exploratory wave + R1/R2 fix waves)`；`families` 有 9 条，不含 Round 1 的 10 个 slug：`host-tool-guard-boundary`、`artifact-grammar-gate-integrity`、`protocol-evidence-integrity`、`cli-deployment-trace-integrity`、`bounded-untrusted-parsing`、`cockpit-projection-truth`、`untrusted-case-containment`、`host-role-isolation-boundary`、`cockpit-route-input-boundary`、`numeric-kernel-conformance`。
- `escape-rate --families` 也读卡片 frontmatter 的 `family`，所以这些家族以裸 `live` 出现（`owner: -`，`label` = slug）。
- 没有「每波结束把家族登记完整」的 closeout 步骤/检查。

## 未决问题

1. 每个家族的 owner/asset 从哪里取？从该家族已归档卡的 `永久回归` 与修改文件推导，再由 reviewer 校对。
2. status 用什么值（已有 `seeded` / `covered`）？按已有家族的口径统一。
3. 是否加一条 gate 防止未来新 `family` 只以裸 `live` 出现？研究说「补一条 `escape-rate --families` 的 Round 1 fixture」；是否额外加 closeout 检查，留给 change 决定。

## 下一步

1. 读 `probes/analyze/defect-families.json` 与 `escape-rate --families` 的输出，确定裸条目的确切形状。
2. 为 10 个 family 补 `label` / `owner` / `asset` / `status`，不改 `bugs` 映射。
3. 补 Round 1 fixture 测试，断言不出现裸 `live`。
4. 在相关文档 / closeout 步骤里写明「每波结束登记新 family」。
5. 跑 `pnpm verify` / `pnpm test:spec` / 相应 checks。

## 方案与取舍

已查 `openspec/rejected/repo.md`：R-049（1 change）、R-052（公开 seam 证明）、R-053（不放松 baseline）。不改已有 bugs 映射（不重写历史），不新建第二份 family 账本，不重复 frontmatter 的 membership。

## 验收标准

- AC1: `probes/analyze/defect-families.json` 的 `families` 含 Round 1 的 10 个 family，每条有非空 `label` / `owner` / `asset` / `status`；已有 337–424 的 `bugs` 映射不变。
- AC2: 新增 `escape-rate --families` 的 Round 1 fixture/测试，断言 Round 1 家族不再以裸 `live` / `owner: -` 出现，且 label/owner/asset 来自账本。
- AC3: 写明「每波结束把新 family 登记完整」的结账动作（docs / closeout 步骤）。
- AC4: `pnpm verify` / `pnpm test:spec` 与相关 checks PASS；无 vendor 改动。

## Change map

- change_count: 1
- changes: 2026-12-21-round1-defect-family-metadata
- why_this_many: 10 个 family 的元数据与一条 fixture 是同一账本更新，不拆。
- not_split_because: 只改账本元数据与一条验证，拆开无意义。
- landing_order: 1/1

## 落地关联

- change: `2026-12-21-round1-defect-family-metadata` (archived 2026-12-21)
- AC1: `probes/analyze/defect-families.json` families 增补 Round 1 的 10 个 family 的 label/owner/asset/status（`bugs` 映射不变）；`tests/checks/analyze/escape-rate.test.ts` 的 Round 1 metadata 用例断言 10 条完整且 report 行与账本一致。
- AC2: `tests/checks/analyze/escape-rate.test.ts` 新增 Round 1 ledger metadata + temp-root fixture；删除 `host-tool-guard-boundary` 条目时新用例红（`missing ledger metadata for Round 1 family host-tool-guard-boundary`），恢复后 7/7 绿。
- AC3: `probes/analyze/README.md` 与 `docs/engineering/dev-loop.md` Closeout 写明「每波结束把新 family 登记完整」。
- AC4: `pnpm verify` 32 gates PASS；`pnpm test:checks` 104 files / 862 tests；`pnpm test:spec` 156 files / 1584 tests；无 vendor 改动。
