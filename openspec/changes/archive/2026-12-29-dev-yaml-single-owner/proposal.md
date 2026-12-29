# Proposal: dev-yaml-single-owner

## Why

Two dev-side gates still maintain hand-written YAML shadow parsers instead of using the host's own `yaml` parser (`vendor/dsh/vendor/include/src/index.ts:34-53`, YAML 1.2 core schema + `!!js` custom tag):
1. `checks/gates/pack.ts` keeps a 317-line indentation/regex scanner that caused 6 same-day bugs (`BUG-1173..1175`, `BUG-1196..1198`) and still mis-handles legal YAML (multi-line flow mappings and anchor/alias false-fail; unicode-escaped `"conf\u0069g"` false-pass).
2. `checks/gates/openspec.ts:765-930` keeps 166 lines of custom `stripYamlComment` / `splitYamlFlowArray` / `decodeYamlScalar` code for `x-conforms-to` in `.openspec.yaml`.

Dev tooling is NOT restricted by `R-003` (which governs only `packages/bizsim-pack` runtime deps), and `yaml@2.9.0`/`2.9.1` is already present in `pnpm-lock.yaml`. This is Change 1/2 for `2026-12-29-round4-dev-yaml-and-real-escalation`.

## 可观察断言

- 入口: `pnpm verify:fast` 的 `pack` 与 `openspec` gate（`checkPack` 与 `parseConformsTo`）
- 看到: `checks/gates/pack.ts` 与 `checks/gates/openspec.ts` 统一经由 `checks/gates/yaml.ts`（`yaml.parseDocument`, `schema: 'core'` + 宿主同形 `!!js`）按结构读取 `.patch.yml` 与 `.openspec.yaml`；多行 flow、`"conf\u0069g"` 转义键、anchor/alias 与无效 YAML 的行为全部对齐宿主；冗余 `round8-pack-gate-truth` 测试迁入 `pack-gate.test.ts` 与 `zero-approval.test.ts` 并从 `ROUND_TEST_ALLOWLIST` 移除
- 反例: 在旧手写扫描器上运行 `tests/checks/gates/pack-gate.test.ts` → 多行 flow 与 anchor/alias 错杀、`"conf\u0069g"` 漏放（红）；删掉 `yaml` 依赖或恢复缩进扫描器 → 对应测试红

## What Changes

- 根 `package.json` 增 `yaml: "^2.9.0"` devDependency，同步 `pnpm-lock.yaml`（`packages/bizsim-pack/package.json` 不变）。
- 新增唯一共享 dev YAML 解析模块 `checks/gates/yaml.ts`（`parseHostYaml`, `parseHostYamlArray`, `parseYamlObject`）。
- 重写 `checks/gates/pack.ts`：删除 317 行手写 YAML 行扫描器与缩进正则，改由 `parseHostYamlArray` 结构化读取顶层行、`insert` 行、config keys 与挂载的宿主包名；YAML 语法错 / 非数组顶层报为 gate error。
- 重写 `checks/gates/openspec.ts:765-930`：删除 `stripYamlComment` / `splitYamlFlowArray` / `decodeYamlScalar`，`parseConformsTo` 改由 `parseYamlObject` 驱动（保留反引号剥离与既有语义）。
- 迁移并退役原 round8-pack-gate-truth 测试文件：8 条 `checkPack` 用例迁入 `tests/checks/gates/pack-gate.test.ts`（并增 5 条 YAML 1.2 结构回归，保留 spec-trace 引用标题），1 条 `checkZeroApproval` 用例迁入 `tests/checks/gates/zero-approval.test.ts`；删原文件并从 `checks/gates/hygiene.ts` 的 `ROUND_TEST_ALLOWLIST` 移除；同步更新 `tests/checks/README.md`、`docs/reference/spec-trace.md`、`probes/analyze/defect-families.json`（不改 `roundDates`）。
- 明确不做：不碰 `vendor/dsh`、`packages/bizsim-pack/package.json` 运行时依赖（守死 `R-003`）、`tools/backlog/frontmatter.ts` 扁平卡片头方言、`probes/eval/`、产品 spec/prompt/skill；不新增 gate；本 change 不改 `tools/backlog/defect-class.ts`（归 Change 2/2 `defect-class-real-escalation`）。

## Capabilities

### New Capabilities

- none: `skip_specs: true` — dev-side gate YAML parser consolidation, no shipped product behavior change

### Modified Capabilities

- none: `skip_specs: true`

## Impact

- Owner files: `package.json`, `pnpm-lock.yaml`, `checks/gates/yaml.ts`, `checks/gates/pack.ts`, `checks/gates/openspec.ts`, `checks/gates/hygiene.ts`, `tests/checks/gates/pack-gate.test.ts`, `tests/checks/gates/zero-approval.test.ts`, `tests/checks/gates/openspec-flow.test.ts`, `tests/checks/README.md`, `docs/reference/spec-trace.md`, `probes/analyze/defect-families.json`
- Compatibility: zero schema/version change; `packages/bizsim-pack` stays zero runtime dependencies (`R-003`); `tools/backlog/frontmatter.ts` flat card-header dialect preserved
- Acceptance: `tests/checks/gates/pack-gate.test.ts` RED→GREEN; targeted gate/archive vitest; `pnpm verify:fast`; `pnpm openspec:check`; `pnpm test:checks`; `pnpm install --frozen-lockfile`

## Decomposition

- source_issue: `2026-12-29-round4-dev-yaml-and-real-escalation`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: 两个独立机制分别原子验证与归档：1) dev 侧双影子 YAML 解析器统一收口；2) defect-class 伪升格规则修复与实测准入门
- not_split_because: `pack.ts` 与 `openspec.ts` 共享同一份 dev `yaml` 解析封装、`package.json` 依赖升级与 `round8-pack-gate-truth` 退役必须同变更原子落地
- landing_order: 1/2 `dev-yaml-single-owner` → 2/2 `defect-class-real-escalation`（串行）

## Change Focus

- primary owner: `checks/gates/yaml.ts`（唯一 dev 侧 YAML 读取入口），消费者 `checks/gates/pack.ts` 与 `checks/gates/openspec.ts`
- seam: gate
- bounded question: 用宿主同款 `yaml`（core + `!!js`）统一取代两处 dev 侧影子 YAML 扫描器，并退役 `round8-pack-gate-truth` 矩阵文件
- adjacent contracts: `R-003`（pack 运行时零依赖，不触）、`R-050`（归档不可变）、`R-063`（`roundN-*` 减量）、`tools/backlog/frontmatter.ts`（明确排除）
- evidence seam: `tests/checks/gates/pack-gate.test.ts`、`tests/checks/gates/zero-approval.test.ts`、`tests/checks/gates/openspec-flow.test.ts`、`pnpm verify:fast`
- not in scope: `vendor/dsh`, `packages/bizsim-pack/package.json`, `tools/backlog/frontmatter.ts`, `tools/backlog/defect-class.ts`（Change 2/2）, `probes/eval/`, 新 gate
- triggered policies: `openspec/policies/simple-reliable-control.md`（single owner，删影子副本）

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/yaml.ts`
- discovery entry: `pnpm verify:fast`（`pack`、`openspec` gate）
- earliest capture layer: `tests/checks/gates/pack-gate.test.ts` 与 `tests/checks/gates/openspec-flow.test.ts`（L0 checks）
