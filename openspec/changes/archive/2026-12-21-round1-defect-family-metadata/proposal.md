# Proposal: 2026-12-21-round1-defect-family-metadata

## Why

Round 1 复盘 §5.6：`probes/analyze/defect-families.json` 的 `families` 元数据只覆盖 `BUG-337..BUG-424` 的 9 个家族。Round 1 的 10 个 family 虽已通过归档卡 frontmatter 的 `family` 被 `escape-rate --families` 聚合，但每行都是裸的 `status=live owner=- label=<slug>`——没有 owner/asset/status，无法直接当下一轮探针地图。

## 可观察断言

- 入口: `pnpm probe:escape-rate -- --families`
- 看到: `pnpm probe:escape-rate -- --families --json` 里 Round 1 的 10 个 family 带账本的 label/owner/asset 与 `status=covered`；文本行带 `status=covered` 与账本 owner/asset，不再出现 `owner=-` / `status=live` / label=slug。
- 反例: 删掉 `defect-families.json` 里任一条 Round 1 family 条目，`tests/checks/analyze/escape-rate.test.ts` 的 Round 1 metadata 用例变红；恢复则绿。

## What Changes

- `probes/analyze/defect-families.json` 的 `families` 增补 Round 1 的 10 个 family 的 `label`/`owner`/`asset`/`status`（owner 取自 Round 1 change 的 Owner files，asset 取自各 family 的 `- 永久回归:`）；不改已有 `BUG-337..BUG-424` 的 `bugs` 映射，不重复 frontmatter 已有的 membership。
- 新增 `escape-rate --families` 的 Round 1 回归：真实账本上 10 个 family 的元数据完整且 report 行与账本一致；temp-root fixture 验证 label/owner/asset/status 来自账本。
- `probes/analyze/README.md` 与 `docs/engineering/dev-loop.md` 的 closeout 写明「每波结束把新 family 登记完整」。
- 明确不做：不改归档 bug 卡；不新建第二份 family 账本或 gate；不动 vendor；不改运行时行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/analyze/defect-families.json`, `tests/checks/analyze/escape-rate.test.ts`, `probes/analyze/README.md`, `docs/engineering/dev-loop.md`
- Compatibility: 只加元数据；其他未登记的旧 family 仍以裸 `live` 行可见，本 change 不强制一次补齐。
- Acceptance: `tests/checks/analyze/escape-rate.test.ts`；`pnpm probe:escape-rate -- --families`；`pnpm verify`。

## Decomposition

- source_issue: `2026-12-21-round1-defect-family-metadata`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 10 个 family 的元数据与一条 fixture 是同一账本更新。
- not_split_because: 只改账本元数据与一条验证，拆开无意义。
- landing_order: 1/1

## Change Focus

- primary owner: `probes/analyze/defect-families.json`
- seam: config
- bounded question: Round 1 的 10 个缺陷家族能否在 `escape-rate --families` 里用账本的 label/owner/asset/status 而不是裸 live 行来读？
- adjacent contracts: `probes/analyze/README.md`, `docs/engineering/dev-loop.md`
- evidence seam: `tests/checks/analyze/escape-rate.test.ts` + `pnpm probe:escape-rate -- --families`
- not in scope: `packages/bizsim-pack/`, `vendor/dsh/`, 改写归档 bug 卡, 给全部其他 family 补元数据
- triggered policies: `openspec/rejected/repo.md` R-049, R-052, R-053 (checked; no new rejected route)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/analyze/defect-families.json`
- discovery entry: `pnpm probe:escape-rate -- --families`
- earliest capture layer: `tests/checks/analyze/escape-rate.test.ts`
