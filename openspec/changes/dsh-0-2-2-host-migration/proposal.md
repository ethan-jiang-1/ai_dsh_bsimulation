# Proposal: dsh-0-2-2-host-migration

## Why

`vendor/dsh` and the BizSim pack manifest were pinned to `dsh-v0.2.1-rc.5` (`0.5.6`), while upstream DSH and the user's global `dsh` runtime have moved to `dsh-v0.2.2-rc.5` (`9c2670d3bce5275e0d1610272958121af87787bb`). DSH `0.2.2` removes `@deepseek-ai/dsh-tool-subagent-control/list-agents`, switches subagent control and receipts to short names (`started subagent <name>`), raises `@deepseek-ai/dsh` `engines.node` to `>=24.9.0`, mounts `agent-team`/`tool-agent-team` in `dsh-base`, mounts host-level `skill-office` / `ui-agent-team` / `ui-brand-official` in `dsh-web-app`, adds `foldedReplies` to `ui-chat` Config, disables `fs-observation-policy` and `interrupt_agent` by default, and ships a native `build:artifacts` pipeline.

## 可观察断言

- 入口: `dsh --profile bizsim --from-default-profile web` + `dsh plugin --profile bizsim add file:_dist/dsh-bizsim-pack-0.6.0.tgz` + `dsh --profile bizsim`（在全局 `dsh@0.2.2-rc.5` 与隔离临时 `DSH_HOME` 下），以及 `pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:client:whole && pnpm run release:smoke`
- 看到: `0.6.0` 插件在 `DSH 0.2.2-rc.5` + `Node >=24.9.0` 上无报错安装、激活并启动 Web 首页，Lead 拥有 23 个工具（含自动挂载的 `list_agents` 与 `wait_agent`，无 `interrupt_agent`、`office_*`、`team_*`、`apply_patch`），`ExpertToolCard` 能解析 `started subagent <name>` 并打开真实子会话，空白首页与商业桌面无 `ui-agent-team`/`ui-brand-official`/`skill-office` 渗漏
- 反例: 恢复 `presets/lead/preset.patch.yml` 的 `tool-subagent-list-agents` 或撤回 `src/client/surfaces/tool-views.mjs` 的短名解析；`tests/evidence/recorded-turn-replay.e2e.mjs` 与 `tests/contracts/cockpit-expert-onboarding.spec.mjs` 必须立刻变红

## What Changes

- 将 `vendor/dsh` 通过干净上游同步升级至 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`），登记全部 7 个新 `reviewedUpgradeGuides`，并化简 `tools/dev/vendor-build.sh` 复用上游原生 `build:artifacts`（退役旧胶水 `vendor-typert-emit.mjs` / `vendor-host-bundle.config.ts`）。
- 切线发布 `0.6.0`：`engines.dsh: ">=0.2.2-rc.5 <0.3.0"`、`engines.node: ">=24.9.0"`、`peerDependencies: ">=0.2.2-rc.5"`、根 `packageManager: "pnpm@11.28.5"`，CI 全部 5 个 job 升至 `node-version: 24`，`manual-facts.mjs` 单源派生 Node 要求。
- 适配 `0.2.2` 宿主组合与预设：Lead 移除 `tool-subagent-list-agents` 并显式设 `tool-subagent-control` `interrupt: false`；`cordis.patch.yml` 禁用 `skill-office`、`ui-agent-team`、`ui-brand-official` 并跟随 `0.2.2` `fs-observation-policy` 默认关闭；`ui-chat` 守卫对齐 5 键 `Config`（含 `foldedReplies`）。
- 适配 `0.2.2` 短名子代理：`packages/bizsim-pack/src/client/surfaces/tool-views.mjs` 升级 `extractSubagentRef`（优先 `block.meta?.name` 再正则）并按 `subagentCatalog` `id || name` 解析真实子会话 UUID；补 `subagent/catalog` payload v3 兼容单测；对齐 `probes/eval/run.mjs`、`probes/session/follow-probe.mjs`、`checks/release/profile-smoke.mjs`、全量测试与快照基线。
- 明确不做：不编辑 `vendor/dsh/` 任何文件；不提供 `0.2.1` + `0.2.2` 双版本兼容（`0.5.6` 留在 `master`/tag）；不开启 `apply_patch`；不提前触发未满足的 `T-029..T-032`；不写入 `~/.dsh` 或绑定端口 `3080`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/distribution`: 更新 `engines.dsh` 至 `>=0.2.2-rc.5 <0.3.0`、`engines.node` 至 `>=24.9.0` 与版本 `0.6.0`；区分 `0.2.2` `dsh-base` 内置 `agent-team`/`tool-agent-team` 与 BizSim 自身零插入 + 禁用 `ui-agent-team` + 拒绝 `@deepseek-ai/dsh-experimental-agent-team-profile`（`agent/orchestration` 固定四专家与 `cockpit/ui` 子代理导航契约均保持现有要求，本变更以代码适配持续满足）。
- `platform/host-boundary`: 将 `vendor/dsh` 钉位升至 `dsh-v0.2.2-rc.5`（含 7 项 `reviewedUpgradeGuides`）；`ui-chat` 守卫对齐含 `foldedReplies` 的 5 键 Schema；在 `cordis.patch.yml` 以可覆写基线禁用 `skill-office`、`ui-agent-team`、`ui-brand-official` 并遵循 `0.2.2` `fs-observation-policy` 默认关闭。

## Impact

- Owner files: `vendor/MANIFEST.json`, `vendor/README.md`, `pnpm-workspace.yaml`, `package.json`, `packages/bizsim-pack/package.json`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/client/client.js`, `tools/dev/vendor-build.sh`, `tools/release/{manual-facts,export-dist}.mjs`, `checks/gates/{vendor,pack}.mjs`, `checks/release/{profile-smoke.mjs,artifact-manifest.json}`, `probes/eval/run.mjs`, `probes/session/follow-probe.mjs`, `.github/workflows/release-canary.yml`, `snapshots/{surface/assembled.json,session/lead-short/*}`, `tests/**`, `docs/**`, `_dist/安装手册.md`
- Compatibility: `0.6.0` 要求 `DSH >=0.2.2-rc.5 <0.3.0` 与 `Node >=24.9.0`；`0.5.6` 留在 `master`/tag 供 `0.2.1` 用户使用；`0.2.2` 会话目录单向升级不可回退给 `0.2.1`。
- Acceptance: `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm typecheck`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm test:mutants`, `pnpm run release:smoke`, 以及全局 `dsh@0.2.2-rc.5` 隔离安装与真实启动冒烟全绿。

## Decomposition

- source_issue: `2026-12-06-dsh-0-2-2-migration`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 宿主代际迁移（pin + engines/CI + preset/cordis/client 适配 + 构建链化简）共享同一原子生效边界，拆开会产生无法通过 verify/test 的中间半态。
- not_split_because: 无法在不移除 `tool-subagent-list-agents`、更新 `profile-smoke` 与 `ui-chat` 守卫的情况下独立提交 `vendor/dsh` `0.2.2` pin；1 个 `protected` change 承载完整跨面迁移与契约同步。
- landing_order: dsh-0-2-2-host-migration

## Change Focus

- primary owner: `vendor/MANIFEST.json`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- seam: distribution
- bounded question: 如何将 `dsh-bizsim-pack` 彻底迁移至 `dsh-v0.2.2-rc.5`（含宿主 pin、Node 24.9+、构建链、预设/组合净化、客户端短名寻址与全量测试快照），零遗留 `0.2.1` 历史尾巴且零功能损失？
- adjacent contracts: `platform/host-boundary`, `platform/distribution`, `agent/orchestration`, `cockpit/ui`
- evidence seam: `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm test:mutants`, `pnpm run release:smoke`, 全局 `dsh@0.2.2-rc.5` 隔离安装冒烟
- not in scope: 修改 `vendor/dsh/`、`0.2.1`/`0.2.2` 双版本兼容、启用 `apply_patch`、触发 `T-029..T-032`、修改 `~/.dsh` 或绑定端口 `3080`
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- approver: human: bowhead
- date: 2026-12-06
- decision: approved
- conditions: 仅在隔离分支 `upgrade/dsh-0.2.2` 推进；`vendor/dsh` 严格只读且仅干净上游同步至 `dsh-v0.2.2-rc.5`；测试资产前置保障，全量门禁与全局 `0.2.2-rc.5` 端到端冒烟全绿后呈交人审归档。
- rejected_impact: R-001, R-003, R-004, R-008, R-011, R-012, R-016, R-059

## Routing

- class: protected
- single home: `vendor/MANIFEST.json` + `packages/bizsim-pack/{package.json,cordis.patch.yml,presets/lead/preset.patch.yml,src/client/surfaces/tool-views.mjs}`
- discovery entry: `AGENTS.md` → `docs/distribution/contract.md` / `docs/distribution/pack-conformance.md`
- earliest capture layer: `pnpm verify` (`vendor`/`pack`) + `tests/contracts/*.spec.mjs` + `tests/contracts/dsh-whole-client.vitest.ts` + `tests/evidence/*.e2e.mjs` + `checks/release/profile-smoke.mjs`
