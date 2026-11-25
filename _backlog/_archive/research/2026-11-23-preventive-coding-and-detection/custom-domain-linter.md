---
topic: preventive-coding-and-detection
intent: 回答“能否自研领域 Linter 提早抓 Bug”：论证通用 Linter 与自研领域 AST Linter 的本质差异、为何对 AI Agent 协同开发的仓库杠杆极高、基于已有 typescript 6.0.3 AST 的 8 条定制规则与行级理由豁免设计，以及 Linter 的诚实边界
---

# 自研领域 AST Linter：把仓库不变量编进毫秒级静态检查

> 针对问题：「像我们这样的项目，有没有办法依赖 linter，自己开发点什么特别的，有没有可能有帮助？」
> **结论先行：非常有帮助，且杠杆极高——但有帮助的不是通用代码风格 Linter（ESLint/Biome 默认规则），而是基于本仓已有 `typescript 6.0.3` AST 自研的「领域不变量 Linter（Domain Invariant Linter）」。**

---

## 一、为什么通用 Linter 帮不上忙，而「自研领域 Linter」是本仓的杀手锏？

1. **通用 Linter 抓不到本仓 42 个真实缺陷**：
   ESLint/Biome 的默认规则主要抓语法错、未用变量、`==`、`prefer-const` 等通用问题——在 `BUG-184..225` 的 42 张真实缺陷卡里，**0 张**源于这类语法风格问题。
2. **本仓绝大多数高危 Bug 是「领域不变量被绕过」**：
   - 绕过 `caseFiles`/`writeAtomic`/`assertRealPath` 直接调 `node:fs`（16/42 张）；
   - 宽 `catch {}` 把 `GrammarError`/`SyntaxError`/`EACCES` 吞成 `null`/`false`（7/42 张）；
   - 裸 `JSON.parse(...).prop` 在顶层 `null` 时抛未归因异常（BUG-186, 195）；
   - `existsSync → write/append` TOCTOU 窗口被悬空 symlink 穿透（BUG-203, 214）；
   - 破坏性 CLI 命令静默回退环境变量 `$DSH_HOME`（BUG-207）；
   - 两个模块各自定义同名布尔谓词 `isRunDir` 导致语义分叉（BUG-202）；
   - 测试用例硬编码 `3132` 撞 dev GUI（BUG-189）。
3. **为什么对「AI Agent 参与开发」的仓库尤其值钱？**
   - 历史调研（`2026-11-21-preventive-quality`）已经证实：冷上下文的 AI Agent 经常忘掉散文文档里的“请记得调用 helper”；
   - 但 AI Agent **100% 会立刻遵守 `pnpm verify:fast` 里带精确行号、规则 ID 与替代 API 提示的 Linter 报错**！
   - 只要一条报错写明：
     `packages/bizsim-pack/src/lib/research.mjs:14 [no-raw-case-fs] 案例域禁止直接调用 fs.readFileSync；请改用 caseFiles(runDir).read(...)`
     无论是人类还是新会话里的 Agent，都在**写完代码 1 秒内**被拦住并直接修到唯一正确通道上。

---

## 二、架构选型：为什么直接基于已有 `typescript 6.0.3` AST，而不是新引 ESLint/Biome？

| 维度 | 新引入 ESLint / Biome + 自定义插件 | 直接在 `checks/gates/` 基于已有 `typescript 6.0.3` AST 实现（推荐） |
|---|---|---|
| **新增依赖** | 需新增插件生态与配置文件 | **0 依赖**（`typescript 6.0.3` 已在 `devDependencies`，`checks/gates/complexity.mjs` 已经在用 `ts.createSourceFile` 解析全仓 109 个文件！） |
| **运行速度** | 需二次解析/配置加载 | 与现有 `document-only` / `complexity` 合并，全仓 109 文件 **< 300ms** |
| **跨文件规则能力** | ESLint 单文件规则难做全仓符号去重 | 天然拿到全仓 AST 列表，可直接做**跨文件同名导出谓词检测（抓 BUG-202）** |
| **仓库治理契合度** | 引入第二套 linter runner 与配置面 | 直接升级现有 `checks/gates/document-only.mjs`（不新建第 22 个门禁，不增加 runner！） |
| **规则单测与负控** | 需 RuleTester 样板 | 直接沿用现有 `tests/checks/gates/*.test.mjs` 做正反用例红绿验证 |

---

## 三、关键设计原则：三域切分 + 行级理由豁免（取代“整文件豁免”与“5 文件白名单”）

通过对 HEAD `2199c714` 全部 41 个含 `fs.*` 生产文件的实测盘点，领域 Linter 必须遵守两条工程纪律，防止误报或漏报：

### 1. 按 I/O 域切分，而非全仓一刀切禁 `node:fs`
- **域 1：案例 / 推演集域（Case & Run-Set Domain，约 24 个文件，16 张 bug 的全部来源）**：
  - 包括 `src/lib/*`（除 I/O 内核）、`src/cockpit/*`、`src/hitl/*`、`src/host/workspace.mjs`、`scripts/bsim/commands/{adopt,archive,brief,calc,check,export,ledger,lifecycle,migrate,pack,rerun,research,runs}.mjs`；
  - 策略：**Default-Deny（默认拒绝）**。除少数 I/O 内核文件（`paths.mjs`、`read.mjs`、`write.mjs`、`case-tar.mjs` 及经过骨架收口的原子存储模块）外，禁止直接导入/调用 `node:fs`。新增任何命令或模块默认受管，无需维护白名单！
- **域 2：DSH Home / 部署 / 宿主域（约 10 个文件）**：
  - `setup.mjs`、`doctor.mjs`、`clean.mjs`、`uninstall.mjs`、`env.mjs`、`setup-record.mjs`、`session-log.mjs`、`credentials.mjs`、`cli.mjs`；
  - 策略：允许访问宿主/部署 `fs`，但仍受 `no-exists-before-write-toctou`、`no-ambient-default-in-destructive-cli`、`no-silent-error-collapse` 约束，不强行塞进 `caseFiles`。
- **域 3：Pack 自身元数据域（1 个文件）**：
  - `src/lib/pack-id.mjs`（读取自身 `package.json` 与 `shippedFiles` 枚举）。

### 2. 行级理由豁免（`// bizsim-lint-allow <rule-id>: <reason>`）取代整文件豁免
- 当前 `checks/gates/document-only.mjs:24-33` 的 `STORAGE_CHANNEL_FILES` 把 8 个文件**整文件豁免**，导致文件里合法写 1 行、不安全写 10 行全部放过（BUG-203、214、216..219、225 全发生在被整文件豁免的存储文件里！）。
- 改为**行级显式理由豁免**：
  - 任何确需例外的一行，必须在前一行写 `// bizsim-lint-allow <rule-id>: <具体不可绕过理由>`；
  - 规则同时校验：**没有理由的豁免报错、不再命中规则的过期豁免报错（防僵尸注释）**。

---

## 四、8 条定制领域 Linter 规则清单（按分波落地排期）

| 规则 ID | 所属波次 | AST 检测逻辑 | 报错指引（写给人和 Agent 看） | 回溯命中缺陷 |
|---|---|---|---|---|
| **`no-raw-case-fs`** | Issue 1 | 案例/推演集域非内核文件中出现 `node:fs` 导入或 `fs.*` 调用 | 改用 `caseFiles` / `finalFile` / `writeAtomic` / `appendContained` / `withCaseMove` | 家族 A 绝大多数（16 张）+ 当前 HEAD `research`/`calc`/`rerun`/`runs`/`new-case` |
| **`no-md-structure-rederive`** | Issue 1 | 将现有 `document-only.mjs` 正则升级为真 AST，检出 `.split('|')`、标题/围栏/verdict 正则（不误报注释与文档串） | 改用 `document.mjs` / `md.mjs` | CHARTER §12 全家族 |
| **`no-exists-before-write-toctou`** | Issue 1 | 同函数/条件块内对同一路径先调 `fs.existsSync(x)` 再调 `writeFileSync`/`appendFileSync`/`renameSync`/`rmSync` | 悬空 symlink 会骗过 `existsSync`；改用 `lstatSync`、`{ flag: 'wx' }` 或 `O_NOFOLLOW` | BUG-203, 214 |
| **`no-duplicate-exported-predicate`** | Issue 1 | 全仓生产模块导出符号表中，发现 ≥2 个模块导出同名 `is*`/`has*` 布尔谓词 | 统一单一谓词拥有者，或以精确业务语义重命名 | BUG-202（双 `isRunDir`） |
| **`no-ambient-default-in-destructive-cli`** | Issue 1 | 声明 `destructive: true` 的 CLI 命令中读取 `process.env.DSH_HOME`/`BSIM_HOME`/`os.homedir()` 或静默回退 `cwd` | 破坏性命令禁止隐式环境回退；必须显式声明目标参数 | BUG-207（`clean` 删错 home） |
| **`no-hardcoded-dev-port-in-tests`** | Issue 1 | `tests/` 下用例出现硬编码 `3132`/`3080`（除显式测试端口解析的纯函数用例） | 使用端口 `0` 或随机隔离端口，避免与本地 dev GUI 冲突 | BUG-189 |
| **`no-silent-error-collapse`** | Issue 2 | `catch` 块未检 `error.code`/`instanceof GrammarError` 且未 `throw`，却直接 `return null/false/undefined/[]/{}` | 禁止把 `corrupt`/`escaped`/`EACCES` 坍缩成缺失；改用 `ReadResult` 或显式 `ENOENT` 分流 | BUG-186, 194, 195, 204 + HEAD 34 处精准清单 |
| **`no-unchecked-json-deref`** | Issue 2 | 除 `readJsonObject` 内核外，出现 `JSON.parse(...).prop` 直接解引用或裸 `JSON.parse` 读案例 JSON | 顶层 `null`/`[]` 会触发裸 `TypeError`；改用 `readJsonObject` | BUG-186, 195 |

---

## 五、诚实边界：领域 Linter 能做什么、绝不能做什么？

保持清醒至关重要，**不要把 Linter 神化成银弹**：

- **领域 Linter 极其擅长（静态秒杀，覆盖 ~20–24 / 42 张）**：
  - 抓“绕过唯一拥有者 / 绕过安全原语”的调用；
  - 抓“宽 `catch` 吞错、裸 `JSON.parse`、TOCTOU 反模式、隐式环境默认、同名重复谓词、测试硬编码端口”；
  - 防止**未来新代码与新 AI Agent 会话**重新踩进历史大坑。
- **领域 Linter 天生抓不到（必须交给动态测试与 E2E）**：
  - **算法与文法边界逻辑**（如 `document.mjs` 行内代码内 `|` / `-->`，BUG-184, 191）→ 靠 **文法状态机 + 属性 Fuzz / GFM 差分**；
  - **跨系统运行时行为**（如 `vendor/dsh` 复用旧 blank viewer session，BUG-185, 223）→ 靠 **脏现场快照 + 真实 E2E**；
  - **跨消费者业务语义与多步状态漂移**（如 `validateBrief` 拒绝渲染器支持的空推荐、closed 摘要文案不对、`import` 忘记清 `session_id`，BUG-187, 220, 221, 222）→ 靠 **混沌 FS 矩阵 + 兄弟操作骨架 + 双向可达性 + 状态机随机游走**。

**最佳形态是「上下钳口」**：
- **上钳口（< 300ms 静态）**：自研 TS-AST 领域 Linter + `strictNullChecks` 核心棘轮（写错代码立刻红灯）；
- **下钳口（~5s 动态）**：跨命令混沌 FS/输入矩阵 + 跨消费者差分 + 双向可达性 + 脏现场快照（把漏过静态层的运行期行为 bug 在进 E2E 前全部挤出来）。
