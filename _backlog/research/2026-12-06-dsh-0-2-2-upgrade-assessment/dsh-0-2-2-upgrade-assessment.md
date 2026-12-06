---
topic: 2026-12-06-dsh-0-2-2-upgrade-assessment
intent: 基于全 101 篇升级指南、65 个关联 DSH 包逐包源码 diff、以及 4 项对真实 0.2.2-rc.5 源码的只读活体探针，给出可落地的升级风险评估、障碍清单、交付切线影响与推荐路线。
---

# DSH `0.2.1-rc.5` → `0.2.2-rc.5` 深度升级评估与实证审计

> 审计基线（2026-12-06，第二轮深度源码与活体探针审计）：
> - 本仓当前 pin：`vendor/dsh` = `dsh-v0.2.1-rc.5`（commit `b830ec950faba0a46dda564be3e2d854afed94f1`，见 `vendor/MANIFEST.json`）
> - 本机全局 `dsh`：`/Users/bowhead/.nvm/versions/node/v24.23.0/bin/dsh` → `@deepseek-ai/dsh@0.2.1-rc.5`；本机 Node `v24.23.0`（满足 `>=24.9.0`），pnpm `11.7.0`
> - 上游目标对照：本地 `/Users/bowhead/deepseek-harness` 仓 tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）、全部新增/变更升级指南（覆盖 `v0.2.1-rc.1`~`v0.2.2-rc.4`）与迁移手册 `/Users/bowhead/deepseek-harness/_misc/plugin-migration-0.2.1-to-0.2.2/`

---

## 一、核心结论速览

| 核心问题 | 实证结论 |
|---|---|
| **1. 是否应为了「让判断更准」立刻先升全局 DSH 到 `0.2.2`？** | **不需要，也不建议作为前置条件。** 本仓研发、单测、全客户端测试、门禁与 dev GUI（当前 `GUI_MODE=built`）全部跑 `vendor/dsh`（本地 `vendor/dsh/apps/web/dist/index.html` 已构建），不走全局 `dsh`；本评估已直接针对本地 `0.2.2-rc.5` 一手源码跑完 4 项只读活体探针，升全局 DSH 不会提高任何判断精度。 |
| **如果日常想先升全局 DSH `0.2.2`，会撞坏本仓吗？** | **不会撞坏本仓日常开发/测试**（本仓隔离在 `runtime/harness-home`，且 `~/.dsh/profiles/` 无 `bizsim`）。但须注意：① **存储单向不可逆**：`0.2.2` 写入 `team/mode`、`subagent/catalog` v3、`team/task(ownerName)` 后 `0.2.1` 进程将拒绝读取；② 本仓升级完成前，不可传 `--dsh-bin dsh` 去跑 `0.2.1` 版 `bizsim-pack`。 |
| **2. 升级后交付包是否必须要求宿主 `>= 0.2.2`？** | **是。** 发布的 tarball 不包含 DSH，仅通过 `engines.dsh` 与 `peerDependencies` 依赖目标宿主。因 `list-agents` 子导出被删（`0.2.1` 必填、`0.2.2` 必删）且新增 UI 行覆写互斥，同一份包无法同时干净兼容 `0.2.1` 和 `0.2.2`。`0.5.6` 冻结服务 `0.2.1`，升级后建议发 `0.6.0` 服务 `>= 0.2.2-rc.5`。 |
| **3. 升级障碍大不大？工作量与可信度如何？** | **障碍不大（中低风险、无架构死结），预计 1–2 天集中改造 + 全门禁回归；但绝非机械改版本号。** 第二轮深挖在第一轮基础上又额外抓出 **2 个高价值隐蔽大坑**：`pnpm-workspace.yaml` 新增 11 个 patch + 40+ 个 release-age 白名单（不改则根目录 `pnpm install` 直接失败）以及 `skill-office` 迁入 `dsh-web-app` 宿主层导致 4 个 Office 技能渗入全部 5 个 BizSim 角色目录。 |

---

## 二、为什么这份评估可信：4 项真实只读活体探针结果

不同于仅靠读迁移摘要和关键字 grep，本轮直接拿本仓代码对接真实 `0.2.2-rc.5` 源码跑了 4 项可复现只读探针：

| 探针 | 检查范围与方法 | 实测结果 |
|---|---|---|
| **探针 1 · 65 个关联 DSH 包源码级 diff** | 逐一比对本仓 `peerDependencies`、`dsh.client.inject`、root `devDependencies` 与 host/testkit 依赖的 65 个 DSH 包在 `0.2.1-rc.5` 与 `0.2.2-rc.5` 之间的文件变更，并对高变更包（`ui-primitives` 83 文件、`ui-chat` 65、`ui-conversation` 44、`ui-sidebar-documentpreview` 37、`ui-tool` 27、`api-session-controller` 24、`ui-workspace` 24）做逐接口核查 | 确认核心宿主/客户端接口全部向后兼容；精准定位到 `ui-chat` 新增 `foldedReplies`、`tool-subagent` 改回执为 `<name>`、`tool-subagent-control` 删 `/list-agents`、`tool-web` 新增 `{ when }` 准入 |
| **探针 2 · TypeScript AST 客户端契约全量校验** | 用 `tests/contracts/dsh-client-contracts.spec.mjs` 同一套 TS AST 校验器，直连 `0.2.2-rc.5` 真实 `ui-primitives/src/index.ts`（320 个值导出）与 12 个真实 DSH 客户端服务接口（`LayoutController`、`InputActions`、`SidebarRightController`、`SidebarRightTabRegistry`、`CommandUiRuntime`、`Shortcuts`、`UiWorkspace`、`IConversation`、`ComposerBlocks`、`ISessions`、`IWorkspaces`、`WorkspaceFiles`），扫描全量 `packages/bizsim-pack/src/client/**/*.mjs` | **0 处真实契约违规**（唯一的 `inputActions.insertText` 1 参调用位于已有 `length <= 1` 显式守卫内）；**16/16** 个 `checks/types/dsh-client-bridge.d.ts` 桥接源文件在 `0.2.2` 全部存在；**15/15** 个 `dsh-primitives.mjs` 包装组件 Props 接口向后兼容（仅 `MenuSurfaceProps` 新增可选 `phase?`） |
| **探针 3 · CSS Token 与脆弱 DOM 选择器审计** | 逐项核对 `src/client/shell.mjs` + `studio-styles.mjs` 中全部 29 个 `--dsw-*`/`--ds-*` Token 与 11 个依赖宿主 DOM 结构/文案的 CSS 选择器（`EmptyHero` 兄弟 `<span>`、`ContextMeter` `svg[viewBox="0 0 14 14"]`、`ModelSelect` `data-model-id`、`Show coding view`/`显示代码工作视图`、`data-composer-card`/`dock`、`todo-panel`、`data-presented-files-row` 等）对照 `0.2.2` 实际 TSX | **29/29 CSS Token 全存在**；**11/11 DOM 选择器/属性/文案全部与 `0.2.2` TSX 保持吻合** |
| **探针 4 · 真实 `0.2.2` `applyEntryPatches` 组合与子路径导出校验** | 用 `node --import tsx/esm` 直接加载 `0.2.2` 上游 `dsh:vendor/include/src/index.ts` 的 `applyEntryPatches`，把 `0.2.2 base` + `0.2.2 web-app` + 本仓 `cordis.patch.yml` + 全部 5 份 `presets/*/preset.patch.yml` 做真实合成，并校验每一个 `@deepseek-ai/*` 包及子路径是否在 `0.2.2` `package.json#exports` 中存在 | 合成结果：**204 个顶层行、0 条警告**（`cordis.patch.yml` 29 个 `- id:` 目标行全命中）；子路径导出扫描精准报出**唯一失效导出**：`@deepseek-ai/dsh-tool-subagent-control/list-agents`；同时对比出组合在 `0.2.2` 下 **+15 个新增启用行** 与 **-5 个移除/禁用行**，直接抓出 `skill-office` 与 `ui-agent-team` 渗入风险 |

---

## 三、问题一详析：全局 DSH 升级时机与本仓隔离实证

### 3.1 三层依赖边界（不混淆 Dev 宿主与发布宿主）

1. **发布的插件包本身不包含 DSH**：`packages/bizsim-pack/package.json` 零 `dependencies`，tarball 仅含插件代码与资产（~400KB），安装后由目标宿主 DSH 运行。
2. **本仓 Dev 研发环境只认 `vendor/dsh`**：
   - `tools/dev/env.sh` 强制 `DSH_HOME=$repo/runtime/harness-home` 并把 `dsh` 指向 `vendor/dsh/apps/cli/src/bin.ts`。
   - 本机 `vendor/dsh/apps/web/dist/index.html` 已构建，因此 `tools/dev/gui.sh`（当前 `GUI_MODE=built`，端口 `3144`）与 `checks/release/profile-smoke.mjs:54` 均直接走 `vendor/dsh`，不调用全局 `dsh`。
   - `~/.dsh/profiles/` 下仅有 `deckline`、`headless`、`sdk`、`web`，**没有 `bizsim` profile**，也没有 `~/.dsh/bizsim`。唯一跨 home 读取是 `src/host/credentials.mjs` 对 `~/.dsh/.credentials.yaml` 的只读继承（已核对 `0.2.2` 上游 `dsh:packages/credentials/credentials-local/src/index.ts`，格式与 `{ path, watch: false }` 配置未破）。
3. **仅在两类场景全局 `dsh` 参与本仓**：未跑 `vendor:build` 时手动传 `--dsh-bin dsh` / `DSH_BIN=dsh`；以及发布验收阶段往全局 DSH 安装新 tarball。

### 3.2 推荐顺序

- **首选**：先保持全局 DSH 在 `0.2.1-rc.5`（或先备份 `~/.dsh`） → 在本仓完成 `vendor/dsh` → `dsh-v0.2.2-rc.5` 同步 + 适配 + 全部门禁/测试全绿 → 再升全局 DSH 到 `0.2.2` 并用新 tarball 做真实安装验收。
- **备选**：若你日常急需用全局 `0.2.2` 的其他 profile，可先升全局 DSH，不会影响本仓当前 `0.2.1` 开发；但须知晓 `~/.dsh/sessions` 单向不可回退、核对其他 profile 插件兼容，且在升级本仓前勿用 `--dsh-bin dsh`。

---

## 四、全仓障碍与风险分级清单（P0 / P1 / 工程摩擦 / P2）

### 4.1 为什么无架构级死结（已实证免改的安全面）

- **零 `agent-team` 服务端耦合**：早已退役实验期 Agent Teams，改用固定 4 角色 `tool-subagent`。
- **零 `system-prompt/assemble` / `SessionProjectionRegistry.register()` / `parentAgent` / `ownerAgent` / `agent/request` / `ctx.menus` / `useAnchoredPosition` 耦合**。
- **`session/created` 安全**：已逐行审 `packages/bizsim-pack/src/host/session-link.mjs:80-156`，不写 `session.append`、不调 `ctx.agents.get`，且在 `session/event` 有重试。
- **核心 Host 与 Client 基础设施 API 实证未破**：`connection.requestRejection`、`workingDirectory.get/set`、`workspaceRegistry.initializeDefault/resolveByPath/create/archiveSession/setTitle`、`webServer.register`、`sessionQuery.observeSession`、`window.__ModuleLoader__` / `dsh-bizsim-pack/client.js`、`dsh-resource://file/session/...`、`dsh-resource://subagentchat/session/...`、`VOLATILE_PROMPT_MARKER`、`vitest.shared.ts#standardDecoratorPlugin`、`PLATFORM_MODULES`、`SESSION_FORMAT_VERSION=4`（含 `subagent/catalog` v3 向后兼容 `childId`/`mode`/`label`）、`ui-settings`/`locale`/`agent-preset-registry` 的 `Config` schema 全部验证完整。

---

### 4.2 P0 · 必改项（不改必崩、装不上或门禁必红）

| # | 位置 | 0.2.2 破坏性原因（一手实证） | 改造做法 |
|---|---|---|---|
| **P0-1** | `pnpm-workspace.yaml`、`package.json`（**第二轮新抓大坑**） | 根目录 workspace 纳管了 `vendor/dsh/packages/*/*` 与 `apps/*`。`0.2.2` 上游 `pnpm-workspace.yaml` 将 `patchedDependencies` 从 1 个增至 **12 个**（含 `@earendil-works/pi-ai@1.3.0`、`@botiverse/oar@0.67.0`、`lexical`、`exceljs`、`@fortune-sheet/*` 等），将 `minimumReleaseAgeExclude` 从 6 个增至 **40+ 个**（含 `libreoffice-kit*@0.2.3`、`pi-ai@1.3.0`、`node-addon-require-builtin*@0.1.9`、`cua-driver*@0.28.0`、`claude-agent-sdk*@0.3.263`、`codex@0.153.4`、`pnpm@11.28.5`、`electron@44.7.0`），并新增 `overrides['extract-zip>yauzl'] = '3.4.0'`。不同步则根目录 `pnpm install` 会直接触发 pnpm 11 供应链/patch 阻断。 | 同步 `0.2.2` 的 `patchedDependencies`（补 `vendor/dsh/` 前缀）、`minimumReleaseAgeExclude` 与 `overrides` 到根目录 `pnpm-workspace.yaml`；核对 root `packageManager` 是否随升 `pnpm@11.28.5`。 |
| **P0-2** | `packages/bizsim-pack/presets/lead/preset.patch.yml:90-91`、`tests/contracts/presets.spec.mjs:169` | 探针 4 实证：`@deepseek-ai/dsh-tool-subagent-control/list-agents` 子导出已删除（`list_agents` 已合并由 `@deepseek-ai/dsh-tool-subagent-control` 整体注册）。不删该行 Lead preset 启动即崩。 | 删除 `id: tool-subagent-list-agents` 行并更新 `presets.spec.mjs`。 |
| **P0-3** | `checks/release/profile-smoke.mjs:65`（及 `tools/release/export-dist.mjs:305`） | `assertRows` 当前把 `--dump-config` 中出现 `id: agent-team` 或 `id: tool-agent-team` 判为失败；但 `0.2.2` `dsh-base` 默认已内置这两行（上游 `dsh:packages/bundle/base/cordis.patch.yml:366-372`）。 | 改为断言 BizSim 自己的 `cordis.patch.yml` 不插入这两行（不再把 `dsh-base` 自带行当 stale 报错）。 |
| **P0-4** | `probes/eval/run.mjs:148-180` | `0.2.2` `sdk-app` 删除了 `tool-subagent-list-agents`（留在 `disableAlways` 会报 entry not found），同时内置了 `tool-ask-user`、`present`、`tool-office`、`tool-schedule`、`time-context`、`file-reference-local`、`deliverable-file-references`（且 `base` 内置 `tool-agent-team`），原脚本 `- insert:` `tool-ask-user`/`tool-present` 会行冲突且未禁用新行会污染 eval 表面。 | 删去 `tool-subagent-list-agents`，将新增内置行加入 `disableAlways`，将 `tool-ask-user`/`present` 改为 `- id:` 覆写或按角色禁用。 |
| **P0-5** | `tests/contracts/transcript-detail-default.spec.mjs:34`（及 `cordis.patch.yml:41-42`、`openspec/specs/platform/host-boundary/spec.md:118`） | `0.2.2` `@deepseek-ai/dsh-client-ui-chat` 的 `Config` 新增了第 5 个 volatile 字段 **`foldedReplies`**（`'all' \| 'final'`，默认 `'all'`）。该契约测试刻意锁死了 4 键，升级必红。 | 评审 `foldedReplies`（保持宿主默认 `'all'` 或为商业读者选 `'final'`），同步更新契约测试、注释与 spec。 |
| **P0-6** | Pin、元数据与快照基线：`vendor/MANIFEST.json`、`checks/gates/vendor.mjs:32`、`checks/gates/pack.mjs:114`、`package.json`、`packages/bizsim-pack/package.json`、`checks/release/artifact-manifest.json`、`snapshots/surface/assembled.json`、`snapshots/session/lead-short/*` | ① `MANIFEST.json` 更新 `tag`/`commit` 并补齐 7 个新增 `reviewedUpgradeGuides` 目录（`v0.2.1-rc.1`, `v0.2.1-rc.3`, `v0.2.2-alpha.2`, `v0.2.2-alpha.3`, `v0.2.2-rc.1`, `v0.2.2-rc.3`, `v0.2.2-rc.4`）；② `vendor.mjs`/`pack.mjs` 硬编码 tag 升级；③ `engines.node` 升 `>=24.9.0`、`engines.dsh` 升 `>=0.2.2-rc.5 <0.3.0`、`peerDependencies` 全量升 `>=0.2.2-rc.5`；④ `assembled.json` 有 +15/-5 行变更；⑤ `lead-short` 3 份 sidecar（`system-prompt.expected.md`、`skill-catalog.expected.md`、`tool-schemas.expected.json`）会随 `fs-observation-policy`、`skill-office` 与 subagent 控制工具参数变更而漂移。 | 机械更新元数据；用 `pnpm run surface:record` 重录 `assembled.json`；用 `BSIM_SNAPSHOT_REFRESH=1` 刷新 `lead-short` 3 份 sidecar 并逐行审 diff。 |

---

### 4.3 P1 · 隐蔽行为退化与静默 Bug（最容易漏、必须主动修或拍板）

| # | 位置 | 0.2.2 静默变化与实际破坏 | 处置建议 |
|---|---|---|---|
| **P1-1（高危实坑）** | `packages/bizsim-pack/src/client/surfaces/tool-views.mjs:57-67, 192-235` | `0.2.2` `tool-subagent` 启动输出文本从 `started subagent <uuid>` 改为 **`started subagent <name>`**（见上游 `dsh:packages/subagent/tool-subagent/src/index.ts:270`）。`extractSubagentId(block)` 正则仍能匹配，但拿到的是短名（如 `analyst-1`）而非 UUID，导致 `state.byId[childId]`、`subagentCatalog` 匹配、`useSessionStatus` 与 `subagentChatAddress(...)` **全部静默失配**（专家卡片失去运行态指示点，点击「查看子代理」打不开真实会话）。 | 升级为 `extractSubagentRef`（兼容旧 UUID 与新 `name`），在 `useSessions` selector 中对 `subagentCatalog` 按 `item.id === ref \|\| item.name === ref` 解析真实 UUID `entry.id`，并补双向单测。 |
| **P1-2（高危新坑 · 技能目录渗入）** | `packages/bizsim-pack/cordis.patch.yml`、`tests/evidence/recorded-turn-replay.e2e.mjs:77`、`tests/evidence/snapshot-scenarios.e2e.mjs:114`（**第二轮新抓大坑**） | 探针 4 实证：`0.2.1` 中 `skill-office` 仅在 `sdk-app` 挂载；`0.2.2` 将 **`id: skill-office`** 放进了 `dsh-web-app` **宿主全局层**（`pythonEnvironment: 'user'`），向全局 `skills` 注册表注入 `office`、`office-docx`、`office-pptx`、`office-xlsx` 4 个技能。即使 BizSim 5 个 preset 均设了 `includeDefaultRoots: false`，**全部 5 个角色（含 Critic/Panelist/Validator）仍会从宿主层继承这 4 个 Office 技能**，导致 `<available_skills>` 膨胀、违背 `R-011` 技能隔离意图，并直接打红回放快照测试。 | **需人类拍板**：BizSim 已自带 `bsim ingest` 处理 `.docx/.pptx/.xlsx`。选项 A：在 `cordis.patch.yml` 新增 `- id: skill-office` + `disabled: true` 保持技能目录纯净（符合 `dsh-web-app` 文档明示的 *"Profile patches can disable `skill-office`"*）；选项 B：保留 Office 技能并刷新 `skill-catalog.expected.md`。 |
| **P1-3（UX 污染）** | `packages/bizsim-pack/cordis.patch.yml:57-118`、`tests/contracts/dsh-bundle-composition.spec.mjs`、`tests/contracts/dsh-whole-client.vitest.ts` | 探针 4 实证：`0.2.2` `dsh-web-app` 新增默认启用 **`ui-agent-team`**（输入栏挂 Team 开关、subagent footer 挂任务板、注册 `/team` 命令），以及 `ui-account-notifications`、`message-quotes`、`ui-file-drag`。若不隐藏 `ui-agent-team`，UX v8 净化后的商业界面会冒出与 BizSim 固定角色体系冲突的 Team 开关（用户一旦点开还会激活 `tool-agent-team` 的 4 个任务板工具）。 | **强烈建议在 `cordis.patch.yml` 新增 `- id: ui-agent-team` + `disabled: true`**（同步更新 `dsh-bundle-composition.spec.mjs`、`dsh-whole-client.vitest.ts` 与 `pack-conformance.md`）。 |
| **P1-4（安全默认反转）** | `dsh-base` 默认配置 + `snapshots/session/lead-short/system-prompt.expected.md:18,20` | `0.2.2` `dsh-base` 将 `fs-observation-policy` 设为 `disabled: true`，`write`/`edit` 不再强制先 `read` 也不再拦截外部修改（`FS_STALE_VERSION`）。 | **需人类拍板**：在 `cordis.patch.yml` 显式恢复 `- id: fs-observation-policy` + `disabled: false`，还是跟随 `0.2.2` 默认关闭并刷新 prompt 快照。 |
| **P1-5（控制工具参数与默认值）** | `packages/bizsim-pack/presets/lead/preset.patch.yml:88-89`、Lead skills / 回放夹具 | ① `send_message` 与 `interrupt_agent` 入参统一为 **`agent`**（传 `agent_id` 校验失败）；② `list_agents()` 变为无参数且输出行格式变化；③ 已查上游 `tool-subagent-control/src/index.ts:31`：包自身 schema 默认是 **`interrupt: true`**（是 `dsh-base`/`preset-standard` 显式配了 `interrupt: false`），所以 Lead preset 独立挂载时仍默认开启 `interrupt_agent`（若想对齐宿主新默认需显式写 `config: { interrupt: false }`）；④ `subagent` 传 `reasoning_effort` 必须同时传 `provider` + `model`。 | 明确 `preset-lead` 的 `tool-subagent-control` 是否显式配 `interrupt: false`；检查回放/eval 夹具工具参数。 |
| **P1-6（探针冷会话）** | `probes/session/follow-probe.mjs:95-102` | `0.2.2` 中 `session/follow` 省略 `activate` 时不再自动冷恢复普通 Agent。 | 补 `activate: true`。 |

---

### 4.4 工程构建、全客户端测试与挂钩复核项

1. **`tools/dev/vendor-build.sh` 与 `vendor/dsh` 构建链对齐（预计最耗调试时间的环节）**：
   - `0.2.2` 重构了构建脚本：`build:lib:host` 改为 `tsx dsh:scripts/compile-referenced-projects.ts host-libraries && tsc -p tsconfig.host.json && ...`；`tsdown` 改为 `--config-loader native` 并新增 `apps/desktop-host`；`build:native-system` 改为 `tsx dsh:native/system/scripts/build.ts --host-addon-only`。
   - 升级时需实跑 `bash tools/dev/vendor-build.sh --clean`，核对 `--config-loader native`、`apps/desktop-host` 在 `⑥b 入口产物断言` 中的处理、`vendor-typert-emit.mjs` 以及 `native/system` 构建命令（亦可评估是否直接复用 `0.2.2` 上游 `dsh:scripts/build.ts` 的特定子步骤以化简自维护脚本）。
2. **`tests/contracts/dsh-whole-client.vitest.ts` 全客户端组装验证（低-中摩擦）**：
   - 挂载真实 `TestClient.start` + `webApp.rows` + `RemoteMock`（断言 `mock.assertNoUnmatched()` 与 `slotCrashes === []`）。探针显示上游 `remote-default-responses.ts` 已同步补充新 RPC（如 `web/listProviders`），但因 `webApp.rows` 新增 `ui-context-menu`、`ui-file-actions`、`ui-file-drag`、`ui-agent-team`、`ui-account-notifications`、`message-quotes`，实跑时需核对是否有未覆盖 mock 或 roster 数量断言微调。
3. **挂钩在「每次 vendor bump 必查」上的既有追踪项（本轮已逐条实证）**：
   - `docs/engineering/dev-environment.md:299`（`danger-full-access` banner host gap）：已查 `0.2.2` 上游 `dsh:packages/sandbox/sandbox-policy/src/index.ts:72-73`，**仍未修复**。
   - `openspec/triggers.md` `T-030`（`tool-ask-user` per-call timeout clamp）：已查 `0.2.2` 上游 `dsh:packages/interaction/tool-ask-user/src/index.ts:17-29`，`Config` 仍只有 `mode` 和 `timeout`，**无 `allowBlocking: false` 或 clamp 开关**，BizSim 的 `askTimeoutDecision` 必须保留。
   - `openspec/triggers.md` `T-029` / `T-031` / `T-032`：`0.2.2` 中 `ui-user-questions` / `ui-tool` 虽有迭代，但未改变 BizSim 当前的边界护栏需求；正式升级时可顺手确认是否保持现状。
   - `scripts/bsim/env.mjs:296` 对 `@deepseek-ai/dsh-experimental-agent-team-profile` 的冲突检查：`0.2.2` 已将其列入 `RETIRED_BUNDLES`，保留无害（属 P2 清理项）。

---

## 五、正式动工前仅需人类拍板的 4 个小决策

升级 `vendor/dsh` 属于 `CHARTER §1` 的 **`class: protected`** 操作（需人类明确指令，只能干净 upstream sync，绝不编辑 `vendor/dsh/`）。正式开干前只需拍板 4 件事：

1. **升级与交付切线**：是否确认新版本（建议 `0.6.0`）切到 `DSH >= 0.2.2-rc.5`（`0.5.6` 留给 `0.2.1` 用户），并按「先升本仓并全绿 → 再升全局 DSH 验收」推进？
2. **`ui-agent-team` 隐藏**：建议加入 `cordis.patch.yml`（`disabled: true`），避免商业桌面冒出 Team 开关与 `/team` 命令。
3. **`skill-office` 宿主技能渗入（第二轮新决策）**：建议在 `cordis.patch.yml` 加 `- id: skill-office` + `disabled: true` 保持 5 角色技能目录纯净（因 BizSim 已有 `bsim ingest`），还是接受 4 个 Office 技能进入所有角色目录？
4. **`fs-observation-policy` 默认开关**：在 `cordis.patch.yml` 显式恢复 `disabled: false`（维持写前必读防覆盖），还是跟随 `0.2.2` 默认关闭？

拍板后即可按 4 步受控落地：
1. Clean upstream sync `vendor/dsh` 到 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`）→ 同步 `pnpm-workspace.yaml` → 跑通 `pnpm install` + `vendor/dsh` install + `tools/dev/vendor-build.sh --clean`。
2. 落地 P0-2~P0-6 + P1-1~P1-6 适配代码、元数据与单测。
3. 重录 `snapshots/surface/assembled.json`（`pnpm run surface:record`）与刷新 `snapshots/session/lead-short/*`（`BSIM_SNAPSHOT_REFRESH=1`），实跑全量 `pnpm verify --strict-warnings`、`pnpm test`、`pnpm test:client:whole`、`pnpm run release:smoke`。
4. 升级本机全局 DSH 到 `0.2.2`，用 `pnpm export-dist` 打出的 tarball 完成全局真实安装与浏览器冒烟验收。

---

## 六、阶段一实测结果（`upgrade/dsh-0.2.2` 分支，2026-12-06）

已在用户授权下从 `master` 切出独立分支 `upgrade/dsh-0.2.2`（`master` 保持 `0.2.1-rc.5` 原封不动），完成 `vendor/dsh` 干净上游同步到 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`）、同步根 `pnpm-workspace.yaml` 并安装依赖、完成 `vendor/dsh` 干净构建，并**在不修改任何 `packages/bizsim-pack/` 业务代码的前提下**实跑全套门禁与测试，拿到 100% 真实红榜。

### 6.1 构建与依赖实测（超预期利好）

1. **`vendor/dsh` 干净构建 8/8 一次全绿（160.34s）**：
   - 发现 `0.2.2` 上游已将完整产物构建重构为原生 `pnpm --dir vendor/dsh run build:artifacts`（`dsh:scripts/build.ts --scope artifacts`）：先做 source-only `Host Typert`，再串/并行跑 `native addon`、`host compiler`、`Host bundle`、`Desktop bundle`、`client compiler`、`Client bundle`、`Web build`，并天然跳过聚合测试检查（不再撞 0.2.0/0.2.1 时的 `TS2883`）。
   - 实跑 `CI=true pnpm --dir vendor/dsh --pm-on-fail=ignore run clean && CI=true pnpm --dir vendor/dsh --pm-on-fail=ignore run build:artifacts`：**8 passed, 0 failed, 0 skipped（160.34s）**，`git -C vendor/dsh status --porcelain` 保持 **100% clean**。
   - **阶段二收益**：原预测“最耗调试时间”的 `tools/dev/vendor-build.sh` 反而是最大利好——阶段二可直接将 `tools/dev/vendor-build.sh` 化简为调用上游 `build:artifacts` + 保留 `⑥b` manifest 主入口断言（旧胶水 `vendor-typert-emit.mjs` 因 `0.2.2` 改为 source-only pre-tsc 生成已过时）。
2. **`pnpm-workspace.yaml` 同步与 prerelease peer 细节（新发现 N-4）**：
   - 根 `pnpm-workspace.yaml` 同步 `0.2.2` 的 `overrides`、`patchedDependencies`（剔除根仓未纳入 workspace 的 `@yao-pkg/pkg@6.21.0` 补丁）与 `minimumReleaseAgeExclude` 后，根 `pnpm install`（31.4s）与 `vendor/dsh` `pnpm install --frozen-lockfile` 均退出码 0。
   - **新发现 N-4**：因阶段一尚未改动 `packages/bizsim-pack/package.json` 的 `peerDependencies: ">=0.2.1-rc.5"`，semver 对 prerelease 仅匹配同 `[major,minor,patch]`，导致 pnpm 未把 workspace 内的 `0.2.2-rc.5` 匹配为 peer 而报 `[WARN] Issues with peer dependencies found`。阶段二将 `peerDependencies` 升为 `>=0.2.2-rc.5` 即可自然消除。

### 6.2 全量门禁与测试实测总览

| 实跑命令 | 真实结果 | 命中分类 |
|---|---|---|
| `node checks/verify/typecheck.mjs` | **PASS**（0 errors） | TS 桥接与 `dsh-client-bridge.d.ts` 在 `0.2.2-rc.5` 真实 `lib/types` 上**零报错** |
| `node checks/verify/verify.mjs --skip-pack` | **20/21 PASS，1 FAIL**（`vendor` 门禁 8 条错） | **100% 命中 P0-6**（submodule HEAD != MANIFEST + 7 篇 `reviewedUpgradeGuides` 未登记） |
| `node checks/test/run.mjs --all` | **245 文件 / 2413 用例：2403 PASS / 10 FAIL**（99.59%，104.2s） | **10/10 全部命中预审 P0，零意外失败**：P0-2（6 条回放 e2e）、P0-4（2 条 eval self-check）、P0-5（1 条 `ui-chat` 5 键 `foldedReplies`）、P0-6（1 条 `vendor` pin 门禁） |
| `node checks/release/profile-smoke.mjs` | **FAIL**（tarball 打包与临时隔离 profile `dsh plugin add` **成功**，随后停在 `profile-smoke.mjs:66`） | **100% 命中 P0-3**（`tarball profile still contains: agent-team, tool-agent-team`） |
| `node checks/test/run-whole-client.mjs` | **10/11 PASS，1 FAIL + 1 unhandled exception**（0 unmatched RPCs，0 UI primitive 缺失） | **抓到 3 条低成本新发现 N-1 / N-2 / N-3**（详见 6.3） |

### 6.3 阶段一实测新增发现（均为可控小项，无任何架构障碍）

| 编号 | 位置 | 实测现象 | 阶段二处置 |
|---|---|---|---|
| **N-1（jsdom polyfill）** | `tests/contracts/dsh-whole-client.vitest.ts`（触发点 `vendor/dsh/packages/client/ui-settings-general/src/client/SettingsRoot.tsx:88`） | `0.2.2` `SettingsRoot` 在 `onFocus` 调用 `event.currentTarget.scrollIntoView(...)`，jsdom 未实现该方法，触发 1 条未捕获 `TypeError`。 | 在 `dsh-whole-client.vitest.ts` 测试初始化补 1 行 `Element.prototype.scrollIntoView ??= () => {}`。 |
| **N-2（React 警告）** | `tests/contracts/dsh-whole-client.vitest.ts:369`（Test 1） | 断言 `expect(slotCrashes).toEqual([])` 捕获到 1 条 React `console.error` 警告：`Cannot update a component (WorkspaceBrowser) while rendering a different component (SessionMaybeEntryBody)`（调用栈经过 `PixelWhale` / `conversation.hero`）。其余全部 DOM、双语切换、Cases 打开、零未匹配 RPC、清理重挂断言均已通过。 | 阶段二定位 `SessionMaybeEntryBody` 渲染期间触发 `WorkspaceBrowser` 更新的来源（BizSim hero slot 或上游 `ui-workspace`）并修复或精准处置。 |
| **N-3（新视觉壳 `ui-brand-official`）** | `dsh-web-app` 新增 `id: ui-brand-official`（`PixelWhale` 挂在 `conversation.hero.frame`） | `0.2.2` 在空白首页背景新增了 DeepSeek 像素鲸鱼 `<canvas data-home-whale>` 动画层（且点击空白区会播放动画）。 | **纳入阶段二人类拍板（第 2 题合并确认）**：BizSim 独立商业桌面是否一并隐藏 `ui-brand-official`（`disabled: true`），还是保留首页像素鲸鱼背景？ |
| **N-4（prerelease peer 告警）** | `packages/bizsim-pack/package.json` | 见 6.1：`peerDependencies: ">=0.2.1-rc.5"` 不匹配 `0.2.2-rc.5` prerelease。 | 阶段二随 `P0-6` 升为 `>=0.2.2-rc.5` 后重跑 `pnpm install` 消除。 |

### 6.4 尚待阶段二暴露的“二层联动红灯”提醒

阶段一有两处测试在“第一关”就提前报错，因此它们后面的断言尚未跑到，阶段二解开第一关后会立刻触发我们已预测的 P1 项：
1. `tests/evidence/recorded-turn-replay.e2e.mjs` 与 `tests/evidence/snapshot-scenarios.e2e.mjs` 当前全停在 `session/create` 的 **P0-2**（`tool-subagent-list-agents: never started`）；删掉 `list-agents` 后，会继续校验 `skill-catalog.expected.md`（触发 **P1-2 `skill-office`** 决策）和 `system-prompt.expected.md`（触发 **P1-4 `fs-observation-policy`** 决策）。
2. `checks/release/profile-smoke.mjs` 当前停在 **P0-3**（`agent-team, tool-agent-team` 断言）；更新该断言后，会继续启动 Web 服务并比对 `snapshots/surface/assembled.json`（需 `pnpm run surface:record` 刷新）与 `bootPayloadProblems`。

### 6.5 阶段二开干前待人类确认的 5 个小决策

1. **版本切线**：确认升级后发 `0.6.0` 并要求 `DSH >= 0.2.2-rc.5`（`0.5.6` 作为 `0.2.1` 兼容线留在 `master`/tag）？
2. **隐藏 `ui-agent-team`（+ 可选隐藏 `ui-brand-official` 首页像素鲸鱼）**：建议在 `cordis.patch.yml` 禁用 `ui-agent-team`；是否同时禁用 `ui-brand-official` 以保持 BizSim 首页视觉纯净？
3. **`skill-office` 宿主技能渗入**：建议在 `cordis.patch.yml` 加 `- id: skill-office` + `disabled: true` 保持 5 角色技能目录纯净（因 BizSim 已有 `bsim ingest`），还是保留 4 个 Office 技能？
4. **`fs-observation-policy` 默认开关**：在 `cordis.patch.yml` 显式恢复 `disabled: false`（维持写前必读防覆盖），还是跟随 `0.2.2` 默认关闭？
5. **`preset-lead` 的 `tool-subagent-control`**：是否维持开启 `interrupt_agent`（默认 `interrupt: true`），还是对齐 `0.2.2` `dsh-base` 显式关闭（`interrupt: false`）？

---

## 七、彻底迁移至 `0.2.2-rc.5` 的全表面复评与完整落地计划（已显性化为 Issue）

为避免“只修红测、留半迁移尾巴”，在阶段一实测基础上又完成了三项收口核查：① 逐篇通读 7 个新上游升级指南目录（`vendor/dsh/docs/upgrade-guide/{v0.2.1-rc.1,v0.2.1-rc.3,v0.2.2-alpha.2,v0.2.2-alpha.3,v0.2.2-rc.1,v0.2.2-rc.3,v0.2.2-rc.4}`）；② 全仓 `git grep` 排查全部 `0.2.1` / `agent-team` / `list-agents` / `started subagent` / `vendor-build` 残留；③ 对照 `openspec/specs/`、`openspec/rejected/` 与 `openspec/triggers.md` 确定 OpenSpec 契约边界。

### 7.1 7 组上游 Upgrade Guides 逐组复核结论（供 `vendor/MANIFEST.json#reviewedUpgradeGuides` 签收）

| 指南目录 | 与 BizSim 相关的关键变更 | 迁移落点 |
|---|---|---|
| `v0.2.1-rc.1` | `agent-instructions` `maxBytes` 改为用户全局/项目链分别计预算（默认 65536 无需改动）；`subagent-control-tools` 主入口合并 `list_agents` 并删子路径。 | P0-2：删 `presets/lead/preset.patch.yml` 的 `tool-subagent-list-agents` 行，同步 `tests/contracts/presets.spec.mjs` 与 `docs/architecture/roles-and-pev.md`。 |
| `v0.2.1-rc.3` | `session/follow` 省略 `activate` 不再自动激活普通 Agent；`web_search` 默认 10 query / 10 source；`/team` 命令移至会话菜单；其余 CUA/worktree/PTC 项不触及 BizSim。 | P1-6：`probes/session/follow-probe.mjs` 补 `activate: true`。 |
| `v0.2.2-alpha.2` | `fs-observation-policy` 默认 `disabled: true`；`subagent` `reasoning_effort` 需显式 `provider`+`model`；`session-header-menu` 与 `css-anchored-menus`（BizSim 用原生 `Menu`/Slot，typecheck 与 whole-client 已验证无漂移）；`web-search` 去掉 Exa/Perplexity；其余 Forge/Schedule/CUA 项不触及 BizSim。 | P1-4：`cordis.patch.yml` 显式拍板 `fs-observation-policy` 开关。 |
| `v0.2.2-alpha.3` | **`subagent-names`**：`send_message` / `interrupt_agent` 按短名 `agent` 寻址，`started subagent <name>`，`list_agents()` 无参且行格式变，`subagentCatalog` 升级 payload v3；`skill-office` 移入 `dsh-web-app` 宿主层并加载包内资产。 | P1-1：`src/client/surfaces/tool-views.mjs` 升级 `extractSubagentRef` 按 `id \|\| name` 解析 `subagentCatalog`；P1-2：`cordis.patch.yml` 拍板禁用 `skill-office`。 |
| `v0.2.2-rc.1` | **`subagent-interrupt-default`**（内置配置默认关 `interrupt_agent`，但包 schema 仍默认 `true`）；**`runtime-context-reminders`**（`runtime-context` 文本外包 `<system-reminder>`，刷新 `snapshots/session/lead-short/*` 时吸收）；**`window-drag-regions`**（BizSim 全用原生 `Modal`/`MenuSurface` 或侧栏面板，未覆盖 macOS Desktop 标题栏，无额外迁移）；其余 Account/Forge/CUA/Terminal 项不触及 BizSim。 | P1-5：明确 `preset-lead` 的 `tool-subagent-control` `interrupt` 配置；回放快照同步吸收 `<system-reminder>` 新包装。 |
| `v0.2.2-rc.3` | DeepSeek 流式拒绝错误码改为 `CONTENT_REFUSED`。 | 无代码耦合（BizSim 未硬编码 `MALFORMED_RESPONSE`）。 |
| `v0.2.2-rc.4` | `dsh-base` 不再固定 `web.searchProvider`，DeepSeek 路由默认走 `deepseek-official` Messages 搜索（网关部署可在设置页改选 `deepseek-search-api`）。 | 接受宿主新默认（无需改动 `cordis.patch.yml`；发版说明可附一句提示）。 |

### 7.2 全仓“彻底迁移”五大工作流（不留 `0.2.1` 历史尾巴）

1. **宿主 Pin、Node 24.9+ 运行时对齐、构建链化简与 CI 对齐**：
   - 更新 `vendor/MANIFEST.json`（`tag: dsh-v0.2.2-rc.5`、`commit`、补齐全部 7 项 `reviewedUpgradeGuides`）、`vendor/README.md`、`checks/gates/vendor.mjs:32`、`checks/gates/pack.mjs:114`、`checks/release/artifact-manifest.json`。
   - **彻底化简 `tools/dev/vendor-build.sh`**：改调上游原生 `pnpm --dir vendor/dsh run build:artifacts`（`--clean` 时先跑 `pnpm --dir vendor/dsh run clean`）并保留 `⑥b` manifest 主入口断言；退役仅由旧版 `vendor-build.sh` 引用的旧胶水 `vendor-typert-emit.mjs` 与 `vendor-host-bundle.config.ts`（同步更新 `tools/dev/README.md`，并用 `surface` 门禁验证无历史路径悬空）。
   - **诚实对齐 Node `>=24.9.0` 与 `pnpm@11.28.5`（复审关键捕获）**：`@deepseek-ai/dsh@0.2.2-rc.5`（`vendor/dsh/apps/cli/package.json:188`）已将 `engines.node` 抬至 `>=24.9.0`；同步更新 `.github/workflows/release-canary.yml` **全部 5 个 CI job**（`node-version: 22` → `24`、`dsh-page` 改为 `npm install -g @deepseek-ai/dsh@0.2.2-rc.5`）、根 `package.json`（`0.6.0`、`engines.node: ">=24.9.0"`、`packageManager: "pnpm@11.28.5"`）、`packages/bizsim-pack/package.json`（`0.6.0`、`engines.dsh: ">=0.2.2-rc.5 <0.3.0"`、`engines.node: ">=24.9.0"`、`peerDependencies: ">=0.2.2-rc.5"` 并重跑 `pnpm install` 消除 N-4 告警），以及在 `tools/release/manual-facts.mjs` + `tools/release/export-dist.mjs` 中单源派生 Node 要求（消除硬编码 `Node 22.19+ / 24+`）。
2. **Pack 运行时、预设与客户端彻底适配**：
   - `packages/bizsim-pack/presets/lead/preset.patch.yml`：移除 `tool-subagent-list-agents`（P0-2），显式设 `tool-subagent-control` 为 `config: { interrupt: false }`（D3：对齐 `0.2.2` 内置预设与 `R-016` 单向纠偏，避免模型误杀专家并缩减每轮工具 schema）。
   - `packages/bizsim-pack/cordis.patch.yml`：禁用 `ui-agent-team`（P1-3）、`ui-brand-official`（N-3）、`skill-office`（P1-2）；**不对 `fs-observation-policy` 做逆向覆写**（D2：跟随 `0.2.2` 默认关闭）。
   - `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`：升级 `extractSubagentRef` 兼容 UUID 与 `0.2.2` 短名，通过 `subagentCatalog`（`item.id === ref \|\| item.name === ref`）解析真实子会话 ID（P1-1），并同步 `pnpm build:client` 重建 `client/client.js`。
   - 核查 `packages/bizsim-pack/src/lib/session-log.mjs:427` 与 `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs:213` 对 `subagent/catalog` payload v3（新增 `name`、保留 `childId`）的读取兼容并补单测；核查 Lead skills / `scaffold/templates/run/reference/OPERATIONS.md` / `docs/architecture/roles-and-pev.md` 中对 `list-agents` / `send_message` 的措辞。
3. **测试、门禁、探针与快照全量对齐**：
   - `checks/release/profile-smoke.mjs`（P0-3）：区分 `0.2.2` `dsh-base` 内置 `agent-team`/`tool-agent-team` 与 BizSim 自身不插入 AT 行 + 禁用 `ui-agent-team` + 拒绝 `@deepseek-ai/dsh-experimental-agent-team-profile`。
   - `probes/eval/run.mjs`（P0-4）：移除已删 `tool-subagent-list-agents`，改用 `sdk-app` 现有 `tool-ask-user`/`tool-present` 行的 patch/disable 方式避免 `ask_user_question` 渗漏。
   - `probes/session/follow-probe.mjs`（P1-6）：补 `activate: true`。
   - `tests/contracts/transcript-detail-default.spec.mjs`（P0-5）：对齐 5 键 `ui-chat Config`（含 `foldedReplies`）。
   - `tests/contracts/presets.spec.mjs`、`tests/contracts/dsh-bundle-composition.spec.mjs`、`tests/contracts/cockpit-expert-onboarding.spec.mjs`、`tests/contracts/dsh-whole-client.vitest.ts`（含 N-1 `scrollIntoView` polyfill、N-2 根因排查修复、`started subagent <name>` 用例）、`tests/checks/release/*.test.mjs`、`tests/cli/*.e2e.mjs`（更新 mock DSH/Node 版本断言）。
   - 重录 `snapshots/surface/assembled.json`（`pnpm run surface:record`）与刷新 `snapshots/session/lead-short/*`（`BSIM_SNAPSHOT_REFRESH=1`）。
4. **OpenSpec 契约、文档与发布物同步**：
   - 以 **1 个 `class: protected` OpenSpec change（`dsh-0-2-2-host-migration`）** 同步 4 份能力 delta：`platform/host-boundary`、`platform/distribution`、`agent/orchestration`、`cockpit/ui`（同步 `docs/reference/spec-trace.md` 并顺带完成 `0.6.0` minor 切线触发的 `T-028` 契约抽查）。
   - 更新 `README.md`、`packages/bizsim-pack/README.md`、`packages/bizsim-pack/CHANGELOG.md`、`docs/distribution/{contract,pack-conformance,release}.md`、`docs/architecture/roles-and-pev.md`、`probes/e2e/README.md`、`tools/release/{manual-facts,export-dist}.mjs`，并执行 `pnpm export-dist` 与 `pnpm test:mutants --record-baseline` 收口。
5. **全局 `0.2.2-rc.5` 真环境终验**：
   - 全量跑通 `pnpm openspec:check`、`pnpm verify --strict-warnings`、`pnpm typecheck`、`pnpm test:coverage`、`pnpm test:client:whole`、`pnpm test:mutants`、`pnpm run release:smoke`。
   - 用本机已升级的全局 `dsh`（`0.2.2-rc.5`）在隔离临时 `DSH_HOME` 中实装 `_dist/dsh-bizsim-pack-0.6.0.tgz` 完成真实启动与页面冒烟验收（绝不碰 `~/.dsh` 与端口 `3080`）。

### 7.3 长远架构定案（Owner 拍板，取代早先 5 项待决草稿）

复核上游 `0.2.2` 真实升级指南与本仓架构契约后，5 项策略决策均从**长远正确性**出发收口定案（修正了早先两项偏短视的保守推荐）：

| 决策项 | 长远定案 | 关键理由 |
|---|---|---|
| **D1 版本与引擎切线** | `0.6.0`；`engines.dsh: ">=0.2.2-rc.5 <0.3.0"`；`engines.node: ">=24.9.0"`；`peerDependencies: ">=0.2.2-rc.5"`；CI 全升 Node 24 | `@deepseek-ai/dsh@0.2.2-rc.5` 硬要求 `node >= 24.9.0`，如实宣告（`R-012`）；`0.5.6` 留在 `master`/tag 服务 `0.2.1` + Node 22 用户，不背双宿主债。 |
| **D2 `fs-observation-policy`** | **跟随 `0.2.2` 默认关闭**（不在 `cordis.patch.yml` 逆向覆写；**推翻初稿保守推荐**） | 上游 `v0.2.2-alpha.2` 保留了 `write`/`edit` 提示、review capture、sandbox 与 `fs/observed`；BizSim 关键状态已由 `bsim` 单写者（`CHARTER §2`）与宿主 guard 保护；强开反而给 `bsim init` 脚手架模板制造 `FS_NOT_OBSERVED` 空转轮次（`trajectory-diagnose.mjs:408` 已将此列为摩擦信号）；零逆向覆写更利于长远跟进 `apply_patch`/`tool-fs`。 |
| **D3 `tool-subagent-control` `interrupt`** | **显式设 `config: { interrupt: false }`**（**推翻初稿保守推荐**） | 上游 `v0.2.2-rc.1` 在 `dsh-base` 与全部内置 Web 预设及 Team 模式统一关闭 `interrupt_agent`，防止模型误杀进行中的子代理留半成品；BizSim 专家为有界 depth-1 角色且 Lead 6 个 skill 从未调用 `interrupt_agent`（全程用单向 `send_message`，`R-016`）；显式对齐可省 1 个无用工具的每轮 KV-Cache 占用。 |
| **D4 `skill-office`** | 在 `cordis.patch.yml` **显式禁用**（`disabled: true`） | 守住 `R-011`（无环境技能污染）、`R-014`（worker 角色最小工具面）与 `R-015`（`<available_skills>` 字节上限）；BizSim 已有零依赖确定性 `bsim ingest`，且上游明示支持 patch 禁用。 |
| **D5 `ui-agent-team` & `ui-brand-official`** | 在 `cordis.patch.yml` **双双显式禁用**（`disabled: true`） | `ui-agent-team` 暴露冲突的 Team 开关与 `/team`（`R-004`）；`ui-brand-official` 的像素鲸鱼背景与 BizSim 商业首页品牌（`cockpit/ui`）视觉冲突；均保持 `R-059` 礼貌客人语义（profile patch 可覆写恢复）。 |

### 7.4 产出与交接

- 本调研结论、复审修正与 5 项长远定案已全部同步至落地 Issue：[2026-12-06-dsh-0-2-2-migration](../../issues/2026-12-06-dsh-0-2-2-migration.md)（`推敲中` → 就绪待转 `待落地` 与 `openspec:new dsh-0-2-2-host-migration`）。

---

## 八、动手前深度摸底与二层只读探针实证（消除全部“心里没数”项）

在正式修改任何业务代码前，对照 `vendor/dsh`（`dsh-v0.2.2-rc.5`）完整源码与上游迁移手册（含 2026-12-06 20:12 新版 `04-client-ui-and-slots.md` 与 `06-user-experience-ui-and-ux.md`），对全部 7 个潜在不确定点完成了源码级核实与 `/tmp` 隔离实跑探针：

1. **`probes/eval/run.mjs`（P0-4）精确行 ID 查清**：
   - 核读 `vendor/dsh/packages/bundle/sdk-app/cordis.patch.yml`：`0.2.2` `sdk-app` 新增内置 `tool-office`、`tool-schedule`、`tool-ask-user`、`present`（注意 ID 为 `present` 而非 `tool-present`），并开启了 `tool-plugin-manager`；`dsh-base` 同时带有 `tool-agent-team`。
   - 精确改法：`disableAlways` 移除 `tool-subagent-list-agents`，新增 `tool-office`、`tool-schedule`、`tool-plugin-manager`、`tool-agent-team`；对 `tool-ask-user` 改用按角色 override/disable（不再 `- insert:`）；对 `present` 在非 Lead 角色显式 `{ id: 'present', disabled: true }`。
2. **二层回放探针（`/tmp` 隔离 tarball 实跑 `lead-short` + Web 启动）100% 拿到真实差异**：
   - **Web 首屏引导**：`bootPayloadProblems` 返回 **`[]`**（`dsh-bizsim-pack/client.js` 在 `0.2.2-rc.5` 上正常注入）。
   - **技能目录**：在 `cordis.patch.yml` 禁用 `skill-office` 后，生成的 `skill-catalog` 与已提交 `snapshots/session/lead-short/skill-catalog.expected.md` **逐字节完全一致**（零 Office 技能渗入，零提示词格式漂移）。
   - **Lead 工具表（保持 23 个工具）**：移除了 `interrupt_agent`（因 D3 设 `interrupt: false`），自动新增 `@deepseek-ai/dsh-tool-subagent-control` 主入口提供的 **`wait_agent`**，`list_agents` 自动挂载；`apply_patch`（已核 `vendor/dsh/packages/fs/tool-fs/src/index.ts:53` 默认 `false`）、`team_*`、`office_*`、`schedule_*` **零渗入**。
   - **System Prompt（精确 5 处上游预期差异）**：`read` 增补 `sed, head, or tail`；`write`/`edit` 去掉 `(the default fs-observation-policy requires it)` 但保留读前引导（印证 D2）；`subagent` 新增“仅等子代理结果时直接结束轮次，不要 sleep 或轮询”（强对齐 `R-016`）与并发修改协调提示；`present` 文案微调；`VOLATILE_PROMPT_MARKER` 在 `vendor/dsh/packages/context/harness-dev-context/src/index.ts:40` 原样保留。
3. **`tool-views.mjs`（P1-1）精确类型合同查清**：
   - 核读 `vendor/dsh/packages/subagent/subagent/src/projection-types.ts:25-43` 与 `vendor/dsh/packages/subagent/tool-subagent/src/index.ts:270`：
     - 工具结果文本为 `started subagent <name>`，且顶层调用的 result presentation metadata 持久化 `{ kind: 'activation', name }`；
     - `SubagentCatalogEntry` 精确字段为 `{ id: SessionId, createdAt: number, mode, label?, name?: string }`。
   - 精确改法：`extractSubagentRef(block)` 优先读 `block.meta?.name` 再回退正则解析 `started subagent <ref>`，在 `useSessions` selector 中按 `item && (item.id === ref || item.name === ref)` 解析出真实 UUID `resolvedChildId`（查不到时回退 `ref` 兼容历史 UUID），并统一传给 `state.byId`、`useSessionStatus` 与 `subagentChatAddress`。
4. **N-2（`WorkspaceBrowser` `setState-in-render` 警告）精确根因查清**：
   - 全量排查 `packages/bizsim-pack/src/client/surfaces/` 确认零组件在 render 期间写 `workspaces`/`sessions`。
   - 该条目是上游 `0.2.2` `SessionMaybeEntryBody` 渲染期发出的 React `Warning:`，**并非** `SlotErrorBoundary` 崩溃；仅因 `tests/contracts/dsh-whole-client.vitest.ts:265` 用 `/SlotErrorBoundary/i` 匹配了整条 warning 的 React component stack。阶段二禁用 `ui-agent-team` + `ui-brand-official` 后先复测是否自消；若上游仍发该 warning，则收窄崩溃匹配正则至错误消息本身而非 benign warning 的组件栈，确保真实崩溃仍红灯。
5. **Client UI 破坏项与 `shell.mjs` DOM 锚点 100% 零命中/全保留**：
   - 对照新版 `04-client-ui-and-slots.md` 全仓检索 `useAnchoredPosition`、`getAnchorRect`、`ctx.menus`、`menuTarget`、`sidebar.workspaces.session.menu.item`、`sidebar.right.tab.menu.item`、`ProcessActivity`、`SessionLogDownload`、`addLanguage`、`ui-deepseek-model-label`，在 `packages/bizsim-pack/src/client/` 与 `tests/` **0 命中**。
   - 核对 `packages/bizsim-pack/src/client/shell.mjs:244-286` 依赖的全部 7 个宿主 DOM 锚点（`conversation.hero.brand.mark`、`todo-panel`、`data-presented-files-row`、`settings.action`、`Show coding view`、`data-composer-dock`、`data-model-id`），在 `0.2.2` 源码中 **7/7 原样保留**。
6. **`dsh-web-app` 全量 620 行逐行审计完成**：
   - 确认 `0.2.2` 新增默认行中仅 `skill-office`、`ui-agent-team`、`ui-brand-official` 3 项需在 `cordis.patch.yml` 禁用；其余新增行（`ui-context-menu`、`ui-file-actions`、`ui-file-drag`、`message-quotes`、`office-kit`、`ui-account-notifications`）均是有益基础能力；桌面专属行（`workspace-dependencies`、`ui-sidebar-browser`、`desktop-product-telemetry`、`product-analytics`）在 Web 端已自带 `profileContext?.name !== 'desktop'` 自禁用。
7. **用户侧单向数据目录提醒（来自 `06-user-experience-ui-and-ux.md`）**：
   - `0.2.2` 可直接读取 `0.2.1` 历史会话，但升级后新写入的具名 Subagent（`subagent/catalog` payload v3）与 Team 事件**无法回退给 `0.2.1` 读取**。必须在 `packages/bizsim-pack/CHANGELOG.md`（`0.6.0` 节）与 `tools/release/export-dist.mjs` 生成的 `_dist/安装手册.md` 中明示该单向升级注意事项与升级前备份建议。
