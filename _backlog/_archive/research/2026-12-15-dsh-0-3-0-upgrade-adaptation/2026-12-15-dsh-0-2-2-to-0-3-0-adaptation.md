---
topic: dsh-0-3-0-upgrade-adaptation
intent: >-
  回答「vendor/dsh 从 dsh-v0.2.2-rc.5 跳到 dsh-v0.3.0-rc.2，本仓（bizsim-pack 清单 / presets /
  host / 客户端 / 测试 / 门禁 / 工具链 / 工作区）有哪些必须适配的破坏点、哪些无需改动」，
  并为后续的升级 issue / OpenSpec change 提供逐条证据与建议顺序。对照基线：
  本仓 vendor/dsh = 9c2670d3bce5275e0d1610272958121af87787bb（dsh-v0.2.2-rc.5），
  目标 = 3c8592f5417a5cb74e52832ac656260f3a3b58ee（dsh-v0.3.0-rc.2）。
---

# DSH 0.2.2-rc.5 → 0.3.0-rc.2 升级适配调研（2026-12-15）

## 0. 一句话结论（第二轮复核后更新）

**要适配，而且不是一个文件的事。** 第二轮逐 API 复核新增/修正了三条关键事实：

1. **P0（新增，最直接）**：写路由的 `ctx.connection.requestRejection` 在 0.3.0 被删（换
   `connection.admit(): PeerAdmission`）；本仓 `callerRefusal` 在无法调用时 fail-closed 返 401 →
   **5 个 `POST /bizsim/*` 写路由全部 401**（§3.4）。
2. **修正**：读路由不是"可能受影响"，而是 0.3.0 `WebRoute.auth` 缺省 `required` 会把文档化的
   本地读行为变成 401/503 —— 必须显式 `auth: 'anonymous'` 才能保持现状（§3.4）。
3. **补充**：除了实现适配，还有 **4 个主 spec 能力有可观察契约文本要改**（distribution 的
   engines 范围、deployment 的 25→23 禁用行、host-boundary 的 typed tools `when` 与非 0.3.0
   版本串、cockpit/projection 的 caller decision 措辞）——见 §4.5。

其余原来的结论不变：P0 = `engines.dsh` 上限 `<0.3.0`（启动预检禁整包）、Node 范围
`^24.22.3 || >=26.13.1`（排除 25）、`cordis.patch.yml` 两个已删禁用行；P1 = `{ when }` 被移除
（`bizsim_*` 可见性）、`tool-fs.applyPatch` 默认跟随 `edit`；仓库侧/工具链侧一批机械适配
（vendor MANIFEST、patchedDependencies、React 19、硬编码版本测试）。

判断依据来自**对照 0.3.0-rc.2 tag 的源码**（不是只读手册），并以本仓 `vendor/dsh`（0.2.2-rc.5）
做同点核对；所有引用都在下面给出同一仓库内的文件:行号或 tag 路径。

**修订记录**：2026-12-15 第二轮——新增 §3.11（`AgentToolRegistry` 结构化迁移设计）、
§4.5（需要写 delta 的 4 个能力 + triggers 扫描）、修正 §3.4（`requestRejection` 删除 →
`admit`，读路由必须 anonymous），并更新 §2 矩阵 B1 与 §6/§7。

---

## 1. 基线与取证方式

| 项 | 值 |
|---|---|
| 本仓 pin | `vendor/MANIFEST.json`：tag `dsh-v0.2.2-rc.5`，commit `9c2670d3bce5275e0d1610272958121af87787bb` |
| 目标 | `dsh-v0.3.0-rc.2`，commit `3c8592f5417a5cb74e52832ac656260f3a3b58ee`（与 `_misc/plugin-migration-0.2.2-to-0.3.0/00-index.md` 的基线一致） |
| 取证渠道 A | `~/deepseek-harness` 是上游源码仓，含 `dsh-v0.3.0-rc.2` tag；用 `git show/grep` 直接对目标源码验证 |
| 取证渠道 B | 本仓 `vendor/dsh/`（0.2.2-rc.5）做同点核对 |
| 取证渠道 C | 本仓实际代码/测试/门禁的扫描（`rg`，不含 vendor） |
| 手册 | `~/deepseek-harness/_misc/plugin-migration-0.2.2-to-0.3.0/`（00–08 共 9 篇）——作为索引与分诊，**以上游 tag 源码为准** |

**升级指南目录数量差**（vendor 门禁要求 `reviewedUpgradeGuides` 与盘上 `/docs/upgrade-guide/<version>/`
双向一致，见 `checks/gates/vendor.ts:111-140`）：
0.2.2-rc.5 有 15 个 version 目录，0.3.0-rc.2 有 24 个；**新增 9 个**：
`v0.2.2-rc.2`、`v0.2.2-rc.5`、`v0.2.3-alpha.1`、`v0.2.3-alpha.2`、`v0.2.3-alpha.3`、
`v0.2.3-alpha.4`、`v0.3.0-alpha.1`、`v0.3.0-rc.1`、`v0.3.0-rc.2`。
当前 `vendor/MANIFEST.json` 列了 15 个旧目录，升级后这 9 个必须补进
`reviewedUpgradeGuides`，否则 vendor 门禁直接红。

---

## 2. 结论矩阵

| # | 领域 | 结论 | 级别 | 证据（本仓 → 目标） |
|---|---|---|---|---|
| A1 | 清单 `engines.dsh` 上限 | 必须改，否则 0.3.0 启动预检**禁用整个 pack** | **P0** | `packages/bizsim-pack/package.json:90` `">=0.2.2-rc.5 <0.3.0"`；0.3.0 `app-boot` 预检有 `engines.dsh` 只看它 |
| A2 | Node 范围 | 必须改；不是简单抬 floor，是两段范围 `^24.22.3 \|\| >=26.13.1`（**排除 Node 25**） | **P0** | `packages/bizsim-pack/package.json:89`、根 `package.json:13`（preinstall）、`tools/dev/require-node.ts:13`（`MIN_NODE = '24.9.0'`）、`tests/checks/dev/node-version.test.ts:13-17` 断言 25.0.0 通过 |
| A3 | patch 行两个已删包 | 必须删这两行 id，否则本仓 `pack` 门禁红 + loader 警告 | **P0** | `packages/bizsim-pack/cordis.patch.yml:107-110` 禁用 `ui-settings-plugins` / `ui-settings-plugin-inventory`；0.3.0 base/web-app 两 bundle 已无这两个 row id；`checks/gates/pack.ts:158-177` 会对缺失行报错；0.3.0 include 对不存在 id 只 warn（`vendor/include/src/patch.ts:155`） |
| A4 | React 18 → 19 | 必须改类型/开发依赖；**客户端 bundle 已经 external react** | **P0/P1** | 根 `package.json:123-134` `react ^18.2.0`、`@types/react ~18.3.1`；0.3.0 客户端 React 19.3；`react-dom/test-utils`、`ReactDOM.render`、`findDOMNode` 移除 |
| A5 | `ctx.tools.register(tool, { when })` | **已移除**；`{ when }` 被静默忽略，`bizsim_calc/state/check` 失去「仅 Lead 且有活跃案件时可见」 | **P0/P1** | `packages/bizsim-pack/src/host/typed-tools.ts:601-607` 传 `{ when }`；0.3.0 `packages/core/tools/src/index.ts:168` `register(tool: ToolDefinition)` 只收 1 个参数；升级指南 `v0.2.3-alpha.2/tool-registry-roots` 明确 `register(tool, { when })` 移除，替代是 `AgentToolRegistry` + `set(agent, names)` |
| B1 | `/bizsim/*` 9 条 Web 路由：0.3.0 默认要认证 + 写路由自己的 caller 决策 API 消失 | **必须改**：读路由要显式 `anonymous`；写路由从 `requestRejection` 改 `admit`，否则**所有写路由恒 401** | **P0/P1** | 读：`packages/bizsim-pack/src/cockpit/routes.ts:799-832` 9 次 `webServer.register({kind,path,handler})` 无 `auth`；0.3.0 `WebRoute.auth` 默认 `'required'`（`packages/host/webserver/src/index.ts:124,781-783`）。写：`routes.ts:719-741` 调 `ctx.connection.requestRejection(req)`；该 API 在 0.3.0 被删（`git grep requestRejection dsh-v0.3.0-rc.2` 只命中归档指南/笔记），替代是 `connection.admit(request): PeerAdmission`（`packages/client/connection/src/rpc.ts:229`、`rpc-host.ts:117`）——`typeof requestRejection !== 'function'` → `callerRefusal` 返 401 → `POST` 全拒。规范侧：`openspec/specs/cockpit/projection/spec.md:121-123` 的 "request rejection" 措辞与读路由"local-dev behaviour"要写进 delta |
| B2 | `tool-fs.applyPatch` 默认跟随 `edit` | 行为变化：角色无 `applyPatch` 配置时会出现 `apply_patch` 工具 | **P1** | 各 preset `tool-fs` 行无 `applyPatch`（如 `presets/analyst/preset.patch.yml:34-36`）；0.3.0 `tool-fs` 未设 → `config.edit`（默认 true）；0.2.2 默认 false |
| B3 | 客户端 Slot 标准 props 与 `className` 收紧 | 低风险（我们传 `{...props}`，未用 `useTheme`/`responsive`/`document`） | P2 | `registration.tsx` 全部槽注册；`ambient.tsx` 无 `useTheme` 使用；`conversation.hero.brand.mark` 不再接调用方 `className` |
| B4 | 快照/回放夹具、surface 快照过期 | 需要重新录制/重生成 | **P1**（CI） | `snapshots/surface/assembled.json` 仍有 `dsh-tool-office`、`dsh-tool-executor-ptc` 等 0.2.2 字面量（`snapshots/surface/assembled.json:356` 等）；`tests/fixtures/page/session.v4.jsonl.zstd` 为 0.2.2 录制 |
| B5 | 16 份新 persistence ack | 单向兼容：新版本写入的事件旧版本读不了；共享 Session 目录不能混跑 | **P1**（运维/数据） | 手册 §7 / `docs/persistence-changes/`；本仓 fixture 版 `SESSION_FORMAT_VERSION` 仍 4 |
| B6 | 已删/改名包（tool-office / tool-executor-* / cua-bundle / working-directory 等） | 本仓**生产代码**未引用；只有 snapshots 与「禁用清单」测试里有字面量 | P2 | 扫描：生产源码仅 `src/client/contract/dsh-primitives.tsx:1` 导入 `@deepseek-ai/dsh-client-ui-primitives`；`dsh-tool-office` 只出现在 `tests/contracts/tool-parity.spec.ts:124,224` 的禁止清单与 snapshot |
| C1 | `dsh-experimental-agent-team-profile` 已从 0.3.0 包树消失 | 本仓的冲突检测字符串常量仍在（字符串匹配，不是包依赖）；安装/冲突检查对 0.3.0 永远匹配不到真实 bundle，**属陈旧但不再触发** | P2 | `packages/bizsim-pack/scripts/bsim/env.ts:347` `AGENT_TEAM_PROFILE_BUNDLE`；`packages/bizsim-pack/scripts/bsim/commands/doctor.ts:318`、`start.ts:96`、`setup.ts:191`；0.3.0 包树 `packages/experimental` 无 `agent-team-profile`（`git ls-tree` 实测） |
| C2 | 领域包/服务（deepseek-auth、connectors、exec-host、cua 等） | 本仓未使用 → 无需改 | — | 扫描无引用；`peerDependencies` + `dsh.client.inject` 共 26 项包名在 0.3.0 **全部存在**（脚本核验输出 26/26 OK） |
| C3 | 组合/patch 其余行 id | 除 A3 两个外，本仓 `cordis.patch.yml` 的其余 30 个 `- id:` 在 0.3.0 base+web-app 均存在 | — | 逐 id 对照脚本：30 OK / 2 MISSING（即 A3） |
| C4 | `ctx.on('session/event' \| 'session/created' \| 'tools/pre-execute' \| 'tools/change')`、`ctx.systemPrompt.context()`、`ctx.webServer.register()`、`ctx.logger.exporter()`、`ctx.on(..., {prepend:true})`、`user-questions/request` | 签名/存在性未变 | — | 两版源码逐点对齐（详见 §5） |

---

## 3. 破坏点逐条（证据、影响、建议修法）

### 3.1 A1 — `engines.dsh` 上限 `<0.3.0` 会在 0.3.0 启动时整包禁用

- **本仓**：`packages/bizsim-pack/package.json:90`
  `"dsh": ">=0.2.2-rc.5 <0.3.0"`。
- **0.3.0 行为**：`app-boot` 的兼容性预检在组合前判定，**有 `engines.dsh` 时只看它**；
  不匹配的行被加 `disabled` 并打印 `dsh: disabling profile plugin row <id>: <range>`——
  不是崩溃，但整包的行不加载（手册 01 §4、00 §三 P0）。
- **连带**：本仓 `checks/gates/pack.ts:290-297` 要求 `engines.dsh` **必须包含 pinned host**，
  且 `tests/contracts/distribution-contract.spec.ts:56` 硬编码 `/<\s*0\.3\.0/`；
  `openspec/specs/platform/distribution/spec.md:11,16` 把 `>=0.2.2-rc.5 <0.3.0` 写成了
  SHALL 文本；`docs/distribution/release.md:73`、`_dist/安装手册.md:35`、
  `packages/bizsim-pack/README.md:17,346` 也写着旧范围 → 一改范围要**成组**改。
- **建议**：新范围写 `>=0.3.0-rc.2 <0.4.0-0`（或 `>=0.3.0-rc.1 <0.4.0-0`，以实际测过的最低版本为准），
  并把上面所有引用范围的地方一起改成同一串（gates 会互相校验）。

### 3.2 A2 — Node 门槛从 `>=24.9.0` 改为 `^24.22.3 || >=26.13.1`

- **0.3.0**：`package.json#engines.node` = `^24.22.3 || >=26.13.1`（实测 tag）。
- **本仓**：`package.json:8` `">=24.9.0"`、`:13` preinstall 脚本里的 `<24.9` 判断、
  `tools/dev/require-node.ts:13` `MIN_NODE='24.9.0'` + `:20-28` 的 `major<24 || (24 && minor<9)` 判断。
- **注意**：新范围**不是单调 floor**——它排除 25.x。`tests/checks/dev/node-version.test.ts:13-17`
  现在断言 `24.9.0`、`25.0.0` 通过；改成范围后这个测试必须重写（25.0.0 应被拒）。
- **:.nvmrc `24.23.0` 满足 `^24.22.3`，本机 `node -v` 也满足；但 CI/别的机器要同样满足。**

### 3.3 A3 — `cordis.patch.yml` 的两个禁用行已在 0.3.0 删除

- **本仓** `packages/bizsim-pack/cordis.patch.yml:107-110`：
  ```yaml
  - id: ui-settings-plugins
    disabled: true
  - id: ui-settings-plugin-inventory
    disabled: true
  ```
- **0.3.0**：`packages/client/ui-settings-plugins`、`...-plugin-inventory` 两个包**删除**
  （手册 03 §4.1；0.3.0 base/web-app bundle 也无这两个 row id，脚本逐一对照 2/32 MISSING）。
- **影响双面**：
  1. 运行期 loader 只 **warn** `patch: entry %C not found`（0.3.0 `vendor/include/src/patch.ts:155`），
     不阻塞启动 → 是「脏但能跑」；
  2. **但本仓门禁会红**：`checks/gates/pack.ts` 的 `checkPatchRowIds`（`:158-177`）明确把
     「pack patch 替换了 pinned web profile 不存在的 row」判为错误（注释说这是为了防静默失效）。
- **建议**：删掉这两行；同时检查 `cordis.patch.yml:57-64` 的注释（提到「host Office skills」
  等措辞与 28 行计数是否还与 0.3.0 的禁用行数一致）；`tests/contracts/dsh-whole-client-assembly.vitest.ts:31-52`
  的 `expectedDisabled` 列表里也有这两个包名，要一并删。

### 3.4 B1 — `/bizsim/*` 路由的两层变化：WebRoute 默认要认证 + `connection.requestRejection` 被删

**事实（第一层：注册面）**
- **本仓**：`packages/bizsim-pack/src/cockpit/routes.ts:799-832` 注册 9 条路由
  （`/bizsim/projection`、`/final`、`/cases`、`/cases/new`、`/run-settings`、
  `/workspace`、`/workspace/default`、`/session/enter`、`/intake/import`），
  全部只传 `kind/path/handler`，**没有 `auth` 字段**。
- **0.2.2-rc.5**：`WebRoute` 没有 `auth` 字段，路由直接调用 handler，
  无认证层（`vendor/dsh/packages/host/webserver/src/index.ts:52-58`）。
- **0.3.0**：`WebRoute.auth?: WebAuthenticationRule`，**缺省 `'required'`**
  （`packages/host/webserver/src/index.ts:124`、`:781-783`）。缺省 required 时先 bail
  `webserver/authorize`，没有 admitted Peer 就 403/401/503。
- **该变更什么时候进的**：guide 目录名是 `v0.2.2-rc.2/connection-page-peer`，但**实测该 guide 与
  `auth` 字段都在 `dsh-v0.2.3-alpha.1` 才出现**（rc.2/rc.3/rc.4/rc.5 tag 均无，alpha.1 起有），
  所以 0.2.2-rc.5 → 0.3.0 确实撞到。

**事实（第二层：写路由自己的 caller 决策）**
- **本仓** `routes.ts:719-741` 的 `callerRefusal` 调 `ctx.connection.requestRejection(req)`，
  规则是：没有 connection 服务或 `requestRejection` 不可调用 → 返回 401（fail-closed）。
  规范：`openspec/specs/cockpit/projection/spec.md:121-123`「Write routes require the host's
  authenticated caller ... its request rejection: trust fence and cookie/Peer authentication ...
  Read routes keep the documented local-dev behaviour」。
- **0.3.0**：`git grep requestRejection dsh-v0.3.0-rc.2` 只命中归档指南/笔记；
  Connection 改为 `admit(request): PeerAdmission`（`packages/client/connection/src/rpc.ts:229`、
  `rpc-host.ts:117`，返回 `{ peer } | { rejection: 401|403|503 }`）。升级指南
  `docs/upgrade-guide/v0.2.2-rc.2/connection-page-peer/guide.md:12,22` 明确列出移除清单并写
  「Use `admit` instead of `requestRejection`」。
- **后果**：0.3.0 下 `typeof connection.requestRejection !== 'function'` 恒成立 →
  **`POST /bizsim/cases/new`、`/run-settings`、`/workspace/default`、`/session/enter`、
  `/intake/import` 全部 401，写功能全灭**（fail-closed）。这是本轮最直接的 P0 之一。
- **读路由**：规范说 "Read routes keep the documented local-dev behaviour"（`docs/architecture/cockpit.md`
  「single-user localhost」）。0.3.0 缺省 required 会把读路由也变成 401/503 →
  必须显式声明 `auth: 'anonymous'` 才能保持文档化的本地读行为。
- **写路由**：两种自洽做法（design 里选其一）：
  1. 写路由保留 `auth` 缺省 `required`（由主机 webserver 的 `webserver/authorize` 走 connection
     的 cookie/trust 决策），handler 内的 `callerRefusal` 改为读同一个 `admit` 结果并把 refusal
     状态按 `{ rejection }` 返回 —— 规范里的 "SHALL answer with that decision's status" 得以保持；
  2. 写路由也声明 `auth: 'anonymous'`，只用 handler 的 `callerRefusal`（`admit`）作为唯一决策。
     这与规范 "Every write route SHALL apply the host's own caller decision ... and answer with
     that decision's status" 一致，但把 webserver 层放空。
  题外：`Connection.admit` 的 `isTrustedRequest` 仍会因 Host/Origin 不匹配返回 403。
- **连带**：`CockpitRouteContext.connection` 结构（`routes.ts:80,94`）要从 `requestRejection` 改成
  `admit`；probe/e2e 里直接打 `/bizsim/*` 的断言要看有没有带 cookie（多半没有 → 需要 `anonymous`
  读路由或测试桩）；`tests/helpers/whole-client-harness.ts` 的 fetch stub 是客户端侧不经过 server。

### 3.5 A5 — `ctx.tools.register(tool, { when })` 被删除，`bizsim_*` 三件套的可见范围会变

- **本仓** `packages/bizsim-pack/src/host/typed-tools.ts:594-607`：
  ```ts
  const activationOptions = {
    when: (activation) => isLeadActiveCase(ctx, activation.agent),
  }
  tools.register(buildCalcTool(...), activationOptions)   // ×3
  ```
  作用：`bizsim_calc` / `bizsim_state` / `bizsim_check` 仅在「Lead preset 且当前有活跃案件」时
  对模型可见/可调用。
- **0.3.0**：`packages/core/tools/src/index.ts:168` 签名变成 `register(tool: ToolDefinition): () => void`
  （只剩 1 个参数）。JS 多传的参数会被**静默忽略** → 三个工具变成对所有 agent 全局可见，
  且不再随「有没有活跃案件」变化；这与 `tests/contracts/tool-parity.spec.ts` 的
  「closed-set 工具面」契约（Lead 专属 + `EXPECTED_LEAD_HOST_TYPED_TOOLS`）相冲突。
- **0.3.0 的替代**（`docs/upgrade-guide/v0.2.3-alpha.2/tool-registry-roots/guide.md` 步骤 3）：
  用 `AgentToolRegistry` include 进 `ctx.tools`，在 `agent/created`、`agent-preset/selected`、
  条件输入事件、以及加载时对 `ctx.agents.list()` 调 `set(agent, names)`；
  或把工具注册挂到 Lead preset 的作用域里。
- **本仓可参考现成条件**：`isLeadActiveCase(ctx, activation.agent)` 已封装（`typed-tools.ts:601` 附近），
  迁移后仍需在 agent 生命周期事件里重算 `set(agent, [...])`。**这一步非机械改动，建议单列 issue/change。**
- **注意**：`ctx.tools.guard` 与 `exec.agent/name/arguments` 仍在；`tools/pre-execute` 仍 waterfall
  （0.3.0 `packages/core/tools/src/events.ts:18`，注意 `ToolExecutionInput.parent` 现在是对象）。

### 3.6 B2 — `tool-fs.applyPatch` 默认跟随 `edit`：`apply_patch` 会出现在角色工具面

- **本仓** 5 个 preset 的 `tool-fs` 行都没有写 `applyPatch`（如 `presets/analyst/preset.patch.yml:34-36`）；
  0.2.2 默认 `false`（`vendor/dsh/packages/fs/tool-fs/src/index.ts:53` `applyPatch: z.boolean().default(false)`）。
- **0.3.0**：没有任何默认值，`resolveConfig` 取 `config.applyPatch ?? config.edit`（默认 edit=true）→
  `apply_patch` 出现。手册 02 §2 也把它列为 P1 级静默变化，并建议「不要就在 `tool-fs` 行写
  `applyPatch: false`」。

### 3.7 A4 — React 18 → 19（客户端运行时与类型）

- **实测 0.3.0**：`@types/react ~19.3.2`、`@types/react-dom ~19.3.0`（上游根 package.json）。
- **本仓**：根 `package.json:123-124` 是 `~18.3.1` / `~18.3.0`，`:133-134` 是 `react ^18.2.0` / `^18.3.0`。
- **我们的客户端 bundle 已经 external**: `tools/build/client.ts:22-31` 的 `PLATFORM_MODULES`
  把 `react`、`react/jsx-runtime`、`react-dom`、`react-dom/client` 列为 external；
  浏览器里用的是宿主 React 19，所以**渲染路径大概率不用改**。
- **需要改的**：
  - 升级 `react`/`react-dom`/`@types/react`/`@types/react-dom` 到 19（前提是 0.3.0 宿主提供）；
  - 扫描并替换被移除 API（我们用 `rg` 扫过，产出源码/测试**未命中** `ReactDOM.render`、`findDOMNode`、
    `react-dom/test-utils`、`defaultProps`；`dom-replay.ts` 的 `resolveReact()` 是从 pnpm 里找
    `react@`/`react-dom@`，vendor 换到 19 后它找的版本要确认）；
  - 如果全客户端契约测试用 `react-dom/test-utils` 的 `act`，改从 `react` 导入（当前测试里未命中，
    但 `whole-client-harness` 经 `client-runtime` 间接依赖要复核）。
- 手册 03 §1 还要求：`@types/react 19.3`、`react/react-dom ^19.3.1`。

### 3.8 B3 — 客户端 Slot 标准 props 与 className 收紧（低危）

- 0.3.0 每个 Slot 组件都收到**必需**的 `useTheme` 标准 prop（另有 `responsive`、`document` hooks 必须
  由手工构造 props 的地方提供）。
- 本仓槽组件全部是 `ctx.slots.register({name, ...}, Component)`，自定义 props 通过 `{...props}` 透传，
  **未使用 `useTheme`**，类型自己声明（`src/client/contract/types.ts`）。所以：
  - 浏览器运行没问题（多出来的 props 无副作用）；
  - 但**手工构造 Slot props 的 TS 测试**（`tests/helpers/whole-client-harness` / 各 whole-client vitest）
    若用宿主类型，要补 `useTheme`；`conversation.hero.brand.mark` 不再接受调用方 `className`
    （本仓 `BizSimHeroMark` 未传 `className`，见 `registration.tsx:115-124`）。
- `ui-slots`/`ui-primitives`/`ui-dockkit` 变动态包：0.3.0 的 `web-app` bundle 已含这三行
  （实测 `packages/bundle/web-app/cordis.patch.yml:313-320`），本仓不负责补行。
  客户端仍是 `require('@deepseek-ai/dsh-client-ui-primitives')`（`tools/build/client.ts:33,134-145`
  的 try/catch optional 包装）；0.3.0 浏览器端 `require('<pkg>')` 与 `<pkg>/client` 兼容承诺仍在
  （手册 03 §3），**建议顺手切 `/client`**，并在 `dsh-primitives.tsx:1` 的导入上加注释。
- `packages/client/ui-primitives/src/index.ts` **在 0.3.0 不存在**（移到 `src/client/index.ts`）——
  本仓 `tests/contracts/dsh-client-contracts.spec.ts:246` 直接读这个路径 → 这个契约测试要改路径。

### 3.9 B4 — 快照/回放夹具与 surface 快照过期

- `snapshots/surface/assembled.json` 里仍是 0.2.2 的 roster（含 `dsh-tool-office`、
  `dsh-tool-executor-ptc`、`tool-executor-ptc` 等旧名），见 `snapshots/surface/assembled.json:356,357`。
  升级后要用 `pnpm surface:record` / probe 重录（属「expected」）。
- `tests/fixtures/page/session.v4.jsonl.zstd` 与 `session-cache.json` 是 0.2.2-rc.5 录制的
  （`probes/e2e/README.md:235`）；0.3.0 仍然读 v4（`SESSION_FORMAT_VERSION` 仍 4），但工具集与
  `list_agents` 返回形状、时间上下文文本都会变（手册 02 §9 / 03 §2）。
- 16 份新 persistence ack：新版本写入后**旧版本进程拒绝**（手册 01 §7）；升级后回滚前要备份
  `~/.dsh/sessions/`，共享 Session 目录不要 0.2.2 与 0.3.0 混跑。本仓 `runtime/harness-home` 是隔离
  的（`tools/dev/env.sh`），但 `bsim` 的「换 home 继承凭证」流程与 e2e 的 session fixture 要意识到这点。

### 3.10 B6 / C1 — 已删/改名包与本仓的残留字面量

- 生产源码对 `@deepseek-ai/*` 的导入只有一处：`src/client/contract/dsh-primitives.tsx:1`（ui-primitives）。
  host/CLI 源码里对 `@deepseek-ai/*` 仅注释引用（`host/case-anchor.ts:15`、`host/credentials.ts:6`、
  `lib/setup-record.ts:67`、`lib/session-log.ts:859`）。
- 残留字面量（不影响运行，但 grep/门禁/文档会误导）：
  - `packages/bizsim-pack/scripts/bsim/env.ts:347` 的 `AGENT_TEAM_PROFILE_BUNDLE = '@deepseek-ai/dsh-experimental-agent-team-profile'`：
    0.3.0 的 `packages/experimental/` 已无该包 → 冲突检测永远为 false；可删，或在 README 中标注已退役。
  - `tests/contracts/tool-parity.spec.ts:124` 的禁止清单里的 `@deepseek-ai/dsh-tool-office`
    （该包 0.3.0 已改名 `dsh-tool-document`；作为「禁词」可保留，但最好换成当前名）。
  - `tests/cli/start.e2e.ts:88-92`、`commands-errors.spec.ts:131`、`setup.e2e.ts:412` 用旧 bundle
    名做 fixture —— 仍是字符串，测试是否还成立要跑。

### 3.11 A5 迁移设计：0.3.0 `AgentToolRegistry` 的结构化实现（不新增 peer 依赖）

**0.3.0 原生范式**（`packages/web/tool-web/src/readiness.ts:24-88` 的 `addWhenRouteReady`）：
```
const registry = new AgentToolRegistry()
ctx.effect(() => registry.register(tool))
ctx.tools.include(registry)
ctx.on('agent/created', async ({ agent }) => { await check(agent) })   // 事件驱动
ctx.on('session/event', (session, event) => { ... check(agent) })     // 事件后重算
ctx.agents.list() → checkAll()                                        // 加载时对现有 agent 重算
registry.set(agent, available ? [tool.name] : [])                     // 每次 check 结论
```
- 导出来源：`AgentToolRegistry` 值导出只在 `@deepseek-ai/dsh-tools/pipeline`
  （`packages/core/tools/package.json` 的 `./pipeline` 出口），根只导出类型
  （`packages/core/tools/src/index.ts:616`）。
- **但本仓 pack 的 peer 集合由 `checks/gates/pack.ts:248-262` 从「pack 自己的 patch 以 `name:`
  命名的包 + `dsh.client.inject`」推导，`dsh-tools` 当前不在其中**；把它加进 peer 会触发
  `peerDependencies declares unmounted` 错误（`pack.ts:359`）。且本仓 host 从不直接 import
  `@deepseek-ai/*` 运行值（只有 `src/client/contract/dsh-primitives.tsx:1` 一处 ui-primitives）。
- **可行的等价做法（结构化对象，零新依赖）**：`ctx.tools.include(registry)` 的入参类型是
  `Pick<ToolRegistry, 'get' | 'getAll'>`（`packages/core/tools/src/index.ts:224`），
  `AgentToolRegistry` 自身也仅按 `get(name, scope)/getAll(scope)` 被查询
  （`packages/core/tools/src/agent-tools.ts:16-53`：`get(name, scope)` 查 `WeakMap<ScopeKey, ReadonlySet<string>>`，
  未设 scope 时列全部）。因此可以在 `typed-tools.ts` 里实现一个结构等价的 registry：
  - `all = [calcDef, stateDef, checkDef]`
  - `added = new WeakMap<object, ReadonlySet<string>>()`
  - `get(name, scope)`：`scope !== undefined && !added.get(scope)?.has(name) → undefined`；否则查 `all`
  - `getAll(scope)`：无 scope → `all`；有 scope → 过滤 `added.get(scope)`
  - 通过 `HostToolsServiceLike` 增加 `include?: (registry) => () => void` 结构方法并调用
  - 在 `agent/created`、`agent-preset/selected`、`session/event`（working-directory/change、
    turn/start、turn/end、tool/result、agent-preset/selected）、`ctx.on('session/created')` 后，
    对 `ctx.agents.get(session.id)` / `ctx.agents.list()` 重算 `isLeadActiveCase` 并 `set`；
    加载时对 `ctx.agents.list()` 重算一次（对齐 tool-web 的 `checkAll()`）。
  - 残余风险：0.2.2 的 `{ when }` 是**每步**求值（`vendor/dsh/packages/core/tools/src/index.ts:273`
    `resolve(context)` 每步执行 `registration.when(context)`），0.3.0 的 `set()` 是状态驱动——
    两步之间若状态翻转，可能滞后一步；`ctx.tools.guard()` 仍按 `isLeadActiveCase` 在
    `tools/pre-execute` 层拒绝未授权调用（fail-closed），且 `execution.agent` 仍可读
    （`ToolExecutionInput.agent?: Agent`，0.3.0 `contracts.ts:261`），所以安全边界不破。
- **`tools.include` 与守卫**：include 的 registry 是「可见性」，`tools.register` 的 3 个工具
  若仍走 `ctx.tools.register` 会变成全局可见（不想要）；把 3 个 definition 放进自建 registry
  （不调 `ctx.tools.register`），再 `ctx.tools.include(registry)` 即可。
- **可以照抄的范式位置**：`packages/web/tool-web/src/readiness.ts`（按 Agent 就绪的 0.3.0 官方实现），
  `packages/core/tools/src/agent-tools.ts`（AgentToolRegistry 定义）。

---

## 4. 仓库侧 / 工具链侧机械适配（不属产品代码，但升级必做）

| 项 | 位置 | 现状 → 目标 |
|---|---|---|
| vendor manifest | `vendor/MANIFEST.json` | tag/commit 改到 `dsh-v0.3.0-rc.2`/`3c8592f...`；`reviewedUpgradeGuides` 补 9 个新 version 目录 |
| vendor 门禁常量 | `checks/gates/vendor.ts:47` | 硬编码 `tag !== 'dsh-v0.2.2-rc.5'` → 改成新 tag（或改成读 manifest 驱动） |
| pnpm workspace globs | `pnpm-workspace.yaml:3-10` | `vendor/dsh/vendor/*` 在 0.3.0 新增 `element/fetch-file/http/im` 四个 vendor 目录（上游还单列 `vendor/im/*`）；若要纳入 workspace，补 `vendor/dsh/vendor/im/*` 等 |
| patchedDependencies | `pnpm-workspace.yaml:41-51` | `@earendil-works/pi-ai@1.3.0` 的 patch 文件在 0.3.0 已不存在（0.3.0 是 `@earendil-works__pi-ai@1.9.0.patch`）；不替换 `pnpm install` 会因 patch 找不到而失败 |
| overrides | `pnpm-workspace.yaml:20-22` | `@deepseek-ai/cordis` link 路径 `vendor/dsh/vendor/cordis` 仍存在（已验证）；`cosmokit`/`schemastery` 仍存在 |
| `minimumReleaseAgeExclude` | `pnpm-workspace.yaml` | 里 `@earendil-works/pi-ai@1.3.0` 等精确版本要随上游变化（0.3.0 用 1.9.0） |
| Node 校验 | `tools/dev/require-node.ts:13,20-28`、根 `package.json:13`、`package.json:8` | 改成 `^24.22.3 || >=26.13.1`；测试 `tests/checks/dev/node-version.test.ts` 重写（含 25.x 被拒） |
| React 依赖 | 根 `package.json:123-124,133-134` | 18 → 19（对齐宿主 19.3） |
| 硬编码版本测试 | `tests/contracts/distribution-contract.spec.ts:56`（`<\s*0\.3\.0`）、`tests/contracts/engine-range-authority.spec.ts:30` | 改成新范围 |
| spec 文本 | `openspec/specs/platform/distribution/spec.md:11,16`（`engines.dsh as >=0.2.2-rc.5 <0.3.0`、`engines.node as >=24.9.0`） | SHALL 文本要随新范围更新（否则 openspec 校验与实现不一致） |
| 文档 | `docs/distribution/release.md:73`、`_dist/安装手册.md:35`、`packages/bizsim-pack/README.md:17,346`、`AGENTS.md`（命令段引用的 vendor 版本） | 同步新范围 |
| surface 快照 | `snapshots/surface/assembled.json` | 重录 |
| 合约测试的 vendor 直接路径 | `tests/contracts/dsh-host-contracts.spec.ts:62-214`、`tests/contracts/dsh-client-contracts.spec.ts:246`、`tests/contracts/dsh-whole-client-assembly.vitest.ts:2-5` | `ui-primitives/src/index.ts` 已不存在（→`src/client/index.ts`）；其余 `lib/types/*.d.ts` 为构建产物，升级后重新构建即可 |

---

## 4.5 需要写进 OpenSpec delta 的主 spec 要求（从"可观察行为变化"倒推）

逐项对照 `openspec/specs/**/spec.md` 后，以下 4 个能力有真实的契约文本要改（不是实现细节）：

| 能力 | 要求 / 行 | 要改什么 |
|---|---|---|
| `platform/distribution` | `spec.md:11`（SHALL 段）、`:16`（THEN 段） | `engines.dsh` 的 `>=0.2.2-rc.5 <0.3.0` 和 `engines.node` 的 `>=24.9.0` 是新旧范围，必须随实现一起改（MODIFIED） |
| `platform/deployment` | `spec.md:136-155`「The pack bundle patch hides host-only tab chrome」 | 25 行禁用清单里含 `ui-settings-plugins`、`ui-settings-plugin-inventory`——0.3.0 这两个包/行已删，要删名并改计数；场景「warns on no unmatched row id」必须仍然成立 |
| `platform/host-boundary` | `spec.md:174-190`「The host half registers Lead-only case-scoped BizSim typed tools」 | 规范写死 "gated by both `when` activation and monotonic `ctx.tools.guard()`" 及 "the `when` predicate omits all three tools from resolved schemas"——0.3.0 无 `when`，改为「按 Agent 的工具注册表可见性 + guard」；另 `spec.md:158,162` 的 "DSH `0.2.2`" 版本串随升级改为 0.3.0 |
| `cockpit/projection` | `spec.md:121-136`「Write routes require the host's authenticated caller」 | 规范写 "its request rejection: trust fence and cookie/Peer authentication"——0.3.0 是 `connection.admit` 的 `PeerAdmission`；「Read routes keep the documented local-dev behaviour」的执行方式在 0.3.0 必须显式 `auth: 'anonymous'`，可以在这条或同能力里说明 |

`docs/architecture/cockpit.md:229-250` 也点名了 `ctx.connection.requestRejection`（文档要同步，不属 spec）。
`openspec/rejected/` 与 `openspec/triggers.md` 扫描：命中见 §4.5 末尾（归档前按流程登记）。

**triggers 扫描结果（0.3.0 bump 是否触发）**：
- T-030（host clamp knob）：0.3.0 `tool-ask-user` Config 仍是 `mode`/`timeout`（`-1 | 1..2147483`），
  无 `allowBlocking`/clamp → **不触发**；
- T-029（pending ask binding/attachments）：0.3.0 `ui-user-questions` 无 attachment 支持 → **不触发**；
- T-031（attachment read rows leaf filenames）：0.3.0 `ui-attachment` 无相关改动 → **不触发**；
- T-032（host-managed HITL store）：0.3.0 无 `ANSWERS.json` 相关 host store → **不触发**；
- T-002/T-012 等已 resolved 的不算。

---

## 5. 已验证「无需改动」的点（作为风险清单的反面）

- **DSH 事件**：`session/event`、`session/created`、`tools/pre-execute`、`tools/change`、
  `user-questions/request` 在 0.3.0 均存在且签名一致（`packages/core/session/src/index.ts:52`、
  `packages/core/tools/src/events.ts:18,64`、`packages/interaction/user-questions/src/types.ts:174`）。
- **服务/API**：`ctx.systemPrompt.context()`（`packages/core/system-prompt/src/index.ts:595`，
  `PromptContext` 形状未变）、`ctx.webServer.register()`（`packages/host/webserver/src/index.ts:520`）、
  `ctx.tools.guard()`（`packages/core/tools/src/index.ts:583`）、`ctx.logger.exporter()`
  （`vendor/cordis/src/logger.ts:235`）、`ctx.on(..., {prepend:true})`（`vendor/cordis/src/events.ts:124,155`）。
- **pack 依赖面**：`peerDependencies` 19 项 + `dsh.client.inject` 7 项，共 26 个包名在 0.3.0
  全部存在（逐名核验 26/26 OK）。
- **preset 配置键**：`agent-preset`（id/name/description/order/plugins）、`agent-instructions`
  （maxBytes/instructionFileCandidates）、`persona.prefix`、`skill-filesystem`
  （includeDefaultRoots/bundledSkillDir）、`tool-subagent`（provider/toolName/agentPreset/maxDepth）、
  `tool-subagent-control.interrupt`、`tool-ask-user`（mode/timeout）、`tool-web`
  （fetch/search/searchTimeoutMs）、`tool-todo.allowParallelInProgress` 均存在且语义未变。
- **patch 配置键**：`ui-chat.transcriptView`/`performanceUsage`、`ui-settings.enabled`、
  `agent-preset-registry.default` 均存在（`transcriptView` 的 `compact` 仍合法）。
- **patch 行 id**：`cordis.patch.yml` 32 个 `- id:` 中 30 个在 0.3.0 base+web-app 存在
  （仅 §3.3 的两个不在）。
- **客户端服务面**：`slots`、`sessions`（`sessions.list.getSnapshot()` 仍在，
  `packages/client/ui-session/src/client/index.ts:444`）、`sidebarRight`、`sidebarRightTabs`、
  `workspaces`、`locale`、`uiWorkspace`、`userQuestionPanels`、`conversation.resolveDraftAttachments`、
  `remote.agentPresets`、`sidebarRight.openResource`（含 `preferNewPane`）均仍在；
  `sidebarRightTabs.register` 的 `{id,kind,title,guide:[{id,order,icon,title,description}]}` 形状兼容
  （`packages/client/ui-sidebar-right/src/client/tab-registry.ts:137-138,253`）。
- **槽名**：本仓注册的 14 个槽名（`sidebar.brand.mark`、`sidebar.brand.name`、
  `conversation.hero.brand.mark`、`sidebar.right.pane.tab`、`sidebar.right.pane.tab.title`、
  `sidebar.panellist`、`conversation.input.left`、`conversation.view`、
  `conversation.session.header.utilities`、`conversation.input.dock`、
  `sidebar.right.tab.document.actions`、`sidebar.session.row.leading`、
  `sidebar.session.row.hover`、`conversation.chat.turnTail`）在 0.3.0 `packages/client/**` 中全部存在。
- **host 结构**：本仓 host 用结构性接口（`HostToolsServiceLike`、`HostSystemPromptServiceLike`、
  `CockpitWebServerLike`）而非直接类型导入，`tools/pre-execute` 的 `exec.agent/name/arguments` 仍可用；
  `webServer` handler 在 0.3.0 多一个可选 `peer` 尾参，向后兼容。
- **工具名/包名**：本仓 presets 只用 `tool-fs`、`tool-fs-search`、`tool-skill`、`tool-todo`、
  `tool-bash`、`tool-web`、`tool-subagent(-control)`、`tool-goal`、`tool-ask-user`、`tool-present`
  ——均未改名。
- **Cordis**：`ctx.inject([...], child)`、`child.effect`、`ctx.on` 用法未变。

---

## 6. 建议执行顺序（升级实施时）

1. **先做仓库侧基础**（可在换 vendor 前做）：`vendor/MANIFEST.json`（tag/commit + 9 个新 guide 目录）、
   `checks/gates/vendor.ts:47`、pnpm workspace 的 patch/overrides/目标版本、Node 范围（require-node +
   preinstall + `engines.node` + 测试）、React 19 依赖。
2. **换 vendor/dsh 到 `dsh-v0.3.0-rc.2`**（干净 upstream sync，不手改 vendor；重跑 `pnpm vendor:build`）。
3. **改 pack 清单**：`engines.dsh` → `>=0.3.0-rc.2 <0.4.0-0`；`engines.node`；peer 版本策略；
   同步 `openspec/specs/platform/distribution/spec.md` 与所有文档引用（gate 会互相校验）。
4. **改 `cordis.patch.yml`**：删 `ui-settings-plugins` / `ui-settings-plugin-inventory` 两行；
   复核 28 行禁用清单与注释。
5. **改 `typed-tools.ts`**：去掉 `{ when }` 选项，按 0.3.0 `AgentToolRegistry` 方案重写
   「Lead 且有活跃案件才可见」；补 `tests/contracts/tool-parity.spec.ts` 与
   `tests/lib/host/dsh-agent-loop-host.spec.ts` 的断言。
6. **改 `/bizsim/*` 路由**：`callerRefusal` 从 `ctx.connection.requestRejection` 改
   `ctx.connection.admit(req)`（`PeerAdmission`：`{peer}` 放行 / `{rejection}` 按状态拒绝）；
   读路由显式 `auth: 'anonymous'` 保持文档化的本地读行为，写路由保留缺省 `required`
   或显式声明并在 handler 里用 `admit` 作为唯一决策（design 里定型，见 §3.4）。
7. **改 `tool-fs.applyPatch` 配置**（若要保持角色无 `apply_patch`，在各 `tool-fs` 行写
   `applyPatch: false`）。
8. **写 OpenSpec delta**（§4.5 的 4 个能力）并更新 `docs/reference/spec-trace.md`；
   同步 `docs/architecture/cockpit.md` 里的 `requestRejection` 段落与版本串。
9. **重录 snapshot / 重建 surface 快照与 fixture**；跑 `pnpm verify`、`pnpm test`、
   `pnpm test:surface-audit` 等全量门禁；核对 `dsh --profile <p> --dump-config` 与启动输出
   没有 `disabling profile plugin row`。
10. **文档与 CHANGELOG**：`_dist/安装手册.md`、README、`packages/bizsim-pack/CHANGELOG.md`、
    `docs/distribution/release.md`、`AGENTS.md` 里的版本串。

---

## 7. 未决点 → 本研究的建议解（写进 issue 的 `## Change map`/`## 方案与取舍`）

1. **`/bizsim/*` 路由的认证策略**（B1）：**建议**——写路由复用主机自身的 webserver `auth: required`
   （不重复写 `auth: anonymous`），handler 内的 `callerRefusal` 改用 `connection.admit(req)` 并按其
   `{rejection}` 返回状态（保持规范 "SHALL answer with that decision's status"）；读路由显式
   `auth: 'anonymous'` 保持文档化的本地读行为（连 `docs/architecture/cockpit.md` 的 "single-user
   localhost" 语义）。备选：写路由也 `anonymous` + 只靠 handler 的 `admit`——失败面是漏挂 handler 时
   写路由敞开，不如前者。
2. **`bizsim_*` 工具可见性**（A5）：**建议**——按 §3.11 的结构化 registry + `agent/created` /
   `session/event` / `agent-preset/selected` 事件重算、`ctx.tools.include(registry)`，保留 guard 作为
   fail-closed 第二道；不加 `dsh-tools` peer（gate 会要求 patch 挂名，违背本仓"零依赖 host"约束）。
3. **`engines.dsh` 的 floor**：**建议** `>=0.3.0-rc.2 <0.4.0-0`（我们实际测试的宿主就是 rc.2；
   `>=0.3.0-rc.1` 未测过不写）。上限必须写 `<0.4.0-0` 形式，不能用 `<0.3.0`（会挡 rc.2）。
4. **`dsh-experimental-agent-team-profile` 冲突检测字符串**（C1）：**建议**保留（旧 profile 仍可能
   带它；是字符串匹配，无运行风险），在 README/注释里标注 0.3.0 已退役。
5. **T-029/T-030/T-031/T-032 触发扫描**：0.3.0 均不触发（证据见 §4.5），归档时逐条登记“不触发”。

---

## 8. 复现命令（只读，未改任何文件）

```sh
# 上游目标 tag 是否含某 API（示例：auth 默认 required）
git -C ~/deepseek-harness show dsh-v0.3.0-rc.2:packages/host/webserver/src/index.ts \
  | grep -n "auth?: WebAuthenticationRule\|auth ?? 'required'"

# 本仓 pack patch 的 - id: 与 0.3.0 base/web-app bundle 对照（应 30 OK / 2 MISSING）
git -C ~/deepseek-harness show dsh-v0.3.0-rc.2:packages/bundle/base/cordis.patch.yml > /tmp/base-030.yml
git -C ~/deepseek-harness show dsh-v0.3.0-rc.2:packages/bundle/web-app/cordis.patch.yml > /tmp/webapp-030.yml
python3 -c 'import re; p=open("packages/bizsim-pack/cordis.patch.yml").read();
t=open("/tmp/base-030.yml").read()+open("/tmp/webapp-030.yml").read();
ids=re.findall(r"^- id: (\S+)",p,re.M); rows=set(re.findall(r"- id: (\S+)",t));
print([i for i in ids if i not in rows])'

# 新增的 upgrade-guide version 目录（9 个）
comm -23 <(git -C ~/deepseek-harness ls-tree -r --name-only dsh-v0.3.0-rc.2 docs/upgrade-guide \
  | grep -oE 'docs/upgrade-guide/[^/]+' | sed 's#.*/##' | sort -u) \
  <(git -C ~/deepseek-harness ls-tree -r --name-only dsh-v0.2.2-rc.5 docs/upgrade-guide \
  | grep -oE 'docs/upgrade-guide/[^/]+' | sed 's#.*/##' | sort -u)
```
---

## 9. 实施期补充（研究遗漏的破坏点，2026-12-15 落地时补记）

实施升级时又发现以下 0.3.0 行为变化，研究 §2/§5 原矩阵未覆盖，均已在对应 change 中修复并测试：

1. **`working_directory` 模型工具被删除**（包 `@deepseek-ai/dsh-tool-working-directory` 与 base/sdk-minimal row）。
   `presets/lead/skills/start/SKILL.md` 原来直接要求 Lead 调用 `working_directory`，在 0.3.0 会得到
   `unknown tool`，且 Lead 无法自行切到案件目录。宿主新增只对「项目 workspace 内合法案件」开放的
   `bizsim_enter_case` 类型化工具（`host/typed-tools.ts`），执行 Host 侧 `workingDirectory.set`；start
   skill 改调用它，随后仍由 `bsim session`/host link 绑定。
2. **工作目录变化事件改名**：0.2.2-rc.5 写 `working-directory/change`，0.3.0 只写 `workspace-root/change`
   （旧名只作历史日志读取）。本仓 session 摘要、trace 门禁、宿主持久绑定解析与 session-link 触发条件
   原本只认旧名，0.3.0 会话会被误判为未绑定。现由 `isWorkingDirectoryChangeType()` 同时接受两型，
   旧日志仍可读；`run/gates` spec 已写 delta。
3. **`@deepseek-ai/dsh-client-ui-primitives` 包根变为空 Host 入口**，客户端导出只从 `/client` 提供；
   运行时 import 与 `tools/build/client.ts` optional require 改走 `/client`，Vitest 用别名指向真实源码。
4. **`cordis-plugin-include` 删除 `entryListSchema`**，`applyEntryPatches` 返回 `{ data, index }`；组合
   测试/probe 改用 `parseEntryYaml` 与 `.data`（`index` 是新的 patch 归属索引）。
5. **0.3.0 槽包装变化**：factory/list 根 wrapper 使用内联 `display:contents`；`settings.action` 隐藏规则
   需更高优先级，DeveloperToolsRow 从 `settings.general.item` 移到
   `settings.general.group.display.item`；`SURFACE_CSS` 与相关测试按新槽名/包装适配。
6. **React 19 内部调试形状**：测试 hooks runtime 从 `__SECRET_INTERNALS...ReactCurrentDispatcher.current`
   改为 `__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE.H`；`react`/`react-dom` 19.3.1。

另：0.3.0 的 release gate 要求 artifact baseline 等于 vendor pin，且 `R-012` 禁止同版本重切，因此本升级
同时把版本线推进到 `0.7.0` 并重跑 `pnpm export-dist`。

