---
topic: preventive-coding-and-detection
intent: 复盘 2026-11-21-preventive-single-owners 落地后 42 张归档缺陷卡（BUG-184..225）的真实根因分布，并对当前 HEAD 2199c714 做只读源码残余扫描，定位为什么“单一拥有者”改造后仍持续靠 E2E 漏出同类缺陷
---

# 后单一拥有者时代缺陷尸检与 HEAD `2199c714` 现状审计

> **采样基线**：HEAD `2199c714`（`0.5.6`，`2026-11-23`），样本为 `2026-11-21-preventive-single-owners` 落地之后全部 42 张归档缺陷卡（`BUG-184`–`BUG-225`，含 **15 张 P1、27 张 P2**）。
> **时态区分**：本文严格区分「已修历史事实（`BUG-184..225`）」与「HEAD `2199c714` 只读静态扫描观测」；本轮纯研究，不改产品代码、不开新缺陷卡。

---

## 一、硬数据：42 张后单一拥有者缺陷的 MECE 根因谱系

`2026-11-21-preventive-single-owners` 成功收敛了当时最显眼的 7 条复发链（CLI `args.mjs` 声明式 flag、`shippedFiles` 单一实现、`document.mjs` 注释/围栏交互、`cockpit` 纳入 `document-only`、`finalRoute` symlink 包含、客户端异步交错守卫、mutant 增至 20 条）。

但在随后的三轮 E2E、四轮代码/CLI 扫查与评审中（`2026-11-21..23`），又陆续暴露并修复了 **42 张真实缺陷**。按**结构性根因机制**做互斥完备（MECE）归类如下：

| 根因家族 | 数量 | 占比 | P1 数 | 涵盖缺陷卡 | 核心逃逸机制 |
|---|---:|---:|---:|---|---|
| **A. 文件系统路径 / Symlink 包含与破坏性目标边界** | **16** | **38.1%** | **8** | BUG-192, 193, 198, 199, 200, 201, 203, 209, 214, 215, 216, 217, 218, 219, 224, 225 | 拥有者建成了**自愿调用的 helper**，而非**不可绕过的能力边界**；39 个生产文件仍可直接 `import fs from 'node:fs'` 并拿裸 `string` 路径读写移动 |
| **B. 错误归因坍缩与静默降级（`missing` / `null` / `corrupt` / `escaped` 混同）** | **7** | **16.7%** | **0** | BUG-186, 194, 195, 197, 204, 206, 211 | 宽 `catch {}` 与 `T \| null` 返回值把 `ENOENT`、`SyntaxError`、`GrammarError(G18)`、非对象 JSON（`null`）和 `EACCES` 坍缩成同一种“缺失/默认”态；批量循环缺 per-item 隔离 |
| **C. 跨消费者契约分裂、兄弟操作不对称与遗留状态盲区** | **9** | **21.4%** | **4** | BUG-185, 187, 202, 207, 208, 220, 221, 222, 223 | 兄弟命令各自手写（`archive` vs `restore`、`export` vs `pack`、`migrate-case` vs `import`）；校验器与渲染器脱节（BUG-220）；文档承诺与实现脱节（BUG-208）；测试永远从干净现场起步，漏掉升级前遗留持久化状态（BUG-223） |
| **D. 手抄派生事实与退休表面残留** | **7** | **16.7%** | **1** | BUG-188, 190, 196, 205, 210, 212, 213 | 文件列表、版本号、suite 数量、退休入口、探针 `KNOWN` 列表靠人工手抄或手写白名单维护，没有从源派生或全树扫描 |
| **E. 手写解析器的组合文法交互** | **2** | **4.8%** | **2** | BUG-184, 191 | `document.mjs` 采用局部 `indexOf`/逐行修补式扫描，只靠手写样本对测试（9 条），未覆盖 `inline code × pipe` 与 `open comment × inline code × -->` 组合交互 |
| **F. 测试自身环境隔离缺口** | **1** | **2.4%** | **0** | BUG-189 | 测试硬编码默认 dev GUI 端口 `3132`，与本地常驻开发态冲突 |
| **合计** | **42** | **100%** | **15** | **BUG-184..225** | **仅 A + B + C 三类即占 32/42（76.2%）与 12/15 P1（80.0%）** |

---

## 二、深层解剖：为什么“单一拥有者”落地后，Bug 依然一轮接一轮冒出来？

`2026-11-21-preventive-single-owners` 的方向完全正确，它确实消除了当时瞄准的几个具体副本（CLI flag 强转、双份 `shippedFiles`、cockpit 原始正则、client 异步乱序）。但它停在了**“给旧调用者抽一个公共函数”**这一层，没有跨过下一道工程门槛。这导致了五条结构性惯性：

### 1. 「合作式拥有者」而不是「反绕过能力（Unbypassable Capability）」
- 典型链路：`finalRoute` 修了父目录 symlink（`cockpit-single-owner`）→ 立刻发现 `final` gate 和 cockpit 还裸读 `FINAL.md`（BUG-192）→ 立刻发现所有 gate/cockpit 读都没走 G18（BUG-198）→ 立刻发现 `pack.mjs`、`present-receipt.mjs`、`host/workspace.mjs`、`manual.mjs` 还裸读（BUG-199/200/201/204）→ 立刻发现 `case-archive` / `case-export` / `migrate` / `purge` 的源、父目录、`.archive`、审计行全都能被 symlink 绕过（BUG-203/214/216/217/218/219/224/225）！
- **同一类安全不变量（路径包含 / 拒绝 symlink）竟然连续打了 16 次补丁**！
- 原因极简单：**`import fs from 'node:fs'` 在全仓合法，`runDir` 只是一个普通 `string`**。哪怕写了 `caseFiles()`、`writeAtomic()`、`assertRealPath()`，只要语言类型系统与静态门禁允许任何模块拿裸 `string` 直接调 `fs.*`，漏网就是必然事件。

### 2. 「白名单式门禁（Allowlist）」默认放行新代码与未点名文件
- 检视 `checks/gates/document-only.mjs:60-71`：
  - `raw case read` 规则用手工列举的 `only: (rel) => ...` 只检查 5 个位置（`gates/`、`projection.mjs`、`process.mjs`、`pack.mjs`、`present-receipt.mjs`），**默认放行其余所有文件**；
  - `raw file write` 规则对 `STORAGE_CHANNEL_FILES`（8 个文件）做**整文件豁免**，且 `SCAN_DIRS` 根本不包含 `src/host/`、`src/hitl/`、`scripts/bsim/`。
- 这就是为什么 BUG-199 归因里直白写道：「漏的是静态规则覆盖面：`raw case read` 的 owner 列表是手写的，`lib/pack.mjs` 从未被纳入」。每次只把刚出事的文件加进白名单，下一次一定轮到白名单外的下一个文件。

### 3. 「原语偏执（Primitive Obsession）」让所有错误与路径状态在类型层面不可见
- 当前 `checks/gates/static-shapes.mjs:45-46` 跑的是 `tsc --checkJs --strict false --noImplicitAny false`。
- 全仓 109 个生产文件（18,007 行）中，**`0` 个 `@typedef`**，仅 13 个文件有少量 JSDoc 标签。
- 后果是双重失明：
  1. **路径角色无类型区分**：用户输入路径、词法路径、已包含案例路径、无 symlink 真实目录路径、run-set 子路径、案外输出路径，在代码里全是 `string`，互传不报错；
  2. **读取结果无代数区分**：`null` 同时代表“文件不存在”“JSON 解析失败”“顶层是 `null`”“权限不足”“symlink 越界逃逸”，编译器无法提醒调用者必须分流处理（直接酿成 BUG-186、194、195、197、204、206）。

### 4. 「兄弟操作各自为政」制造了系统性的不对称漏网
观察第三、四轮发现的一连串“孪生 bug”：
- `export` 拒绝输出落入案例内部 → `pack` 忘了（**BUG-215**）；
- `migrate-case` 清空外来 `session_id` 并记 `migrated_from` → `import` 忘了（**BUG-221**）；
- `archive` 修了拒绝 symlink source → 同一个 change 里 `restore` 忘了（**BUG-225**，幸亏独立盲审抓出）；
- `brief-render` 和前端 `AskOptions` 实现了空 `ask.recommended` 分支 → `validateBrief` 却拒绝空值（**BUG-220**）；
- `host/workspace.mjs` 和 `cockpit/cases.mjs` 各自导出一个 `isRunDir`，名字相同、定义不同（**BUG-202**）。

这些都不是“程序员粗心”，而是**同一操作族没有共享骨架与共享契约矩阵**的必然产物。

### 5. 「样本驱动测试 + 手工 E2E」的结构性天花板
- 现有 203 个测试文件里绝大多数是 **Example-based（手写具体样本）**：作者想到哪个边界，就写哪一条断言。
- 看看每张 BUG 卡的 `## 本该红的检查` 就会发现惊人的一致性：
  - “只测了正常文件，没测 symlink”；
  - “测了缺失与非法字段，没测 `null`/`[]`”；
  - “测了单文件，没测批量里混入一个只读案例”；
  - “测了 9 个组合文法样本，没测行内代码里带 `|` 或注释内行内代码带 `-->`”；
  - “测了干净 workspace，没测升级前遗留的旧 blank viewer session”。
- 靠 E2E 去抓这类底层不变量漏洞，既**发现太晚**（要启 GUI、跑 Chrome、人肉/Agent 编排旅程），又**覆盖极窄**（一轮只能走有限条路径，每次换个命令或换段父路径就又炸出 8 个），自然陷入“找 bug → 修 bug → 再找 bug”的疲惫循环。

---

## 三、HEAD `2199c714` 只读现状扫描（当前仍然敞开的结构面）

为确保后续建议不空谈理论，以下为对当前 HEAD `2199c714`（109 个生产 `.mjs`/`.js` 文件，排除打包产物 `client.js`，共 18,007 行）执行只读脚本统计的实证结果：

| 观测维度 | HEAD `2199c714` 实测数字 | 具体高风险样本坐标（仅观测，未立卡） | 对应的历史复发家族 |
|---|---:|---|---|
| **直接调用原始 `fs.*` 的生产文件** | **41 / 109 文件**（按域细拆：案例/推演集域 ~24 文件、DSH Home/部署/宿主域 ~10 文件、Pack 元数据 1 文件 + 内核 6 文件） | 案例域未收口样本：`src/lib/research.mjs:12,14,73,92,107,120`（裸读 `plan.json`/`results.json`/`sources.json`/`BASIS.md`）；`scripts/bsim/commands/calc.mjs:18-19`（裸读 `model.json`/`basis.json`）；`scripts/bsim/commands/rerun.mjs:35-44`（裸 `mkdirSync`/`renameSync`/`cpSync`）；`scripts/bsim/commands/runs.mjs:88,190-199`（裸写 `INDEX.md`）；`src/cockpit/new-case.mjs:129`（裸读 `state.json`）；`scripts/bsim/commands/adopt.mjs` | 家族 A（16 张） |
| **`document-only` 静态规则盲区** | `SCAN_DIRS` 仅扫 `src/lib` + `src/cockpit`；`raw case read` 仅手写 5 项白名单；`raw file write` 整文件豁免 8 个存储文件 | `checks/gates/document-only.mjs:15,24-33,60-66`；`src/host/`、`src/hitl/`、`scripts/bsim/` 全部未纳入 | 家族 A（16 张） |
| **未区分 `error.code` / `GrammarError` 的宽 `catch`** | 宽 `catch` 共 **227 处**；拆解后其中 **154 处**为清理/赋值、**39 处**为错误收集，**真正吞错返回 `null`/`false`/`undefined` 的高危面精准为 34 处** | `src/lib/read.mjs:34-39`（`caseFiles.stat` 仅 3 处调用，却将 `contained(target)` 包在 `try/catch → null` 中）；`src/hitl/answers.mjs:21,57`；`src/hitl/egress.mjs:32,62`；`src/lib/publish.mjs:61,88`；`src/lib/trace.mjs:448`；`src/lib/check.mjs:80`；`src/cockpit/process.mjs:300`；`src/cockpit/projection.mjs:37`；`src/cockpit/cases.mjs:31` | 家族 B（7 张） |
| **裸 `JSON.parse()` 调用点** | **52 处** | 多处直接解引用属性如 `JSON.parse(...).items`（`cockpit/process.mjs:299`、`cockpit/projection.mjs:47`、`lib/gates/final.mjs:65,74`、`lib/pack.mjs:149,163`），顶层 `null` 时抛裸 `TypeError` 而非结构化归因 | 家族 B（7 张） |
| **类型检查强度与 JSDoc 覆盖（实测 `tsc 6.0.3`）** | 当前 `--strict false --noImplicitAny false`；`0` 个 `@typedef`。实跑 7 个核心文件（`paths`/`read`/`write`/`brief-core`/`run-settings`/`case-archive`/`case-export`）：**仅开 `strictNullChecks` 仅 41 错**（多数为 `catch` 的 `unknown`，且当场抓出 1 处真实签名漂移 `brief-core.mjs:71`）；**叠加 `noImplicitAny` 则暴涨至 445 错** | `checks/gates/static-shapes.mjs:45-46`；结论：优先做核心文件 `strictNullChecks` 棘轮 + 边界品牌类型，**不开全文件 `noImplicitAny`** | 家族 A + B + C |
| **变异测试与生成式/混沌测试资产** | 手写 mutant 仅 **20 条**（`M1..M20`），未覆盖 `case-archive`/`case-export`/`run-settings`/`brief-core`/`receipts`/`manual`/`doctor`；**0 个**属性测试/Fuzz 套件；**0 个**跨命令混沌 FS 矩阵 | `checks/mutants/run.mjs:24-196`；`tests/lib/gates/grammar-combinatorial.spec.mjs`（仅 9 条静态样例） | 家族 A + B + C + E |

> **关键结论**：只要以上 6 项结构面仍然敞开，下一轮 E2E 或代码扫查大概率仍会在 `research`、`calc`、`rerun`、`runs/index`、`new-case`、`setup-record`、`document.mjs` 或新加命令里继续打出第 43–60 张同款缺陷卡。真正的破局点不在“把 E2E 跑得更勤”，而在：
> 1. **写代码阶段**：把“靠人记住调用 helper”升级为**能力边界 + 品牌类型 + 显式 Result + 失败关闭（Fail-Closed）+ 兄弟操作共享骨架**（见 [coding-practices-prevention.md](coding-practices-prevention.md)）；
> 2. **找 Bug 阶段**：用**AST 静态门禁 + 跨命令混沌 FS 矩阵 + 属性/差分 Fuzz + 状态机随机游走 + 双向可达性验证 + 增量自动变异**在毫秒至秒级自动把 bug 挤出来，把昂贵的 E2E 留给真正只有真实浏览器/宿主集成才能发现的问题（见 [bug-finding-methods-beyond-e2e.md](bug-finding-methods-beyond-e2e.md)）。
