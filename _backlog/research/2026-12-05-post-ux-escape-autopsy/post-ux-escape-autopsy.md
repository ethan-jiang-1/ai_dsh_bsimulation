---
topic: post-ux-escape-autopsy
intent: 深度反思为什么高密度测试与 23 道门禁下 UI/UX 变革与探索测试仍持续漏出 180+ 缺陷，厘清 7 大结构盲区、必须停手的方向、高复利长期建设蓝图与可证伪指标
---

# 为什么门禁与测试全绿，UI/UX 变革后依然漏出 180+ Bug：深度反思与长期建设蓝图

> 配套硬数据与逐卡证据见 [2026-12-05-git-and-bug-forensics.md](2026-12-05-git-and-bug-forensics.md)。
> 本文承接前五轮预防研究（11-13 `why-bugs-escape`、11-21 `preventive-quality`、11-23 `preventive-coding`、11-29 `test-asset-rationality` & `test-strategy`、12-02 `prevention-odds`），不再复述已成立的结论，而是直面**前五轮全部落地之后依然失效的那一层真实结构问题**。

## 1. 一句话诊断

我们把**80% 的工程防御力**建在了**仓库元治理（流程/文档/发布/门禁自检）**和**旧 CLI 确定性内核（Markdown 门禁/文件锁）**上；而近 10 天仓库新增了 **+61% 生产代码（+11,780 行）**，增量几乎全部落在四块**旧测试底座天然看不见的新大陆**：

1. **客户端 UI/UX 与 DSH 宿主 API 契约**（`src/client` +138%、`src/host` +156%，但 `static-shapes` 关闭了 `noImplicitAny`、客户端单测 14 套里有 7 套用假 `ctx` 自证、66 插件整机测试仅 1 个挂载用例且不在本地门禁内）；
2. **手写零依赖复杂规范解析器**（2,345 行纯 Node PDF/OOXML 解析器用合成玩具字节自测，`baseline-guard` 对新文件 `maxUncovered` 无封顶，一次性放行 186 行未覆盖代码）；
3. **正则黑名单充当 P0 安全边界**（在开放 `bash`/`pwsh` 之上用字符串正则拦截文件修改，48 小时内产生 7 个 P0、连续三代绕过）；
4. **模型面（`SKILL.md` / `scaffold/templates/`）与代码面（`bsim check`）脱节**（提示词与模板永远不作为可执行输入经过真实门禁）。

与此同时，12-03 刚落地的 `defect-family-loop` 在 **24 小时内失活**（后续 123 张卡 `family: none` 占 100%，试点 F1 48 小时内复发于 `BUG-533`）。这说明问题**不是「测试写得不够多」或「gate 还不够多」**——恰恰相反，**防线投错了层、选错了验证对象、甚至用假 Stub 和元治理仪式制造了「全绿幻觉」**。

---

## 2. 必须诚实区分的两股力量：避免陷入「盲目加 Gate」

在归因前，先做一次反偏见校准：12-02 ~ 12-05 的 211 张缺陷（及 12-04 ~ 12-05 的 123 张 / 78% P0-P1）并非全部意味着「质量在崩塌」，它是两股力量叠加的结果：

1. **探索雷达显著变强（这是好事）**：从 12-02 起，团队开始用系统化探索章程、真机 Chrome 390px 交互点击、真实 Chrome `printToPDF` 文档、跨文件安全审计去攻击系统，把一批原本长期潜伏的硬伤（如 11-26 就已死掉的 `BUG-546`、长期漂移的 `BUG-543`）一口气翻了出来。**探索测试立了大功，绝不能因为「显得 bug 多」就缩减探索。**
2. **验证底座严重滞后于产品形态转型（这是真正的结构债务）**：BizSim 已经从「一个命令行 Markdown 校验器」演化成了「**深度寄生在 66 插件 DSH Web 宿主里的交互式工作台 + 多格式办公文档摄取引擎 + 多代理安全围栏**」，但我们的自动化验证底座还停留在「测命令行和 Markdown 门禁」的时代。

---

## 3. 七大深层盲区：为什么「这么重的一套测试与 Gate」全都绿着放行？

### 盲区一：DSH 宿主/客户端边界的「三重假绿陷阱」（C2：10 张，2 P0）

这是 UI/UX 改造后最致命、最具有讽刺意味的一类漏网。以 `BUG-546`（Quickstart / `/bizsim cases` 按钮在真机里**整整 10 天完全点不动**）、`BUG-425`（P0，导入文件夹后调 `inputActions.insertText` 缺 `TokenSpan` 直接抛 `TypeError`）、`BUG-435`（Critic 角色卡片图标名在 DSH 中根本不存在）、`BUG-547`（`ExpertToolCard` 打开产物把相对路径传给按 workspace cwd 解析的 `openFile`）为例，三个看似「稳健」的工程习惯合谋制造了 100% 盲区：

1. **类型检查形同虚设**：`checks/gates/static-shapes.mjs:31-49` 对全仓跑 `tsc --allowJs --checkJs --strictNullChecks true --noImplicitAny false --types node`——**从未把 `vendor/dsh` 的真实 `.d.ts` / TS 契约喂给编译器**。所有 DSH 服务（`ctx.get('layout')`、`inputActions`、`sidebarRight`、`PRIMITIVES`、宿主 `Config`）在 `tsc` 眼里全是 `any`。
2. **防御式 `typeof` 把致命错误变成了静默吞没**：`src/client/` 中有 **152 处 `typeof ... === 'function'`** 和静默返回 `null` 的 `dshIcon`。当代码调用不存在的 `layout.openMainPanel` 或不存在的 `IconAlertCircleOutlineRegular` 时，运行时**既不抛异常、也不打警告**，静静地什么都不做。
3. **单测自造假 Stub 验证作者自己的幻觉**：`tests/contracts/` 下 14 个客户端契约测试套件中，**7 个手造假 `ctx`、6 个手造假 `setReact`**。写 `openCasesHub` 的作者以为 DSH 有 `layout.openMainPanel`，于是他在 `cockpit-client.spec.mjs` 里也造了一个 `{ openMainPanel }`；写 `importFolderForSession` 的作者以为 `insertText` 只要 1 个参数，于是他在 `cockpit-intake-concierge.spec.mjs` 里也造了一个 `(text) => inserted.push(text)`。**测试不是在验证「代码是否符合 DSH」，而是在验证「代码是否符合测试作者脑子里的假 DSH」。**

> **更刺眼的回流现象**：即便是 `BUG-425` 和 `BUG-546` 被真机揪出后，它们的永久回归依然写回了假 `ctx` 的 `cockpit-intake-concierge.spec.mjs` 和 `cockpit-client.spec.mjs`（`wholeClient=0`）。如果不铲除假 Stub，下一次接 DSH 新槽位必然原样复发。

### 盲区二：「真入口 UI 资产」名实不符，且游离在日常内环之外（C3：21 张，14 P1）

我们在 11-29 投入建设了 `dsh-whole-client.vitest.ts`（66 插件 `TestClient.start`）与 `probes/e2e/dom-replay.mjs`（无模型真实 Chrome DOM 检查），心理上以为「前端真入口已经有保障了」。实证核查暴露出巨大落差：

1. **`dsh-whole-client.vitest.ts` 只是 1 个挂载冒烟用例**：整个文件只有 **1 个 `it(...)`**——检查 Hero 品牌文案、切一次中英文、点一次左侧 `Cases` 按钮、dispose/remount。它从未点击过 `QuickstartDock`、从未触发 `/bizsim` 或 `/pace` 斜杠命令、从未经真实 `InputFacade` 导入文件夹、从未挂载 `ExpertToolCard`、从未在挂载状态下切换 `WhatIfLab` 的 `runPath`（`BUG-515`）、从未测试异步设置水合竞态（`BUG-481`）或缺失 `readiness` 字段的降级（`BUG-516`）。
2. **`test:client:whole` 不在本地默认门禁环里**：它既不在 `pnpm test`，也不在 `pnpm verify`，甚至不在 `tools/dev/hooks/pre-push`（只跑 `test:coverage` + `test:mutants`），导致 538 张 bug 的永久回归里 **`wholeClient=0`**。
3. **`dom-replay.mjs` 测的是孤立 HTML，不是 DSH 真实输入区**：它只在一个自造 `505px` 容器里渲染 `decisionDocument`，从不加载 DSH 的 `[data-composer-card]` 和 `conversation.input.left` 控件。结果 12-04 交付时只靠肉眼看了 **1280px / 960px 静态截图**，真实 DSH `390px` 窄屏下按钮直接重叠 13px、横向溢出 38px（`BUG-433`/`434`）。
4. **客户端在覆盖率与变异体上都是二等公民**：`clientBranchFloor` 只有 `66%`（host/lib `85.5%`），总计允许 `409` 行未覆盖；54 个变异体里客户端只占 **5 个**（占代码量 24.5%，占变异体 9.3%），`intake-actions`、`quickstart`、`decision-studio`、`tool-views`、`brief`、`enhancements`、`what-if-calc` 全部 **0 变异体**。

### 盲区三：零依赖手写大型工业规范解析器的「验证经济学破产」（C1：19 张，3 P0）

`cd2a8e48`（12-04）为了维持 `packages/bizsim-pack/package.json` 的「零运行时依赖」，一次性手写了 **2,345 行纯 Node PDF 1.4/1.5 + DOCX/PPTX + ZIP 解析器**，48 小时内爆发 **19 张缺陷（含 3 个 P0、12 个 P1）**。

这里暴露了两重深层问题：

1. **「合成玩具字节自证」**：Delivery Record 宣称 *"Unit tests over real ZIP/OOXML/PDF bytes"*，但实际上那些夹具是**写解析器的同一个 agent 用 20 行 JS 字符串拼出来的极简样本**。真实世界生产者（Chrome/Skia `printToPDF`、Word、PowerPoint）生成的 `dx 0 Td`、`/Span<</ActualText>> BDC`、`Tm` 换行、PDF 1.5 `/ObjStm`、Flate Predictor、逐页 `/F1` CMap 隔离、`<w:t/>` 自闭合、`<mc:AlternateContent>`、`<w:del>` 修订痕迹、隐藏幻灯片、XML 注释，**一个都没进过测试**。
2. **`baseline-guard.mjs` 存在「新文件豁免」硬漏洞**：`checks/quality/baseline-guard.mjs:180-185` 只拦截**已有文件**调高 `maxUncovered`，对**新文件**完全不设上限。于是 `ingest-pdf.mjs` 带着 **108 行未覆盖**、`ingest.mjs` 带着 **57 行**、`ingest-ooxml.mjs` 带着 **21 行**，在 `baseline-guard` 全绿下堂而皇之进入主干。

### 盲区四：把 Shell 正则黑名单当 P0 安全边界的「打地鼠永动机」（C4：22 张，7 P0——占全部 P0 的 53.8%！）

12-04 ~ 12-05 全部 13 个 P0 里，有 **7 个**集中在安全/外联/防篡改拦截（`BUG-477`、`519`、`520`、`538` 等），且呈现出教科书式的**连续绕过链**：

- `BUG-514`（Lead 可写 `human/ANSWERS.json`）→ 加正则 `ANSWERS_SHELL_MUTATION_RE` → 24 小时内 `BUG-520`（P0：`human/./ANSWERS.json`、`ln -sf`、`python3 -c` 绕过）→ 同日 `BUG-538`（P0：workspace cwd 相对路径绕过）；
- `BUG-518`（PEV 防篡改漏 `str_replace_editor` 与 `pwsh`）→ 24 小时内 `BUG-522`（`ln` 与 `node --eval` 绕过）；
- `BUG-486`/`487`（外联壳守卫漏 `bash workdir` 与 `pwsh`）→ 24 小时内 `BUG-540`（漏 `workingDirectory` 校验）。

**根本反思**：当一个代理拥有完整的 `bash`/`pwsh`/`python3`/`node` 执行权限时，**任何基于命令字符串正则的黑名单拦截在理论上都是不可完备的**（变量拼接、base64、子 shell、硬链接、脚本文件间接调用有无穷多等价写法）。如果架构上没有真正的 OS/宿主能力边界（例如只读挂载、把 `ANSWERS.json` 移出代理可写目录由宿主服务托管、或加密签名校验），却在缺陷定级上把每次正则绕过都判为 P0 并靠堆正则修补，就等于建了一座**永不枯竭的 P0 缺陷工厂**。这与 CHARTER §2 写过的「诚实边界（honest limit）」精神是违背的。

### 盲区五：元治理过度投资 vs 机制化闭环失活（25% 测试在测门禁自己）

把 `suite-census.json` 与 `checks/gates/index.mjs` 摊在桌面上看，一个反直觉的事实立刻浮现：

- **测试与门禁投向严重向「仓库元治理」倾斜**：`tests/checks/` 占 **67 个套件 / 619 条用例（25.0%）**，外加 `tests/contracts/` 静态包/文档契约 27 套件（8.0%），合计 **1/3 的测试资产**在验证「我们自己的门禁、文档链接、OpenSpec 脚本、backlog 模板」；23 道 `pnpm verify` 门禁中 **17 道**是流程/文档/发布门禁；而直接运行真实 DSH 运行态的合约测试仅占 **0.6%（15/2,477）**！
- **软约束在高压迭代下必然 24 小时退化**：12-03 刚落地的 `defect-family-loop` 就是最痛的活样本——`family` 默认值是 `none`，无机械校验、无消费触发，于是 12-04/05 的 **123 张卡 100% 填了 `family: none`**，`defect-families.json` 永远停在 `BUG-424`。
- **修复仍在「补调用点」而非「收口单一事实源/不变量」**：
  - `BUG-432` 修了 `export` 丢 `input/materials/manifest.json`，24 小时后 `BUG-524` 在兄弟操作 `adopt` 上复发（未共享清单定义）；
  - `BUG-452` 修了 `/bizsim/projection` 跟随 symlink，同日 `BUG-475` 在 `/bizsim/final` 复发（未共享路由 containment 中间件）；
  - `BUG-489` 修了 `credentials` 忽略 `BSIM_HOME`，24 小时后 `BUG-541` 在 `session-log` 上反着排 `BSIM_HOME` 与 `DSH_HOME`（未共享单一 home 解析器）；
  - `BUG-533` 击穿 `F1` 试点 oracle，因为 `consistency.mjs::oracleProblems` 自己手写了 3 条 `if (phase === ...)` 分支而不是从写者谓词穷举。
- **「存在性先红」偷换了「行为先红」**：多个功能变更的 Delivery Record 把「文件还不存在导致的 `ERR_MODULE_NOT_FOUND`」当作先红证据，这只能证明测试文件跑了，完全不能证明测试断言有分辨力。

### 盲区六：模型面（`SKILL.md` / `scaffold/templates/`）与运行态门禁双轨脱节（C6：6 张，5 P1）

`BUG-497`、`512`、`513`、`543`、`544`、`545` 在两天内暴露了 6 个高危双轨漂移——最极端的是 `BUG-543`：`synthesize/SKILL.md` 明确指示 Lead 按 `| id | claim | basis refs | evidence refs | ... | plan effect |` 写 `assessment/DECISIONS.md`，而 `src/lib/gates/assessment.mjs` 强制要求 `d-id`、`basis_refs`、`evidence_refs`、`plan_effect`，**按技能写 100% 被门禁打死**。

为什么 237 条门禁测试与 `carrier-consistency.spec.mjs` 全绿？因为：
1. 门禁测试用的是**测试里手写的合法 Markdown 字符串**，而不是把 `scaffold/templates/` 实例化喂给 `bsim check`；
2. `SKILL.md` 里的表头列名、必备文件路径、CLI 步骤顺序是散文副本，与 `src/lib/gates/*.mjs` 的校验常量没有单源绑定，也从未做可执行校验。

### 盲区七：UI/UX 大改缺乏「交互态 + 降级态 + 真实宿主态」的变更验收契约

对比旧 CLI 功能与近 10 天的 UI/UX 功能，后者引入了四类 CLI 测试完全不涉及的状态空间：
- **跨槽位联动状态**（如收起 `QuickstartDock` 后点独立的 `ImportFolderEntry`，反馈被藏进已收起的 dock，`BUG-427`）；
- **组件复用下的跨案件状态隔离**（React 未按 `runPath` reset `useState`，导致 A 案滑块和 KPI 泄漏到 B 案，`BUG-515`）；
- **异步水合竞态**（`/pace` 在设置尚未 fetch 回来前就用默认值覆写 `evidence`/`output`，`BUG-481`；持久化链接会话重启后竞态丢案，`BUG-458`）；
- **宿主真实视觉/交互契约**（390px 窄屏折行与弹出菜单视口裁剪 `BUG-433`/`434`、不完整投影载荷 `readiness: undefined` 崩溃 `BUG-516`、What-If 数值定义域边界 `BUG-439`/`469`/`482`）。

目前我们在 UI/UX 交付时，验收标准仍停留在「静态单测 + 2~3 张宽屏静态截图」，**从未把上述四类交互态作为默认交付门槛**。

---

## 4. 深刻反思：哪些事必须立刻停手（Stop Doing）

继续沿旧惯性「加更多门禁 / 加更多散文规则 / 加更多假 Stub 单测」只会**放大假绿幻觉并拖慢迭代**。以下五件事应立刻停止：

1. **停止再新增仓库流程/文档/账本类的元门禁或模板字段**。23 道门禁里有 17 道已经是元治理，123/123 `family: none` 已证明「只加字段、不换验证真接缝」是负 ROI。
2. **停止用自造假 `ctx` / 假 `layout` / 假 `inputActions` / 假 `PRIMITIVES` 写新的客户端契约测试**。每多写一条假 Stub 测试，就多生产一份「对 DSH 真实接口完全免疫的绿灯」。
3. **停止把 shell 正则黑名单包装为 P0 安全边界并无限追加命令名**。不解决能力/存储边界，正则补丁永无止境。
4. **停止在没有真实生产者语料库（Real-Producer Golden Corpus）的前提下，以「零依赖」为由手写大型二进制/XML 规范解析器**。零依赖省下的是一行 `package.json`，付出的则是 48 小时 19 个 P0/P1 缺陷和长期维护黑洞。
5. **停止用「静态截图 + `ERR_MODULE_NOT_FOUND` 先红」验收 UI/UX 交互变更**。截图看不到死按钮（`BUG-546`）、看不到点击抛错（`BUG-425`）、看不到切案泄漏（`BUG-515`）、看不到水合覆写（`BUG-481`）。

---

## 5. 今后怎么做更合理：六项高长期复利的结构建设（按 ROI 排序）

原则：**不再扩大防御面的宽度（不再堆新门禁数量），而是把现有测试与编译器的「接触面」钉死在真实边界上，用更少的资产换更高的真杀伤力。**

### 投资 1（P0 优先级，最高复利）：把 DSH 宿主/客户端契约钉死在编译期与运行期（终结 C2 假 Stub 致盲）

- **做什么**：
  1. **DSH 真实边界类型检查**：在 `checks/gates/static-shapes.mjs` 中为 `src/client/**` 与 `src/host/**` 提供极薄的 `.d.ts` 桥接类型（直接从 `vendor/dsh` 真实类型导出 `LayoutController`、`InputActions`、`SidebarRight`、`UiPrimitives` 图标名联合类型、Cordis `Config` schema），只要求**跨 DSH 边界的调用点**强类型校验（不必把整个仓改成 TS，不触碰 `vendor/dsh` 只读铁律）。
  2. **清理「静默吞错式防御」**：在 `dshIcon(name)` 及关键宿主服务解析处，当 `PRIMITIVES` 已加载但 `PRIMITIVES[name]` 缺失、或测试/开发模式下调用未知图标/缺失必选宿主方法时，**显式抛错或触发测试断言失败**，不再静默返回 `null` / no-op。
  3. **真实图标/API 导出清单静态守卫**：一条 30 行 spec 直接读取 `vendor/dsh/packages/client/ui-primitives` 真实导出集合与 `src/client/**` 中全部 `dshIcon('...')`、`PRIMITIVES.*` 字面量做集合包含校验——10 毫秒彻底消灭 `BUG-435` 一整类。
- **直接覆盖的近期缺陷**：`BUG-425`、`428`、`429`、`435`、`448`、`478`、`503`、`546`、`547`（9/10 的 C2 缺陷，含 2 个 P0）。

### 投资 2（P0 优先级，最高复利）：把 `dsh-whole-client.vitest.ts` 升级为真正的「UI/UX 交互旅程回归主阵地」并接入本地防线（终结 C3 核心盲区）

- **做什么**：
  1. 把 `dsh-whole-client.vitest.ts` 从目前的「1 个挂载冒烟用例」扩充为**核心交互旅程矩阵**（仍在 ~5–8 秒内跑完 66 插件真实 DSH 运行态，零真实 LLM、零 Chrome 进程税）：
     - 空白 Lead 会话点击 Quickstart「看一份成品简报」& 触发 `/bizsim cases` → 断言真实 `ctx.layout` 切到 `Cases`（直接杀 `BUG-546`）；
     - 触发 `ImportFolderEntry` 走真实 DSH `InputFacade`（含 `captureInsertion` + `insertText(text, span)`）及先收起 `QuickstartDock` 后导入（直接杀 `BUG-425`/`427`/`472`）；
     - 触发 `/pace` 在 `run-settings` 尚未水合完成时 → 断言不覆写 `evidence`/`output`（直接杀 `BUG-481`）；
     - 挂载 `ExpertToolCard` 4 角色 + 点击「打开产物」→ 断言传给 `openFile`/`openResource` 的路径含真实 `runPath` 且 4 个图标全非空（直接杀 `BUG-435`/`547`）；
     - 挂载 `WhatIfLab` 拖动滑块后切换 `runPath` 到案 B → 断言滑块与 KPI 清零重置、且极值边界不丢 KPI（直接杀 `BUG-515`/`439`/`482`）；
     - 传入缺 `readiness` / 坏字段的降级 projection → 断言 Brief / DecisionView 零崩溃（直接杀 `BUG-516`）。
  2. **接入本地门禁与回归纪律**：把 `pnpm test:client:whole` 加入 `tools/dev/hooks/pre-push`（仅 ~5 秒），并规定：**所有涉及 DSH 槽位、服务调用、组件跨态交互的 UI/UX 缺陷，永久回归必须落入 `dsh-whole-client.vitest.ts`**（终结 `wholeClient=0`）。
  3. **冻结并逐步退役假 `ctx` 客户端测试**：允许旧 `cockpit-*.spec.mjs` 留在原地，但新 UI/UX 变更禁止再造新的假 `layout`/`inputActions`/`sidebarRight` stub。

### 投资 3（P1 优先级）：把 `dom-replay.mjs` 升级为覆盖真实输入区与 390px 窄屏几何的自动化视觉防线

- **做什么**：
  - 在 `probes/e2e/dom-replay.mjs` 的单 Chrome 会话内新增 `composer-narrow-390` 视图：直接挂载 `QuickstartDock` + `ImportFolderEntry` + `SettingsEntry`（含打开 `.bsim-pace-menu`）在还原 DSH `[data-composer-card]` 约束的 `390×820` 视口下，做程序化几何断言：
    - `scrollWidth <= clientWidth`（零横向溢出）；
    - 同容器所有可见可点击元素 `getBoundingClientRect()` 两两相交面积为 `0`（零重叠，直接杀 `BUG-433`）；
    - 打开的弹出菜单 rect 完全落在 `[0, viewportWidth]` 内（直接杀 `BUG-434`）。
  - 凡改动 `shell.mjs`、`studio-styles.mjs`、任何 `conversation.input.*` 或弹窗组件，必须在本地跑过 `pnpm test:page`（~3 秒）再提交。

### 投资 4（P1 优先级）：封堵「新代码免检」漏洞 + 拉齐客户端变异体/覆盖率水位

- **做什么**：
  1. **修补 `checks/quality/baseline-guard.mjs:180-185`**：对**新加入 `coverage-baseline.json` 的生产文件**施加硬上限（如 host/lib `maxUncovered <= 8`、client `maxUncovered <= 12`），超出必须走带理由的独立审查豁免（`BSIM_ALLOW_BASELINE_RELAX`），杜绝再一次性放行 108 行未覆盖代码。
  2. **清理现存高未覆盖债务并补齐 0-mutant 热点区**：把当前 Top 未覆盖大户（`ingest-pdf.mjs:108`、`ingest.mjs:57`、`routes.mjs:40`、`enhancements.mjs:31`、`brief.mjs:30`、`intake-actions.mjs:29`、`decision-studio.mjs:21`）纳入有序压降；给 `projection.mjs`、`intake-actions.mjs`、`decision-studio.mjs`、`tool-views.mjs`、`ingest-pdf.mjs` 补高价值机制变异体（不是按文件凑数，而是每个只测「真实逃逸机制」）。

### 投资 5（P1 优先级）：让 `SKILL.md` 与 `scaffold/templates/` 成为 `bsim check` 的可执行夹具（终结 C6 双轨漂移）

- **做什么**：
  1. **模板即夹具**：在 `tests/contracts/` 新增一套模板-门禁一致性测试，把 `packages/bizsim-pack/scaffold/templates/` 下的模板填上最小合法占位值后直接跑 `runGate(...)` / `bsim check`，确保「按模板写一定能过门禁」。
  2. **技能-门禁列名/必填项单源校验**：从 `src/lib/gates/*.mjs` 导出权威列名与必填文件常量（或在 `presets.spec.mjs` 中直接交叉校验 `SKILL.md` 声明的表格列名、必备产物路径与门禁要求集合完全一致），彻底杜绝 `BUG-543`/`544`/`545`/`512` 这类「提示词教错、门禁打死」的静默冲突。

### 投资 6（P2 优先级，架构止血）：重写安全边界、解析器策略与家族机制的诚实契约

1. **安全边界诚实化（终结 C4 无限 P0 循环）**：
   - 重新审视 `human/ANSWERS.json`、`bin/bsim` 与 PEV 产物的威胁模型：
     - **架构路线（根治）**：将人工审批答案（`ANSWERS.json`）的权威态迁移到**代理工具不可写的宿主侧受管存储或带宿主签名的通道**（或在 DSH 宿主工具层提供只读受管接口，而非放在代理拥有 `bash` 写权限的 `runDir` 里靠正则防守）；
     - **诚实定级（止血）**：明确写入 `CHARTER.md` 与 `openspec/policies/`——在开放任意 shell 的前提下，`tools/pre-execute` 的命令正则属于「防模型误操作的合规护栏」，**不构成对抗性 OS 沙箱边界**；不再把无穷无尽的 shell 变形写法当作 P0 无限加正则。
2. **办公文档摄取器的真实生产者黄金语料库 + 依赖策略复议（终结 C1）**：
   - 为 `ingest-pdf` / `ingest-ooxml` 维护一组极小的（<100KB）、由**真实 Chrome `printToPDF`、真实 Word/LibreOffice、真实 PowerPoint** 生成的公开黄金样本（含中英混排、表格、数字、跨页字体、修订删除、隐藏页、脚注），任何解析改动必须跑黄金语料库 + 随机变异/模糊测试；
   - 中长期重新评估「是否真的必须零依赖自研 PDF 1.5/2.0 解析器」：PDF 规范近千页，零依赖省下的分发体积成本，必须与 48 小时 19 个 P0/P1 的维护成本做显式 ROI 权衡（如构建期将成熟轻量纯 JS 解析器打包进 bundle，既维持安装包零运行时外部依赖，又告别手写 PDF 词法/CMap 引擎）。
3. **精简并真化 `defect-family-loop`（二选一，不要半死不活）**：
   - 要么**彻底清理**僵尸 `family: none` 与冻结的 `defect-families.json`（减负）；
   - 要么只保留**高信号机制级家族**并在 `cluster` 归档时强制关联，且要求家族 oracle **必须由写者事实表自动派生**（如 `consistency.mjs` 从 `DECISION_PHASES` × `decisionRejection` 穷举，而非手写 `if` 分支），禁止 oracle 复制读者的局部枚举。

---

## 6. 面向未来 UI/UX 大改的「变更前验证契约」（操作手册化建议）

今后凡涉及 UI/UX 交互、新增 DSH 槽位、或新增外部格式/协议边界的大型 Feature Change，在合并前不再只问「单测和截图绿了吗」，而是过这五道**真接触面检查**：

1. **真实 DSH 契约接触**：涉及的所有 `ctx.get(...)` 服务方法、图标名、槽位 props、宿主 `Config` schema，是否经过真实 `vendor/dsh` 类型/导出校验，而非仅靠手造假 Stub？
2. **真实交互路径（非静态截图）**：每一个新增按钮、斜杠命令、弹窗、跨案件切换、异步水合路径，是否在 `dsh-whole-client.vitest.ts` 里被**真正点击并断言状态/DOM 变化**？
3. **真实窄屏几何（390px + 1280px）**：是否通过 `dom-replay.mjs` 的程序化零溢出 + 零重叠断言？
4. **真实输入样本（非作者自造玩具）**：凡涉及文件解析、用户输入、残缺/旧版数据，是否用真实外部工具产出或缺失字段的降级载荷测试，且新文件 `maxUncovered` 不超硬上限？
5. **双轨与兄弟一致性**：新增/改动了任何文件、状态、产物或命令时，是否同步检查了所有兄弟操作（`export`/`adopt`/`publish`/`archive`）、所有读写者（`projection`/`process`/`navigation`/`SKILL.md`/`templates/`）？

---

## 7. 可证伪的验收指标（如何判断这轮反思真的有效）

为了避免这轮研究像前几轮那样变成「写得漂亮但没改变下一波漏出率」，立下四条 **30 天可证伪指标**：

1. **DSH 宿主/客户端契约类缺陷（C2）归零**：上述投资 1 + 投资 2 落地后，下一次 UI/UX 特性变更后的探索波次中，「调用不存在的 DSH 方法 / 图标 / 错误参数签名 / 错误 cwd 基准」类缺陷应降至 **0 张**。
2. **整机回归车道激活**：`pnpm probe:escape-rate` 中 `wholeClient` 回归数从 **0** 上升为所有新增 UI/UX 交互缺陷的默认归宿；`dsh-whole-client.vitest.ts` 覆盖全部核心交互入口且本地 `pre-push` 必跑。
3. **新代码未覆盖债务封顶**：此后新合入的生产文件，无独立审查豁免的情况下，不再出现 `maxUncovered > 12` 的文件（彻底杜绝 `108`/`57`/`29` 级空洞）。
4. **模型面双轨漂移（C6）与窄屏几何重叠（`BUG-433`/`434` 类）归零**：模板-门禁可执行校验 + 390px 几何断言落地后，下两波探索测试中不再出现 `SKILL.md`/模板列名被门禁拒绝或 390px 工具栏重叠。

---

## 8. 建议拆分的后续 Issue（待用户拍板，本轮研究不自动开干）

如认可上述诊断，建议收敛为 **3 张有界、独立、按 ROI 排序的 Issue**（而不是一次铺开大工程）：

1. **Issue A（最高优先，1–2 agent-day）：DSH 客户端真实契约守卫 + `whole-client` 交互旅程升级 + 390px 几何门禁**（落地投资 1 + 投资 2 + 投资 3，直接封死 UI/UX 改造后最大的假绿黑洞）。
2. **Issue B（高优先，1 agent-day）：`baseline-guard` 新文件覆盖率封顶 + 模板/技能可执行门禁校验**（落地投资 4 的新文件护栏 + 投资 5，封死 C6 双轨漂移与新代码免检）。
3. **Issue C（架构决策后落地）：安全边界诚实化 / `ANSWERS.json` 隔离 + `ingest` 黄金语料库与零依赖策略评估 + `defect-family-loop` 清理或真化**（落地投资 6，需要先由人拍板安全威胁模型与 PDF 解析器依赖取舍）。
