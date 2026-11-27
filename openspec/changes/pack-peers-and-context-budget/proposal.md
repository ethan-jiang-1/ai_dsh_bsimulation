# Proposal: pack-peers-and-context-budget

## Why

十三维接手评估在宿主依赖声明、常驻模型上下文治理与上游配置升级防御上识别出四项契约缺口（源单：[`2026-11-28-pack-peers-and-context-budget`](../../../_backlog/issues/2026-11-28-pack-peers-and-context-budget.md)）：
1. `packages/bizsim-pack/package.json#peerDependencies` 漏列补丁实际挂载的 `@deepseek-ai/dsh-tool-subagent-control` 与 `@deepseek-ai/dsh-client-locale`，却残留已不再挂载的 `@deepseek-ai/dsh-agent-preset-registry`；`checks/gates/pack.mjs` 仅硬编码检查 3 个包名。
2. 根 `package.json#devDependencies` 仍包含已退役的 `@deepseek-ai/dsh-experimental-agent-team` 与 `@deepseek-ai/dsh-experimental-tool-agent-team`，且未以 `workspace:*` 完整镜像 `peerDependencies` 与 `dsh.client.inject`。
3. `presets/lead/preset.patch.yml` 的常驻 `persona.prefix` 重复阐述案件手册 `scaffold/AGENTS.md` 与按需技能正文的细则，且缺少对组装表面 `sizes` 的常驻字节预算硬上限；`packages/bizsim-pack/README.md` 亦缺少常驻/按需分层说明并残留 `rc.3` 过期基线字样。
4. `cordis.patch.yml` 使用 `- id: locale` 整行覆盖设置中文默认偏好，但缺少对上游 `@deepseek-ai/dsh-client-locale` 真实 `Config` Schema 字段集合的守卫。

## 可观察断言

- 入口: `pnpm verify`（`pack` 与 `pack-install` 门禁）及 `pnpm surface:record`
- 看到: `peerDependencies` 与补丁引用包集合 1:1 对齐，根 `devDependencies` 完整镜像宿主包且无退役 Agent Teams 包，常驻补丁与技能目录字节数受硬上限约束，且 `locale` 整行覆盖受上游真实 `Config` Schema 守卫。
- 反例: 从 `packages/bizsim-pack/package.json#peerDependencies` 删除 `@deepseek-ai/dsh-tool-subagent-control` 或向根 `devDependencies` 加回 `@deepseek-ai/dsh-experimental-agent-team`，`checkPack` 必须立即报红。

## What Changes

- 修正 `packages/bizsim-pack/package.json#peerDependencies` 与根 `package.json#devDependencies`（并更新 `pnpm-lock.yaml`），在 `checks/gates/pack.mjs` 动态提取 `dsh.bundle.patch` 引用的 `@deepseek-ai/*` 根包名做 1:1 双向校验与根开发依赖镜像检查。
- 精简 `packages/bizsim-pack/presets/lead/preset.patch.yml` 中与 `scaffold/AGENTS.md` 及技能正文重复的叙述（保留入案前 `start`/H0、`create_goal`/`update_goal`、一检查点一卡、固定四角色子代理、独立 `validator` 与交付语言规则），在 `tests/contracts/presets.spec.mjs` 与 `checks/release/profile-smoke.mjs` 增加常驻字节上限断言，并刷新 `snapshots/surface/assembled.json`。
- 在 `tests/contracts/locale-default.spec.mjs` 直接导入 `@deepseek-ai/dsh-client-locale` 的 `Config` Schema，断言字段集精确为 `['preference']`；更新 `packages/bizsim-pack/README.md` 补充常驻/按需上下文分层说明并将 `rc.3` 修正为 `rc.5`。
- 明确不做：不改变五角色拓扑、技能名称或案件门禁规则；不修改 `vendor/dsh` 子模块。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `distribution`: 新增补丁引用与 `peerDependencies` / 根 `devDependencies` 精确镜像要求，以及预设常驻补丁与技能目录字节预算硬上限要求。
- `host-boundary`: 扩展 `The bundle defaults the GUI to Chinese` 要求，规定 `cordis.patch.yml` 的 `- id: locale` 整行覆盖必须与上游 `@deepseek-ai/dsh-client-locale` 真实 `Config` 字段集合保持一致。

## Impact

- Owner files: `packages/bizsim-pack/package.json`, `package.json`, `pnpm-lock.yaml`, `checks/gates/pack.mjs`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/README.md`, `checks/release/profile-smoke.mjs`, `snapshots/surface/assembled.json`, `_dist/安装手册.md`, `checks/release/artifact-manifest.json`, `docs/reference/spec-trace.md`
- Compatibility: 仅收敛依赖元数据与精简常驻提示词冗余文字；`run_schema_version` 与既有案件兼容性不变，并同步运行 `pnpm export-dist` 刷新分发产物摘要与安装手册。
- Acceptance: `pnpm verify`、`pnpm test:spec`、`pnpm test:checks` 与 `pnpm surface:record` 全绿。

## Decomposition

- source_issue: 2026-11-28-pack-peers-and-context-budget
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 包清单依赖镜像、`locale` 上游 Schema 守卫与预设常驻字节预算共享同一套包清单与补丁表面，合并为 1 个契约变更统一收敛。
- not_split_because: `locale-default.spec.mjs` 直接导入 `@deepseek-ai/dsh-client-locale` 依赖根 `package.json#devDependencies` 同批补齐该工作区包，且补丁修改需一次性录制 `snapshots/surface/assembled.json`。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/package.json`, `checks/gates/pack.mjs`, `packages/bizsim-pack/presets/lead/preset.patch.yml`
- seam: gate
- bounded question: 如何用机器门禁锁死插件对宿主包的精确依赖边界、上游 `locale` 配置兼容性以及模型首轮常驻上下文体积上限？
- adjacent contracts: `checks/release/profile-smoke.mjs`, `tools/evidence/surface.mjs`, `docs/distribution/pack-conformance.md`
- evidence seam: `tests/checks/gates/framework.test.mjs`, `tests/contracts/presets.spec.mjs`, `tests/contracts/locale-default.spec.mjs`
- not in scope: 凭据继承容错与 `bsim doctor` 检查项重构（下一波）、客户端打包器迁移（第四波）
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/package.json`, `checks/gates/pack.mjs`, `packages/bizsim-pack/README.md`
- discovery entry: `pnpm verify`, `docs/reference/spec-trace.md`
- earliest capture layer: `tests/checks/gates/framework.test.mjs`, `tests/contracts/presets.spec.mjs`, `tests/contracts/locale-default.spec.mjs`
