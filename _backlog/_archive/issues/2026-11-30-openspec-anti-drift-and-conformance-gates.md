---
status: 已结
opened: 2026-11-30
type: Task
review: agent
reviewed: 2026-11-30
reviewer: subagent:ebaca3f6-7eab-4f46-a0b9-19a4ffa6a3a3
review_note: AC1: checks/gates/openspec.mjs#isShippedPackPath + tests/checks/gates/openspec-flow.test.mjs (full package.json#files + src/client/** + client/ + pack-relative shorthand guarded; README/LICENSE/CHANGELOG and root package.json exempt); AC2: checks/gates/openspec.mjs#parseConformsTo/conformsToErrors + tools/openspec/{new-change,archive-change}.mjs + openspec/methods/bug-fix.md + openspec/AGENTS.md (54/60 lines; quote-aware YAML parsing, target resolution, and applied/archive test-evidence enforcement); AC3: checks/gates/openspec.mjs#specPollutionFindings/deltaPollutionErrors/mainSpecHealthErrors/removedRequirementErrors (spaced run_schema_version + BUG/ISSUE + checks/tests anti-pollution, 25-req/500-line ceiling with LEGACY_SPEC_RATCHET, retired-path tolerance); AC4: checks/gates/lib.mjs#discoverSpecFiles wired across checks/gates/{process,docs-links,openspec,archive-status}.mjs and tests/contracts/spec-trace.spec.mjs; AC5: pnpm test:checks, pnpm test:spec, pnpm openspec:check, and pnpm verify:fast all green.
---

# Issue: 焊死 OpenSpec 防漂移、全打包面监管、x-conforms-to 与递归嵌套能力门禁

## 问题与期望结果

`openspec/config.yaml` 仅是 prompt-time guidance，不能替代 CI 确定性拦截。当前仓库硬门禁存在 4 处结构缺口（详见研究题 [`diagnosis-and-guardrails.md`](../../research/2026-11-30-openspec-specs-truth-and-governance/diagnosis-and-guardrails.md)）：

1. [`checks/gates/openspec.mjs`](../../checks/gates/openspec.mjs) 中 `skipSpecsRuntimeErrors` 与 `isCoreImpactFile` 只拦 `packages/bizsim-pack/src/`，**彻底放行 `presets/`、`skills/`、`scaffold/`、`scripts/bsim/`、`cordis.patch.yml`**，导致改提示词/技能可悄悄跳过 OpenSpec；
2. 禁止 `src/` 用 `skip_specs: true` 与 `openspec/methods/bug-fix.md` “修 bug 不得改契约”正面打架，倒逼修 bug 的 Coding Agent 往主 Spec 塞大量微 `ADDED Requirement`；
3. 缺少自动反污染与容量门禁（主 Spec 与 Delta 出现 `BUG-`/`ISSUE-`、仓库内部 `checks/`/`tests/` 路径、低于 `compat.mjs#SUPPORTED_SCHEMA_MIN` 的死版本，以及无上限膨胀至 80+ 条）；
4. `checks/gates/{process,docs-links,openspec}.mjs` 与 `tests/contracts/spec-trace.spec.mjs` 仅按 1 层扁平目录扫描 `openspec/specs/`，无法原生支持 OpenSpec 2.1.1 的两层 `<domain>/<capability>` 嵌套模型。

期望结果：用确定性门禁把“今后不漂移、不污染、支持递归嵌套能力弹性增长”焊死，同时对尚未清洗的存量挂“只降不升”临时棘轮（确保本卡落地全绿，待 Issue 3 重基线完成后归零）。

## 当前情况

- 依赖 Issue 1（[`2026-11-30-openspec-control-plane-and-catalog.md`](2026-11-30-openspec-control-plane-and-catalog.md)，已归档）配对控制面后紧接落地。

## 未决问题

- 无未决问题。

## 下一步

1. Issue 1 归档后，将本卡转为 `待落地` 并创建 `openspec-anti-drift-and-conformance-gates`（`skip_specs: true`，因触及 `checks/gates/`，按规则走独立 `subagent` 或 `user` 评审）。

## 方案与取舍

- **以 `packages/bizsim-pack/package.json#files` 为唯一上线面事实源**：复用 `src/lib/pack-id.mjs` 或统一目录前缀解析，覆盖 `src/`、`presets/`、`scaffold/`、`scripts/`、`client/`、`cordis.patch.yml`、`locale/`、`package.json`，消除手写路径漂移。
- **使用 OpenSpec 原生静默兼容的 `x-conforms-to` 扩展键**：`.openspec.yaml` 白名单只放行 `x-*`；当 `skip_specs: true` 触碰上线打包面时，门禁要求声明 `x-conforms-to: <capability>::<existing-requirement>`（校验目标在 `openspec/specs/` 真实存在）且提供回归测试，彻底解开 `bug-fix.md` 冲突且零 CLI 警告。
- **全仓递归发现 `openspec/specs/**/spec.md`**：统一抽一个共享 helper 供 `openspec.mjs`、`process.mjs`、`docs-links.mjs`、`spec-trace.spec.mjs` 调用，提前为 Issue 3 的 5 域 17 能力两层嵌套铺平道路。
- **容量（≤25 req / ≤500 行）与反污染（禁 Bug/Issue 单号、禁仓库内部 `checks/`/`tests/` 路径、禁 `< SUPPORTED_SCHEMA_MIN` 死版本）采用“新 Delta 零容忍 + 存量显式递减棘轮”**：保证立刻止血又不阻塞当前绿灯，Issue 3 完成后把临时棘轮清零。

## 验收标准

- **AC1**：`checks/gates/openspec.mjs` 将受控上线面扩大到 `packages/bizsim-pack` 完整打包产物（含 `presets/`、`skills/`、`scaffold/`、`scripts/bsim/`、`cordis.patch.yml`、`src/`），无 `x-conforms-to` 的 `skip_specs: true` 变更触碰任意打包产物即报红。
- **AC2**：支持原生 `x-conforms-to: <capability>::<requirement>`（与 `skip_specs: true` 配合用于契约内 bugfix / 纯重构），校验目标需求真实存在；`tools/openspec/new-change.mjs` 增加 `--conforms-to` 选项；同步更新 `openspec/methods/bug-fix.md` 与 `openspec/AGENTS.md`。
- **AC3**：`checks/gates/openspec.mjs` 新增 Delta 与主 Spec 反污染检查（禁 `BUG-\d+`/`ISSUE-\d+`、禁仓库 `checks/`/`tests/` 路径、禁低于 `compat.mjs#SUPPORTED_SCHEMA_MIN` 的死版本）及单域容量红线（≤25 条 / ≤500 行，对尚未清洗的旧存量挂显式只降不升棘轮）；`removedRequirementErrors` 兼容已迁走/退役旧路径。
- **AC4**：`checks/gates/{openspec,process,docs-links}.mjs` 与 `tests/contracts/spec-trace.spec.mjs` 全部升级为递归发现 `openspec/specs/**/spec.md`，通过嵌套路径 `<domain>/<capability>` 单元测试。
- **AC5**：在 `tests/checks/gates/openspec-flow.test.mjs` 与 `tests/checks/gates/repo-gates.test.mjs` 补齐正反例测试（涵盖 `presets/` 拦截、`x-conforms-to` 合法/非法、反污染、容量上限、嵌套 capability 发现），`pnpm openspec:check`、`pnpm verify:fast`、`pnpm test` 全绿并完成独立评审。

## Change map

- change_count: 1
- changes: `openspec-anti-drift-and-conformance-gates`
- why_this_many: 全部改动聚焦于仓库 OpenSpec 门禁与嵌套扫描基础设施（`checks/gates/`、`tools/openspec/`、`tests/checks/`），构成一套闭环防线，无产品运行时行为变化（`skip_specs: true`）。
- not_split_because: 打包面扩面、合法出口 `x-conforms-to`、反污染/容量门禁与递归扫描共用同一套 spec 发现和校验函数，合并落地可一次验证闭环。
- landing_order: 1/1（Phase 1 第 2 步，紧接 Issue 1，先于 Phase 2 Issue 3）

## 落地关联

- change: `openspec-anti-drift-and-conformance-gates` (archived 2026-11-30)
