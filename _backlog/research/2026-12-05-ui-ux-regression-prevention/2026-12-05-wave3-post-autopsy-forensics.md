---
topic: ui-ux-regression-prevention
intent: 时点实证基线（HEAD a94dceba）：统计 584 张历史缺陷中的 UI/UX 爆发波次，逐卡 MECE 拆解 post-ux-escape-autopsy 落地后紧接爆发的 Wave 3（BUG-548..593，45 张 UI/UX 缺陷）的 6 大根因家族、代码资产结构与 prove-red 工具链回流现场
---

# 实证取证：为什么 `post-ux-escape-autopsy` 三张卡落地后，依然连续爆发 45 张 UI/UX 缺陷（Wave 3）

> 取证基线：Git HEAD `a94dceba`（2026-12-05）；样本范围：`git log`、`_backlog/_archive/bugs/BUG-001..593`（当前归档共 584 张，其中含 Wave 3 `BUG-548..593` 共 46 张）及 `pnpm probe:escape-rate -- --days 90`。

## 1. 受控自然实验：前轮复盘落地前后对照

2026-12-05 归档的 [post-ux-escape-autopsy](../../_archive/research/2026-12-05-post-ux-escape-autopsy/README.md)（提交 `7329a953`）已经产出了 3 张全部落地并归档的修复 Issue：

1. [dsh-real-boundary-and-ui-interaction-guards](../../_archive/issues/2026-12-05-dsh-real-boundary-and-ui-interaction-guards.md)：建立 [dsh-client-contracts.spec.mjs](../../../tests/contracts/dsh-client-contracts.spec.mjs)（校验 `dshIcon` / `PRIMITIVES` / 7 个 DSH 服务方法名与参数个数）、将 [dsh-whole-client.vitest.ts](../../../tests/contracts/dsh-whole-client.vitest.ts) 从 1 个挂载冒烟扩至 3 个 `it()`（接入 `pre-push`）、并在 [dom-replay.mjs](../../../probes/e2e/dom-replay.mjs) 增加 `composerNarrow390` 几何门禁。
2. [new-file-coverage-cap-and-dual-track-conformance](../../_archive/issues/2026-12-05-new-file-coverage-cap-and-dual-track-conformance.md)：封顶新文件未覆盖行数、建立模板/技能可执行门禁校验、写者驱动一致性 oracle（[consistency.mjs](../../../probes/e2e/consistency.mjs)）及 5 处新变异体。
3. [ingest-real-corpus-and-honest-guardrails](../../_archive/issues/2026-12-05-ingest-real-corpus-and-honest-guardrails.md)：补齐真实生产者黄金语料与诚实安全边界。

**然而紧接着这三张 Issue 全部落地之后，连续两轮探索测试立刻暴露出 Wave 3A（`BUG-548..573`，26 张）与 Wave 3B（`BUG-574..593`，20 张）：**

| 波次 | 缺陷号区间 | 总缺陷数 | P0 | P1 | UI/UX 相关数（占比） | UI/UX P0 / P1 | 对应背景 |
|---|---|---|---|---|---|---|---|
| Wave 0 | `BUG-001..200` | 191 | 0 | 27 | 61（32%） | 0 / 11 | 早期 Cockpit 与运行设置上线 |
| Wave 1 | `BUG-201..424` | 224 | 0 | 77 | 105（47%） | 0 / 38 | Single-owner、Native IA、Cases 工作台重构 |
| Wave 2 | `BUG-425..547` | 123 | 13 | 83 | 67（54%） | 8 / 44 | Decision Studio、Concierge Intake、Live Expert Room 大改（触发上一轮 autopsy） |
| **Wave 3A** | **`BUG-548..573`** | **26** | **1** | **25** | **26（100%）** | **1 / 25** | **`post-ux-escape-autopsy` 三卡落地后首轮 UI/UX 验收** |
| **Wave 3B** | **`BUG-574..593`** | **20** | **2** | **18** | **19（95%）** | **1 / 18** | **Wave 3A 修复合并后第二轮验收（仅 `BUG-586` 为 PEV 门禁误报；`BUG-590` 为与 UI H2 联动的模板规则冲突） |
| **Wave 3 合计** | **`BUG-548..593`** | **46** | **3** | **43** | **45（97.8%）** | **2 / 43** | **排除非 UI 的 `BUG-586` 后共 45 张 UI/UX 缺陷** |

这是一个极高价值的受控信号：**在上一轮测试与门禁升级刚完成的情况下，UI/UX 缺陷仍然以 100% / 95% 的浓度连续两轮爆发**。

---

## 2. Wave 3（45 张 UI/UX 缺陷）MECE 六大家族分布

剔除非 UI 的 `BUG-586`（P0，PEV `SHELL_MUTATE` 正则把 `2>/dev/null` 误判为篡改），Wave 3 全部 **45 张 UI/UX 缺陷**（2 P0 + 43 P1）可无遗漏、不重叠地归入以下 **6 个根因家族**：

| 家族 | 名称 | 数量（占比） | P0 / P1 | 全部归属卡号（MECE 逐卡映射） |
|---|---|---|---|---|
| **F1** | DSH 宿主/客户端**语义与数据形状**契约盲区 | **11 (24.4%)** | **2 / 9** | `BUG-551`, `BUG-552`(P0), `BUG-553`, `BUG-554`, `BUG-555`, `BUG-556`, `BUG-557`, `BUG-558`, `BUG-570`, `BUG-574`(P0), `BUG-591` |
| **F2** | 多面投影与状态真值撕裂 | **13 (28.9%)** | 0 / 13 | `BUG-565`, `BUG-568`, `BUG-572`, `BUG-575`, `BUG-576`, `BUG-579`, `BUG-581`, `BUG-585`, `BUG-587`, `BUG-588`, `BUG-589`, `BUG-590`, `BUG-593` |
| **F3** | 异步状态机、并发竞态、回滚与跨标签页协同缺失 | **8 (17.8%)** | 0 / 8 | `BUG-550`, `BUG-561`, `BUG-563`, `BUG-571`, `BUG-573`, `BUG-580`, `BUG-583`, `BUG-584` |
| **F4** | 失败/降级/加载态静默吞错与假成功反馈 | **5 (11.1%)** | 0 / 5 | `BUG-560`, `BUG-566`, `BUG-567`, `BUG-569`, `BUG-582` |
| **F5** | 跨槽位用户旅程断路与只读/活跃模式二阶撕裂 | **4 (8.9%)** | 0 / 4 | `BUG-548`, `BUG-549`, `BUG-562`, `BUG-592` |
| **F6** | 真实浏览器布局/CSS 包装器、键盘焦点与可视化数学失真 | **4 (8.9%)** | 0 / 4 | `BUG-559`, `BUG-564`, `BUG-577`, `BUG-578` |
| **合计** | — | **45 (100%)** | **2 / 43** | `BUG-548..585`, `BUG-587..593`（45/45 覆盖） |

### 2.1 为什么既有防线放行了 F1（11 张，含全部 2 个 UI P0）

[dsh-client-contracts.spec.mjs](../../../tests/contracts/dsh-client-contracts.spec.mjs) 虽然拦截了「方法名不存在 / 图标名不存在 / 参数个数不足」，但对以下三层契约**完全盲视**：

1. **嵌套 Payload / Props 类型形状**：
   - `BUG-551`：`StartedToolCall.args` 在 start 阶段是 DSH `PartialArguments`，不是普通 `{ description, prompt }`；
   - `BUG-554`：`ToolResultNode` 时间字段是 `block.callTime`，不是 `block.call.time`；
   - `BUG-556`：`PRIMITIVES.MarkdownText` 的 `labels` 要求 `{ code: { ... }, footnotes }` 嵌套结构，而非纯字符串。
2. **未纳入白名单检查的 DSH 服务**：AST 检查器仅枚举了 `layout`、`inputActions`、`sidebarRight`、`sidebarRightTabs`、`commandUi`、`shortcuts`、`uiWorkspace` 7 个名字；客户端实际还调用了 `conversation`（`BUG-591`）、`sessions`、`workspaces`、`remote.workspaceFiles`（`BUG-555`）、`useSessionStatus`（`BUG-552` P0）。
3. **DSH 运行时语义与 CSS 宿主结构**：
   - `BUG-552`（P0）：`SessionSummary.running` 对未打开的后台子代理为 `false`，必须订阅 `useSessionStatus`；
   - `BUG-574`（P0）：`uiWorkspace.startSession(undefined, ...)` 继承当前会话（可能是 `runs/case-*`）的 `workingDirectory`，新 BP 直接写进旧案件；
   - `BUG-555`：`remote.workspaceFiles.changes` 是 `depth: 0` 浅层监听，传工作区根目录永远收不到 `runs/case-*` 变动；
   - `BUG-557`：Cordis `Service` Proxy 每次访问返回包装函数，直接比较函数引用导致 `dispose()` 卸载守卫失效；
   - `BUG-558`：DSH `PRIMITIVES.Input` 自带 `32px` 高度与边框，外层再套 `.bsim-input` 出现双框溢出；
   - `BUG-570`：分屏后 `sidebarRight.openTab` 不跨 pane 去重；
   - `BUG-553`：Web/远程环境下 `uiWorkspace.pickDirectory` 返回 `directory-picker/unavailable`，Electron 需走 `__DSH_DIRECTORY_PICKER__`。

### 2.2 为什么 F2（13 张）和 F4（5 张）呈簇爆发

Wave 3A/3B 中 **40% 的 UI 缺陷（18/45）**属于同一结构问题：**同一份磁盘/投影事实在 6 个消费面被各自独立翻译**。

以 **HITL 与投影展示链（`BUG-565 / 575 / 579 / 587 / 588 / 589 / 590`）** 为例：
- `BUG-565` 修了传参遗漏 `p.ask.recorded`，但紧接着在 Wave 3B 暴露出 `BUG-575`：宿主的 `recorded` 是 `candidate_disposition` 分类法（`adopt`），而 `ask.options` 是 `assessment/DECISION.json` 分类法（`proceed_capped`），两者根本对不上；
- `BUG-579`：`Brief` 的 `notReady` 分支没消费 `p.ask.hitl`；
- `BUG-589`：`Brief` 消费了 `p.ask.hitl`，`Decision Studio`（`decisionDocument`）漏了；
- `BUG-587` & `BUG-588`：`Brief` 与 `Decision Studio` 直接透传作者写的 `brief.ask.options` 和 `recommended`，既没按 `ask.hitl.type` 过滤合法 `protocol_option` 白名单，也没抑制 H2 的 `Recommended` 标签；
- `BUG-590`：`COMMUNICATION.md` 的 H2 模板还残留 `(Recommended)`。

同理，**`Process` / `Cases` / `Brief` 对异常、条件、状态的解读也是各写各的**：
- `Brief` 渲染 `p.errors`，`Process` 吞 `d.errors`（`BUG-582`）且未按优先级先看加载/错误再判 `not_ready`（`BUG-560`），`Decision Studio` 吞 `studioView.error` / `studio.errors`（`BUG-569`）；
- `Cases` 卡片消费 `state.session_id` 却不核对会话存活（`BUG-593`），在 `legacy`/`not_ready` 案件泄露推荐结论（`BUG-568`），把 `human_review_needed` 错归入「进行中」（`BUG-585`）；
- `Process` 把已跑 `pev/a` 的直达线同时标成「未走验证流程 + 验证通过」（`BUG-576`），且 `Brief`/`Process` 均漏掉 `conditions`（`BUG-581`）。

### 2.3 F5 中的「打补丁诱发二阶缺陷链」

`BUG-549 → BUG-562 → BUG-591 + BUG-592` 展示了一条清晰的**局部补丁连锁撕裂**：
1. 发现只读 viewer 进不去 Decision Studio → `BUG-549` 放开只读 viewer 入口；
2. 放开后发现未就绪案件在只读 viewer 里暴露了「带到对话去补齐」写按钮 → `BUG-562` 藏掉按钮；
3. 藏掉按钮后，用户在只读 viewer 原生输入框依然能发消息把只读会话变成活会话（`BUG-591`，未调 `conversation.blocks.set`），而对于真正有待决 H1 但原会话已死的案件，藏掉按钮后用户陷入死胡同（`BUG-592`）。

**根因**：系统里没有一个名为 `SessionMode` 的状态机来统一定义「只读查看器」能做什么、不能做什么、如何恢复；每次都在 UI 局部加一个 `if (readonly)`。

### 2.4 F6 中的布局修复回流（`BUG-577` 三连提交）

`BUG-577`（390px 分屏文档栏动作按钮被挤出视口）在同一个 fix 周期内经历了 **3 次提交**才在真机对齐（`6f988bdf` → `618bb271` → `0a46c921`）：因为 DSH 真实槽位包裹了 `display:contents` 包装器，导致 `ResizeObserver` 取到的宽度不对，且 `dom-replay.mjs` 只检了 `505px` `studioNarrow` 和 `390px` 底部 `composerNarrow390`，未覆盖 `390px` 下右栏文档头 `.bsim-doc-actions-bar`。

---

## 3. 代码与测试资产失衡现场（为什么越补越重）

### 3.1 资产结构体量对比

| 资产面 | 文件 / 套件数 | 代码 / 用例体量 | 现实特征与约束 |
|---|---|---|---|
| 客户端源码 `src/client/**` | 38 `.mjs` | **9,046 行** | 无 TS 编译检查的 ES5 手写风格：**1,312 处 `var`**、**710 处 `React.createElement`**、**239 处 `typeof ... === 'function'` 静默防线** |
| 宿主投影/路由 `src/cockpit/**` | 6 `.mjs` | **2,309 行** | `projection.mjs`(551) / `process.mjs`(504) / `routes.mjs`(711) 承担复杂状态派生 |
| 宿主插件 `src/host/**` | 7 `.mjs` | **1,797 行** | `default-workspace.mjs`(403) / `trace-log.mjs`(406) / `workspace.mjs`(435) |
| **假 React / 假 `ctx` 契约单测** (`tests/contracts/cockpit-*.spec.mjs`) | **12 套** | **13,304 行 / 268 条 `test()`** | `cockpit-client.spec.mjs` 单文件 205 KB；大量手写 `elementReact` 与假 `ctx` |
| **真 66 插件整机端到端** (`dsh-whole-client.vitest.ts`) | 1 套 | **793 行 / 3 条 `it()`** | `pnpm test` 不跑，只在 `pre-push` 单独跑 |
| **真 Chrome DOM 几何** (`probes/e2e/dom-replay.mjs`) | 1 套 | **1,023 行 / 4 视图** | 只在 `pnpm test:page` / CI `dom-smoke` 跑，不在 `pre-push` 里 |
| 变异体 (`checks/mutants/run.mjs`) | 59 个 | `src/lib`: 31 / `other`: 11 / `src/client`: **8** / `src/cockpit`: **6** / `src/host`: 3 | 客户端与宿主投影仍大幅低于业务门禁密度 |

### 3.2 致命发现：`prove-red.mjs` 工具链机制逆向淘汰了真入口测试

按 [docs/engineering/testing.md](../../../docs/engineering/testing.md#uiux-pre-merge-verification-contract) 规定，UI/UX 缺陷的永久回归应落入 `dsh-whole-client.vitest.ts`（66 插件整机）和 `dom-replay.mjs`（真 Chrome 390px 几何）。但实测 Wave 3 全部 46 张卡（`BUG-548..593`）的 `- 永久回归:` 落点：

- 假 React / 假 `ctx` `tests/contracts/cockpit-*.spec.mjs`：**43 / 46（93.5%）**
- `dsh-whole-client.vitest.ts`：**0 / 46（0%）**
- `probes/e2e/dom-replay.mjs`：**0 / 46（0%）**
- 其他 `.spec.mjs`：**3 / 46（6.5%）**（`BUG-572`, `BUG-586`, `BUG-590`）

且全历史 584 张卡在 `pnpm probe:escape-rate` 中也显示 `wholeClient=1`, `spec=382`。

**机械根因在 [tools/backlog/prove-red.mjs](../../../tools/backlog/prove-red.mjs#L33-L35)：**

```js
function runTest(root, file, title) {
  return run(process.execPath, ['--test', '--test-name-pattern', title, file], root);
}
```

`prove-red` 硬编码使用 Node 原生 `node --test --test-name-pattern`。对于任何 `*.vitest.ts`（Vitest 文件）或 `probes/e2e/dom-replay.mjs`（独立 Chrome CDP 脚本），`node --test` 根本跑不起来——甚至会报语法/加载错误而非行为红绿！因此，**即便修 bug 的 agent 想遵守规定把回归写进 `dsh-whole-client.vitest.ts`，也会在关单门禁 `backlog:prove-red` 卡死，被迫把每张 UI bug 退回成一份新的假 React / 假 `ctx` `.spec.mjs` 测试**。

制度要求写向「真入口」，工具链奖励并强制「假 Stub 单测」——这是前轮防线在 Wave 3 立即回流的最直接原因。
