---
status: 待落地
opened: 2026-12-15
type: Task
---

# Issue: DSH 0.3.0 升级适配：vendor/dsh 0.2.2-rc.5 → 0.3.0-rc.2 及本仓适配

> 来源研究：[2026-12-15-dsh-0-3-0-upgrade-adaptation](../research/2026-12-15-dsh-0-3-0-upgrade-adaptation/README.md) · 材料：[2026-12-15-dsh-0-2-2-to-0-3-0-adaptation.md](../research/2026-12-15-dsh-0-3-0-upgrade-adaptation/2026-12-15-dsh-0-2-2-to-0-3-0-adaptation.md)（逐条证据、行号、复现命令）

## 问题与期望结果

本仓 `vendor/dsh`（子模块）与包契约钉在 `dsh-v0.2.2-rc.5`
（`9c2670d3bce5275e0d1610272958121af87787bb`），而上游已发布 `dsh-v0.3.0-rc.2`
（`3c8592f5417a5cb74e52832ac656260f3a3b58ee`）。0.2.2-rc.5 → 0.3.0-rc.2 是一次大跨度破坏性升级：

- **直接拦启动/安装**：宿主 Node 门槛改为 `^24.22.3 || >=26.13.1`（排除 Node 25）；`engines.dsh`
  上限 `<0.3.0` 的插件会被启动预检禁用整包；`cordis.patch.yml` 里 `ui-settings-plugins` /
  `ui-settings-plugin-inventory` 两个行所属的包已删。
- **静默行为变化**：`ctx.tools.register(tool, { when })` 被移除（步骤级条件改为按 Agent 的
  工具注册表），本仓 `bizsim_calc/state/check` 的"仅 Lead + 活跃案件"可见性会失效；
  `WebRoute.auth` 缺省 `required`，读路由的"本地可读"行为会变 401/503；
  `connection.requestRejection` 被删（换 `connection.admit(): PeerAdmission`），
  本仓写路由的 `callerRefusal` fail-closed 会**让 5 个 `POST /bizsim/*` 全部 401**；
  `tool-fs.applyPatch` 默认跟随 `edit`，角色会多出 `apply_patch`。
- **机械适配**：React 18 → 19、`patchedDependencies`（pi-ai 1.3.0 → 1.9.0）、vendor
  `MANIFEST.json` 的 `reviewedUpgradeGuides` 要补 9 个新 version 目录、vendor 门禁硬编码 tag、
  硬编码版本号的测试与 spec 文本、surface 快照与 page fixture 过期、4 个能力的 main spec
  契约文本要改。

**期望**：在显式人类指令下，把 `vendor/dsh` 经**干净上游同步**升到 `dsh-v0.3.0-rc.2`，
并一次性把本仓（pack 清单/presets/host/客户端/测试/门禁/工具链/文档/OpenSpec）适配到 0.3.0：
不手改/不 patch `vendor/dsh`，全套门禁与真实运行验收全绿，按 repo 流程以 1 个
`class: protected` change + 4 份 spec delta 落地，证据可复跑。

## 当前情况

- `vendor/MANIFEST.json`：tag `dsh-v0.2.2-rc.5` / commit `9c2670d3bce5275e0d1610272958121af87787bb`；
  `reviewedUpgradeGuides` 15 个旧 version 目录；`checks/gates/vendor.ts:47` 硬编码该 tag。
- 本轮**已完成对 0.3.0-rc.2 tag 源码的逐点核对**（不是只读手册），结论与证据见研究材料：
  - P0/A1 `packages/bizsim-pack/package.json:90` `engines.dsh: ">=0.2.2-rc.5 <0.3.0"` → 0.3.0 预检禁整包；
  - P0/A2 Node `>=24.9.0`（pack、根 `package.json:8,13`、`tools/dev/require-node.ts:13`；
    `tests/checks/dev/node-version.test.ts` 还断言 25.0.0 通过）→ 新范围 `^24.22.3 || >=26.13.1`；
  - P0/A3 `cordis.patch.yml:107-110` 两个已删行 → pack 门禁 `checkPatchRowIds` 会红；
  - P0/P1/A5 `typed-tools.ts:594-607` 的 `{ when }` → 0.3.0 `register(tool)` 只收 1 参；
  - P0/P1/B1 `routes.ts:719-741` 的 `requestRejection` 被删 + 读路由缺省要认证；
  - P1/B2 `tool-fs.applyPatch` 默认跟随 `edit`（0.3.0 base bundle 不再写 `applyPatch: false`）；
  - P1/A4 React 18 → 19；P1/B4 快照/fixture 过期；B5 16 份新 persistence ack（单向）；
  - 已确认**无变化**：26 个 peer/inject 包、14 个槽名、preset/patch 配置键、`session/*`/`tools/*`
    事件、`systemPrompt.context`、`webServer.register`、`logger.exporter`、客户端 `sessions.create`
    /`sessions.list.getSnapshot`/`sidebarRight`/`sidebarRightTabs`/`locale` 等（研究 §5）。
  - `openspec/specs` 中需要改契约文本的 4 个能力：`platform/distribution`（engines 范围）、
    `platform/deployment`（25 行禁用清单含两个已删名）、`platform/host-boundary`（`when` 可见性措辞 +
    "DSH `0.2.2`" 版本串）、`cockpit/projection`（request rejection 措辞 + 读路由 anonymous）。
  - 0.3.0 bump 对 `openspec/triggers.md` 的 T-029/T-030/T-031/T-032 **均不触发**（研究 §4.5 有证据）。

## 未决问题

- **技术/产品选择已在 `## 方案与取舍` 定案**（D1–D5），无未决技术分歧。
- **仅余治理审批**：本迁移属 `class: protected`（vendor boundary），change 的 proposal 需要
  `approver: human: user` + `decision: approved`（本对话用户已显式指示升级 `vendor/dsh` 并按本卡计划推进）。

## 下一步

1. 把本卡推进到 `待落地`：`pnpm backlog:move 2026-12-15-dsh-0-3-0-upgrade-adaptation --status 待落地`。
2. 建 change：`pnpm openspec:new dsh-0-3-0-upgrade-adaptation --issue 2026-12-15-dsh-0-3-0-upgrade-adaptation --domain platform --domain agent --domain cockpit`
   （写 proposal/design/tasks + 4 份 delta spec；`class: protected`，approval 记 `human: user`）。
3. 按 W1–W7 落地（见 `## 方案与取舍`）：
   - **W1 仓库侧基础**：`vendor/MANIFEST.json`（tag/commit + 24 个 `reviewedUpgradeGuides`）、
     `checks/gates/vendor.ts:47`、`pnpm-workspace.yaml`（pi-ai patch 1.9.0、vendor globs、
     `minimumReleaseAgeExclude`）、Node 范围（根 preinstall/engines、`tools/dev/require-node.ts`、
     相关测试）、React 19 依赖。
   - **W2 vendor 同步与构建**：干净上游 fetch/checkout `dsh-v0.3.0-rc.2`（不手改 vendor；先
     `vendor/dsh` 干净同步，再 `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`
     与 `pnpm vendor:build`），并确认 `pnpm install` 干净。
   - **W3 pack 清单与 patch**：`engines.dsh`/`engines.node`/peer 范围、`cordis.patch.yml` 删两行并复核
     28 行禁用清单与注释、各 preset `tool-fs` 行补 `applyPatch: false`。
   - **W4 host 适配**：`typed-tools.ts` 去 `{ when }` → 结构化 `AgentToolRegistry` 等价实现
     （`ctx.tools.include` + `agent/created`/`session/event`/`agent-preset/selected` 重算 + `set(agent, names)`，
     保留 guard）；`routes.ts` 的 `callerRefusal` 改 `connection.admit`，读路由显式 `auth: 'anonymous'`；
     更新相关结构与测试。
   - **W5 客户端与测试面**：React 19 类型/测试、`ui-primitives/src/index.ts` → `src/client/index.ts`
     路径（`tests/contracts/dsh-client-contracts.spec.ts:246`）、whole-client 禁用清单测试、
     合约/集成测试对 0.3.0 的适配、重录 `snapshots/surface/assembled.json` 与 page fixture。
   - **W6 契约/文档/openspec**：4 份 delta spec、`docs/reference/spec-trace.md` 相关行、
     `docs/architecture/cockpit.md` 的 requestRejection 段落与版本串、README/安装手册/CHANGELOG、
     `openspec/triggers.md` 不触发登记、`openspec/rejected` 扫描记录。
   - **W7 全量验证与收口**：`pnpm openspec:check`、`pnpm verify`（`--strict-warnings`）、`pnpm test`
     （按时间预算可 `verify:fast` 起、再全量）、`dsh --profile` 组合与启动无
     `disabling profile plugin row`；`pnpm openspec:archive dsh-0-3-0-upgrade-adaptation --issue 2026-12-15-dsh-0-3-0-upgrade-adaptation --close --review user --reviewer human:user --note ...`；
     研究题 `已定性` + 归档。
4. 每一步的实跑输出写进 change 的 Delivery Record / 卡片的 `## 落地关联`；不得以"静态检查"冒充运行证据。

## 方案与取舍

**选中方案：1 个 `class: protected` change（`dsh-0-3-0-upgrade-adaptation`），4 份 delta，按 W1–W7 顺序一次落地。**

- **D1（engines 范围）**：`engines.dsh: ">=0.3.0-rc.2 <0.4.0-0"`、`engines.node: "^24.22.3 || >=26.13.1"`；
  peer 依赖下限随 pin 走（`>=0.3.0-rc.2` 等），不写无上限（`R-012`）。上限必须 `<0.4.0-0` 形式
  （`<0.3.0` 会挡 rc.2）。
- **D2（typed tools 可见性）**：不引入 `@deepseek-ai/dsh-tools` peer（pack 的 peer 集合由
  patch `name:` + `dsh.client.inject` 推导，见 `checks/gates/pack.ts:248-262`，直接加会被
  `declares unmounted` 拒）；按 0.3.0 `AgentToolRegistry` 语义在 `typed-tools.ts` 内做结构化等价
  registry（`get(name,scope)`/`getAll(scope)` + `WeakMap` added + `tools.include(registry)`），
  在 `agent/created`、`agent-preset/selected`、`session/event`（working-directory/change、
  turn/start、turn/end、tool/result、agent-preset/selected）后重算并 `set(agent, names)`；
  `ctx.tools.guard()` 保留作为 fail-closed 第二道。风险：两步之间状态翻转可能滞后一步（0.2.2 的
  `when` 是每步求值）；guard 仍拒绝未授权调用（`exec.agent` 可读）。
- **D3（路由认证）**：写路由继续走主机 caller decision——`callerRefusal` 从
  `ctx.connection.requestRejection(req)` 改为 `ctx.connection.admit(req)`，按
  `{ rejection }` 返回状态（`{ peer }` 放行），保留 fail-closed（无 connection 服务/无 admit → 401）；
  读路由显式 `auth: 'anonymous'` 保持 `docs/architecture/cockpit.md` 的单用户 localhost 读行为
  （`WebRoute.auth` 缺省 required 时读路由会 401/503）。写路由保留缺省 `required`（由主机
  `webserver/authorize` 再校验一次是允许的），handler 内 `admit` 是最终决策。
- **D4（apply_patch）**：保持角色面无 `apply_patch`——各 preset 的 `tool-fs` 行写 `applyPatch: false`
  （0.2.2 默认 false，0.3.0 默认跟随 edit=true）。
- **D5（agent-team 字符串/其余）**：`AGENT_TEAM_PROFILE_BUNDLE` 常量保留（旧 profile 仍可能带该
  bundle，属字符串匹配无运行风险），README 注释标 0.3.0 已退役；`dsh-experimental-*` 包不引入。

**被否决方案**：
- *只换 pin 不改代码*：本仓至少 5 条会红/坏（A1–A3、A5、B1），不可行。
- *不升 vendor，只改本仓声明*：与"升级 vendor/dsh"的显式人类指令背道而驰，且 0.2.2 仍是旧宿主。
- *为 `{ when }` 给 dsh-tools 加 peer*：触发 pack gate 的 `declares unmounted`，且违背本仓"host 零运行时依赖、
  只做结构性接口"约束（`R-003` 精神）。
- *手改 vendor/dsh 或 patch*：违反 `R-001` 铁律；只走干净上游同步。
- *不写 spec delta 直接改实现*：4 个能力的规范文本与实现会漂移，gate/`openspec:check` 要求对齐。

**`openspec/rejected/` 与 `openspec/triggers.md` 核查**：
- 遵守/避开：`R-001`（vendor 只读 + 仅显式人类指令下干净同步）、`R-003`（不新增第三方运行时依赖）、
  `R-004`（不挂 Agent Teams 行、禁用 `ui-agent-team`）、`R-008`（host 入口禁 default export）、
  `R-011`（不合并 profile config 进 digest、不自动开技能根）、`R-012`（有界 `engines.dsh`、不重切
  同版本产物）、`R-014`（worker 不挂 shell/web/HITL 工具）、`R-019`（唯一 state 写者）、
  `R-059`（不写 `~/.dsh`、不绑 3080）。
- Triggers：`T-029`/`T-030`/`T-031`/`T-032` 对 0.3.0 **均不触发**（证据见研究 §4.5）；归档前在
  Delivery Record 记录。

## Change map

- change_count: 1
- changes: dsh-0-3-0-upgrade-adaptation
- carried_by: none
- why_this_many: 宿主代际迁移（pin + engines/Node/React + pack patch/presets + host tools/routes + 测试/快照/文档 + 4 份 spec delta）共享同一个原子生效边界（vendor pin），拆开会产生过不了 `verify`/`test` 的半态。
- not_split_because: 无法在不改 `engines.dsh`、pack patch 两行、`{ when }` 迁移与路由认证的情况下独立提交 vendor pin；按 `issues-to-openspec` 方法,以 1 个 `class: protected` change 承载跨 `platform/distribution`、`platform/deployment`、`platform/host-boundary`、`cockpit/projection` 的契约更新（>3 能力是已定案的单 host 代际迁移，不是 change factory）。
- landing_order: dsh-0-3-0-upgrade-adaptation

## 验收标准

- **AC1（Pin 与 vendor 门禁）**：`vendor/dsh` 干净同步到 `dsh-v0.3.0-rc.2`（`3c8592f5417a5cb74e52832ac656260f3a3b58ee`），`git -C vendor/dsh status --porcelain` 为空；`vendor/MANIFEST.json` 的 tag/commit 更新，`reviewedUpgradeGuides` 与盘上 24 个 version 目录双向一致；`checks/gates/vendor.ts` 不再硬编码旧 tag 且 vendor gate 绿。
- **AC2（engines/Node/React/workspace 基础）**：`packages/bizsim-pack/package.json` 的 `engines.dsh` 含 `0.3.0-rc.2` 且上限 `<0.4.0-0`、`engines.node` 为 `^24.22.3 || >=26.13.1`；根 `package.json` engines/preinstall、`tools/dev/require-node.ts` 一致；`tests/checks/dev/node-version.test.ts` 断言 25.x 被拒；React/react-dom/`@types/react*` 为 19；`pnpm-workspace.yaml` 的 `patchedDependencies`（pi-ai 1.9.0）与 vendor globs 与 0.3.0 对齐；`pnpm install` 零错。
- **AC3（cordis.patch 与 pack 门禁）**：`cordis.patch.yml` 不再有 `ui-settings-plugins`/`ui-settings-plugin-inventory` 两行；pack gate 绿；0.3.0 组合的 `dsh --profile <p> --dump-config` 与启动输出无 `disabling profile plugin row`、无 unmatched row id 警告；`platform/deployment` 的禁用行 spec delta 已写。
- **AC4（typed tools 按 Agent 可见性）**：在 0.3.0 下 `bizsim_calc/bizsim_state/bizsim_check` 仅对「Lead + 活跃案件」Agent 可见并可调用；worker/无案件会话不可见且直接调用以 `BIZSIM_TOOL_ROLE_DENIED` 拒绝（guard 仍生效）；相关测试（tool-parity、host 集成）绿；`platform/host-boundary` 的 typed tools spec delta 已写。
- **AC5（路由认证）**：0.3.0 下 5 个 `POST /bizsim/*` 写路由经 `connection.admit` 决策：已认证调用保持 200/201，未认证 401/403/503 且不产生副作用；读路由（projection/final/cases/run-settings/workspace GET）显式 anonymous 且行为不变；`cockpit/projection` 的 write-route caller decision spec delta 已写；测试覆盖。
- **AC6（客户端/机械适配与快照）**：preset 的 `tool-fs` 行写 `applyPatch: false`；React 19 类型适配；`tests/contracts/dsh-client-contracts.spec.ts` 的 `ui-primitives` 源路径改为 `src/client/index.ts`；whole-client 禁用清单测试去掉两个已删包；`snapshots/surface/assembled.json` 与 page fixture 已重录并与 0.3.0 一致；文档（README/安装手册/`docs/distribution/*`/`docs/architecture/cockpit.md`/CHANGELOG/AGENTS.md）版本串与措辞同步。
- **AC7（全量门禁）**：`pnpm openspec:check`、`pnpm verify --strict-warnings`、`pnpm test`（按预算先窄后全）全部实跑通过，输出记录在 change 的 Delivery Record；`pnpm verify:fast` 可为前置。
- **AC8（收口与证据）**：`pnpm openspec:archive dsh-0-3-0-upgrade-adaptation --issue 2026-12-15-dsh-0-3-0-upgrade-adaptation --close --review user --reviewer human:user --note ...` 成功（change 归档、delta 并入 specs、本卡 `已结` 且 AC1..AC8 逐条 itemize）；研究题 `已定性` 并归档；triggers 不触发登记在 Delivery Record。
