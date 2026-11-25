---
topic: preventive-coding-and-detection
intent: 系统回答问题二：除了端到端（E2E）测试之外，还有哪些更早、更快、更系统、可自动化的找 Bug 手段（AST 静态分析、跨命令混沌 FS 矩阵、属性/Fuzz、差分测试、状态机随机游走、自动变异测试、脏现场快照、双向可达性、AI 谱系靶向审计等），并逐一核算对 BUG-184..225 的回溯命中率
---

# 问题二研究：超越端到端（E2E）的十二种系统化找 Bug 手段

> 本文针对用户提问：「除了靠端到端，还有没有更好的手段再找代码里的 bug」。
> 端到端（E2E）的价值在于验证**真实浏览器 + 真实 DSH 宿主 + 真实安装包**的集成缝隙（如 BUG-185 暴露的 vendor `createInWorkspace` 行为），但它**绝对不应该是发现路径逃逸、错误吞没、空值崩溃、文法交互、兄弟命令不对称的主力手段**——用 E2E 抓这些 bug，相当于造完整栋大楼再靠住户踩踏板找哪根钢筋忘了焊。

以下按**“越早发现、自动化程度越高、单位投入捕虫率越高”**的工程梯度，系统梳理 **12 种非 E2E 找 Bug 武器**，并全部给出在本仓的落地方式与对 `BUG-184..225` 的实证回溯命中评估。

---

## 第一梯队：静态自动扫描（0 运行时间，提交即抓，零漏网）

### 手段 1：基于已有 `typescript` AST 的代码规则扫描（升级正则表达式门禁）
- **核心洞察**：本仓 `devDependencies` 里**已经装了 `typescript 6.0.3`**，而且 `checks/gates/complexity.mjs` 已经用 `ts.createSourceFile` 解析了全部 109 个生产文件！**零新增依赖**即可写出语义精准、不误报注释和字符串的 AST 检查规则（远强于 `document-only.mjs` 现在的正则）。
- **直接能抓出哪些 bug（静态白盒扫描）**：
  1. **Default-Deny 原始 `fs` 扫描**：全仓（含 `src/lib`、`src/cockpit`、`src/host`、`src/hitl`、`scripts/bsim`）只要在非内核白名单文件里出现 `node:fs` 导入或 `fs.*` 调用直接报错 → **回溯命中家族 A 绝大多数（BUG-192, 193, 198, 199, 200, 201, 203, 204, 214, 216, 217, 218, 219, 224, 225）**，且现在立刻就能标出 HEAD 上尚未收口的 `research.mjs`、`calc.mjs`、`rerun.mjs`、`runs.mjs`、`new-case.mjs`！
  2. **宽 `catch` 吞错扫描**：AST 检出所有 `catch` 块——凡是不检查 `error.code` / `instanceof GrammarError`、不重新抛出、且返回字面量 `null`/`false`/`[]`/`{}` 或空块的，必须有显式审查注释标注理由，否则报错 → **回溯命中 BUG-186, 194, 195, 204**，且立刻标出 HEAD 上 `read.mjs:34-39` (`caseFiles.stat`) 等潜在吞错点！
  3. **裸 `JSON.parse()` 与危险属性解引用扫描**：检出 `parseJsonObject` 之外的所有 `JSON.parse(...)`，尤其 `JSON.parse(...).prop`（顶层 `null` 必炸 `TypeError`）→ **回溯命中 BUG-186, 195**；
  4. **TOCTOU 反模式扫描**：检出同一函数内先 `existsSync(x)` 再 `writeFileSync(x)`/`appendFileSync(x)`/`renameSync` → **回溯命中 BUG-203, 214**；
  5. **硬编码端口 / 环境敏感常量扫描（测试树）**：检出 `tests/` 中未显式分配随机端口而直接使用 `3132`/`3080` → **回溯命中 BUG-189**。
- **扩展可选工具**：若不想自己维护太多 AST 规则，也可以评估 **Biome / Oxlint / ESLint（custom rule）** 或 **Semgrep**（极擅长写跨文件污染流/反模式规则，YAML 声明 10 行一条，本地秒跑、完全 keyless）。

### 手段 2：分层严格类型检查（`tsc --checkJs` 严格棘轮 + 品牌类型）
- **怎么找 bug**：利用现有 `tsc 6.0.3`，对已标注 JSDoc 的边界模块开启 `strictNullChecks: true`、`noImplicitAny: true`、`noUncheckedIndexedAccess: true`。
- **专门抓哪类 bug**：
  - 未判空直接访问 `brief.ask` / `parsed.items` / `row.error`；
  - 把未经 `assertRealPath` / `assertOutputOutsideCase` 解析的裸 `string` 传给需要 `RealRunSetDir` / `SafeOutputFile` 的函数；
  - `switch` 漏分支（新增阶段、新增 `ReadResult.status`、新增 verdict 枚举值时自动标红所有遗漏的消费者）。
- **回溯命中**：**BUG-187, 195, 206, 215, 216..219, 224, 225** 等全部边界与空值错配。

### 手段 3：规格 / 文档 / 探针 ↔ 代码的可执行事实对账（Executable Fact Reconciliation）
- **怎么找 bug**：把所有“一处真、多处引”的事实（`RUN_SCHEMA_VERSION`、命令列表与 arity、doctor 检查表项、退休术语全树 `git ls-files`、测试目录 suite 计数、探针 `KNOWN` 卡指针状态、`scaffold` 模板文件列表）纳入自动比对，彻底消灭“改了代码忘了改文档/探针/清单”。
- **回溯命中**：**BUG-188, 190, 196, 205, 208, 210, 212, 213**（几乎全歼家族 D，**7/7**）。

---

## 第二梯队：高杠杆自动化动态测试（毫秒至秒级，keyless，一次写好自动覆盖未来新成员）

### 手段 4：跨命令 / 跨读者的「混沌文件系统与敌对输入矩阵」（Adversarial World Matrix）
> **对本仓 ROI 排名第一的动态找 Bug 手段！**

- **为什么比 E2E 强 100 倍**：
  - E2E 每次只测人类/Agent 想起来的那一两条路径；
  - 混沌矩阵**自动枚举 `COMMANDS` 注册表里的全部 31 个命令 + `GATES` 全部门禁 + Cockpit 全部只读路由/投影函数 + Host 全部工具**，把**同一套敌对世界夹具库**自动轰炸到每一个入口上！
- **敌对世界夹具库（一套共享夹具，自动复用到所有入口）**：
  1. **Symlink 维度（7 种位置）**：workspace `runs/` 是 symlink、`.archive/` 是 symlink、case 源目录是 symlink、目标父目录是 symlink、目标叶子是悬空 symlink、case 内部关键文件（`state.json`/`FINAL.md`/`DECISION.json`/`BASIS.md`/`basis.json`/`sources.json`/`plan.json`/`model.json`/`_audit.jsonl`/manual）是逃逸 symlink、case 外部 symlink 反向指回 case 内部（专抓 BUG-215 类）；
  2. **损坏文件维度（7 种形态）**：截断 JSON、顶层 `null` JSON、顶层 `[]` JSON、顶层标量 `"x"` JSON、0 字节空文件、把目标文件替换成同名目录（`EISDIR`）、不可读权限 `0o000`（`EACCES`，POSIX 下非 root 运行）；
  3. **越界目标维度（4 种）**：目标在 run set 外、目标在 case 内部、目标在 `$DSH_HOME` / `packRoot` 内、目标是 run-set 根而非 case 叶子；
  4. **CLI 歧义维度（5 种）**：缺必填参数（同时设置 `DSH_HOME` 和 `BSIM_WORKSPACE` 验证绝不静默回退！）、多余位置参数、未知 flag、无值 flag、空白字符串参数。
- **统一不变量断言**（不用为每个命令写死文案，只断不变量）：
  - 绝不修改/删除/写入越界目标（在工作区外放一个 canary 文件/目录，跑完校验其字节哈希与 mtime 完好无损！）；
  - 破坏性命令在无显式目标时绝不触碰环境 `$DSH_HOME` 中的 canary 文件；
  - 只读/门禁接口遇到损坏/越界时，返回结构化错误（**绝不报成 `missing`/`absent`**，绝不抛未捕获 `TypeError`）；
  - 失败后原案例与 run set 不留半残文件或垃圾目录。
- **回溯命中**：自动命中 **BUG-186, 192, 193, 194, 195, 198, 199, 200, 201, 203, 204, 206, 207, 209, 211, 214, 215, 216, 217, 218, 219, 224, 225** —— **单这一项就能在几秒内全自动扫出 23 / 42 个缺陷（54.8%）！**

### 手段 5：基于性质的测试与文法模糊测试（Property-Based Testing & Fuzzing）
- **工具选项**：`fast-check`（JS/TS 生态最成熟，支持自动 shrinking 把 200 字符失败样本缩到最小 8 字符复现！）或零依赖确定性 seed PRNG 生成器（200 行代码即可起步，CI 固定 seed 可复现，本地可随机跑 10,000 次）。
- **本仓三大高价值靶点**：
  1. **`document.mjs` 文法 Fuzz**：按字符块随机组合 `<!--`、`-->`、`` ` ``、`` `` ``、`` ``` ``、`~~~`、`|`、`\|`、`\\|`、`## H`、`### H`、`- key: val`、`\r\n`、`\uFEFF`，验证核心性质：
     - **永不崩溃 / 永不死循环 / 线性时间**（防 ReDoS）；
     - **注释封闭性**：把任意合法 section/table 用 `<!-- ... -->` 包裹（内部可含反引号、围栏）后，被注释的标题和表格绝不能泄露到可见结构里（直接抓 **BUG-191**！）；
     - **行内代码保护性**：在合法表格单元格内插入含 `|`、`<!--`、`-->` 的行内代码，表格列数与解析结果不发生错裂（直接抓 **BUG-184**！）；
     - **围栏封闭性**：围栏内任意文本不触发标题/表格/注释。
  2. **JSON Schema / `validateBrief` / `normalizeRunSettings` / `validateSetupRecord` Fuzz**：对合法种子对象做随机结构变异（把任意字段替换为 `null`、`undefined`、`""`、`"   "`、`[]`、`{}`、`NaN`、`0`、`true`、超长串、原型污染键 `__proto__`），验证：永不抛未捕获 `TypeError`；输出满足输出不变量。
  3. **`paths.mjs` 路径解析 Fuzz**：随机组合 `.`、`..`、`//`、`\`、Unicode、相对/绝对路径、多级 symlink 链与环（验证超过 32 跳稳定报 G18 不栈溢出）。

### 手段 6：差分测试（Differential Testing）——用“对照实现”自动当 Oracle
写测试最难的是写 Oracle（判断输出对不对）；**差分测试的核心是用另一个独立视角当 Oracle，两者分歧即 Bug**！
本仓有 **3 个天然金矿级差分面**：
1. **跨消费者一致差分（CLI vs Cockpit vs Host vs Pack）**：
   - 准备 30 个涵盖各种健康/损坏/越界/边界态的案例语料，喂给 `bsim list`/`bsim status`/`bsim check`、`cockpit/cases`/`projection`/`process`/`routes`、`host/workspace`、`lib/pack`；
   - 断言它们对同一案例的**核心事实判断完全一致**：是不是合法可渲染案件（直接抓 **BUG-202**）、`FINAL.md` 是否存在且合法（直接抓 **BUG-192**）、brief 是缺失还是损坏（直接抓 **BUG-186, 195, 206**）、`state.json` 损坏时是否暴露错误而非可打开（直接抓 **BUG-197**）、当前选中案件是谁（直接抓 **BUG-222**）！
2. **兄弟操作等价差分（Sibling-Operation Differential）**：
   - 对“案例移动/复制族”（`archive`、`restore`、`adopt`、`migrate-case`、`import`）与“案例导出族”（`pack`、`export`）执行完全相同的边界输入矩阵，断言它们对 symlink 源、symlink 父目录、案外目标、外来 `session_id` 的接受/拒绝矩阵**完全对称**（直接抓 **BUG-215, 216, 217, 218, 219, 221, 224, 225**）！
3. **文法参考解析器差分（`document.mjs` vs 标准 CommonMark/GFM 解析器，仅 devDependencies 测试用）**：
   - 在随机生成的 Markdown 语料上对比 `document.mjs` 与成熟 GFM 解析器（如 `micromark` + `micromark-extension-gfm-table`）的表格单元格数、围栏区间与 HTML 注释区间——每一个分歧要么是文档明确登记的 G1–G21 严格差异，要么就是一个真 parser bug（直接抓 **BUG-184, 191**）！

### 手段 7：基于状态机的随机游走测试（Model-Based / Stateful Testing）
- **为什么需要它**：单命令单测永远测不到“A 操作留下的副产品，在 B 操作再接 C 操作后把 D 操作搞坏”的多步交互 bug（例如 **BUG-185** 开别人的案 → 新会话 → 继承旧案；**BUG-221** 正常跑完 → export → import 到另一 home → trace gate 失败；**BUG-187** 推进到 `closed` 终态 → 切 Process tab 看到待关闭）。
- **怎么实现**（Node 原生 + 内存轻量模型，无需复杂框架，也可直接用 `fast-check`'s `fc.commands`）：
  - 定义一个极简的**抽象工作区模型（Shadow Model）**：记录 `{ cases: Map<slug, { phase, archived, hasSession, filesCorrupt }>, sessions: [...], activeSession, settings }`；
  - 定义 12–15 个可执行动作（`Init`, `Advance`, `Decide`, `Rerun`, `Archive`, `Restore`, `Purge`, `Export`, `Import`, `Migrate`, `Pack`, `OpenView`, `NewSession`, `SaveSettings`, `CorruptFile`）；
  - 随机生成长度 10–25 步的动作序列，**每执行一步后对比真实磁盘/路由投影与 Shadow Model 的不变量**：
    - `export → import` 后 `session_id` 必为 `null`；
    - `archive → restore` 往返后除审计/状态元数据外内容逐字节等价；
    - `openCase(view) → newSession` 后新会话绝不绑定旧案；
    - 任何时刻打开 `cases` 页，`currentRun` 与当前会话显式绑定一致。
- **威力**：这是最接近“真实用户乱点 20 步”的自动化手段，但运行速度是 E2E 的 **100 倍**，且失败时可自动回放最小复现序列！

### 手段 8：校验器 ↔ 渲染器 ↔ UI 双向可达性闭环测试（Bidirectional Reachability Matrix）
- **针对的盲区**：**BUG-220**（UI 写了 `ask.noRecommendation` 分支，但 `validateBrief` 永远不放行空推荐 → 死分支）与 **BUG-187**（`phase === 'closed'` 在 `process.mjs` 里落入错误的摘要分支）与 **BUG-197**（host 传了 `row.error`，client 没渲染也没禁用按钮）。
- **找 Bug 方法**：
  1. **反向可达性（Renderer → Validator）**：列出渲染器与前端所有条件展示分支（空推荐、`conditional_go` 开着 critical guard、`no_go`、`insufficient_evidence`、每个 `RUN_TYPE` × `PHASE` 含 `closed`、`row.error`、`settings-unreadable`、`no-run`、`run-set-as-workspace`），为每一项构造一份夹具，**先跑上游 validator 断言通过（或按预期归类），再跑下游 renderer/client 断言确实命中目标分支并产出正确文案/禁用状态**；
  2. **结合 V8 分支覆盖率找“死分支”**：利用已有 `pnpm test:coverage` 的 LCOV `BRDA` 数据，定期扫出**从未被命中过的 `if`/`else` 分支**——很多时候“永远走不到的分支”背后就藏着一个 BUG-220 式的契约冲突！

### 手段 9：升级与“脏现场”快照测试（Legacy / Dirty-Home Regression Fixtures）
- **针对的盲区**：**BUG-223**（所有新测试都在空临时目录跑，完美通过；唯独真实开发机的旧 home 里存着修复前遗留的 blank viewer session，立刻翻车）。
- **找 Bug 方法**：
  - 在 `tests/fixtures/legacy-homes/` 维护一小批极轻量的 tracked JSON/目录快照（几 KB 文本，非二进制）：
    - v7 / v8 / v9 / v10 / v11 旧版案例；
    - `setup.json` schema 1 与遗留 `casesRoot`；
    - 升级前遗留的非 transient blank viewer session；
    - 中断后残留的 `.claim`（死 PID vs 活 PID）、`.tmp` 文件、半初始化目录。
  - 在 `pnpm test:spec` / `test:e2e` 中固定跑“当前版本代码操作历史脏现场”套件，专门抓**跨版本升级与脏环境残留回归**。

### 手段 10：自动化变异测试（从 20 条手写 Mutant 升级为增量自动变异）
- **现状痛点**：`checks/mutants/run.mjs` 的 20 条手写 mutant 非常优秀，但它本质上是**事后防老 bug 复发**，无法发现**未知模块里测试断言太弱的盲区**（例如 `case-archive.mjs`、`case-export.mjs`、`brief-core.mjs`、`run-settings.mjs`、`receipts.mjs`、`manual.mjs`、`doctor.mjs` 当前都是 **0 条 mutant**）。
- **怎么用它主动找 Bug（和找假绿测试）**：
  - 引入 **diff-scoped 自动变异测试**（可用成熟工具如 **StrykerJS** 配合 `--since` / 仅对指定模块运行，或在仓内用已有 `typescript` AST 写一个 ~150 行的轻量变异器，只做 5 种高价值变异：翻转条件边界、删除守卫调用、删去 `rejectSymlinks: true` 选项、把 `error.code === 'ENOENT'` 改成 `true`、删去 `assert*` 语句）；
  - 每次发版前或改完高风险模块，跑一遍自动变异——**每一个 `SURVIVED` 的变异体，都直接指出一行“删掉/改反了居然全测试还绿”的代码**，往往顺藤摸瓜就能发现真实逻辑漏洞或虚设断言！

### 手段 11：受控并发交错与多进程锁压测（Deterministic Interleaving & Lock Contention）
- **现状**：`tests/contracts/cockpit-async-interleaving.spec.mjs` 已经开了一个极好的头（4 个客户端异步消费面的受控 Promise 交错，6/6 绿）。
- **还可往哪里扩展找 Bug**：
  1. **跨操作客户端交错**：把 `openCase` + `newSession` + `switchLocale` + `saveSettings` + `refreshCases` 放入同一套可控调度器，穷举两两并发完成顺序（`A先B后` vs `B先A后` vs `A失败B成功` vs `A中途中止`）；
  2. **多进程文件锁与原子写压测（非必须门禁，可放 `*.stress.mjs` 诊断车道）**：并发起 8 个子进程同时对同一 workspace 调 `createCase(同 slug)`、`mutateState`、`appendAudit`、`writeAtomic`，验证不会损坏 `state.json`、不会丢审计行、不会双赢创建（`BUG-185`/`new-case.mjs` 的 `.claim` 机制等高并发缝隙）。

---

## 第三梯队：结构化人/Agent 协同审计（把“偶然发现”变成“必然发现”）

### 手段 12：基于缺陷谱系的「变更触面触发式」对抗审计（Taxonomy-Driven Adversarial Review）
- **实证依据**：回顾第三、四轮发现记录，**并非所有 bug 都是 E2E 找出来的**——`BUG-199..214`、`BUG-225` 和 `BUG-214` 的 TOCTOU 窗口，都是修复 Agent 或独立审查 Subagent 通过**读源码 + 对照契约**直接找出来的！
- **为什么之前还漏？** 因为评审清单是泛化的，没有绑定“**你这次 diff 碰了什么面 → 必须回答哪几道致命拷问**”。
- **触发式对抗审计表（可用于独立评审 Subagent 的固定 prompt，无需新增仓库门禁）**：

| 若本次 Diff 触及… | 独立评审必查的对抗问题（答不出或未测即 FAIL） |
|---|---|
| **任何文件路径 / FS 读写 / 移动 / 导出** | 1) **四面全查**：Source 叶子、Source 父链、Dest 叶子、Dest 父链、以及附带审计/sidecar 文件，哪个允许 symlink？<br>2) **输出自毁**：输出目标能否落入输入案例内（词法或经外部 symlink 跳回）？<br>3) **同族兄弟**：`archive`/`restore`/`adopt`/`migrate`/`import`、`pack`/`export` 的兄弟命令是否同步具备同一性质？<br>4) **TOCTOU**：是否用 `existsSync` 代替 `lstatSync`/`wx`/`O_NOFOLLOW`？ |
| **任何 `try/catch` 或读取返回 `null`/`false`** | 把目标换成 `ENOENT`、`EACCES`、截断 JSON、`null` JSON、同名目录、逃逸 symlink——是否全部都能被调用者和 UI 准确区分，绝不静默当“缺失”或用默认值覆盖？ |
| **任何 CLI 命令 / 参数 / 默认值** | 不传参数、多传一个位置参数、传入无值 flag、同时设置 `DSH_HOME`/`BSIM_WORKSPACE`——是否绝对拒绝而不静默操作默认目录？ |
| **任何 Schema / 状态枚举 / 渲染分支** | 新增/修改的状态能否被上游 validator 放行？终态（如 `closed`）和错误态在所有消费者（CLI/Projection/Process/Cases/Brief）的展示是否一致？ |
| **任何持久化状态或宿主会话交互** | 如果用户磁盘上已经存在**上一版本留下的旧数据/旧会话/旧配置**，今天的代码跑上去会发生什么？ |

---

## 四、12 种手段对 `BUG-184..225` 的回溯捕获全景表

> 下表以事后严格工程标准评估：如果我们在 `2026-11-21` 当时就具备某项手段，它在 **不跑 E2E 浏览器** 的前提下，能直接阻止或捕获 42 张缺陷中的哪些卡（标注 `●` 为直接命中，`◐` 为部分命中/高概率捕获）：

| # | 找 Bug 手段 | 运行层/速度 | 依赖增量 | 直接回溯命中的 BUG（共 42 张） | 命中数 |
|---:|---|---|---|---|---:|
| 1 | **AST 静态规则（Default-Deny `fs` + 宽 `catch` + 裸 `JSON.parse` + TOCTOU）** | `verify:fast`（<1s） | **0**（复用 `typescript 6.0.3`） | 186, 189(测试端口), 192, 193, 194, 195, 198, 199, 200, 201, 203, 204, 214, 216, 217, 218, 219, 224, 225 | **19** |
| 4 | **跨命令/跨读者混沌 FS & 敌对输入矩阵** | `test:spec`/`e2e`（~5s） | **0**（纯 Node） | 186, 192, 193, 194, 195, 198, 199, 200, 201, 203, 204, 206, 207, 209, 211, 214, 215, 216, 217, 218, 219, 224, 225 | **23** |
| 6 | **跨消费者 + 兄弟操作 + 文法差分测试** | `test:spec`（~2s） | 0–1（文法差分可选 devDep） | 184, 186, 191, 192, 195, 197, 202, 206, 215, 216, 217, 218, 219, 221, 222, 224, 225 | **17** |
| 3 | **规格 / 文档 / 探针 ↔ 代码可执行事实对账** | `test:spec` / `verify`（<1s） | **0** | 188, 190, 196, 205, 208, 210, 212, 213 | **8** |
| 2 | **分层严格 `tsc --checkJs` + 品牌类型 + `assertNever`** | `verify:fast`（~2s） | **0**（复用 `tsc 6.0.3`） | 187, 195, 206, 215, 216, 217, 218, 219, 224, 225 | **10** |
| 5 | **Property-Based Testing & 文法/JSON Fuzz** | `test:spec`（~2s） | 0 或 `fast-check` | 184, 191, 195, 220 | **4**（含 2 个 P1 文法漏洞） |
| 7 | **状态机随机游走（Model-Based Stateful Testing）** | `test:spec`/`e2e`（~5s） | 0 或 `fast-check` | 187, 209, 215, 221, 222（◐ 185 若含宿主会话模型） | **5–6** |
| 8 | **校验器 ↔ 渲染器 ↔ UI 双向可达性闭环** | `test:spec`（<1s） | **0** | 187, 197, 220, 222 | **4** |
| 9 | **升级与脏现场快照回归** | `test:spec`/`e2e`（~1s） | **0** | 223（以及未来所有跨版本持久化升级回归） | **1**（唯一能提前抓脏现场 P1） |
| 10 | **增量自动变异测试（Diff-scoped / 模块级）** | pre-push / 按需（~30s） | 0（TS AST）或 StrykerJS | 系统暴露断言盲区（194, 206, 208, 211, 213, 220 等所在模块当前 0 mutant） | 覆盖全部逻辑盲区 |
| 11 | **受控并发交错 + 多进程锁压测** | `spec` / `stress` | **0** | 覆盖 E2E 当前盲区（并发保存/切案/竞态建案） | 预防未来并发 P1 |
| 12 | **触面触发式对抗盲审清单** | 评审环节 | **0** | 已实证提前拦截 214 swap 窗与 225；可泛化至全部家族 A/B/C | 兜底最后一道人工/Agent 关口 |

> **并集汇总**：手段 1 + 3 + 4 + 5 + 6 + 8 + 9 组合起来，在**完全不启动浏览器、不跑重型 E2E** 的 keyless 测试中，可覆盖 42 张缺陷中的 **39–40 张（~93%–95%）**！
> **真正剩下必须依赖真实 E2E / 真实 DSH 宿主集成才能抓出的**：本质上只有像 **BUG-185** 这种依赖 `vendor/dsh` 真实运行期行为（`createInWorkspace` 复用 `blank` session 的底层机制）的跨系统集成缝隙——这正是 E2E 应该专注的正确位置！
