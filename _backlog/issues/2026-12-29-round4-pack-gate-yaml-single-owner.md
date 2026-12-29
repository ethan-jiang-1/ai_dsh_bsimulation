---
status: 待落地
opened: 2026-12-29
type: Task
---

# Issue: Round 4：pack gate 的 YAML 语义交还宿主，删掉 checks/gates/pack.ts 的 317 行手写扫描器

> 来源研究：[2026-12-29-what-and-eval-round4-shadow-parser](../research/2026-12-29-what-and-eval-round4-shadow-parser/README.md)（主文档 §2–§5，evidence §1–§4）。

## 问题与期望结果

`handwritten-yaml-rewrite` 在 2026-12-25 同一天复发 6 张 bug（BUG-1173/1174/1175/1196/1197/1198）：全在 `checks/gates/pack.ts`，全都走 `fix: round8-pack-gate-truth`，且都按第三轮 `第几轮: 3 / 升格: input-space-matrix`（195 行测试矩阵）升格。升格只把输入矩阵铺大，**没有删掉 317 行的影子 YAML 扫描器**（`checks/gates/pack.ts:70-386`）。

同一天还漏着三个合法 YAML 形状：多行 flow 映射与 anchor/alias 被错杀（false fail），`"conf\u0069g"` 解码后的 config 被漏放（false pass）。宿主读同一份 patch 用的是 `yaml`（core schema + `!!js`；`vendor/dsh/vendor/include/src/index.ts:34-53` 的 `parseEntryYaml`），我们却在 gate 里养了第二份 YAML 语义。

期望：**pack gate 用与宿主同形的 `yaml` 解析器读 patch（single-owner），删掉手写扫描器** —— 把「drop 了哪个 key」的断言建立在解析后的结构上，而不是缩进猜测上；合法 YAML 再换形状也不会从门缝漏掉。

## 当前情况

- HEAD `f6c06737a`；live backlog 为空；`checks/gates/pack.ts` 820 行（70–386 共 317 行扫描器）。
- 缺陷注册表 `probes/analyze/defect-families.json` 的 `handwritten-yaml-rewrite.owner` 仍指 `packages/bizsim-pack/scripts/bsim/profile-patch.ts + src/host/credentials.ts`（12-21/12-23 的旧资产），没有涵盖 `checks/gates/pack.ts` 与新测试。
- `package.json` 无 `yaml` devDependency；`pnpm-lock.yaml` 已有 `yaml@2.9.0`/`2.9.1`（transitive，非新包家族）。
- 实测三个合法形状（`runtime/tmp/round4/probe.ts`，见 research evidence §3）：`multiline-flow-preserves` → `false`（错杀）；`escaped-key-clobber` → `true`（漏放）；`anchor-alias-preserves` → `false`（错杀）。
- 未改任何代码；本轮不碰 `vendor/dsh`。

## 未决问题

- 无。只把「读 YAML」交回宿主同款 parser；不改 product spec、不改 `probes/eval`、不改 `R-003`（只约束 `packages/bizsim-pack` 的运行时依赖）。

## 下一步

1. `pnpm backlog:move 2026-12-29-round4-pack-gate-yaml-single-owner --status 待落地 --change pack-gate-yaml-single-owner`；`pnpm openspec:new pack-gate-yaml-single-owner --issue 2026-12-29-round4-pack-gate-yaml-single-owner --no-spec`（skip_specs）。
2. 先写 `tests/checks/gates/pack-yaml-parser.test.ts` 的 red（多行 flow / 转义 key / anchor-alias + 结构行定义 / 无效 YAML error），再改 `checks/gates/pack.ts` 与根 `package.json` / `pnpm-lock.yaml`，最后改 defect-family 登记。
3. 跑 targeted vitest、`pnpm verify:fast`、`pnpm openspec:check`；review → closeout → 同 sweep 归档本条研究题。

## 方案与取舍

- 已查 `openspec/rejected/` 与 `openspec/triggers.md`：`R-003` 只约束 `packages/bizsim-pack` 的运行时依赖，root devDependency `yaml` 不触；`R-060`（静态 Bash 仿真）无关；`T-034` 是可学习面文案，与本题无关。未命中禁止项。
- 取舍 A：**用 `yaml` 包 + 与宿主相同的 `schema: 'core'` + `!!js` custom tag**，不复制 `parseEntryYaml` 的实现，也不手写第二套「宿主语义」。宿主 patch 有 `!!js`（如 `standard.patch.yml` 的 `disabled: !!js`），没有 custom tag 会 parse 警告。
- 取舍 B：**结构上定义 row**：根数组里带 `id` 的对象是 top-level row；`insert` 数组里的对象是 declared row；`config.plugins` 里带 `id` 的对象不是 row。删掉 `isRowLevelEntry` 的缩进猜测。
- 取舍 C：**YAML 语法错作为 gate error**（不是裸崩，也不是静默跳过）。
- 取舍 D：**不动 `defect-class` 的升格规则**（`input-space-matrix` 在 round 3 合法是另一个治理问题），只把这一类的真实 owner 补进 `defect-families.json`。
- 不做：Phase B（裸 tool-bash / 5,079 行 shell 仿真）、Phase D（openspec.ts 2,156 行 / roundN 测试退役）、Phase E（ablate / L4）、`decode` 原语；不新增 gate；不改 product prompt/skill。

## OpenSpec 落点

- capability: none: dev 侧 gate 的 YAML 解析器替换与测试，不改产品行为（`skip_specs: true`）
- 入口: `pnpm verify:fast` 里的 pack gate（`checkPack`）；`packages/bizsim-pack/cordis.patch.yml` 的 YAML 语义
- 看到: `checks/gates/pack.ts` 用 `yaml`（schema core + `!!js`）读 patch；多行 flow / 转义 key / anchor-alias 与宿主语义一致；同一 `config` clobber 仍按结构检出；YAML 语法错成 gate error
- 反例: 新测试跑在旧扫描器上 → 多行 flow 与 anchor 被错杀、转义 key 漏放（红）；去掉 `yaml` devDependency 或恢复缩进正则 → 对应断言红
- 证据面: `tests/checks/gates/pack-yaml-parser.test.ts`（新），`tests/checks/gates/round8-pack-gate-truth.test.ts`（不改），`pnpm verify:fast`，`pnpm openspec:check`
- 明确不做: 不碰 `vendor/dsh`、`probes/eval`、oracle、legacy、product spec/prompt/skill、`R-003` 的包运行时依赖；不新增 gate；不改 pack 校验输出格式（除 YAML 语法错新增 error）

## 验收标准

- [ ] AC1: `checks/gates/pack.ts` 不再含手写 YAML 行扫描器（`stripUnquotedComment`/`splitFlowEntries`/`flowEntryKey`/`flowMapKeys`/`blockScalarHead`/`isRowLevelEntry` 及缩进 regex 删除），`collectPatchHostPackages`/`collectRowIds`/`collectRowConfigKeys`/`vendorWebRowIds`/`vendorWebRowConfigKeys` 由 `yaml.parseDocument` 的结构读取驱动（`schema: 'core'` + `!!js`）。
- [ ] AC2: 结构语义保留：top-level 行、`insert` 行（非 top-level）、`config.plugins` 的 id 不是 row、last-row-wins、只有 `sawConfig` 才替换；`tests/checks/gates/round8-pack-gate-truth.test.ts` 与所有 pack gate 测试全绿。
- [ ] AC3: 新 `tests/checks/gates/pack-yaml-parser.test.ts` 覆盖三个合法形状（多行 flow 保留 keys → ok；`"conf\u0069g"` → 检出 clobber；anchor/alias → ok）与无效 YAML → gate error；先红后绿（旧扫描器 red）。
- [ ] AC4: 根 `package.json` 增 `yaml` devDependency、`pnpm-lock.yaml` 同步；`pnpm install --frozen-lockfile` 一致；未给 `packages/bizsim-pack` 加运行时依赖（R-003）。
- [ ] AC5: `probes/analyze/defect-families.json` 的 `handwritten-yaml-rewrite` owner/asset 补入 `checks/gates/pack.ts` 与 `tests/checks/gates/pack-yaml-parser.test.ts`；不改 `roundDates`。
- [ ] AC6: `pnpm verify:fast` 与 `pnpm openspec:check` 绿；不新增 gate；`vendor/dsh` 未改；`probes/eval` 未改；研究题在 closeout 同 sweep 归档。

## Change map

- change_count: 1
- changes: pack-gate-yaml-single-owner
- why_this_many: 一处单一 owner 的 gate 解析器替换 + 它的测试与依赖登记，同一机制
- not_split_because: 依赖/测试/扫描器必须同一原子边界落地，拆开任一环都会留下红或半修复
- landing_order: 本轮唯一；Phase B–E 仍未开卡

## 落地关联

- change: `pack-gate-yaml-single-owner` (proposed)
