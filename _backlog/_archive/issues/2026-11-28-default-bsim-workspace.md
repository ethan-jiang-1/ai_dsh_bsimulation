---
status: 已结
opened: 2026-11-28
type: Feature
review: agent
reviewed: 2026-11-28
reviewer: subagent:1e098411-01b7-46c6-bd5e-d11961352b16
review_note: AC1: tests/lib/host/host-default-workspace.spec.mjs + tools/dev/gui.sh + live dev GUI 3132; AC2: tests/contracts/cockpit-settings-client.spec.mjs + live /bizsim/run-settings on default-bsim-workspace; AC3: tests/contracts/cockpit-settings-client.spec.mjs + tests/contracts/cockpit-cases-client.spec.mjs; AC4: vendor gate PASS (zero edits in vendor/dsh/); triggers T-001..T-024 scanned, none fire.
---

# Issue: 使用独立的 default-bsim-workspace 替代落入通用 default-workspace

## 问题与期望结果

用户在 2026-11-28 实测 BizSim 插件并检查最终落盘的工作区后反馈：`default-workspace` 名字不好，因为 BizSim 是一个带有专属 `runs/`、`.desk/` 及推演状态的特殊产品工作区，使用独立的 `default-bsim-workspace` 会清晰得多。

期望结果：
1. BizSim 默认启动或初始化默认工作区时，使用专用目录名 `default-bsim-workspace`（例如 `<Documents>/deepseek-harness/default-bsim-workspace` 或与 `bsim setup` / `bsim start` 对齐的默认路径），与 DSH 通用的 `default-workspace` 隔离，不再把 BizSim 的 `runs/` 混入被其他测试/历史实验污染过的 DSH 通用默认工作区。
2. 在 `default-bsim-workspace` 中，`/bizsim/run-settings`（配置持久化与界面语言 `locale` handoff 到 `<workspace>/runs/_run-settings.json`）与 Cockpit 左侧/右侧面板都能正常读写，不会触发 `dsh-default-workspace` 拒写逻辑。
3. 严格遵守 `vendor/dsh` 只读铁律（CHARTER §1）：若需要宿主层支持按 profile 定制默认工作区名称，应在 pack 侧先行隔离或向宿主记录扩展需求，不得修改 `vendor/dsh/`。

## 当前情况

1. **真实落盘现状（2026-11-28 实跑 `case-overseas-expansion` 观察）**：
   - 使用 `pnpm dev:gui`（`tools/dev/gui.sh`，`DSH_HOME=runtime/harness-home`）启动后，`runtime/harness-home/storages/workspace.json` 中记录的默认工作区为 `~/Documents/deepseek-harness/default-workspace`（`title: "default-workspace"`，由 DSH 宿主只读常量 `DEFAULT_WORKSPACE_DIRECTORY = 'default-workspace'` 在 `vendor/dsh/packages/api/workspace-controller/src/default-workspace.ts` 生成）。
   - 该目录此前已积累了 2026-10-01 的无关历史遗留文件：`2026-10-01-9月签单放缓-CFO一页备忘录.md`、`unit-economics-model.py`、`.desk/state.json`。
   - 本轮用户在 2026-11-28 发起新市场扩张推演（Lead 会话 `session-<redacted>`），由于没有现成 BP，Lead 直接读取了上述 10 月份遗留文件和 `.desk/state.json` 拼合 `input/BP.md`（`runs/case-overseas-expansion`），导致 11 月 28 日完成的简报里 90 天动作与缺口截止日全部继承了早已过期的 2026 年 10 月日期（`2026-10-10`、`2026-10-15`、`2026-10-17`、`2026-11-15`）。
2. **BizSim 自身的逻辑矛盾（`dsh-default-workspace` 特判）**：
   - `packages/bizsim-pack/src/cockpit/routes.mjs` 中的 `isDocumentsDefaultWorkspace` / `isDshDefaultWorkspace` 与 `runSettingsRoute` 将 `<Documents>/deepseek-harness/default-workspace` 视为“DSH 内部默认工作区”，在 `GET /bizsim/run-settings?workspace=...` 时直接返回 `{"settings":null,"code":"dsh-default-workspace"}`，且 `packages/bizsim-pack/src/client/settings.mjs` 据此标为 `unavailable` 不允许保存运行设置或同步界面语言。
   - 实测请求 `GET http://127.0.0.1:3132/bizsim/run-settings?workspace=~/Documents/deepseek-harness/default-workspace` 确实返回 `{"settings":null,"code":"dsh-default-workspace"}`。
   - 结果：用户在 `default-workspace` 里可以真正跑完整套 BizSim 流程并创建 `runs/case-overseas-expansion`，但工作区设置和界面语言却无法通过 Cockpit 同步到 `runs/_run-settings.json`，导致 `logs/checks.md` 第 5 行记录 `language_source=default`（兜底中文，而非读取界面语言）。
3. **启动环境变量与 DSH 会话 cwd 的割裂**：
   - `tools/dev/gui.sh` 将 `BSIM_WORKSPACE` 设为仓库根目录 `<repo>`，`GET /bizsim/workspace` 返回 `{"workspace":"<repo>","source":"env","exists":true}`，但 DSH Web UI 实际打开并创建会话的工作区仍取决于 `DSH_HOME/storages/workspace.json` 中的 `default-workspace`。

## 未决问题（已收口）

1. **创建与注册机制**：已核实 `vendor/dsh/packages/workspace/workspace/src/index.ts` 中 `workspaceRegistry.initializeDefault()` 仅在注册表与会话历史均为空时运行，且 Web UI（`navigation.ts`）优先选中 `workspaceRegistry` 中已有工作区。因此无需修改 `vendor/dsh`，由 BizSim 宿主半边通过公开 `ctx.workspaceRegistry` 缝隙在全新空 home 首启时幂等创建并注册 `default-bsim-workspace`（优先 `BSIM_WORKSPACE` → `setup.json` → `<Documents>/deepseek-harness/default-bsim-workspace`，提供 `BSIM_AUTO_DEFAULT_WORKSPACE=0` 供封闭 smoke 关闭）。
2. **已有案例与老 home 兼容**：不删除、不改写已有 `default-workspace` 及历史会话/案例（`Cases` 仍可见并可打开，迁移统一走现有 `bsim adopt`）；在 Cockpit `SettingsTab`（命中 `dsh-default-workspace` 时）与 `Cases` 空态提供一键切换按钮，通过新增有界路由 `POST /bizsim/workspace/default` 创建/注册并打开 `default-bsim-workspace`。
3. **`tools/dev/gui.sh` 与独立分发路径的对齐**：产品侧默认 `<Documents>/deepseek-harness/default-bsim-workspace`；`tools/dev/gui.sh` 未显式传 `--workspace` 时改为 gitignored 的 `runtime/default-bsim-workspace`（不污染仓库根也不碰宿主 `Documents`），显式传 `--workspace` 仍覆盖。同时在 `_backlog/issues/` 登记 DSH 上游 host-gap 跟踪卡。

## 下一步

1. 通过 `pnpm openspec:new default-bsim-workspace --issue 2026-11-28-default-bsim-workspace` 开启 OpenSpec 变更。
2. 先红后绿落地宿主首启引导、`POST /bizsim/workspace/default`、Cockpit 双语切换入口与 `tools/dev/gui.sh` 默认目录。
3. 补齐 `docs/reference/spec-trace.md`、更新相关文档与 `client/client.js`，跑通 `pnpm verify`、`pnpm test` 与 dev GUI 实测后归档。

## 方案与取舍

- **采用方案（纯 Pack 隔离 + 同步记录 DSH Host Gap）**：
  - 严格遵守 `vendor/dsh` 只读铁律（CHARTER §1），不改动 `vendor/dsh/`。
  - 在 `packages/bizsim-pack/src/host/default-workspace.mjs` 实现单一事实源的 `default-bsim-workspace` 路径解析、全新空 home 首启注册（复用公开 `ctx.workspaceRegistry` + `assertWorkspace` 边界校验，零裸 `node:fs`）与 `POST /bizsim/workspace/default` 幂等创建/注册入口。
  - 保留 `routes.mjs` 对 DSH 通用 `default-workspace` 的 `dsh-default-workspace` 中性拒绝契约；在 `default-bsim-workspace` 中自然开放完整 `/bizsim/run-settings` 与 `locale` handoff；在 Cockpit 设置页与案件空态提供一键切至 `default-bsim-workspace` 按钮。
  - `tools/dev/gui.sh` 默认 workspace 改为 `runtime/default-bsim-workspace`（不污染仓库根与宿主 `Documents`）；`checks/release/profile-smoke.mjs` 传 `BSIM_AUTO_DEFAULT_WORKSPACE=0` 保持封闭。
  - 同步在 `_backlog/issues/` 记录 DSH 上游 host-gap 跟踪卡，待宿主 `workspace-controller` 支持按 profile 配置默认工作区目录名后可简化 pack 侧引导逻辑。
- **放弃备选**：
  - 修改 `vendor/dsh` 硬编码常量：违反 CHARTER §1 铁律。
  - 强行迁移/删除老 home 的 `default-workspace`：违反礼貌客原则（D65）且有破坏用户历史工作区风险。
  - 在 `bsim setup` / `bsim start` 无参时隐式创建目录：破坏既有 `deployment` 规格契约（`setup.e2e.mjs`、`start.e2e.mjs`）。

## Change map
- change_count: 1
- changes: default-bsim-workspace
- why_this_many: One cohesive observable feature — isolating BizSim's default workspace as `default-bsim-workspace` across host bootstrap/route (`host-boundary`) and cockpit settings/switching (`cockpit`), landing together in one contract change within the 2-capability envelope.
- not_split_because: The host default-workspace bootstrap/route and the cockpit one-click switch + settings acceptance prove one end-to-end user promise; splitting host and client would leave half-landed behavior without independent user value.
- landing_order: default-bsim-workspace

## 验收标准

- AC1: BizSim 的默认工作区指南、初始化/启动入口及 Cockpit 引导不再将用户默认落入 DSH 通用的 `default-workspace`，而是使用独立的 `default-bsim-workspace`（不污染现有测试仓库或 DSH 通用工作区）。
- AC2: 在 `default-bsim-workspace` 中创建案例、读写 `runs/_run-settings.json` 及通过 Cockpit 同步 `locale` 均正常生效，不触发 `dsh-default-workspace` 禁用状态。
- AC3: 当检测到历史 DSH `default-workspace` 仍存在时，行为清晰可预期且不破坏现有契约测试（`tests/contracts/cockpit-settings-client.spec.mjs` 等）。
- AC4: 零改动 `vendor/dsh/`。

## 落地关联

- change: `default-bsim-workspace` (archived 2026-11-28)
