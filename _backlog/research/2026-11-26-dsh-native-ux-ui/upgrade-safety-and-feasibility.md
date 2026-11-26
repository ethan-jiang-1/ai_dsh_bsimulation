---
topic: 2026-11-26-dsh-native-ux-ui
intent: 逐项评估 DSH 原生扩展能力的落地可行性、不魔改边界、未来 DSH 升级时的自然继承性与降级保护方案
---

# 落地可行性与 DSH 升级零魔改继承审计

> 核心约束：**只能站在 DSH 原生扩展面上做增强，绝不魔改宿主（`vendor/dsh` 只读），绝不阻断未来 DSH 版本升级时宿主新能力的自然继承。**

---

## §1 不魔改铁律与升级继承模型（「三层安全带」）

### 1.1 四条绝对红线
1. **绝不编辑 `vendor/dsh/`**，也不复制/fork DSH Web 壳代码进本仓库。
2. **绝不引入 internal 引擎依赖**：如 `ui-dockkit`（`vendor/dsh/packages/client/ui-dockkit/README.md:14` 明文声明Exports 随时可能变化）。
3. **绝不全局覆写 DSH 宿主样式或替换核心容器槽**：不注册 `root`、`sidebar`、`rightbar`、`conversation.header`、`conversation.composer.bar` 等框架骨架槽位；所有自定义 CSS 类名严格带 `.bsim-` 前缀。
4. **绝不往 `packages/bizsim-pack/package.json` 添加第三方 runtime `dependencies`**：保持零运行时依赖的独立发布包形态，继续通过 `checks/gates/pack.mjs` 与 `pack-install`。

### 1.2 为什么「增量挂槽」能自然继承 DSH 未来升级？
DSH 的 Slot 体系把扩展面严格分成两类（见 `vendor/dsh/packages/extensions/cordis-client-runner/src/client/slot-catalog.ts`）：
- **增量型（`replaceRisk: none`，即 `list` 槽位与新键 `keyed` 槽位）**：你往槽里加一个新成员，DSH 原生容器负责外框布局、响应式折叠、主题切换、快捷键调度与动画曲线。**未来 DSH 升级侧栏布局、桌面端窗口安全区、Markdown 渲染引擎、主题调色板或导航动效时，你的 UI 会自动免费获得全部升级成果。**
- **替换型（`replaceRisk: shadows-shipped-ui`，即 `single` 或 `chain` 槽位）**：你一占座就把宿主原有的整块实现遮挡掉了；一旦未来 DSH 升级那块 UI，你就会把新版宿主能力一起挡死。

因此，本可行性审计对两个关键替换型诱惑做出**明确舍弃**：
1. **放弃替换 `sidebar.right.tab.guide`（链式接管整个「开始」页）**：改为把 BizSim 4 个右栏 Tab 收拢成 1 个核心驾驶舱 Tab，并传专属 `icon` + `commandId`，让可见总卡片数 ≤ 4，**顺应** DSH 原生的 `MAX_DESCRIBED_ENTRIES = 4` 规则，从而继续享受未来 DSH 对「开始」页排序、pin 定制、更多工具菜单的所有原生升级！
2. **放弃替换 `conversation.composer`（接管整个输入区）**：H0/H1/H2 人工决策继续 100% 走 DSH 原生 `tool-ask-user` + `ui-user-questions` 卡片，自动继承未来 DSH 在追问倒计时、草稿持久化、语音/附件、IME 输入上的所有改进。

---

## §2 逐项落地可行性与升级继承评级（Green / Yellow / Red）

### 2.1 Green 级：高稳定公共契约、零魔改、强升级继承（直接采用）

| # | 拟用 DSH 原生能力 | 核对出处 | 升级继承表现与可行性说明 |
|---|---|---|---|
| G1 | `--dsw-alias-*` + `--dsw-radius-*` + `0.5px` 发丝线 | `vendor/dsh/docs/web-styling.md`, `ui-radius.md`, `design-platform.css` | **100% 继承**：修掉断令牌 `--dsw-alias-label-error` → `--dsw-alias-state-error-primary` 后，未来 DSH 新增主题或高对比度模式自动跟随。 |
| G2 | `sidebarRightTabs` 传 `icon` + `commandId` + 收拢为单一 `BizSim` Tab | `ui-sidebar-right/src/client/tabs/guide/GuideBody.tsx` | **100% 继承**：只占 1 个指南席位，彻底消除灰方块，并使总卡片 ≤ 4 恢复全部副标题；未来 DSH 新增 Start 页能力完全不冲突。 |
| G3 | `sidebar.panellist` + `main` 全宽 Cases 总览面板 | `ui-schedule/src/client/index.ts:168-184` | **100% 继承**：与官方 `ui-schedule` 同构。只需注意在页面容器顶部预留 `var(--dsh-frame-top-clearance, 0px)` 即可自动兼容未来桌面端/Web 顶部窗口栏。 |
| G4 | `ctx.sidebarRight.openResource('dsh-resource://file/session/...')` 打开 `FINAL.md` 与证据文档 | `ui-sidebar-documentpreview/README.md`, `workspace-path/lib/types/index.js:92` | **100% 继承**：点击 `FINAL` 或过程证据直接唤醒 DSH 原生预览器；未来 DSH 升级 GFM、KaTeX、PDF/Office 预览或「系统应用打开」时零改动直接享用；若无会话路径可无缝降级回 `/bizsim/final`。 |
| G5 | `conversation.session.header.actions` / `.utilities` 状态胶囊 | `ui-conversation/src/client/contract/slots.ts` | **100% 继承**：增量 `list` 槽位。非 BizSim 会话（无绑定案件）直接 `return null`，零侵入、零占位。 |
| G6 | `conversation.input.dock` 阶段进度条 | `ui-goal/src/client/index.ts`, `ui-conversation/README.md` | **100% 继承**：与 Todo / `ui-goal` 同级，在无绑定案件时 `return null`，共享 profile 下对普通会话完全隐身。 |
| G7 | `sidebar.session.row.leading` & `.hover` | `ui-schedule/src/client/index.ts:231-244`, `ui-workspace/README.md:94` | **100% 继承**：`ui-workspace` 官方为扩展预留的 `root` 作用域 `list` 槽（专门不绑定多余会话）。仅对已知关联 BizSim 案件的会话渲染徽标与悬浮简报。 |
| G8 | `conversation.chat.turnTail` 回合尾部交付卡 | `ui-deliverables/src/client/index.ts`, `ui-plan/src/client/index.ts` | **100% 继承**：只在产生/更新了 `DECISION.json` 或 `FINAL.md` 的关联回合末尾渲染 R16 卡片，完全沿用 DSH 对话流排版。 |
| G9 | `ctx.shortcuts` + `ctx.commandUi` + `settings.section` / `plugins.bundle.config` | `ui-commands/README.md`, `ui-agent-preset/src/client/index.ts` | **100% 继承**：全部通过运行时可选等待 `ctx.inject(['shortcuts'], ...)` 挂载，精简 profile 缺失服务时不报错、不阻断核心激活。 |

### 2.2 Yellow 级：完全可行，但必须加「薄适配层 + 降级保护」

| # | 拟用能力 | 潜在升级/兼容风险 | 落地防线（工程可行解法） |
|---|---|---|---|
| Y1 | `require('@deepseek-ai/dsh-client-ui-primitives')`（已在 `PLATFORM_MODULES` 中） | ① 未来 DSH 大版本可能微调某组件 prop 或重命名某个图标；② 当前仓库的 Node 无 key 单测只向 `createClient` 传了 `elementReact`/`hookedReact` 假对象 | 在 `packages/bizsim-pack/src/client/` 下新建一层薄适配模块 `dsh-primitives.mjs`：<br>1. `tools/build/client.mjs` 中 `try { primitives = require('@deepseek-ai/dsh-client-ui-primitives'); } catch { primitives = null; }` 并传给 `createClient(react, primitives)`；<br>2. 适配层逐个校验组件函数是否存在（`P && typeof P.Button === 'function'`），存在则直接渲染原生 DSH 原子，缺失或测试桩环境下自动回退到同 `--dsw-*` 令牌的轻量元素。<br>3. **演进 D57**：将「禁止 `ui-primitives`」更新为「通过壳静态 `require` + 薄降级层消费 `ui-primitives`，不加构建/包依赖」。 |
| Y2 | `ctx.remote.workspaceFiles.changes` + `ctx.resources.register({ protocol: 'bizsim' })` 实时监听 | 1. 需确认外部 bundle 在 `dsh.client.inject` 里声明 `@deepseek-ai/dsh-api-remotes` 等时，在精简 profile 是否总能就绪；<br>2. 外部插件的实时流不能在断开时丢失状态 | 主 `export const inject` **只保留当前已验证必选的 6 个服务**；`remote` / `remote.workspaceFiles` / `resources` 一律放在 `ctx.inject(['remote', 'remote.workspaceFiles'], child => ...)` 可选块内。监听流不可用时无缝回退到 `useSession` 变迁触发 + 退避轮询；在 Wave 4 之前用真实 `dsh --profile bizsim` 启动验证一次。 |
| Y3 | `conversation.hero.brand.mark`（`priority: -1`） | 属于 `single` 占位槽；在共享 profile（D65 礼貌客人）中会连非 BizSim 普通会话的 Hero 鲸鱼一起替换为罗盘 | 与当前已落地的 `sidebar.brand.mark` / `sidebar.brand.name`（D41）风险范围完全一致。需作为**设计分叉 #4** 交由用户决定：跟随 D41 统一补全 Hero 品牌，或保持 DSH 鲸鱼以保留共享 profile 的中立性。 |
| Y4 | `ctx.sidebarRight.mounted` 首次自动展开右栏 | 若不加条件控制，可能打断用户主动折叠右栏的习惯，或误触发于非 BizSim 会话 | 严格借鉴 `ui-plan/src/client/index.ts:106` 的「per-session 一次性消费守卫」：仅当会话明确绑定了 BizSim 案件、首次变为 `ready`/`ready_with_gaps` 或产生 H1/H2 待决点、且本会话从未自动弹出过且未手动关闭时展开一次；并作为**设计分叉 #3** 请用户确认。 |
| Y5 | `dsh-resource://subagentchat/session/<childId>` 子代理侧栏下钻 | 当前 `state.json` / `projection.mjs` 不记录每个 Analyst/Critic/Panelist 子代理的 `childSessionId` | 不能破坏 CHARTER §2（`bsim` 唯一状态写者），因此只读查 DSH 运行时会话列表或子代理目录（`ctx.sessions` / `remote.subagents`）进行只读匹配；若无法唯一匹配出 `childSessionId`，则优雅隐藏下钻按钮（渐进增强）。 |

### 2.3 Red 级：严禁触碰的红线（防止魔改与脆弱耦合）

- ❌ **禁止直接 `require('@deepseek-ai/dsh-client-ui-dockkit')`**：属于官方声明会破坏性变更的 internal 包；所有分屏/浮动/焦点控制一律经由 `ctx.sidebarRight` 公开接口。
- ❌ **禁止整页替换 `sidebar.right.tab.guide` 或 `conversation.composer`**：会切断 DSH 未来对 Start 页和 HITL 卡片的升级继承，且违背 CHARTER §6（不造第二套 HITL 回答路径）。
- ❌ **禁止伪造 `conversation.view` 外部编程切换**：`selectView` 仍为 `ui-conversation` 私有，不绕道 DOM hack 或私有属性，严格遵守 D40。
- ❌ **禁止破坏 `tools/build/client.mjs` 与 `client-modules.spec.mjs` 约束**：新拆模块须保持单文件 ≤ 400 行、登记入 `ORDER` 与 `src/client/README.md`、保留无 `default` 导出与全部 17 个既有导出符号。

---

## §3 打包、激活与跨版本回归防线

1. **零激活失败保障（`did not activate` 免疫）**：
   - Cordis 的顶层 `export const inject = [...]` 是强依赖——少任何一个服务都会导致整份客户端插件被冻结且不渲染。
   - **架构铁律**：顶层 `inject` 保持最小集 `['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces']`；所有增强服务（`layout`、`shortcuts`、`commandUi`、`resources`、`remote`、`remote.workspaceFiles`、`uiWorkspace`）全部使用 `ctx.inject(['<svc>'], (child) => ...)` 延迟可选挂载。这样即使未来某个 DSH 版本拆包、改名或用户装进一个精简版 profile，BizSim 核心驾驶舱依然 100% 正常激活，绝不白屏。
2. **与现有测试门禁的无缝衔接**：
   - `tests/contracts/cockpit-client.spec.mjs`、`tests/contracts/cockpit-shell.spec.mjs`、`tests/contracts/cockpit-documents.spec.mjs` 均通过 `createClient(hookedReact)` 在 Node 中运行，无需启动浏览器；`dsh-primitives.mjs` 的双模式降级确保现有上千行契约测试平滑过渡。
   - 每次升级 `vendor/dsh` submodule 时，现有门禁 `pnpm verify`（内置 `pack-install` 真包安装+真实 DSH Web 进程启动检查）加上 `probes/e2e/page-replay.mjs`（浅/深色真页截图复核），天然构成跨版本兼容性安全网。
