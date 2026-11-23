---
topic: preventive-coding-and-detection
intent: 系统回答问题一：在代码编写与架构设计实践上，除已做的“单一拥有者”外，还有哪些具体工程范式（能力安全、解析而非校验、防御式 vs 保守式/Fail-Closed、契约式编程、代数结果类型、兄弟操作骨架、正式词法状态机等）能从根本上提早预防本仓反复出现的缺陷类
---

# 问题一研究：从根本上提早预防 Bug 的十大编程与架构实践

> 本文针对用户提问：「根本上在我们的代码实践这里头还能做什么？提早能帮助我们预防 bug，是不是还有什么机会，比方说防御式啊，保守式啊，按约定写程序等等」。
> 所有实践均严格绑定本仓技术栈（Node 22+ ESM、零重型运行期依赖、已装 `typescript 6.0.3`、DSH 原生插件约束）及 `BUG-184..225` 的实证根因，逐条给出**本质原理、消灭哪类 bug、本仓落地形态、以及易踩的反模式**。

---

## 一、先厘清一个关键误区：「防御式编程」与「保守式 / Fail-Closed 编程」到底该怎么用？

很多团队一说“防 bug”，第一反应是写“防御式编程”（Defensive Programming）——到处加 `try/catch`、默认值 `?? ''`、容错回退 `|| defaultVal`。**但在本仓的 42 个实证缺陷里，朴素的“兜底型防御编程”恰恰是 BUG 的制造者之一！**

看证据：
- **BUG-194**：`run-settings.mjs` 读坏配置文件时“防御性地”吞掉错误返回默认设置 → 页面加载时直接用默认值把用户损坏的配置静默覆盖了；
- **BUG-186 / 195 / 204 / 206**：读 `DECISION.json` 或 `manual` 失败/越界/顶层为 `null` 时，“防御性地”返回 `null` → 所有消费者误判为“文件缺失”，隐藏了真正的损坏或 G18 越界攻击；
- **BUG-207**：`bsim clean` 在未传 `--home` 或误传位置参数时，“防御性地”回退到环境默认 `$DSH_HOME` → 删错了未被点名的 home！

因此，在本仓必须把“防御”拆成**截然相反的两种工程纪律**：

| 维度 | 错误的「Fail-Open 兜底式防御」（禁止） | 正确的「Fail-Closed 保守式 + Fail-Loud 进攻式」（推荐） |
|---|---|---|
| **写/删/移/CLI 目标解析** | 参数缺失自动猜默认值；目录不存在自动建；捕获异常继续走 | **保守式 Fail-Closed（宁拒不错）**：破坏性操作绝不隐式回退环境默认；路径/类型/状态有丝毫歧义即拒绝执行，零副作用退出 |
| **内部函数不变量** | 内部收到非法状态静默修正或返回空值 | **进攻式编程（Offensive Programming / Fail-Fast）**：内部契约被破坏立刻抛明确异常（`invariant`），把开发期 bug 在单元测试里炸出来，绝不伪装成正常流 |
| **只读 UI / Cockpit 展示** | 把 `catch` 吞成 `null`（让界面以为“还没生成”）或整页白屏崩溃 | **显式降级态（Fail-Visible，绝不 Fail-Silent）**：单条读取不崩整页，但必须把错误显式传到 UI（渲染错误原因 + 禁用危险操作如 `Open`，见 BUG-197），绝不把“坏了”说成“没有” |
| **批量操作（如多文件 receipt）** | 要么一错全崩（BUG-211），要么吞错不报 | **显式分桶隔离（Per-Item Partition）**：返回 `{ applied, skipped: [{ item, reason }] }`，单条失败不连坐、且必有可观测上报 |

**一句话准则**：**对外（边界输入）严格校验、拒绝歧义；对内（不变量）进攻式断言、宁崩不瞒；对写（副作用）保守式失败关闭；对读（展示面）错误显式化、禁止把“不可读”折叠成“不存在”。**

---

## 二、十大可落地的源头预防编程实践

### 实践 1：对象能力安全（Object-Capability I/O）+ 默认拒绝（Default-Deny）边界
- **消灭的缺陷家族**：家族 A（路径/symlink 逃逸，占后单一拥有者缺陷 **38.1% / 16 张**）。
- **核心思想**：**不要把“遵守规则”寄托在调用者的记忆力上，而要让调用者“手里根本没有能违规的工具”**。
  - 现在业务函数签名为 `function archiveCase(runDir: string)`，文件顶部可以随意 `import fs from 'node:fs'`。这等于给每个员工发了一把全大楼万能钥匙，再在墙上贴标语“进门前请先刷卡登记”。
  - **对象能力做法**：
    1. 把所有文件系统操作收拢进极少数经过严审的 **I/O 内核模块**（例如 `paths.mjs` / `read.mjs` / `write.mjs` / `fs-kernel.mjs`）；
    2. 业务层与命令层不再拿裸 `string` 调 `fs`，而是只操作受约束的**能力句柄**：
       - `CaseHandle`（绑定 `runDir` 根，所有 `readText`/`readJsonObject`/`writeAtomic`/`appendNoFollow`/`moveSubtree` 内置 G17/G18 校验）；
       - `RunSetHandle`（绑定 `<ws>/runs`，内置 `assertRealPath` 与 `.archive` / `case-*` 真实目录约束）；
       - `ExternalOutputHandle`（构造时强制 `assertOutputOutsideCase` + 父目录真实化）。
    3. 把静态门禁从“白名单抽查 5 个文件”翻转为**默认拒绝（Default-Deny）**：除显式登记的 3–5 个内核文件外，**全仓业务代码（含 `src/lib/`、`src/cockpit/`、`src/host/`、`src/hitl/`、`scripts/bsim/`）禁止 `import ... from 'node:fs'` 或直接调用 `fs.*`**！
- **效果**：未来哪怕再新增 20 个命令、10 个 gate、5 个 cockpit 面板，只要写了裸 `fs.readFileSync`，commit 前立刻红灯，BUG-192..225 整条链从源头断绝。

### 实践 2：「解析而非校验（Parse, Don't Validate）」与品牌类型（Branded Types）
- **消灭的缺陷家族**：家族 A + B + C（约 **55%** 的跨边界传参错位）。
- **核心思想**（Alexis King 经典原则）：
  - **Validate（校验）**返回一个 `boolean` 或 `void`（如 `assertRealPath(a, b)`），校验完之后值还是一个普通的 `string`，下游函数无法从类型上知道上游到底验没验过，于是要么重复验、要么漏验（BUG-225 就是 `archive` 验了、`restore` 漏了）。
  - **Parse（解析）**把“未信任的原始输入”转换成一个**携带证明的新类型**，只有解析器能构造它，下游函数**只接受该证明类型**。
- **本仓零运行期成本落地形态**（复用已安装的 `typescript 6.0.3` + `tsc --checkJs`）：
  ```js
  /** @typedef {string & { readonly __brand: 'ContainedCasePath' }} ContainedCasePath */
  /** @typedef {string & { readonly __brand: 'RealRunSetDir' }} RealRunSetDir */
  /** @typedef {string & { readonly __brand: 'SafeOutputFile' }} SafeOutputFile */
  /** @typedef {string & { readonly __brand: 'RunSetChildDir' }} RunSetChildDir */
  ```
  - 解析函数（唯一构造口）返回 `@returns {RealRunSetDir}` / `@returns {SafeOutputFile}`；
  - 敏感落点函数（如 `writePackOutput(outFile)`、`moveCaseTo(src, dst)`）参数声明 `@param {SafeOutputFile} outFile`、`@param {RunSetChildDir} dst`；
  - 谁要是直接把 `flags.out`（`string`）传给 `writePackOutput`（`SafeOutputFile`），**还没跑测试，`tsc` 直接编译报错**！
- **渐进开启 `strict` 棘轮**：不要一次性对 18,000 行全开 `--strict true`。保持 `checks/gates/static-shapes.mjs` 现有宽松模式兜底的同时，对核心边界目录（`src/lib/paths.mjs`、`read.mjs`、`write.mjs`、`brief-core.mjs`、`case-archive.mjs`、`case-export.mjs`）建立第二组严格检查列表（开启 `strictNullChecks: true` + `noImplicitAny: true`），每改一个模块就棘轮锁入一个，零大重写风险。

### 实践 3：显式代数结果类型（Discriminated Result）+ 窄捕获纪律（Narrow Catch）
- **消灭的缺陷家族**：家族 B（错误归因坍缩，**16.7% / 7 张**）。
- **核心思想**：消除“用 `null`/`false` 兼职表达多种失败原因”的模糊契约。
- **统一本仓读取 Result 形状**（纯 JS 对象，零依赖，配合 JSDoc 判别联合）：
  ```js
  /**
   * @template T
   * @typedef {
   *   | { status: 'ok', value: T }
   *   | { status: 'absent' }
   *   | { status: 'escaped', rule: string, message: string }
   *   | { status: 'corrupt', message: string }
   *   | { status: 'unreadable', code: string, message: string }
   * } ReadResult
   */
  ```
- **配合三条硬编码纪律**：
  1. **单一 `readJsonObject(handle, relPath)` 拥有者**：全仓 52 处 `JSON.parse` 收口；内部区分 `ENOENT`（→ `absent`）、`GrammarError`（→ `escaped`）、`SyntaxError` 或顶层非 plain object（`null`/`[]`/标量，→ `corrupt`）、`EACCES`/`EISDIR`（→ `unreadable`）；
  2. **窄 `catch` 原则（Narrow Catch）**：`catch (err)` 必须按 `err.code` 或 `err instanceof GrammarError` 精确分流；**禁止无条件 `catch { return null/false/[] }`**；未知错误默认重新抛出；
  3. **详尽匹配（Exhaustiveness Check）**：对 `result.status`、`state.phase`、`verdict` 的 `switch` 尾部加 `assertNever(x)`——只要将来新增一种状态，严格 `tsc` 立即报出所有漏改的消费者（直接预防 BUG-187、BUG-206、BUG-220）。

### 实践 4：让非法状态无法构造 + 声明式单一事实源（Data-Driven Single Source）
- **消灭的缺陷家族**：家族 C（校验/渲染分裂）+ 家族 D（手抄派生事实），合计 **16 张（38.1%）**。
- **核心原则**（Yaron Minsky 名言：*Make illegal states unrepresentable*）：
  1. **绝不手抄任何可派生事实**：
     - 文件清单（如 `referenceFiles()`，BUG-213）、suite 数量（BUG-210）、版本号（`RUN_SCHEMA_VERSION`，BUG-212）、命令 usage 与 arity（BUG-207）、退休术语（BUG-196）——凡是代码或目录树里已经存在的事实，**优先运行期/构建期直接派生**；若文档必须出现，则用极简模板占位或强一致守卫锁死，绝不维护第二份静态数组；
  2. **校验器与渲染器共享状态枚举/描述符**：
     - `BUG-220` 的根因是 `brief-render.mjs` 与前端 `surfaces/brief.mjs` 认为 `ask.recommended` 允许“无推荐态”，而 `validateBrief` 认为它是必填项。
     - 改进做法：把领域对象的**合法状态变体（variants）**（如 `RecommendedOption | NoRecommendation`、`PhaseDescriptor = { id, isTerminal, pendingHitl, summaryKey }`）定义在一张共享的声明式描述表里，validator、renderer、projection、process 共同消费它——**校验器不可能拒绝渲染器声明支持的状态，渲染器也不可能把终态 `closed` 误标成待关闭（BUG-187）**。

### 实践 5：契约式编程（Design by Contract：前置条件 / 后置条件 / 类不变量）
- **消灭的缺陷家族**：家族 A + C（操作语义违约、隐式越权、半状态污染）。
- **核心做法**：给每一类状态变迁函数写明可执行的三段式契约（不是写在注释里，而是写在函数入口与出口的代码断言里）：
  - **Preconditions（前置条件）**：
    - 所有破坏性/写路径命令必须在任何 I/O 前完成全部参数与路径角色检查（“验证在前、写入在后”，不留半残目录）；
    - 所有破坏性 CLI 命令（`clean`/`uninstall`/`purge`/`archive`）显式声明 `allowAmbientDefault: false`，禁止回退环境变量或 cwd（BUG-207）。
  - **Postconditions（后置条件）**：
    - `importCase` / `migrateCase` 结束前自检：`assert(state.session_id === null)`、`assert(state.migrated_from != null)`（BUG-221）；
    - `archiveCase` / `restoreCase` 结束前自检：目标真实路径位于 run set 内、无悬挂 symlink、审计行已原子落盘；
    - `createCase` 失败路径自检：绝不遗留空目录或未清理的 `.claim` / staging 临时目录。
  - **Invariants（运行期不变量）**：
    - 一个极简的 `invariant(cond, msg)` 工具（10 行代码，零依赖），专抓**不可能发生的内部逻辑错误**（例如“内部传给 `writeTransaction` 的列表为空”“closed 阶段还挂载活跃待决 HITL”），在测试和开发态立刻暴露，绝不静默带病运行。

### 实践 6：操作族高阶骨架（Symmetry by Construction）——消灭“兄弟命令不对称”
- **消灭的缺陷家族**：BUG-215（pack vs export）、BUG-216..219/224/225（archive vs restore vs import vs migrate）、BUG-221（import vs migrate）。
- **核心思想**：**只要两个命令在做同类物理动作，就不允许它们各自拼装安全检查**，而必须通过同一个高阶操作骨架（Higher-Order Skeleton / Template Method）执行：
  1. **`withCaseMove({ source, destAnchor, destRel, audit }, fn)`**：
     - 统一为 `archive`、`restore`、`adopt`、`migrate-case`、`import` 提供：源路径 `assertRealPath` + 非 symlink 校验、目标父链 `assertRealPath`、目标非空检查、事务性执行与失败回滚、无 symlink 审计行写入；
     - 未来新增任何移动/迁移命令只要接入骨架，自动继承全部 6 条安全不变量，**绝不会再出现“修了 archive 忘了 restore（BUG-225）”**。
  2. **`withExternalCaseOutput({ caseDir, outFile, force }, fn)`**：
     - 统一为 `pack`、`export` 及未来任何导出器提供：`assertOutputOutsideCase`（词法 + 规范化双重检查）、父目录真实性校验、`--force` 覆盖策略、临时文件 staging + 原子 rename；
     - **绝不会再出现“export 挡住了 case 内覆盖、pack 却把 state.json 覆盖成 Markdown（BUG-215）”**。
  3. **`transferCaseIdentity(state, origin)`**：
     - 统一为 `import` 与 `migrate-case` 提供：剥离来源机 `session_id`、写入 `migrated_from` 溯源、重置宿主绑定态。

### 实践 7：消除 TOCTOU 时间窗与 OS 级原生安全原语
- **消灭的缺陷家族**：BUG-203（dangling symlink 跟随写）、BUG-214（purge 审计行 swap 窗口）。
- **核心思想**：`if (fs.existsSync(p)) { if (fs.lstatSync(p).isSymbolicLink()) throw; } fs.appendFileSync(p, ...)` 是经典的 **TOCTOU（Check-Then-Use）反模式**，且对悬空 symlink 极易误判（`existsSync` 对悬空 symlink 返回 `false`！直接酿成 BUG-203！）。
- **保守式 OS 原语准则**：
  1. **永远不要用 `fs.existsSync` 做写前判断**（它会跟随 symlink 且把悬空 symlink 报成不存在）；改用 `lstatSync` 或直接用原子打开标志；
  2. **一次性创建文件**强制使用 `{ flag: 'wx' }`（`O_CREAT | O_EXCL`，内核保证绝不跟随悬空 symlink）；
  3. **追加日志/审计行**强制使用 `fs.openSync(target, O_WRONLY | O_CREAT | O_APPEND | O_NOFOLLOW, 0o600)` + `fstatSync(fd).isFile()` 再通过 `fd` 写入（把校验和写入绑定在同一个内核文件描述符上，彻底关闭 swap 窗口，如 commit `3379bd71` 所做的那样，并下沉为 `write.mjs` 中 `appendContained` 的默认实现，而非只修 `case-archive.mjs` 一处！）；
  4. **单/多文件覆盖写**统一走同目录 `wx` 临时文件 + `renameSync`（且写前校验父链无 symlink）。

### 实践 8：正式词法状态机（Formal Lexer / State Machine）替代补丁式字符串扫描
- **消灭的缺陷家族**：家族 E（BUG-182, 183, 184, 191）。
- **核心诊断**：`document.mjs` 之所以连续 4 次在“注释 × 围栏 × 行内代码 × 表格管道符”上翻车，根本原因是用多个局部 `indexOf` 辅助函数（`stripComments`、`commentClose`、`splitRow`、`inlineCodeEnd`）各自处理一层语法——**N 种语法构造就有 $O(N^2)$ 到 $O(2^N)$ 种交互边角，打一个补丁常常漏掉对称分支**（例如先修了 `<!--` 在行内代码里，漏了 `-->` 在行内代码里 → BUG-191；修了 `splitRow` 里的反斜杠转义，漏了行内代码里的 `|` → BUG-184）。
- **根治编程实践**：
  - 将 `document.mjs` 的词法扫描收敛为**一个显式单遍字符/行状态机（Explicit State Machine）**，状态集合闭集穷举：
    - 块级状态：`TOP` | `FENCE(char, len)` | `HTML_COMMENT`
    - 行内状态：`PLAIN` | `INLINE_CODE(exactBacktickLen)` | `ESCAPE`
  - 严格对齐 CommonMark 规则（例如 N 个反引号开启的行内代码只由**恰好 N 个**反引号关闭，而非“至少 N 个”）；
  - 所有上层查询（heading、table cell split、key-value）只消费状态机产出的**带上下文标记的 token 流**，不再各自二次扫描原始字符串。

### 实践 9：严格区分“语义谓词”命名与单一真值定义（Predicate Discipline）
- **消灭的缺陷家族**：BUG-202（两个同名 `isRunDir` 语义分叉）、BUG-192（`FINAL.md` 存在性在 gate/route/cockpit 各自判断）、BUG-222（`currentRun` 在 host/client 各自推断）。
- **核心纪律**：
  - **禁止笼统的布尔谓词名**（如 `isValid`、`isRunDir`、`hasFile`）：谓词名必须说出它的**确切承诺**（如 `isRenderableRun` = 同时有 `state.json` + `RUN_RECORD.md` + 满足 containment；`isClaimableDirectory`；`hasExplicitSessionBinding`）；
  - **跨前后端的判定只由一侧（通常是宿主/领域层）计算并下发**，客户端只做纯展示渲染，绝不根据半截上下文重新猜测业务状态（正如 BUG-222 最终改为 host 返回 `currentRun` 而非 client 自行猜 `cwd`）。

### 实践 10：持久化状态版本化与“脏现场升级”一等公民契约
- **消灭的缺陷家族**：BUG-223（修复前已存在的旧 blank viewer session 仍被 DSH 复用）、BUG-212（v10/v11 schema 漂移）。
- **核心实践**：
  - 本仓的持久化状态不止 `state.json`，还包括：`setup.json`、`run-settings.json`、`.bizsim.json`、`_audit.jsonl`、以及 **DSH 宿主持久化会话元数据**；
  - **编码约定**：凡是改变持久化格式或生命周期语义的改动，代码里必须显式包含三者之一（缺一不可）：
    1. **向前兼容的迁移/清退逻辑**（如 BUG-223 的 retire 逻辑，最好在首次改动时就设计，而不是等老环境复现）；
    2. **显式 schema 版本号检查 + 可操作诊断**（不静默按新语义误解旧数据）；
    3. **不可升级时的 fail-closed 拒接**（告知用户确切迁移命令）。

---

## 三、编程实践总览：从「写完再靠测试找」转向「错误代码写不出来 / 编不过」

| 拦截时机 | 对应编程实践 | 在本仓的最小载体 | 对 `BUG-184..225` 的理论源头阻断覆盖 |
|---|---|---|---|
| **设计 / 构造时**（错误难以表达） | 实践 1 对象能力 I/O、实践 4 非法状态不可构造、实践 6 操作族高阶骨架、实践 8 正式词法状态机 | `CaseHandle`/`RunSetHandle`、`withCaseMove`、`withExternalCaseOutput`、统一状态描述表、单遍词法器 | 直接阻断家族 A（16）+ 家族 C 兄弟不对称（5）+ 家族 E（2） |
| **编码 / 编译时**（`verify:fast` 毫秒拦截） | 实践 2 Parse Don't Validate + 品牌类型 + 渐进严格 `tsc`、实践 3 判别式 Result + 详尽匹配 + 窄捕获、实践 1 Default-Deny 禁裸 `fs` | `static-shapes.mjs` 分层严格列表 + JSDoc `@typedef` 品牌类型 + `assertNever` | 拦截家族 A（16）+ 家族 B（7）+ 部分家族 C（3） |
| **运行期边界**（零静默污染） | 实践 1 保守式 Fail-Closed、实践 5 DbC 前后置断言、实践 7 OS 原语（`wx`/`O_NOFOLLOW`）、实践 10 脏现场升级契约 | `invariant()`、命令声明 `allowAmbientDefault: false`、`appendContained` 内核 `O_NOFOLLOW` | 兜底全部破坏性 CLI、TOCTOU、与跨版本升级回归 |
