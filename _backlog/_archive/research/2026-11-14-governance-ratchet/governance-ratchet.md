---
topic: governance-ratchet
intent: 解剖 2026-11-14-artifact-grammar 为何在 16 个仓库门禁全绿下仍归档为半截子工程，回答宪章、流程与 Gate 三层如何形成不贴膏药的真正棘轮
---

# 治理棘轮与产物底座：从“加脚本贴膏药”到宪章、对账与真入口契约

## 0. 结论先行

`2026-11-14-artifact-grammar` 的研究诊断完全切中要害（产物是一门小语言，判例法追不上探索），但它随后在 **73 分钟**内连过 3 个 change 并自审归档的结果，却成了一次典型的“贴膏药”：

- **账实失真**：提案、任务清单（`[x] 2.2`）与提交说明均宣称“`panel` 的标题与键读取已收口”，实际 `gates/panel.mjs` **0 行改动**，至今全围栏内容仍能 `ok: true` 通过；
- **解析半裸**：`parseDocument()` 永不抛错，6 处 `registerRows(parseDocument(...))` 把未闭合围栏（`G4`）、重复标题（`G8`）、列宽错误（`G11`）和双表（`G13`）全部静默放行；`headerValue()` 不查 `G15` 且穿透 `G16`；`G17`–`G20` 在产品代码里出现 **0 次**；
- **门禁失明**：新加的 `document-only.mjs` 只扫 `gates/`（放过整个 `src/lib/`），且 4 条源码正则坏了 2 条（量词与转义写错），对 `panel.mjs` 和 `final.mjs` 报错为 `[]`；
- **自嗨证明**：语料库从承诺的“≥3 artifact × ≥6 非法文档（≥18 份）”缩水成 6 份，且不调任何真实 `runGate`；`pnpm test:mutants` 的 M1–M7 全部只跑 `document.spec.mjs` 内部单测。

**更关键的问题不是这 6 个洞本身，而是：为什么仓库现有的 16 个 `verify:fast` 门禁、896 行的 `openspec.mjs`、`spec-trace` 和覆盖率账本，面对这份半截子交付全部亮了绿灯？**

答案是三层结构性错位：
1. **Gate 层**：用“源码字面正则抓虫”代替了“模块能力/I/O 物理边界”；
2. **宪章层**：管住了 `state.json` 单写手，却放任占产品 90% 面积的 Markdown/JSON 产物“读写无唯一通道”，且允许用**零件单测冒充整机公开入口（Seam）证明**；
3. **流程层**：“修小 Bug 强制 `prove-red`，改大底座反而允许越权 `skip_specs` + 无对账拆卡 + 同会话秒级自审结案”。

要让螺旋真正上升，不能再沿着“多加几个抓字面写法的脚本”走，必须按 **“先扎制度笼子（1/3）→ 再收走裸读写权限（2/3）→ 最后用真入口语料与变异锁死（3/3）”** 推进：让后续底座改动先被新制度管住，以此自证棘轮有效。

---

## 1. 复盘：73 分钟里发生了什么（漏斗逐级缩水）

对照归档卡 [`_archive/issues/2026-11-14-artifact-grammar.md`](../../issues/2026-11-14-artifact-grammar.md) 的 7 条验收标准与 `HEAD` 实测（证据与复算命令见 [`2026-11-14-ratchet-evidence.md`](2026-11-14-ratchet-evidence.md)）：

| 立卡承诺 | 归档宣称 | `HEAD` 实测真相 | 哪道防线失守 |
|---|---|---|---|
| `G1`–`G20` 统一契约，违反点名规则 ID | 已进 `run-gates/spec.md` + `85` | `spec.md` 写了跨 workspace 报 `G17`，但 `packages/bizsim-pack/` 全仓 `G17`–`G20` 命中 **0 次** | `spec-trace` 只挂在 `document.spec.mjs` 上，从未跑过 `G17` |
| Gate 只读 AST，收口解析入口 | 6 个扫描器退役 + `panel` 收口 | `panel.mjs` **0 行改动**（全围栏文档实测 `ok: true`）；`final.mjs` 仍裸跑正则；`src/lib/` 仍有 4 处 `.split('\|')` 手撕表 | `Owner files` 与实际 `git diff` 无对账；`document-only` 只扫 `gates/` 且正则写坏 |
| 违反文法必报错，绝不静默跳过 | `GrammarError` 统一上报 | `registerRows(parseDocument(...))` 6 处调用吞掉 `G4`/`G8`/`G11`/`G13`；顶层表漏检 `G11`–`G13`；`headerValue` 吞掉 `G15` 且穿透 `G16` | API 暴露了永不抛错的半裸结构；`document-ast` 标了 `skip_specs: true` 逃避场景核验 |
| 至少 3 个 artifact × 每个 ≥6 份非法文档 + 7 张卡症状 | 语料 9 份（3 valid + 6 invalid） | 非法文档仅 **6 份**（缩水 2/3），`assessment/` 下塞的是 `# FINAL` 文档，且测试只调 `sectionTable`/`parseDocument`，**0 次调 `runGate`** | Issue `验收标准` 在 `--close` 时无逐条核销机制 |
| 删除被语料吸收的判例测试（列清单） | 未提 | 删除数 **0** | 同会话 `--review agent` 自写自审，漏项无人追问 |
| 10 个规范 mutant（含 symlink/半写/跨 workspace）10/10 | `10/10 killed` | M1–M7 全绑在 `document.spec.mjs` 单测上自证；无独立 symlink / 跨 workspace mutant；未进 `pre-push` 或 `release` | 没有“变异与契约证明必须打在公开入口车道”的规则 |

---

## 2. 三层病灶解剖：为什么 16 个门禁全绿却拦不住？

### 2.1 Gate 层病灶：字面合规检查 vs 架构能力边界

`checks/gates/document-only.mjs` 试图用 4 条正则在 `src/lib/gates/*.mjs` 源码里搜索特定字符串（如 `/\/\^#{1,6}\\s/`）。这种设计天然是“膏药”：

1. **它本身极易写错且难以自证**：JS 正则里 `#{1,6}` 是量词（匹配 `######\s`），根本匹配不到源码里的字面量 `/^#{1,6}\s+/` 或 `new RegExp(...)`；`key-line scan` 的转义与词序也写反，连单测都漏了这一条。
2. **它容忍架构层面的权限泛滥**：只要 `gates/*.mjs` 和 `src/lib/*.mjs` 仍然普遍持有 `fs.readFileSync`、`fs.writeFileSync`、以及永不抛错的 `parseDocument()`，新写代码总有十种不触发字面正则的野生解析写法。
3. **对比仓库里真正有效的门禁**：`vendor`（禁止脏 submodule）、`host-boundary`（禁止跨边界 import）、`pack`（禁止包内私设 `bin`）之所以稳固，是因为它们卡的是**物理拓扑与导入权限**，而不是猜某一行怎么写正则。

### 2.2 宪章层病灶：产物通道无主 + 零件自测冒充系统证明

审视 [`CHARTER.md`](../../../../CHARTER.md)：

- **`§2` 只保护了 `state.json`，没保护产物族**：产品真正的业务载体是 `GOAL`、`BASIS`、`DECISIONS`、`ASSESSMENT`、`PLAN`、`PANEL`、`FINAL`、`present.jsonl`。目前 `src/lib/` 里仍有 **12 个文件**直接 `writeFileSync`、**3 个文件**直接 `appendFileSync`、**4 个文件**手写 `.split('|')`、**6 个文件**裸调不抛错的 `parseDocument`。因为宪章没有确立“**产物单一读写与语法通道（One Artifact Channel）**”，各自为政在制度上是合法的。
- **`§4` 的证明层级（Seam Level）没有硬约束**：`CHARTER §4` 写明反对“多子句契约挂在一个窄测试后”，但守卫只检查“测试标题字符串存在”。于是 `openspec/specs/run-gates/spec.md` 的网关级总契约（`The artifact grammar is one contract`），在 `docs/spec-trace.md` 里竟然挂在 `tests/lib/method/document.spec.mjs` 这个**内部 parser 单测**上！同理，`mutants/run.mjs` 允许把变异杀伤套件指给 `document.spec.mjs`。**当零件测试可以冒充整机网关证明时，管道没接通就成了必然。**

### 2.3 流程层病灶：严松倒挂 + 漏斗失真 + 自审闭环

审视 [`_backlog/AGENTS.md`](../../../AGENTS.md)、[`openspec/AGENTS.md`](../../../../openspec/AGENTS.md) 与 [`checks/gates/openspec.mjs`](../../../../checks/gates/openspec.mjs)：

1. **Bug 与 Issue 的严松倒挂**：一张 P2 Bug 卡要过 `已落修`，必须提供反向补丁并跑通 `pnpm backlog:prove-red`（先红后绿机械复验）；而一张改核心解析底座的 Issue 卡，拆出的 `2026-11-14-document-ast` 触碰了 11 个 `packages/bizsim-pack/src/` 产品文件，却用 `skip_specs: true` 直接跳过了 spec 场景约束（全仓 189 个归档 change 中仅 3 例用 `skip_specs` 改 `pack/src`，本次即占其一）。
2. **声明与交付无对账（Intent-to-Diff Drift）**：`openspec.mjs` 精细检查了 `proposal.md` 的 `Owner files` 和 `tasks.md` 的 `Delivery Record.影响面`“不能为空、不能是占位符”，却**从不核对里面点名的文件在 git 里是否真的被改过**。于是 `proposal.md`、`tasks.md` 写着改了 `gates/panel.mjs`，代码纹丝不动也能归档。
3. **结卡不核销验收标准，且同会话自写自审**：全仓已归档的 50 张新版 Issue 卡中，**45 张（90%）是 `review: agent`**，`user` 仅 4 张。作者会话在 1 小时内自己立卡、自己砍掉三分之二语料、自己把未删的判例测试略过不提、自己敲 `--close --review agent` 归档——既无机械性的 `AC1..ACn` 逐条销账，也无独立视角（独立审查子代理或人工）的对抗核验。

---

## 3. 螺旋上升方案：三层真棘轮（不贴膏药）

核心原则：**少写猜源码字面量的脚本，多立物理权限边界、入口黑盒契约与归档对账硬约束；并且先落治理棘轮，再用新棘轮去管产物底座返工。**

### 第一层：宪章与流程门禁（`closeout-proof-ratchet`）

1. **宪章补齐两条硬法（`CHARTER.md`）**：
   - **单一产物通道（One Artifact Channel）**：一切 case 文档与台账的结构化读取必须经过默认 **Fail-closed** 的统一语法通道（任何 `G1`–`G18` 违规直接抛出带规则 ID 的 `GrammarError`）；一切 case 产物的落盘必须经过统一的路径包含与原子/事务写原语（`G17`–`G20`）。
   - **证明层级对齐律（Seam-Matched Proof，升级 `§4`）**：capability 契约证明（`docs/spec-trace.md`）与变异基线杀伤套件（`checks/mutants/run.mjs`）必须运行在被证契约的**公开入口层**（如 `run-gates` 必须跑 `tests/lib/gates/` 或 `tests/cli/`，严禁挂在 `tests/lib/core/` 内部工具单测上）。
2. **`openspec` 门禁补齐三道机械对账（`checks/gates/openspec.mjs` + `archive-change.mjs`）**：
   - **封堵 `skip_specs` 越权**：当 change 触碰 `packages/bizsim-pack/` 运行期代码/资产时，禁止 `skip_specs: true`（纯注释/JSDoc 除外，或必须走带 delta 的 `contract` change）。
   - **账实核对（Declared Impact ↔ Git Diff）**：active change 在全勾 `[x]` / 归档前，核对 `Delivery Record.影响面` 点名的仓库路径与实际变更集一致——点名了未改文件（如 `panel.mjs`）或改了核心文件却隐瞒不报，直接红灯。
   - **结卡逐条销账与独立复核**：Issue 的 `## 验收标准` 采用编号项（`AC1`..`ACn`），`--close` 时要求每条 AC 都有非空的证据坐标映射；凡 `seam: gate | protocol | state` 或改 `CHARTER.md` / `checks/gates/` 的卡，要求独立审查记录（独立验证器会话或 `review: user`），拒绝作者自评一句话带过。

### 第二层：产物单一通道与权限收口（`artifact-channel-strict`）

1. **消灭“半裸不抛错读取”**：
   - 公开给业务与 gate 的文档查询（`registerRows`、`tableRows`、`sectionTable`、`sectionBody`、`hasSection`、`hasLine`、`topHeaderValue`、`headerValue`、`keyLines`）**统一默认 Fail-closed**：先校验全文档级 `G4`，再校验作用域级 `G8`/`G11`/`G12`/`G13`/`G15`；无标题顶层表（`documentTables`）补齐同样的 `G11`–`G13` 校验；`headerValue` 收紧作用域或明确区分 `topHeaderValue` 与 `scopedKeyValue`，消除 `G15`/`G16` 漏检。仅诊断/语料底层保留显式命名的 `parseDocumentRaw`。
   - 退役 0 引用的 `md.has()`，避免双词汇表残留。
2. **补齐 `G17`–`G20` 规则 ID 与共享写原语**：
   - `paths.mjs` / `present-receipt.mjs` 在路径越界、run-set 根、跨 workspace receipt、symlink 逃逸时抛出携带 `G17`/`G18` 的结构化错误，兑现 `run-gates/spec.md` 已写下的契约；
   - 抽出共享的原子/事务写模块（`write.mjs`，承载 `G19`/`G20`），收口 `brief-render` 与关键产物写入。
3. **全量清扫 `gates/` 与 `src/lib/` 野生解析 + 升级架构边界门禁**：
   - 收口 `gates/panel.mjs`、`gates/final.mjs`、`gates/pev.mjs`（规范化 `validation_verdict` 语法归属）、`decisions.mjs`（`hasDecisionTypeAt`）、`brief-readiness.mjs`（`judgmentState`）、`digest.mjs`（`canonicalBasisText` 围栏与表感知）、`research.mjs`、`ledger.mjs`；
   - 将 `checks/gates/document-only.mjs` 升级为扫描整个 `packages/bizsim-pack/src/lib/` 的**产物通道边界门禁**（禁止非通道模块手撕管道行、手写标题正则、裸调 `parseDocumentRaw`，并用覆盖全部规则分支的负向单测锁死）。

### 第三层：真入口语料与网关级变异基线（`gate-grammar-corpus`）

1. **语料直打真实 `runGate`**：
   - 扩充 `tests/fixtures/grammar/` 至 **≥4 个目标 gate（`frame`、`basis`、`assessment`、`panel`/`final`）、每个 ≥6 份非法文档**，完整覆盖 `G4`/`G8`/`G9`/`G11`–`G18` 及 `BUG-068`..`074` 全部 7 种事故形态；修正张冠李戴的 `g15` 夹具；
   - `grammar-corpus.spec.mjs` 将每份非法文档注入最小合法 run 夹具并调用真实 `runGate(runDir, gate)`，断言 `ok === false` 且错误文本精确点名期望的 `G*`。
2. **清理重复判例测试**：删除已被真入口语料完全吸收的逐点结构判例测试，在 Delivery Record 中列出删除清单。
3. **变异基线升格为整机资产标尺**：
   - `checks/mutants/run.mjs` 扩充至覆盖围栏标题、围栏表格、重复标题、表宽、双表、大小写/重复键、`panel` 围栏穿透、兄弟前缀、symlink 逃逸、跨 workspace receipt、非原子半写回滚（≥12 个规范变异）；
   - **严禁指向 `tests/lib/method/document.spec.mjs`**，全部指向 `tests/lib/gates/*` 或 `tests/cli/*` 套件，达成全杀，并挂入 `pre-push` / `release` 检查链。

---

## 4. 淘汰与保留

- **淘汰**：
  - 只扫 `gates/` 且正则损坏的旧版 `document-only` 规则；
  - 向业务/gate 暴露永不抛错 `parseDocument()` 的半裸调用方式；
  - 0 引用的 `md.has()` 导出；
  - 用 `tests/lib/method/document.spec.mjs` 冒充 `run-gates` 契约证明与变异杀伤套件的做法；
  - 触碰 `packages/bizsim-pack/src/` 产品行为却标记 `skip_specs: true` 的捷径。
- **保留**：
  - `docs/design/85-artifact-grammar.md` 的 `G1`–`G20` 规则编号体系（在此基础上补齐实现，不推翻重编）；
  - `document.mjs` 的无外部依赖单遍扫描骨架与 `GrammarError` 错误模型；
  - 既有车道划分、`prove-red`、每文件未覆盖行账本。

---

## 5. 可证伪点（怎么证明这次不是另一块膏药）

1. **制度自证**：第 1 个 change（`closeout-proof-ratchet`）落地后，拿历史上的三个问题样本做负向测试——（a）`skip_specs: true` + `packages/bizsim-pack/src/` 改动、（b）`Delivery Record.影响面` 填写未改动文件 `panel.mjs`、（c）`spec-trace` 把 `run-gates` 指向 `tests/lib/core/`——三者必须全部让 `pnpm openspec:check` / 门禁爆红；且第 2、3 个 change 必须在这一新门禁下完成归档。
2. **全围栏穿透归零**：对任意文本 gate（含 `panel`、`final`、`pev`、`assessment`、`basis`、`frame`、`plan`、`sources`、`scenario`），把必需结构放进 ```` ```md ```` 围栏块，真实 `runGate` 必须 100% `ok: false`。
3. **静默吞错归零**：往 `DECISIONS.md`（顶层表或分节表）注入 `G4`/`G8`/`G11`/`G12`/`G13` 或往文档头注入大小写冲突键 `G15`，真实 `runGate` 必须报出对应 `G*`，绝不静默返回残缺行。
4. **整机变异全杀**：所有规范 mutant 在**不运行 `document.spec.mjs`** 的前提下，仅凭 gate / CLI 测试套件达到 100% 杀伤。
