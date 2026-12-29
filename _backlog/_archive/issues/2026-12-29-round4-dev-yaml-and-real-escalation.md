---
status: 已结
opened: 2026-12-29
type: Task
review: agent
reviewed: 2026-12-29
reviewer: subagent:7fe52544-0377-44ee-9e88-1abdd1a4fde6
review_note: Dual-axis subagent review APPROVED (Spec 7fe52544 + Standards b953b36d). AC1: package.json+pnpm-lock.yaml+checks/gates/yaml.ts | AC2: checks/gates/pack.ts+tests/checks/gates/pack-gate.test.ts | AC3: checks/gates/openspec.ts+tests/checks/gates/openspec-flow.test.ts | AC4: tools/backlog/defect-class.ts+openspec/methods/bug-fix.md+_backlog/AGENTS.md | AC5: probes/analyze/defect-families.json+checks/gates/hygiene.ts (ROUND_TEST_ALLOWLIST -2) | AC6: independent dual-axis subagent reviews + verify:closeout PASS (checks: 30/30 + 125/125 + docs 161/161) + frontmatter.ts untouched.
---

# Issue: Round 4 Track 1：dev 侧 YAML 单一解析器与堵死 defect-class 伪升格漏洞

> 来源研究：[2026-12-29-what-and-eval-round4-bug-engine-remediation](../../research/2026-12-29-what-and-eval-round4-bug-engine-remediation/README.md)

## 问题与期望结果

仓库治理与 dev 门禁层存在两处持续制造回归的结构性缺陷：

1. **dev 侧双影子 YAML 解析器**：`checks/gates/pack.ts`（317 行手写扫描器，2026-12-25 同日复发 6 张 bug）与 `checks/gates/openspec.ts:765-930`（166 行 `stripYamlComment`/`splitYamlFlowArray`/`decodeYamlScalar`）都在自造 YAML 语义。然而 dev 工具链不受 `R-003` 约束，且与宿主同款（`vendor/dsh/vendor/include/src/index.ts:34-53`）的 `yaml@2.9.x` 已存在于 `pnpm-lock.yaml`。
2. **`defect-class.ts` 伪升格漏洞**：`tools/backlog/defect-class.ts:645-651` 机械强制非 `mutant` 的 `升格资产` 必须匹配 `tests/` 下的测试文件（禁止指向真正消除根因的生产/门禁/工具源码），同时放行 `input-space-matrix` 在第 3、4、5 轮无限通过——直接导致热窗 65 张 bug 中 **51/65（78.5%）是第 3–5 轮复发**、**55/65（84.6%）凭 `input-space-matrix` 通关**（仅 2/65 用 `single-owner`），堆积出大量 `roundN-*` 脆测。

期望：**用唯一共享 `yaml` 解析封装接管 `pack.ts` 与 `openspec.ts` 的 YAML 读取；修复 `defect-class.ts` 封顶 `input-space-matrix` 于第 2 轮并允许结构升格指向真实生产/门禁/工具 owner 文件；在 `openspec/methods/bug-fix.md` 与 `_backlog/AGENTS.md` 固化实测失败准入门；并将两份冗余 `round8-*` 测试迁回所属主套件后从 `ROUND_TEST_ALLOWLIST` 移除。**

## 当前情况

- `checks/gates/pack.ts` 已非破坏恢复至 `f6c06737a` 工作状态；根 `package.json` 当前无 `yaml` devDependency。
- `tools/backlog/frontmatter.ts`（118 行）有意实现扁平单行 `key: value` 卡片头方言（保留键序、允许 `review_note` 等值内含未加引号冒号），不属于 YAML 1.2 影子解析器，明确排除。
- `probes/analyze/defect-families.json` 中 `handwritten-yaml-rewrite` 的 `owner` 与 `asset` 仍指向旧资产，未涵盖 `checks/gates/pack.ts`。

## 未决问题

- 无。两项机制边界、排除项与授权级别均已由 Owner 定案。

## 下一步

1. 将本卡推进至 `待落地` 后，按顺序串行执行 `pnpm openspec:new dev-yaml-single-owner --issue 2026-12-29-round4-dev-yaml-and-real-escalation --no-spec`，落地 AC1–AC3 与 `pack.ts` 相关测试迁移，经独立 subagent 审查后归档（不加 `--issue`）。
2. 再执行 `pnpm openspec:new defect-class-real-escalation --issue 2026-12-29-round4-dev-yaml-and-real-escalation --no-spec`，落地 AC4–AC5（含 round8-defect-class-truth 迁移删除），经独立 subagent 审查后关闭归档本卡。

## 方案与取舍

- 已核对 `openspec/rejected/platform.md`（`R-003` 仅约束 `packages/bizsim-pack` 运行时依赖，根 devDependency `yaml` 不触碰）、`openspec/rejected/repo.md`（`R-050` 保留不可变归档、`R-063` 推动 `roundN-*` 减量）、`openspec/triggers.md` —— 无冲突。
- **明确排除 `tools/backlog/frontmatter.ts`**：将严格 YAML 1.2 套到扁平卡片头方言会破坏包含未加引号冒号的历史与在役卡片。
- **不改 `roundDates`**：仅更新 `probes/analyze/defect-families.json` 中 `handwritten-yaml-rewrite` 的真实 `owner` 与 `asset`。

## OpenSpec 落点

- capability: none: dev 侧 gate 与 backlog 治理工具改造，不改变 shipped 产品规格（skip_specs: true）
- 入口: `pnpm verify:fast` 的 `pack` 与 `openspec` gate；`pnpm openspec:check` 中的 `classGateErrors` 缺陷类升格校验
- 看到: `checks/gates/pack.ts` 与 `checks/gates/openspec.ts` 统一改用宿主同款 `yaml`（`schema: 'core'` + `!!js` custom tag）结构化读取 `.patch.yml` 与 `.openspec.yaml`（多行 flow、`"conf\u0069g"` 转义键、anchor/alias、非法 YAML 报错全对齐）；`tools/backlog/defect-class.ts` 拒绝第 3 轮及以上的 `input-space-matrix` 且允许 `single-owner` 等升格指向生产/门禁/工具真实 owner 文件；两份 `round8-*` 测试迁回主套件并从 `ROUND_TEST_ALLOWLIST` 缩减
- 反例: 旧手写扫描器对多行 flow / anchor 错杀、对 `"conf\u0069g"` 漏放；第 3 轮 bug 卡填 `升格: input-space-matrix` 或 `升格: single-owner` 指向 `checks/gates/pack.ts` 时的旧行为反向测试均须先红后绿
- 证据面: `tests/checks/gates/`、`tests/checks/analyze/defect-class.test.ts`、`pnpm verify:fast`、`pnpm openspec:check`、`pnpm test:checks`
- 明确不做: 不碰 `vendor/dsh`、`packages/bizsim-pack/package.json` 运行时依赖（守死 `R-003`）、`tools/backlog/frontmatter.ts` 扁平卡片头方言、`probes/eval/`、产品 spec/prompt/skill；不新增 gate

## 验收标准

- [x] AC1: 根 `package.json` 增 `yaml` devDependency 并同步 `pnpm-lock.yaml`（不引入新包家族，`packages/bizsim-pack` 保持零运行时依赖 `R-003`），在 `checks/gates/` 下建立唯一共享 yaml 解析封装（`schema: 'core'` + 与 `vendor/dsh/vendor/include/src/index.ts` 同形的 `!!js` custom tag）。
- [x] AC2: `checks/gates/pack.ts` 删除全部 317 行手写 YAML 行扫描器与缩进正则，改由共享 yaml 解析器按结构读取顶层行、`insert` 行与 config keys，并将非法 YAML / 非数组顶层报为 gate error；在 `tests/checks/gates/` 新增结构化回归测试先红后绿覆盖多行 flow、unicode 转义 config key、anchor/alias、`config.plugins` 非行语义与无效 YAML。
- [x] AC3: `checks/gates/openspec.ts` 删除 `stripYamlComment` / `splitYamlFlowArray` / `decodeYamlScalar` 手写扫描器，`parseConformsTo` 改由共享 yaml 解析器驱动（保留反引号剥离与既有错误语义），`tests/checks/gates/openspec-flow.test.ts` 与 `tests/checks/openspec/archive-change.test.ts` 全绿。
- [x] AC4: `tools/backlog/defect-class.ts` 允许结构性升格（如 `single-owner` 等）将 `升格资产` 指向真实存在的生产/门禁/工具源码文件（不再强制仅限 `tests/`），并在 `actual >= 3` 时拒绝 `input-space-matrix`（封顶第 2 轮）；`openspec/methods/bug-fix.md` 与 `_backlog/AGENTS.md` 同步写入第 3 轮封顶规则与实测失败准入门（停办无实测支撑的静态猎虫波次）。
- [x] AC5: 更新 `probes/analyze/defect-families.json` 的 `handwritten-yaml-rewrite` owner/asset（不改 `roundDates`）；将原 round8-pack-gate-truth.test.ts（迁入 `tests/checks/gates/pack-gate.test.ts` 与 `tests/checks/gates/zero-approval.test.ts`）与 round8-defect-class-truth.test.ts 的独有断言迁入所属主测试文件后整文件删除，并从 `checks/gates/hygiene.ts` 的 `ROUND_TEST_ALLOWLIST` 移除（净减 2 个允许项）。
- [x] AC6: 两个 change 均通过独立 subagent 审查（触及 `checks/gates/` 与 `tools/`），`pnpm verify:fast`、`pnpm openspec:check`、`pnpm test:checks` 全绿，且 `tools/backlog/frontmatter.ts` 未被破坏。

## Change map

- change_count: 2
- changes: dev-yaml-single-owner, defect-class-real-escalation
- why_this_many: 两个独立机制且可分别原子验证与归档：1) dev 侧双影子 YAML 解析器统一收口；2) 缺陷类伪升格规则修复与实测准入门
- not_split_because: pack.ts 与 openspec.ts 共享同一份 dev yaml 解析封装与依赖升级必须同变更落地；defect-class.ts 代码、方法文档与测试迁移必须同变更对齐
- landing_order: 1) dev-yaml-single-owner → 2) defect-class-real-escalation（严格串行，先归档 1 再开 2）

## 落地关联

- change: `dev-yaml-single-owner` (archived 2026-12-29)
- change: `defect-class-real-escalation` (archived 2026-12-29)
