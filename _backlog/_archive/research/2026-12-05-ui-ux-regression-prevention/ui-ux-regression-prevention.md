---
topic: ui-ux-regression-prevention
intent: 主分析（活文档）：深度剖析 UI/UX 改造后连续爆出 Wave 3（45 张缺陷）的四大结构引擎、区分测试/门禁的真实边界，提出「工具链解阻 + 客户端架构收敛 + 真实 TS 边界 + 横向不变量测试矩阵 + 变更前设计/探索契约」五维高复利改善方案
---

# 今后如何避免一改 UI/UX 就冒出一堆缺陷：测试资产、门禁与架构防线的系统性解法

> 硬数据与 Wave 3（`BUG-548..593`）逐卡证据见 [2026-12-05-wave3-post-autopsy-forensics.md](2026-12-05-wave3-post-autopsy-forensics.md)。
> 前序研究基线见 [2026-12-05-post-ux-escape-autopsy](../2026-12-05-post-ux-escape-autopsy/README.md)。

## 1. 坦诚的结论先行：为什么「再多写单测、再多加 Gate」救不了下一次 UI/UX 改动？

回顾历史数据（584 张归档缺陷）：
- `Wave 0`（早期 Cockpit）：UI/UX 占 **32%**（61/191）；
- `Wave 1`（Single-owner / Native IA）：UI/UX 占 **47%**（105/224）；
- `Wave 2`（Decision Studio / Intake / Expert Room）：UI/UX 占 **54%**（67/123，8 P0）；
- **`Wave 3`（上一轮深度复盘 `post-ux-escape-autopsy` 三卡全部落地之后）**：紧接着两轮仍连续爆出 **45 张 UI/UX 缺陷（Wave 3A 26/26=100%，Wave 3B 19/20=95%，含 `BUG-552`/`574` 两个 P0）**。

`Wave 3` 是最锋利的一面镜子：上一轮我们精准修补了「图标名拼写、7 个已知服务方法名、390px 底部输入栏几何」，但下一次 UI/UX 改动与深度验收依然爆出 45 张缺陷，而且其中 **43/46 的永久回归最终还是写回了假 React / 假 `ctx` 的 `cockpit-*.spec.mjs`**（`wholeClient=0`、`domReplay=0`）。

这证明核心病灶**不是「测试数量不够」**（我们已经拥有 **13,304 行 / 268 条** `cockpit-*.spec.mjs`、23 道 `verify` 门禁、59 个变异体），而是四个结构引擎在持续制造「打地鼠」：

1. **工具链逆向锁定（引擎 1）**：[prove-red.mjs](../../../../tools/backlog/prove-red.mjs#L33-L35) 硬编码只跑 `node --test --test-name-pattern`，导致 Vitest 整机套件（[dsh-whole-client.vitest.ts](../../../../tests/contracts/dsh-whole-client.vitest.ts)）与真 Chrome 几何测试（[dom-replay.mjs](../../../../probes/e2e/dom-replay.mjs)）**机械上无法作为 bug 卡的 `- 永久回归:`**。规则写在文档里，工具把人逼回假 Stub。
2. **客户端无类型 + 239 处静默吞错（引擎 2）**：9,046 行客户端代码以无类型检查的 ES5 `var` + `React.createElement` 手写（仅关闭 `noImplicitAny` 的 `checkJs`，且未引入 `vendor/dsh` 类型），外加 239 处 `typeof ... === 'function'` 防御护栏。手写 AST 检查器（[dsh-client-contracts.spec.mjs](../../../../tests/contracts/dsh-client-contracts.spec.mjs)）能查「方法名」，却查不到 `PartialArguments` / `ToolResultNode.callTime` / `MarkdownLabels` 等嵌套形状，也查不到漏加进去的新服务（`conversation` / `remote.workspaceFiles`）。
3. **客户端缺乏单一架构真相（引擎 3）**：同一份案件与会话状态在 6 个消费面（`Cases`、`Brief ready`、`Brief not_ready`、`Decision Studio`、`Process`、`Ambient`）各自重复派生、各自加 `if (readonly)` / `if (session.blank)` / `catch` 降级——导致 F2（13 张）+ F4（5 张）+ F5（4 张）共 **22/45（48.9%）** 的缺陷呈现「修 A 漏 B」或「修出二阶漏洞」（`BUG-549 → 562 → 591 + 592`）。
4. **点状测试代替了横向不变量（引擎 4）**：过去 268 条单测大多是「手捏一份局部假 JSON + 假 `elementReact` 测一个函数在某一个输入下的输出」。点状测试只记住昨天那 1 个 bug，对明天新加的第 7 个界面、第 4 种会话状态**零保护力**。

---

## 2. 必须守住的边界：哪些做法看似勤奋实则有害（对齐 `openspec/rejected/`）

在设计改善方案前，先明确不能走哪几条弯路：

- **不要把完整 Chrome / 活 DSH E2E 塞进 `pnpm test`**（遵守 [R-046](../../../../openspec/rejected/cockpit.md#r-046) 与 `CHARTER §11`）：慢、易抖、破坏低层确定性防线；真浏览器保留在轻量无模型的 `dom-replay.mjs` 与按需探索。
- **不要一刀切全仓开启全局 `strict` TS**（遵守 [R-030](../../../../openspec/rejected/repo.md#r-030)）：把 110+ 个旧 JS 文件和类型注解混在一个大 diff 里只会制造噪音，且静态类型不能替代磁盘/Markdown 运行时门禁。
- **不要再手写一堆「一 Bug 一条 AST 规则」或「流程文档元门禁」**：手写正则/AST 解析 `vendor/dsh` TS 是重复造编译器；元门禁已经够多了。
- **不要继续把 `cockpit-*.spec.mjs` 膨胀到两万行**：用假 `elementReact` 和假 `ctx` 给每一个交互 bug 补点状 mock，是边际收益最低、维护成本最高资产。

---

## 3. 今后最有复利的五根杠杆（先止血 → 再收口 → 再筑横向防线）

把「测试资产能做的事」「静态类型/门禁能做的事」和「必须靠客户端架构收敛才能根除的事」清晰分层，形成 **5 根互锁的改善杠杆**：

### 杠杆 1：打通工具链闭环 + 冻结假 Stub 扩张（成本最低、立竿见影）

**为什么最优先**：不修这个，后续所有「真入口测试资产」都会像 `whole-client` 一样继续在统计里挂零。

1. **升级 [prove-red.mjs](../../../../tools/backlog/prove-red.mjs) 支持多执行器**：
   - 当 `- 永久回归:` 指向 `*.vitest.ts` 时，自动调用 `pnpm exec vitest run -t "<title>" <file>`；
   - 当 `- 永久回归:` 指向 `probes/e2e/dom-replay.mjs` 时，支持 `--only <checkName>` 运行对应 Chrome 几何检查并校验 `checks.<checkName> === true`；
   - 原有 `*.spec.mjs` / `*.e2e.mjs` 继续走 `node --test --test-name-pattern`。
2. **路径触发的 `pre-push` 真实视觉门禁**：
   - 在 `tools/dev/hooks/pre-push` 中检测 `git diff` 是否触及 `packages/bizsim-pack/src/client/**`、`client/**` 或 `src/cockpit/**`：只要触及，自动运行 `pnpm test:page`（单 Chrome 实例仅 ~3 秒，非前端改动零开销）。
3. **测试资产准入红线（替代无意义的新增点状单测）**：
   - 明确分工：**纯派生逻辑**（如 ViewModel 映射、What-If 数学公式）入 `*.spec.mjs`；**任何涉及 React hooks 生命周期、DSH 槽位、服务调用、跨组件联动、路由/模式隔离**的交互缺陷，强制进入 `dsh-whole-client.vitest.ts` 或 `dom-replay.mjs`。不再向 `cockpit-*.spec.mjs` 新增假 `elementReact` / 假 `ctx` 交互用例。

> **覆盖预期**：彻底消除工具链逆向淘汰，让每一条新修的 UI 回归真正沉淀在真实 66 插件/真 Chrome 资产上。

---

### 杠杆 2：客户端三大架构收口——直接消灭近半数「整类 Bug」（最高长期复利）

测试永远只是安全网；把散落在 6 个组件里的重复逻辑收口到唯一事实源，才能让一整类 UI/UX 改动**天然不出错**。这对应 Wave 3 中 **F2 + F3 + F4 + F5 共 30/45（66.7%）的缺陷**。

#### 收口 A：单一客户端视图模型 `deriveCaseViewModel(raw)`（解决 F2 + F4，覆盖 ~18 张卡）
- **现状痛点**：`Cases`、`Brief`（ready / not_ready）、`Decision Studio`、`Process`、`Ambient` 各自直接读 `projection` / `processDetail` / `studioDetail` / `state`，导致推荐标签泄露（`BUG-568`）、HITL 类型与选项不同步（`BUG-575/579/587/588/589`）、未关闭 PEV 条件漏显（`BUG-581`）、`errors` 在 A 面展示却在 B 面被吞（`BUG-560/569/582`）、`status=human_review_needed` 映射遗漏（`BUG-585`）。
- **做法**：在 `src/client/` 建立纯函数派生层 `deriveCaseViewModel({ projection, process, studio, sessionLiveness, mode })`，统一产出所有消费面共用字段：
  - `bannerState`：`loading | error | degraded(errors) | ready | not_ready`（强优先级顺序，任何页面想绕过错误态都绕不过去）；
  - `hitlView`：由 `ask.hitl.type` 查表驱动合法 `protocol_option` 白名单、是否允许 `Recommended`（H2 强制 `false`）、与 `recorded` 对齐的语义映射、`nextStep`；
  - `caseListMeta`：仅在 `readiness === 'ready'` 时暴露 `recommendation`，并结合 `sessionLiveness` 计算真实 `sessionLinkState`（`live | dead | unlinked`）。
- **测试红利**：只要 `deriveCaseViewModel` 被一份矩阵 spec 锁死，**所有消费它的页面自动共享一致真值**。未来再改 UI 皮肤或加新面板，只需要断言新面板读的是同一个 ViewModel。

#### 收口 B：显式 `SessionMode` 状态机与能力矩阵（终结 `BUG-549 → 562 → 591 + 592` 补丁链，覆盖 ~5 张卡）
- **现状痛点**：系统用零散的 `session.blank`、`readonly`、`props.session` 拼出多种隐含状态，每次改一个局部判断就会在其他槽位撕开口子（只读也能发消息 `BUG-591`、新会话继承旧案件 cwd `BUG-574`、有待决 HITL 的死链查看器无路可走 `BUG-592`）。
- **做法**：定义封闭枚举 `SessionMode` 与一张集中能力矩阵（唯一真相表）：
  1. `blank_intake`：工作区根目录新会话（未绑定案件）→ 允许输入、显示 Quickstart/导入、无只读锁；
  2. `live_case`：活跃归属案件会话 → 允许输入、显示 `askInChat`、绑定 `runPath`；
  3. `readonly_viewer`：历史/已完成/无活跃会话的只读浏览 → **强制同步锁定 `conversation.blocks.set`**、允许进入 Decision Studio（只读 What-If）、隐藏所有写操作 CTA；
  4. `readonly_resumable_hitl`：只读浏览中但存在待决 HITL 且原会话已失效 → 锁定原生输入防止在 viewer 上误跑 turn，同时固定提供显式「在新建对话中继续回答」恢复入口。
  - 所有从 Case/Viewer 启动「新推演」的动作统一经过一个 `startFreshWorkspaceSimulation(ctx, workspacePath)`，强制复位工作区根目录 cwd（根治 `BUG-574`）。

#### 收口 C：两个标准异步原语 `PersistentDraftStore` 与 `LatestOnlyAction`（解决 F3，覆盖 ~8 张卡）
- **现状痛点**：`settings.mjs`、`intake-actions.mjs`、`cases.mjs`、`store.mjs` 各自手写乐观更新、并发标志和缓存，导致 `BUG-550 / 561 / 563 / 571 / 573 / 580 / 583 / 584`。
- **做法**：
  - `createSyncedSettingsStore`：严格分离 `persisted` 与 `draft`（按钮标签/Entry 永远只读 `persisted`）；保存只发送变更 patch 字段（禁止整包覆盖），失败/空值自动回滚 `draft` 至 `persisted` 并显式挂 `saveError` + `retry()`；监听 `BroadcastChannel` / `storage` 事件或 save-before-fetch 防止多标签页 clobber（`BUG-584`）。
  - `createExclusiveLatestRunner`（复用现有 `async-guard.mjs` 思路并标准化）：自带 `generation` 序号 + `busy` 状态 + 超时兜底（`BUG-561` 永不卡死、`BUG-583` 丢弃过期回调）。

---

### 杠杆 3：用「真实 TypeScript 桥接边界」取代手写 AST 猜谜（解决 F1 主因）

**核心判断**：`dsh-client-contracts.spec.mjs` 用 `ts.createSourceFile` 手工解析几个 AST 节点，属于**脆弱的局部造轮子**——它拦住了 `BUG-435/546`，却拦不住 Wave 3 的 `BUG-551`（`PartialArguments`）、`BUG-552`（`SessionSummary` vs `useSessionStatus`）、`BUG-554`（`ToolResultNode.callTime`）、`BUG-556`（`MarkdownLabels`）以及 `conversation` / `remote.workspaceFiles`。

**更合理的做法（不违反 [R-030](../../../../openspec/rejected/repo.md#r-030) 与 `vendor/dsh` 只读铁律）**：

1. **建立隔离的客户端类型契约工程 `tsconfig.client.json`（只查 `src/client/**`）**：
   - 在 `checks/gates/static-shapes.mjs` 或独立 `pnpm typecheck:client` 中，通过 `paths` 直接引用只读的 `vendor/dsh/packages/client/*/src/**/*.ts` 类型定义（零修改 `vendor/dsh`）；
   - 提供一份极薄的宿主契约桥接声明（将 `ctx.get('layout')`、`ctx.get('conversation')`、`ctx.get('sessions')`、`ctx.get('workspaces')`、`ctx.get('uiWorkspace')`、`ctx.get('remote')`、`PRIMITIVES`、`StartedToolCall`、`ToolResultNode`、`MarkdownLabels` 绑定到 `vendor/dsh` 真实导出类型）；
   - 在 `tsconfig.client.json` 开启 `strictNullChecks: true` 与针对跨 DSH 边界函数的参数/属性校验，让 **`tsc` 自己报错**：例如访问 `block.call.time`（`ToolResultNode` 上不存在）、把 `MarkdownLabels.code` 传成 `string`、把 `PartialArguments` 当普通对象读取、调用 `conversation` 不存在的方法。
2. **讨论项：新/重构的客户端模块逐步使用 `.ts` / `.tsx`（或强 JSDoc）**：
   - 仓内构建工具（`tsdown` / `rolldown` + `typescript` 6.x）本就支持 TS/TSX 编译为单文件 `client/client.js`（外部产物流格式 `{ apply, inject }` 完全不变，兼容 [R-043](../../../../openspec/rejected/cockpit.md#r-043)）。
   - 如果客户端核心模块（尤其是 ViewModel、DSH 适配层、JSX 表面组件）迁移到强类型 `.ts/.tsx`，可以顺手淘汰 1,312 处 ES5 `var` 和 710 处手写 `React.createElement`（同时 JSX 结构天然防漏 props/错层级）。
3. **测试/开发态「边界缺失即抛错（Fail-Loud）」开关**：
   - 保留生产环境的容错安全，但在 `process.env.NODE_ENV === 'test'` 或测试装配入口下，禁止 `dshIcon(unknown)` 与 `typeof hostSvc.missing === 'function'` 静默吞错——缺失直接抛错或记入测试拦截器，彻底消灭「239 处 `typeof` 把 bug 变成安静黑洞」。

---

### 杠杆 4：从「268 条点状假测试」转向「三套横向不变量测试矩阵」

未来防止 UI/UX 改动漏出一堆 bug，**不是每加一个功能写 30 个点状单测，而是建三套「只看规律不看皮肤、新界面自动受检」的横向不变量资产**：

#### 资产 A：真实 `buildProjection()` 磁盘矩阵 × 全消费面一致性 Oracle（专杀 F2 + F4）
- **做法**：构造 ~10 个覆盖核心状态的真实/最小磁盘 Run 夹具（`frame_run` 待决、`basis_authorize` 待决、直达线 PEV-A 通过、评审路线含非法 `rework` 选项、候选 H2 + `recorded=adopt`、未关闭 `major` PEV 条件、`status=human_review_needed`、`legacy`、`not_ready`、`FINAL` symlink 400 + `detail=process/studio` 错误、死链 `session_id`）。
- 用宿主真实的 `buildProjection` + `buildProcessDetail` + `buildStudioDetail` + `buildCases` 跑出真实 JSON（绝不手捏假投影 JSON！），喂给客户端 `deriveCaseViewModel` + **真实 React 渲染**（用真实 `react` + `react-dom/server` 或 jsdom，不用 `elementReact`），跑一条统一的**跨面不变量 Oracle**：
  1. **推荐不泄露**：`readiness !== 'ready'` 或 `legacy` 时，6 个面里任何位置都不得渲染 `recommendation`；
  2. **HITL 同源一致**：只要存在非 `blocked` 的 `pendingHitl`，`Cases` 卡片、`Brief`（含 `not_ready`）、`Decision Studio` 三面必须同时出现待决类型与下一步提示，且 H2 禁止出现 `Recommended`，H1 只出现协议合法选项；
  3. **错误不静默**：注入 `p.errors` / `d.errors` / `studio.errors` 时，对应页面必须渲染可见错误/降级标识且不展示虚假完成状态；
  4. **条件与阶段不矛盾**：存在未关闭 `major` PEV 条件时必显条件；`validated=skipped` 不得与无定语的「验证 通过」裸排冲突。
- **长期价值**：哪怕半年后把 `Brief` 和 `Decision Studio` 重新排版甚至加第 7 个面，只要新面接入这套矩阵，以上所有不变量立即自动生效。

#### 资产 B：`dsh-whole-client.vitest.ts` 升级为「模式与跨槽位交互旅程矩阵」（专杀 F1 + F3 + F5）
- **做法**：在真实 66 插件 `TestClient.start` + `RemoteMock`（已有，~5 秒跑完）里从 3 个用例扩到 ~8–10 个高密度旅程：
  1. `SessionMode` 四态全旅程：`blank_intake` → 点击只读案件进入 `readonly_viewer`（验证真实 `ctx.conversation.blocks` 被锁定 + Decision Studio 可进入 + 无写按钮）→ 点击「开启全新推演」（验证 `session/create` 的 `cwd` 是工作区根目录而非旧 `runs/case-*`！）→ 打开死链 HITL 案件（验证 `readonly_resumable_hitl` 恢复按钮 + `Cases` 不标「已挂接」）；
  2. 并发与失效边界：`cases` 连续快点 A→B（A 慢于 B 返回）验证最终激活 B；设置保存 500 回滚 + 空 custom 失焦回滚 + 跨标签页更新后修改另一字段不覆盖；文件夹导入超时解锁；
  3. 真实 DSH 槽位行为契约：分屏文档后点「简报」不重复打开第二个 Tab；`ExpertToolCard` 喂入 `vendor/dsh` 真实 `PartialArguments` + `ToolResultNode.callTime` + `useSessionStatus`（`Summary.running=false` 时仍显示运行中）；`workspaceFiles.changes` 监听精确的 `runPath` 层级；HMR `dispose()` + remount 后行为不叠加。

#### 资产 C：按「组件注册表」驱动的 `dom-replay.mjs` 全量几何与键盘焦点扫描（专杀 F6）
- **现状痛点**：目前 `dom-replay.mjs` 只检了 4 个手工硬编码场景（`doc`, `settings`, `studioNarrow(505)`, `composerNarrow390`），导致 `390px` 下 `.bsim-doc-actions-bar` 溢出（`BUG-577`）、`DshInput` 双框溢出（`BUG-558`）、`AskOptions` 展开丢焦点/Escape 不收起（`BUG-578`）全部漏网。
- **做法**：改为**表面注册表循环**——把所有 BizSim UI 槽位与弹窗注册进统一清单，在单 Chrome CDP 会话中自动遍历 `{ 390×820, 1280×800 } × { zh, en }`，统一执行 4 项通用浏览器断言：
  1. `scrollWidth <= clientWidth`（零横向溢出）；
  2. 同组交互控件 `getBoundingClientRect()` 两两不相交、且动作按钮不超出容器/视口右边界（真实使用 DSH 原始 CSS 包装结构如 `display:contents` 与 DSH `Input` DOM 结构）；
  3. 弹窗/下拉菜单打开后完全落在视口 `[0, viewportWidth]` 内；
  4. **键盘与焦点合约**：对带 `aria-expanded` 的折叠/菜单控件真按 `Enter`/`Space` 展开、断言 `document.activeElement` 仍留在有效控件上（不掉回 `document.body`）、再按 `Escape` 收起并回焦。

---

### 杠杆 5：轻量级「UI/UX 变更前设计核对 + 合入前 10 分钟真机探索」

很多问题之所以「一改就爆」，是因为在写代码前没有把跨端语义核清楚，或者在合入主干之后才第一次打开真实 Chrome 验收（导致发现 20 个 bug、走 20 张卡的回炉流水线）。

1. **在 OpenSpec UI 变更的 `design.md` 强制要求 3 张小表（仅当触及 `src/client/**` / `src/cockpit/**` 时）**：
   - **表 1（状态 × 表面真值表）**：这次改动涉及哪些案件/会话状态？在 `Cases` / `Brief` / `Studio` / `Process` / `Ambient` / `Composer` 分别允许什么、禁止什么？
   - **表 2（DSH 真实契约核对）**：列出的每个 `vendor/dsh` API、props、CSS 原语，已直接读取 `vendor/dsh` 哪一行源码确认了参数签名与运行时行为（例如非递归 watch、Proxy 身份、cwd 继承）？
   - **表 3（边界与逆境清单）**：加载态 / 500 错误 / 并发连点 / 多标签页 / `390px` 分屏 / `Escape` 键盘焦点，每一项如何处理？
2. **把探索测试前移到「合入前」而非「合入后开大波 Bug 卡」**：
   - 对大规模 UI/UX 改造，在 PR/Feature 分支收尾阶段执行一次**定时的真机 Chrome + DSH 实跑探索清单**（按 `SessionMode` 四态 × 窄屏 `390px` × 断网/500 故障注入 × 真实专家子代理卡片），在同一个 feature change 内顺手修净再验收合并。

---

## 4. 五根杠杆综合对比：靠测试/Gate 能解决多少，靠架构/类型解决多少？

| 杠杆 | 属性 | 核心投入 | 对应的 Wave 3 缺陷（45 张） | 长期复利与维护税 |
|---|---|---|---|---|
| **1. `prove-red` 多执行器 + `pre-push` `test:page` + 冻结假 `ctx` 扩张** | 工具链与门禁 | 极低（~0.5 天） | 解除 43/46 假 Stub 回流锁 | **无此项则其余测试资产会继续枯死**；维护税近零 |
| **2. 客户端三收口（ViewModel + `SessionMode` + 异步原语）** | **客户端架构** | 中（~2–3 天，分批） | **直接根除 F2+F3+F4+F5（~30 张 / 67%）** | **最高复利**：代码量与分支复杂度净减少，新表面天然共享真值 |
| **3. `tsconfig.client.json` 桥接真实 `vendor/dsh` 类型（+ 讨论 `.ts/.tsx`）** | **编译器边界** | 低–中（~1 天起） | **拦截 F1 类型/形状/遗漏服务类（~6–7 张）+ 239 处静默吞错** | 彻底替代脆弱的手写 AST 规则；跟随 `vendor/dsh` 升级自动报错 |
| **4. 三套横向不变量测试矩阵（Disk→6 面 Oracle / `whole-client` 旅程 / 注册表 `dom-replay`）** | **高密度测试资产** | 中（~2 天） | **兜底全部 F1~F6（~38–42 张 / 85%+）** | 随时间**替代而非叠加**旧的 13,304 行点状假 Stub 测试 |
| **5. UI/UX 变更前 3 表核对 + 合入前探索清单** | 流程契约 | 极低（模板微调） | 拦截 DSH 语义误读（`BUG-555/557/574`）与多面漏改 | 零运行税，把「大波返工」前移到编码前与合入前 |

> **一句话总结「测试/Gate vs 架构」的合理分工**：
> - **Gate 与编译器（杠杆 1 + 3）**负责**阻止走错路**：不准写假 Stub 逃避真入口、不准把 `vendor/dsh` 服务猜成 `any`、不准只测宽屏静态图而不测 `390px` 几何；
> - **横向不变量测试资产（杠杆 4）**负责**低成本守住跨面与跨时序规律**：用 3 套矩阵测试代替 300 条点状假 mock；
> - **客户端架构收口（杠杆 2）**负责**降低需要守卫的表面积**：只要 6 个界面读同一份 ViewModel、4 种会话走同一个 `SessionMode` 表、异步表单走同一个原语，未来改 UI/UX 时**根本不会同时裂出 20 个不一致的地方**。

---

## 5. 待用户拍板的关键取舍（决定后续拆卡方向）

进入落地下一步 Issue 之前，建议明确以下 **4 个设计拍板**：

1. **客户端语言形态拍板**：是否允许 `packages/bizsim-pack/src/client/` 的**新增/重构模块**逐步采用 `.ts` / `.tsx`（通过现有 `tsdown`/`rolldown` 打包为单文件 `client/client.js`，完全保持外部分发与只读 `vendor/dsh` 约束），还是仅在 `.mjs` 上外挂 `tsconfig.client.json` + JSDoc？
2. **`pre-push` 门禁耗时边界**：触及 `src/client/**` 或 `src/cockpit/**` 时，在本地 `pre-push` 自动触发 `pnpm test:page`（单 Chrome CDP ~3 秒）是否可接受（无改动时自动跳过）？
3. **推进节奏取舍**：
   - **稳健两步走（推荐）**：
     - **Issue 1（止血与真入口激活，1–2 天）**：杠杆 1（`prove-red` 支持 Vitest/dom-replay + 冻结假 Stub）+ 杠杆 3 第一步（`tsconfig.client.json` 接真 DSH 类型 + dev/test fail-loud）+ 杠杆 4（三套横向不变量矩阵骨架）+ 杠杆 5（UI 变更前 3 表契约）；
     - **Issue 2（架构减负，2–3 天）**：杠杆 2（`deriveCaseViewModel` + `SessionMode` 矩阵 + `PersistentDraftStore`/`LatestOnlyAction`），并顺手清退被矩阵替代的冗余假 Stub 用例。
   - 或者 **先架构后测试**：先做杠杆 2 再补杠杆 4。
4. **旧测试资产处置**：对于现有的 13,304 行 `tests/contracts/cockpit-*.spec.mjs`，是采取「冻结增量 + 随架构收口逐步淘汰重复点状假测试」的渐进清退，还是保留现有文件仅禁止新增假 `ctx`/假 `elementReact` 交互测试？
