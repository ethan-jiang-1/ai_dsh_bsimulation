# Proposal: pack-zero-choice-lead-preset

## Why

BizSim exposes only one user-facing entry role (`lead` / `BizSim Lead`), while `analyst`, `critic`, `panelist`, and `validator` are internal depth-1 subagent orchestration presets. Currently, opening DSH under the `bizsim` profile lands users in DSH's generic `standard` coding assistant and exposes all 9 host and subagent presets via `@deepseek-ai/dsh-ui-agent-preset` (`standard▾` dropdown).

## 可观察断言

- 入口: 用户安装 `dsh-bizsim-pack` 后启动 `dsh --profile bizsim` 创建新会话的空白首屏
- 看到: 新建会话默认进入 `BizSim Lead`（`agent-preset-registry.config.default: lead`），且左下角/首屏预设选择控件（`ui-agent-preset`）默认隐藏，用户 Settings `selectedDefault` 与个人 profile patch 覆写仍优先
- 反例: 删除 `packages/bizsim-pack/cordis.patch.yml` 中 `agent-preset-registry` 或 `ui-agent-preset` 行；默认预设测试与 `dsh-bundle-composition.spec.mjs` 必须红灯失败

## What Changes

- Mount `@deepseek-ai/dsh-agent-preset-registry` (`config.default: lead`) and `@deepseek-ai/dsh-ui-agent-preset` (`disabled: true`) as overridable composition base rows in `packages/bizsim-pack/cordis.patch.yml`.
- Mirror `@deepseek-ai/dsh-agent-preset-registry` in `packages/bizsim-pack/package.json#peerDependencies` and root `package.json#devDependencies`.
- Narrow `openspec/rejected/platform.md#r-005` cleanly via `Supersedes: R-005 -> R-059` so overridable bundle-level `agent-preset-registry.config.default: lead` is permitted alongside `locale.preference: zh` and `ui-chat.transcriptView: compact`, while keeping `~/.dsh`, port `3080`, and user profile-patch mutation bans intact.
- 明确不做：不修改 `vendor/dsh/`，不写入用户 profile patch 文件，不删除内部 4 个子代理预设，不在 `QuickstartDock` 增加非 `lead` 临时引导条，也不触及桌面浏览器 UI 客户端代码。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-boundary`: add overridable bundle default `agent-preset-registry.config.default: lead` matching `@deepseek-ai/dsh-agent-preset-registry` Config schema (`default`, volatile `selectedDefault`) while user Settings and profile overrides always win.
- `platform/deployment`: extend host-only UI chrome suppression in `cordis.patch.yml` to disable `ui-agent-preset` (`disabled: true`) by default while preserving user profile-patch re-enablement and keeping all host agent presets intact.

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `package.json`, `pnpm-lock.yaml`, `openspec/rejected/platform.md`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/` (`agent-preset-default`), `tests/checks/gates/framework.test.mjs`, `docs/reference/spec-trace.md`, `docs/distribution/pack-conformance.md`, `packages/bizsim-pack/README.md`, `tools/release/export-dist.mjs`, `_dist/安装手册.md`
- Compatibility: backward-compatible; existing profiles overriding `agent-preset-registry` or `ui-agent-preset` via profile patch or Settings `selectedDefault` win unchanged; `bsim setup` / `bsim uninstall --legacy-rows` behavior unchanged.
- Acceptance: `tests/contracts/` (`agent-preset-default`), `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/checks/gates/framework.test.mjs`, `checks/release/profile-smoke.mjs`, `tests/installation/setup-doctor-boundaries.e2e.mjs`, `pnpm openspec:check`, `pnpm test`, `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-06-single-role-zero-choice-preset`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 默认预设基线与禁用预设选择下拉同属 `platform/host-boundary` + `platform/deployment` 的单一 Bundle 组合契约（`class: protected`，`Supersedes: R-005`），零客户端 UI 改动，原子落地最清晰。
- not_split_because: 单独设 `default: lead` 不隐下拉仍暴露 9 预设混排；单独隐下拉不设 `default: lead` 会让用户被锁死在 `standard` 编码助手，两者必须成对生效。
- landing_order: 1. pack-zero-choice-lead-preset

## Change Focus

- primary owner: `packages/bizsim-pack/cordis.patch.yml`
- seam: config
- bounded question: How does `dsh-bizsim-pack` launch new `bizsim` profile sessions into `lead` with zero preset selection UI while keeping `vendor/dsh` read-only and user/profile overrides supreme?
- adjacent contracts: `platform/deployment` (host chrome hiding & setup profile-patch invariance), `agent/orchestration` (Lead + 4 fixed subagent presets remain registered)
- evidence seam: real `vendor/dsh` `applyEntryPatches` bundle composition + real `AgentPresetRegistry.Config` schema import + client zero-mutation check
- not in scope: client UX v7 polish (`2026-12-06-entry-ux-and-zero-workspace-friction`), `QuickstartDock` legacy non-lead bar, `vendor/dsh` edits
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- approver: human: user
- date: 2026-12-06
- decision: approved
- conditions: keep ~/.dsh, port 3080, and user profile-patch mutation bans intact; user Settings selectedDefault and personal profile patch overrides always win
- rejected_impact: supersedes R-005

## Routing

- class: protected
- single home: `packages/bizsim-pack/cordis.patch.yml`
- discovery entry: `vendor/dsh/packages/preset/agent-preset-registry/src/index.ts`
- earliest capture layer: `tests/contracts/dsh-bundle-composition.spec.mjs` + `tests/contracts/` (`agent-preset-default`)
