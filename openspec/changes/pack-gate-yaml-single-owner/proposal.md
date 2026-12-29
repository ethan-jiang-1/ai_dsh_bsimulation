# Proposal: pack-gate-yaml-single-owner

## Why

第 3 轮已按缺陷类账本给 `handwritten-yaml-rewrite` 做了 `第几轮: 3 / 升格: input-space-matrix` 升格，资产是 195 行的 `tests/checks/gates/round8-pack-gate-truth.test.ts`；但 2026-12-25 同一天又开了 6 张同族 bug（BUG-1173/1174/1175/1196/1197/1198），全在 `checks/gates/pack.ts`。升格只把输入矩阵铺大，**没有删掉 317 行手写 YAML 扫描器**（`checks/gates/pack.ts:70-386`）。

实测（research evidence §3）三个合法 YAML 形状仍与宿主语义不一致：多行 flow 映射与 anchor/alias 被错杀；`"conf\u0069g"` 解码后的 config 被漏放。宿主读同一份 loader patch 用 `parseEntryYaml`（`vendor/dsh/vendor/include/src/index.ts:34-53`，`yaml` core schema + `!!js`）。**同一份 YAML 有两个 owner** —— 这就是第 4 层。

## 可观察断言

- 入口: `pnpm verify:fast` 的 pack gate（`checkPack`）与 `packages/bizsim-pack/cordis.patch.yml` 的 YAML 语义
- 看到: `checks/gates/pack.ts` 用 `yaml.parseDocument`（`schema: 'core'` + `!!js` custom tag）结构化读 patch；多行 flow / 转义 key / anchor-alias 的判定与宿主一致；同一 `config` clobber 仍按结构检出；YAML 语法错成为一条 gate error
- 反例: 新测试跑在旧扫描器上 → 多行 flow 与 anchor 被错杀、转义 key 漏放（红）；删掉 `yaml` devDependency 或恢复缩进正则 → 对应断言红

## What Changes

- 根 `package.json` 增 `yaml` devDependency，`pnpm-lock.yaml` 同步（lockfile 已有 `yaml@2.9.0/2.9.1`，不引入新包家族）。
- `checks/gates/pack.ts`：删除手写 YAML 扫描器（`stripUnquotedComment` / `splitFlowEntries` / `flowEntryKey` / `flowMapKeys` / `blockScalarHead` / `isRowLevelEntry` 与缩进 regex），改为 `yaml.parseDocument` 的结构读取；row 的定义改为结构：根数组带 `id` 的对象 = top-level row，`insert` 数组中带 `id` 的对象 = declared row，`config.plugins` 里带 `id` 的对象不是 row；后出现的 `config` 覆盖（last-wins）保留；YAML parse error / 非数组顶层 → gate error。
- 新增 `tests/checks/gates/pack-yaml-parser.test.ts`：多行 flow、转义 key、anchor-alias、结构行定义、无效 YAML；旧扫描器上红、新实现上绿。
- `probes/analyze/defect-families.json`：`handwritten-yaml-rewrite.owner` 补 `checks/gates/pack.ts`，`asset` 补 `tests/checks/gates/pack-yaml-parser.test.ts`（不改 `roundDates`）。
- 明确不做：不碰 `vendor/dsh` / `probes/eval` / oracle / legacy / product spec / prompt / skill；不新增 gate；不动 `R-003` 的包运行时依赖；不重开 Phase B–E。

## Capabilities

### New Capabilities

- none: `skip_specs: true` —— dev 侧 gate 的 YAML 解析器替换，不改产品行为

### Modified Capabilities

- none: `skip_specs: true`

## Impact

- Owner files: `checks/gates/pack.ts`, `tests/checks/gates/pack-yaml-parser.test.ts`, `package.json`, `pnpm-lock.yaml`, `probes/analyze/defect-families.json`
- Compatibility: 不改任何 schema 版本；`PINNED_LEGACY_SHA` 不动；`vendor/dsh` 不动；pack 运行时依赖不变（R-003）
- Acceptance: targeted vitest（新测试 + round8 pack-gate + framework/pack 相关）；`pnpm verify:fast`；`pnpm openspec:check`

## Decomposition

- source_issue: `2026-12-29-round4-pack-gate-yaml-single-owner`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 一处单一 owner 的 gate 解析器替换 + 它的测试与依赖登记，同一机制
- not_split_because: 依赖 / 测试 / 扫描器必须同一原子边界落地，拆开任一环都会留下红或半修复
- landing_order: 本轮唯一；Phase B–E 仍未开卡

## Change Focus

- primary owner: `checks/gates/pack.ts` 的 YAML 读取
- seam: gate
- bounded question: pack gate 能否用宿主同款的 `yaml` 解析器读 patch（结构判断），并删掉 317 行影子扫描器？
- adjacent contracts: `R-003`（pack 运行时零依赖，不触）；`R-060`（静态 Bash 仿真，无关）；`T-034`（可学习面，无关）
- evidence seam: `tests/checks/gates/pack-yaml-parser.test.ts`、`tests/checks/gates/round8-pack-gate-truth.test.ts`、`pnpm verify:fast`
- not in scope: `vendor/dsh`、`probes/eval`、oracle、legacy、product spec/prompt/skill、新 gate、Phase B–E
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/pack.ts`（dev 侧 pack gate）
- discovery entry: `pnpm verify:fast` 的 pack gate
- earliest capture layer: `tests/checks/gates/pack-yaml-parser.test.ts`（L0 checks）
