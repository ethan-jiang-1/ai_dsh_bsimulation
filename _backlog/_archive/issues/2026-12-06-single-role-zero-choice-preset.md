---
status: 已结
opened: 2026-12-06
type: Feature
review: user
reviewed: 2026-12-06
reviewer: human: user
review_note: AC1: packages/bizsim-pack/cordis.patch.yml + packages/bizsim-pack/package.json + package.json + pnpm-lock.yaml; AC2: openspec/rejected/platform.md (R-059 supersedes R-005); AC3: tests/contracts/agent-preset-default.spec.mjs + tests/contracts/dsh-bundle-composition.spec.mjs; AC4: tests/checks/gates/framework.test.mjs + checks/release/profile-smoke.mjs + tests/installation/setup-doctor-boundaries.e2e.mjs; AC5: docs/reference/spec-trace.md + docs/distribution/pack-conformance.md + packages/bizsim-pack/README.md + tools/release/export-dist.mjs + _dist/安装手册.md + pnpm verify --strict-warnings + pnpm test PASS
---

# Issue: 单角色零选择预设：默认直进 BizSim Lead 并隐藏预设下拉

## 问题与期望结果

源于已定性研究 [2026-12-06-single-role-preset-surface](../research/2026-12-06-single-role-preset-surface/README.md)：BizSim 面向最终用户只有唯一入口角色（`lead` / `BizSim Lead`），`analyst` / `critic` / `panelist` / `validator` 仅作内部 Depth-1 子代理编排使用。但当前 `bizsim` profile 打开后默认落入 DSH 通用编码助手 `standard`，且左下角 `@deepseek-ai/dsh-ui-agent-preset` 混合暴露 9 个宿主 + 内部子代理预设，导致普通商业用户既可能未选对角色，又必须面对本不存在的前台角色选择负担。

期望结果：在零改 `vendor/dsh/` 与零客户端 UI 自建的前提下落地「彻底零选择（Zero-Choice）」预设体验——新建会话默认即为 `BizSim Lead`，`@deepseek-ai/dsh-ui-agent-preset` 在 `bizsim` profile 默认隐藏，Host 仍保留全部 9 个预设供内部编排与外部 profile 使用，且用户 Settings `selectedDefault` 与个人 profile patch 覆写始终优先。

## 当前情况

- `packages/bizsim-pack/cordis.patch.yml` 尚未挂载 `@deepseek-ai/dsh-agent-preset-registry`（未声明默认 `lead`）也未配置 `@deepseek-ai/dsh-ui-agent-preset`（`disabled: true`）。
- [openspec/rejected/platform.md](../../openspec/rejected/platform.md#r-005)（`R-005`，`class: protected`）目前一并禁止在组合层设置默认预设，需按规范 `Supersedes: R-005` 流程收窄为允许 Bundle 组合声明可被个人配置覆写的默认预设。
- [tests/checks/gates/framework.test.mjs](../../tests/checks/gates/framework.test.mjs#L35-L40) 当前借用 `@deepseek-ai/dsh-agent-preset-registry` 作为「未挂载 peer」负向夹具，挂载后需切换为另一未挂载 peer 包名。
- [checks/release/profile-smoke.mjs](../../checks/release/profile-smoke.mjs#L210) 与 [tests/installation/setup-doctor-boundaries.e2e.mjs](../../tests/installation/setup-doctor-boundaries.e2e.mjs#L66) 仅断言 `default: lead` 不得出现在**用户 profile patch** 中，与写入 `cordis.patch.yml` 的 Bundle 组合基线正交不冲突。

## 未决问题

- none（用户已明确采纳「方案 1 彻底零选择」；`待落地` 不代表 `protected` 授权，待开立 `pack-zero-choice-lead-preset` 时随 proposal 走规范 `Supersedes: R-005` 人类审批）。

## 下一步

通过 `pnpm openspec:new pack-zero-choice-lead-preset --issue 2026-12-06-single-role-zero-choice-preset --domain platform` 开立 `class: protected` 变更，完成 `Supersedes: R-005 -> R-059` 审批、实施、验证与归档，随后顺接推进 Issue 2（[2026-12-06-entry-ux-and-zero-workspace-friction](2026-12-06-entry-ux-and-zero-workspace-friction.md)）。

## 方案与取舍

已排查 `openspec/rejected/`（`platform.md` / `cockpit.md`）与 [openspec/triggers.md](../../openspec/triggers.md)：

- **严守 `R-001`**：`vendor/dsh/` 保持绝对只读，不改宿主 Preset 组件或配置 Schema。
- **严守 `R-003`**：不引入任何第三方运行时 npm 依赖，按 `pack-conformance` 在 `packages/bizsim-pack/package.json` 与根 `package.json` 镜像公开 `peerDependencies`。
- **规范收窄 `R-005 -> R-059`（`Supersedes: R-005`）**：严格保留禁写 `~/.dsh`、禁占开发端口 `3080`、禁改用户 profile patch 与用户 Settings `selectedDefault` / 个人 profile patch 优先覆盖权；仅允许 `packages/bizsim-pack/cordis.patch.yml` 声明可覆写的 Bundle 默认基线 `agent-preset-registry.config.default: lead`（与现行 `locale.preference: zh`、`ui-chat: compact` 同等组合地位）。
- **严守 `R-038` 与 `R-049`**：不自建客户端预设选择器；单变更限定于 `platform/host-boundary` + `platform/deployment`（<= 2 能力域）。
- **不加 `QuickstartDock` 遗留非 `lead` 提示条**：保持 `tests/contracts/cockpit-expert-onboarding.spec.mjs` 的 4 重隔离守卫与 Issue 1 零客户端 UI 耦合的纯平台组合边界；用户点击 `+ 新会话` 或新建案件即可自动进入 `BizSim Lead`。
- **`openspec/triggers.md`**：当前无触发项命中本卡范围。

## 验收标准

- AC1: `packages/bizsim-pack/cordis.patch.yml` 挂载 `@deepseek-ai/dsh-agent-preset-registry`（`default: lead`）并声明 `@deepseek-ai/dsh-ui-agent-preset`（`disabled: true`），`packages/bizsim-pack/package.json` 与根 `package.json` 按 `pack-conformance` 镜像对应 `peerDependencies`，且 `vendor/dsh/` 零改动。
- AC2: `openspec/rejected/platform.md` 按规范登记 `R-059`（`Supersedes: R-005`），明确允许 Bundle 组合基线声明可覆写的 `default: lead`，同时保留禁写 `~/.dsh`、禁占 `3080`、禁改用户 profile patch 与用户 Settings/profile patch 优先生效边界。
- AC3: 在 `tests/contracts/` 新增默认预设契约用例（`agent-preset-default`）并更新 `tests/contracts/dsh-bundle-composition.spec.mjs`，验证组合默认解析为 `lead`、`ui-agent-preset` 禁用、全部 9 项预设仍可供内部子代理调度，且用户 `selectedDefault` 与 profile patch 覆写始终优先于 Bundle 默认值。
- AC4: 更新 `tests/checks/gates/framework.test.mjs` 的未挂载 peer 负向夹具（改用另一未挂载 peer 包名），且 `checks/release/profile-smoke.mjs` 与 `tests/installation/setup-doctor-boundaries.e2e.mjs` 保持通过。
- AC5: 同步 `docs/reference/spec-trace.md`、`docs/distribution/pack-conformance.md`、`packages/bizsim-pack/README.md`、`tools/release/export-dist.mjs` 与 `_dist/安装手册.md`；`pnpm verify --strict-warnings`、`pnpm test`、`pnpm openspec:check` 全绿并完成 `protected` 要求的 `review: user` 复核。

## Change map
- change_count: 1
- changes: pack-zero-choice-lead-preset
- why_this_many: 默认预设基线与禁用预设选择下拉同属 `platform/host-boundary` + `platform/deployment` 的单一 Bundle 组合契约（`class: protected`，`Supersedes: R-005`），零客户端 UI 改动，原子落地最清晰。
- not_split_because: 单独设 `default: lead` 不隐下拉仍暴露 9 预设混排；单独隐下拉不设 `default: lead` 会让用户被锁死在 `standard` 编码助手，两者必须成对生效。
- landing_order: 1. pack-zero-choice-lead-preset

## 落地关联

- change: `pack-zero-choice-lead-preset` (archived 2026-12-06)
