---
topic: ai-era-comment-prose-and-agent-control
intent: 经独立红蓝对抗、源码逐行复核、逃逸历史考古、ACH 证伪与事前验尸打磨后的主分析文档（v2）：回答 AI 时代坏注释毒理、七大流派对标（含 DSH 与 pstack）、本仓三层实证现状、动手前验真方法论与分级收敛结论；已定性并产出两张待落地 Issue（不直接授权实现）
---

# AI 编码时代的“坏注释”、反影子散文哲学与 Agent 控制流派对标（v2 · 对抗裁决版）

> 基线：`f35ca518`（2026-12-27，`dsh-bizsim-pack` 主干；含同日 `4156c26b` `agent-surface-budget`）。
> 配套证据材料：
> - 实测基线、AST 标定与逃逸历史考古见 [2026-12-27-repo-three-plane-audit.md](2026-12-27-repo-three-plane-audit.md)；
> - 独立红蓝对抗逐条裁决、ACH 证伪矩阵、事前验尸与动手前验真门槛见 [2026-12-27-red-blue-adjudication-and-validation.md](2026-12-27-red-blue-adjudication-and-validation.md)。
> 输入触发源：`~/pstack/_faq_on_digested/08_why-no-comments/answer.md` + 2024–2026 低质量注释与 Agent 控制研究 + `vendor/dsh` 源码实读。
> 本轮性质：已完成只读调研与对抗打磨，研究题已定性并产出两张 `待落地` Issue（[2026-12-27-agent-surface-truth-and-leak-guard](../../issues/2026-12-27-agent-surface-truth-and-leak-guard.md)、[2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync](../../issues/2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync.md)）；本材料仍不直接授权代码改动，未修改产品代码、测试、`openspec/` 或 `docs/`。

---

## 0. 经红蓝对抗修正后的总判断

经历两路独立只读子代理对抗（蓝方激进反影子散文攻方 vs 绿方契约保真/DSH 原生防方）、AST 实测标定与本仓 800+ 历史逃逸缺陷考古后，结论比 v1 草案清晰且硬得多：

1. **核心问题不在“传统代码注释太多”，而在“三层里真正撒谎或与硬围栏正面打架的确定性错位”**：
   - **逃逸历史铁证**：本仓已登记的 42 个缺陷家族、800+ 历史 bug 中，传统代码低质量注释导致的历史逃逸为 **0 起**；而模型可见提示词/手册与运行态代码脱节已造成 **22+ 起真实逃逸**（`doc-command-truth` 12 + `preset-instruction-truth` 8 + `BUG-1061` + `BUG-1211`）。
   - **绿方成功纠偏 v1 的 4 处误判**：非测试代码里 191/191 条 `BUG-NNN` 注释全部可通过 `HEAD` 里的 `_backlog/_archive/ledger.json` + `pnpm backlog:history` 解析（0 裸卡号、符合 DSH 白名单）；`src/` 真实 `used to` 变更旁白仅 7 处（0.01%）；`start/SKILL.md` 6,240/6,270 B 是 `4156c26b` 刚刻意锁紧的反膨胀棘轮；`gate-hints.ts`（`T-034`）早已落地且宿主工具受 `CHARTER §1` 与 DSH `P.1 Exception` 保护。
   - **蓝方挖出且经我们逐行源码证实的 4 类高置信真实病灶**：
     - **Plane 2 活体冲突（6 处）**：运行手册与围栏报错正面诱导代理撞硬围栏（`OWNERS.md:20-21` 宣称 Lead 可写 `DECISIONS.md`/`journal.md`，`egress.ts:219-237` 硬拒；`egress.ts:228-229` 自身报错与 `OPERATIONS-HITL.md:20` 诱导 `bsim research approve`，`egress.ts:539-546` 硬拒；`lead/preset.patch.yml:21` 颠倒 `present` 与 `brief`/`final` 门禁顺序；`multi-period-cashflow/SKILL.md:8` 教建案前跑不存在的 `./bin/bsim init`；每轮同载的 `scaffold/AGENTS.md:17-18` 与 `lead/preset.patch.yml:19` 在 H2 `(Recommended)` 及检查点数上打架；`COMMUNICATION-{ZH,EN}.md` 用户模板示范体直接印出 `COMMUNICATION-RULES.md:14` 明文禁用的 `H2`）。
     - **发版包仓内符号外泄（6 处绕过既有 `REPO_LEAK_RE`）**：`simulate/SKILL.md:11`（`R-033`）、`OPERATIONS-STATE.md:38`（已删除旧账本号 `D89/D90` 与 `T-006`）、`EVIDENCE.md:11`（内部函数签名 `comparisonSet(runDir)`）、`PHASES.md:73`（已退场 `check.mjs`）、`typed-tools.ts:888,898`（面向运行态模型返回 `(R-014)`）。
     - **Plane 1 真正属于 AI 编码时代的“结构性坏注释”**：AST 精准抓出 **9 处文件内堆叠错挂的悬空 JSDoc**（如 `egress.ts:737->747` 三连叠罗汉、`state.ts:500->509` 把 `mutateState` 文档错挂到 `AuditAppend` 接口上、`research.ts:168->170` 把 `validatePlan` 挂到 `ResearchApproval` 上）+ **1 处错位 1,260 行的孤立 JSDoc**（`egress.ts:46-56`）+ **`brief-core.ts:31-35,108` 公然撒谎的类型/JSDoc 契约** + `typed-tools.ts:818`（写 3 个工具实注册 4 个）+ `verify-no-unknown-casts.ts:154` 死 `--prune` 提示 + 5 处 `reviewer\d`/CI run ID。
     - **预算双事实源 & Plane 3 实锤事实错误**：5 个 preset 常驻总量已达 **16,404 / 16,500 B（仅剩 96 B）**，且 `surface-source.ts:40`（`6800`）与 `presets.spec.ts:259`/`R-015`（`6200`）分裂差 600 B；Plane 3 中 `R-052`（仍写 `.spec.mjs`）、`run-state.md:50-53`（单候选过时规则）、`roles-and-pev.md:21,56`（漏 4 个 `bizsim_*` 工具且写错 PEV-A 耗尽去向）、`surfaces.md:23`（写 21 门实为 32 门）、`code-discipline.md:45`（仍要求维护已禁用的 `coverage-baseline.json`）均已确凿漂移。
2. **因此，最终收敛不是“全盘接受激进清理”，也不是“什么都不做”**：
   - **明确否决（Track 0）**：不在 `code-discipline.md` 新加散文规范章节、不扩 `FORBIDDEN_SUPPRESSION` 到零复发的 `checks/tools/probes`、不封杀可解析的 `BUG-NNN` 溯源标签、不把 `backlog:gc` 混进本专题、**严禁在无 L3.5 `repeat >= 3` 消融证据前硬砍 `start/SKILL.md` 或 worker 提示词**。
   - **高置信确定性收敛（Track 1 + Track 2）**：修齐上述全部经源码逐行验证的活体矛盾、发版外泄、9+1 处错挂 JSDoc、`brief-core` 撒谎类型、双轨预算与 Plane 3 事实错误，并把**零误报的封闭符号/结构检测**补进既有测试与门禁（不新增 `GATE_LIST` 数量、不碰自然语言正则）。
   - **中置信暂缓轨（Track 3，先验真后动手）**：`gate-hints.ts` 字段化升级 + 接通非 `--json` CLI/`advance` + 写前 `explain` 入口，以及后续围绕 `16,500 B` 减压的任何提示词精简，必须先过 L3.5 `repeat >= 3` 对照消融与轨迹验证再动。

---

## 1. AI 编程时代：什么才是真正的“坏注释”？（实证研究 + 9 类毒理谱系）

传统软件工程（McConnell、Ousterhout）讨论“坏注释”时，默认读者是人类、默认痛点是**供给不足**。AI Coding 时代反转了两个变量：**写注释的是 LLM（供给过剩、易幻觉、改代码常把旧 JSDoc 遗留原地），读注释的也是 LLM（对自然语言线索存在捷径依赖与顺从偏置）。**

### 1.1 来自 2024–2026 学术与工程实证的四个硬事实

1. **LLM 生成的注释约五分之一存在事实错误，传统静态一致性检测抓不住**：Kang 等人（arXiv:2406.14836）抽检前沿 LLM（含 GPT-4）生成的注释，发现约 **20%** 包含可证伪错误，且传统代码-注释一致性检测与真实准确性无统计显著相关，必须靠可执行测试（document testing）验真。
2. **误导性注释直接打崩 LLM 代码推理并诱发“推理坍塌”**：Lam 等人（*CodeCrash*, NeurIPS / arXiv:2504.14119）证明模型会抄近路信赖自然语言注释而非真正符号推演，误导性注释导致代码输出预测准确率平均暴跌 **~23.2%**，连 CoT 推理模型也会陷入合理化自欺与 Reasoning Collapse。
3. **陈旧注释比无注释更伤理解，但审查与生成存在不对称性**：MITRE（arXiv:2506.11007）在遗留系统上测得过时注释系统性扭曲 LLM 理解；arXiv:2602.12759 补充发现 SOTA 代码审查模型对显式对抗注释有一定抵抗力，但在生成与执行推理中仍极易被错注释带偏。
4. **“精美注释伪装”与编辑错位腐化**：2025–2026 经验研究（GitClear 维护性报告、AI-generated smells 研究）指出 LLM 擅长用工整详尽的局部解释掩盖系统债；而本仓实测进一步揭示了一类经典教材很少提、却在 AI 高频插入代码时代高频出现的**结构性坏注释——悬空/错挂 JSDoc（在原函数上方插入新接口/辅助函数后，原函数的 JSDoc 被永久错挂到无关符号上）**。

### 1.2 AI 编码时代的“坏注释”九类谱系（经本仓实测校准）

融合学术实证、Poteto `comment-sicko`、DSH [`dsh-prose-standard`](../../../../vendor/dsh/.agents/skills/dsh-prose-standard/SKILL.md) / [`dsh-trim-cot-leakage`](../../../../vendor/dsh/.agents/skills/dsh-trim-cot-leakage/SKILL.md) 与本仓实证，将坏注释按对 Agent 毒性拆成 **9 类**：

| 等级 | 坏注释类别 | 典型长相（含本仓真例） | 对 AI Agent 的真实危害 | 正确处置 |
|---|---|---|---|---|
| **T1 剧毒** | **1. 过时/幻觉契约注释** | `typed-tools.ts:818` 写注册 3 个工具实为 4 个；`PHASES.md:73` 写 `check.mjs`；`run-state.md:50` 写单候选 PEV-C | 隐形 Prompt 注入（CodeCrash ~23% 掉点），直接诱导运行态或研发态 Agent 走错路径 | **立修或立删**；能与代码常量/表双向校验的进既有契约测试 |
| **T1 剧毒** | **2. 悬空/错挂 JSDoc（AI 编辑特产）** | `egress.ts:46-56` 错位 1,260 行；`egress.ts:737->747` 三连叠罗汉；`state.ts:500->509` 函数 JSDoc 挂在接口上 | IDE/LSP 与 Agent 读符号定义时读到完全无关函数的契约，比无注释毒十倍 | **纯 AST 结构检测（排除文件顶模块头，实测 0 误报）+ 归位原符号** |
| **T1 剧毒** | **3. 替撒谎类型/坏设计辩解的“供词”** | `brief-core.ts:31-35` 宣称仅验证器产出，L108 却传未校验 JSON，L59 写 `declared type is a claim` | 让静态类型契约彻底失信，迫使调用方靠读注释猜哪些类型能信 | **修真类型（DSH `G.7`/`G.8`，加 brand 或收窄参数为 `unknown`）后删供词** |
| **T1 剧毒** | **4. 捂嘴式行内抑制胶布** | `@ts-ignore`、`eslint-disable`、`oxlint-disable`、`v8 ignore` 压制正确性规则 | 模型为求变绿随手拆防线 | **门禁禁绝行内抑制**，豁免进带理由与到期日的账本（本仓产品源码已为 0） |
| **T1 安全** | **5. 跨边界对抗/误导指令** | 外部输入、依赖或发版外泄仓内符号（`R-033`、`D89/D90`、`T-006`） | 外部输入劫持 Agent；发版外泄导致用户侧模型读不懂或试图搜索不存在的文件 | 隔离外部数据与指令通道；扩强既有 `REPO_LEAK_RE` 封堵封闭仓内 ID |
| **T2 高损** | **6. 恐吓式未编码约束** | `// IMPORTANT: do not remove`、`// must call A before B` | AI 跳过不红灯，或不敢合理重构 | **能廉价编码的升维进类型/测试/Lint 后删文**；确暂不可编码者留 1–2 行现场警示 + 活指针 |
| **T2 高损** | **7. 会话视角与审稿编排泄漏（CoT Leakage）** | `reviewer4 finding 5`、`reviewer5`、`run 49026865409`、脱离上下文的 `used to ... now ...` | 无法在 `HEAD` 独立验证（违反 DSH 一票测试）；把审稿过程当成当前契约 | **改写为 `HEAD` 自洽的现在时反事实不变量**（“若缺 X 则导致 Y”），清掉不可解析会话私号（注：可经 `ledger.json` 解析的 `(BUG-NNN)` 溯源标签**不属于死引用**，不盲删） |
| **T3 噪音** | **8. 体育解说/纯复述代码注释** | `// increment counter`、私有助手上复述函数名的单行注释 | 稀释上下文并增加漏改风险 | **自然触碰时删除**；保留跨模块公共边界契约 JSDoc |
| **T3 噪音** | **9. 死代码注释与无归属犹豫残留** | 大块注释掉的旧分支、`// probably fine for now` | 污染 `rg` 检索，误导模型复用废代码 | **直接删除**（历史归 `git`） |

### 1.3 必须守住的“承重白名单”（DSH 反过纠红线）

按 [`dsh-prose-standard`](../../../../vendor/dsh/.agents/skills/dsh-prose-standard/SKILL.md) 与 [`dsh-trim-cot-leakage`](../../../../vendor/dsh/.agents/skills/dsh-trim-cot-leakage/SKILL.md)，以下 5 类文字**严禁因“追求极简”被盲删**：
1. **局部完整契约与安全边界**：如 [credentials.ts](../../../../packages/bizsim-pack/src/host/credentials.ts) L1–39、`src/hitl/egress.ts` 围栏边界，以及 `doc-contract.spec.ts:435-451` 锁定的跨载体单卡检查点声明（`dsh-prose-standard:45` 明确允许基本契约事实在用处局部重申）。
2. **现在时反事实回归钉子与可解析 `(BUG-NNN)` 溯源尾巴**：如 `brief-core.ts:63-64`、`final.ts:48-50`、`dom-replay.ts:1596-1598`（正文完整说明“缺 X 则导致 Y”，`(BUG-NNN)` 可经 `ledger.json` + `pnpm backlog:history` 在 `HEAD` 解析）。
3. **外部平台/依赖/宿主怪癖与实测标定常数**：如 `static-shapes.ts:103-110` 的 `4.5s -> 1.25s` 实测缓存依据。
4. **运行态生命周期词与 Layer-1 公开出口契约**：`no longer exists` / `previously saved` 指运行态而非代码修改史；`package.json#exports` 与 `src/client/contract/` 跨模块契约 JSDoc 承重。
5. **未配行为证据的模型可见文案一律冻结**（`dsh-prose-standard:62`）：无消融或确定性代码矛盾证据时，不得以“顺手润色/省字节”改动 `presets/`/`scaffold/` 护栏。

---

## 2. 主流“控制 AI Agent 生产软件/智能体”七大流派横向对比（含 DSH 本身）

| 流派 / 代表 | 核心公理 | 对代码注释立场 | 对提示词/Skill 立场 | 对 Spec/流程文档立场 | 隐藏前提 / 翻车盲区 | 本仓取舍 |
|---|---|---|---|---|---|---|
| **1. 反影子散文 + 独立对抗审查派**<br>Poteto `pstack` | 不可执行文字皆为腐化源；**平时 0 token、犯错毫秒硬红灯** | 默认有罪：`comment-sicko` 清噪音、自家意外标 `MUST KILL` 逼重构或升维 | 极简 `SKILL.md`，`no-prose` 删废话规则，规则下沉脚本/类型 | 强烈反动码前重 Spec（*the best spec is code*），历史归 git/PR + `/why` | 依赖强类型+干净 PR；“编不了也删”拆现场警示牌；对负空间决策与多角色治理表达不足 | **借**：供词探测、独立新鲜视角审、约束优先编码；**不借**：删 OpenSpec、编不了也删警示牌 |
| **2. Harness Engineering + 自动 GC 派**<br>OpenAI Codex (Lopopolo 2026) / Factory.ai | 代码免费后，瓶颈是 **Harness 与 Agent Legibility**；靠自动 GC 对抗熵增 | 机械可检黄金原则优先于人肉注释 | `AGENTS.md` 只做精炼目录；环境就绪度决定 Agent 上限 | 活文档与代码同地化，周期性 GC 清理漂移文档 | 自动 GC 需极高测试网置信度，否则清理 PR 自身引入回归 | **借**：周期性事实漂移清理（对齐 `T-028`）与 AST 结构巡检；**不借**：无门禁自动改代码 PR |
| **3. 上下文工程 + 长程原语 + 删拐杖派**<br>Anthropic / Boris Cherny (`CLAUDE.md`) / HumanLayer (RPI+FIC) | 上下文是有限 RAM，长会话必 Context Rot；**Agent = Model + Harness** | 工具描述即契约；警惕上下文噪音 | **频繁主动压缩（FIC）**、按需加载、**Delete Protocol** 随模型升级消融删旧拐杖 | 轻量阶段交接状态（JSON 优于自由散文），RPI 控在智能区 | 无硬门禁时 `CLAUDE.md` 易堆积冲突规则 | **借**：`Stress-test & Strip` 须配 L3.5 `repeat >= 3` 消融；已落于 [agent-eval-and-harness.md](../../../../openspec/policies/agent-eval-and-harness.md) |
| **4. 极简循环 + 机械背压派**<br>Geoffrey Huntley (Ralph) / Compound Engineering | 一循环一原子任务，状态落盘；**用恰到好处的 Backpressure 逼敛** | 靠编译/类型/测试背压替代文字叮嘱 | 新鲜上下文重启，重复失败时立路牌并沉淀进底座 | 极薄任务清单 + 轻量 `specs/` | **背压金发姑娘困境**：太松漏幻觉，太慢把循环憋死 | **警示**：本仓 12 月连治三轮收尾慢（`R-061`），绝不叠慢门禁或自然语言正则门禁（`R-050`） |
| **5. 锚定式 Spec 治理派（SDD 进化版）**<br>OpenSpec / Kiro / Fowler–Böckeler 反思 | 否定瀑布 Spec-first 与 Markdown 疲劳，坚持轻量 **Spec-anchored** 活契约 | 不直接管代码行级注释 | 契约锚定模型输入输出 | Spec 与代码/测试双向绑定，小改动避免杀鸡用牛刀 | 易长出“双审税”与文档自重；权威文档自身仍可能漂移（如本仓 `R-052`） | **本仓骨架**：四象限 `openspec/` 保留并按 `T-028` 定期纠偏 |
| **6. 结构化任务图 + 多代理工厂派**<br>Steve Yegge (Beads / Gas Town) | Git+SQLite 任务图驱动大吞吐多代理工厂 | 吞吐优先，轻代码行级洁癖 | 编排层管记忆与多代理分工 | 依赖图替代线性文档 | 无紧致验证网极易雪崩产出大规模 slop | **反面警示**：高信任商业决策系统严禁盲目放大多代理吞吐（[R-014](../../../../openspec/rejected/agent.md#r-014)） |
| **7. DSH 原生契约派（本仓宿主）**<br>`vendor/dsh`（DeepSeek Harness） | **全插件 Cordis 类型化 Harness + 完整命题契约散文 + 反 CoT 泄漏 + 模型可见 ⟺ 已记日志** | 出口强制 JSDoc（`verify-export-jsdoc`）+ `dsh-prose-standard`（完整命题、具体术语）+ `dsh-trim-cot-leakage`（`HEAD` 可解析一票测试 + 8 类 CoT 清理） | [`P.1`](../../../../vendor/dsh/docs/core-guidelines/prompt.md)（自有单工具写进 schema，**跨工具编排与外部/宿主工具规则留系统提示词**）、`spill-policy`、`tool-result-pruner`、`dsh-llm-replay` | C++ Core Guidelines 式规则 `G.1–G.8`（`G.3` 可检必配门禁、`G.7` 边界转域类型、`G.8` 非法态不可表示）；Agent Notes 冻结归档 | 全量照搬 100% 覆盖与双语逐句同步会让插件仓超载 | **本仓血脉**：与 Poteto 构成“向下压实 × 向上保真”双刃剪 |

---

## 3. 动手前怎么证明有效：超越红蓝对抗的 8 阶证据验证框架

单纯靠红蓝对抗（两只同族 LLM 互相辩论）只能**打假、拆护短、挖隐藏矛盾**，**证明不了真实改动一定有效且无副作用**。本轮研究将验证手段升维为三档八法，并为每条候选项绑定硬性**动手前验真门槛**：

| 档位 | 验证方法 | 专治什么盲区 | 本轮实操结果 / 适用轨道 |
|---|---|---|---|
| **第一档：决策排雷** | **1. 独立红蓝对抗（Red/Blue Team）**<br>**2. 竞争性假设分析（ACH，含“零改动”基线）**<br>**3. 事前验尸（Pre-Mortem）**<br>**4. 双向门/单向门分流 + Kill Criteria** | 打破作者护短、防止“为了改而改”、提前暴露 6 个月后的翻车链路 | **本轮已全部实跑完毕**（详见对抗裁决材料）：直接枪毙了 v1 的候选项 B/A2/D 和无消融硬砍提示词 |
| **第二档：离线实证** | **5. 逃逸缺陷考古（Escape-Rate Archaeology）**<br>**6. 影子试跑 + 正反样本双标定（Calibration / Fault Injection）** | 验证是否在治假想病；验证新规则的真召回率与近邻反例误报率 | **本轮已实跑**：① 800+ 历史 bug 中 Plane 1 注释逃逸=0，Plane 2 漂移逃逸=22+；② 悬空 JSDoc AST 探针经正反标定，过滤 `sf.statements[0]` 文件头后从 8/17 误报降至 **9/9 真阳、0 误报** |
| **第三档：行为实证** | **7. 可控消融实验（Controlled Ablation / `repeat >= 3`）**<br>**8. 窄切面新鲜上下文轨迹实测（Fresh-Context Trajectory Probe）** | 专治提示词/Skill 精简等概率面，防止“省字节却丢红线”或“反增读源码次数” | **强制锁在 Track 3 前置门槛**：任何删减既有提示词护栏或压缩千字单行墙的方案，未过 L3.5 `repeat >= 3` 对照消融（`Mb=0`、核心红线 `M_old=1` 零回退）绝不放行 |

---

## 4. 经红蓝对抗裁决后的最终分轨结论（带置信度与否决条件）

| 轨道 | 范围与核心内容 | 置信度 | 动手前必需证明 | 状态建议 |
|---|---|---|---|---|
| **Track 0：明确不做（Rejected）** | ① 候选项 B（`code-discipline.md` 新加注释散文规范+手工清单）；② 候选项 A2（扩 `FORBIDDEN_SUPPRESSION` 到零复发 `checks/tools/probes`）；③ 候选项 D（把 `backlog:gc` 纳入本专题）；④ 封杀/批量清洗可解析的 `(BUG-NNN)` 注释尾巴；⑤ 未经 L3.5 消融直接删减 `start/SKILL.md`、`lead/preset.patch.yml` 或 worker 业务引导（如 analyst 缺口转交 Lead） | **HIGH** | 红蓝双方一致或被 ACH/源码硬反证直接淘汰 | **永久剔除出立卡范围** |
| **Track 1A：Plane 2 确定性活体矛盾清零 + 闭集防泄漏加固** | ① 修 6 处与硬代码围栏/规则直接打架的发版文案与报错（`OWNERS.md:17,20-21`、`egress.ts:229`、`OPERATIONS-HITL.md:20`、`lead/preset.patch.yml:21`、`multi-period-cashflow/SKILL.md:8`、`scaffold/AGENTS.md:17-18`、`COMMUNICATION-{ZH,EN}.md:35,48,57`）；② 修 6 处发版仓内符号外泄（`simulate/SKILL.md:11`、`OPERATIONS-STATE.md:38`、`EVIDENCE.md:11`、`OPERATIONS.md:18`、`PHASES.md:73`、`typed-tools.ts:888,898`）；③ 扩强既有 `carrier-consistency.spec.ts`（`PROTECTED_WRITE_FILES`↔`OWNERS.md` 校验、封闭仓内 ID 正则、模板禁内部词、`./bin/bsim init` 禁令）并收口 `surface-source.ts:40`（`6800→6200`）单预算常量源，**不加第 33 门禁** | **HIGH** | **确定性红→绿契约测试 + 闭集零误报标定**（全部修正皆为把撒谎文案对齐已执行的确定性代码，不删任何合法行为护栏；动 `presets/`/`scaffold/` 时须同步重录 `assembled.json`，并核查 `lead-short` 录像是否受 `lead/preset.patch.yml:21` 影响） | **最强候选 #1**（待用户确认是否转 issue；注意 `lead/preset.patch.yml:21` 变动需核验 `lead-short` 录像影响） |
| **Track 1B：Plane 1 确定性 AST 悬空 JSDoc 与撒谎类型清理** | ① 归位 9 处文件内错挂 JSDoc + 1 处错位 1,260 行的 `egress.ts:46-56`；② 修正 `brief-core.ts:31-35,57-60,108` 撒谎的 `DecisionBrief` 类型/JSDoc（收窄入口为 `unknown` 或加 brand 并附编译期负向断言，删 L59 供词）；③ 修 `typed-tools.ts:818`（3→4）、`verify-no-unknown-casts.ts:154` 死 `--prune`、5 处 `reviewer\d`/CI run ID 与 2 处死 `.mjs` 代码注释；④ 将**经标定零误报的“非文件头连续堆叠 JSDoc”AST 检查**合入既有 `verify-export-jsdoc.ts` 或 `static-shapes.ts`（不增新门禁） | **HIGH** | **TS AST 正反标定（已实测 9/9 真阳、0/8 文件头误报）+ 编译期负向类型红→绿证明** | **强候选 #2**（纯确定性、零模型行为风险，可独立立卡或与 Track 2 轻并） |
| **Track 2：Plane 3 权威与衍生文档硬事实对齐（`T-028` 轻扫）** | 修正 5 处已核实的硬事实错误：`openspec/rejected/repo.md:62-64`（`R-052` `.mjs`→`.ts`）、`openspec/specs/agent/orchestration/spec.md:218`（补 `bizsim_enter_case`）、`docs/architecture/run-state.md:50-53`（对齐多候选 `comparisonSet`）、`docs/architecture/roles-and-pev.md:21,56`（补 4 工具 + 修正 PEV-A 耗尽走 `bsim block`）、`docs/engineering/surfaces.md:23`（21→32 门或删死数字）、`docs/engineering/code-discipline.md:45`（对齐禁用 `test:coverage`）与 `testing.md:36-49` 重复段 | **HIGH** | **逐行对照源码/门禁红证**（纯事实修正、净减字节；注：`openspec/rejected/` 与 `specs/` 变动走标准 OpenSpec change） | **独立文档纠偏候选 #3**（可按 `T-028` 窗口独立或顺路落地） |
| **Track 3：`gate-hints.ts` 字段化升级 + `16,500 B` 减压与 L3.5 消融** | ① 升级 `gate-hints.ts` 为 `field_enums` 键值映射、接通非 `--json` `bsim check` 与 `bsim advance`、评估 `bizsim_check({ explain: true })`；② 借助 `P.1`（仅限 BizSim 自有 4 工具）与 `gate-hints` 升级，针对 `totals.patchBytes = 16,404 / 16,500 B`（96 B 余量）与千字节单行技能做**受控消融减压** | **MEDIUM** | **强前置门槛**：① `gate-hints` 升级先用 `probe:trajectory` 验证是否减少越界读/重试步数；② 任何删减 skill/preset 字节的动作，必须过 **带 key L3.5 `repeat >= 3` 对照消融**（`Mb=0`、核心红线 `M_old=1` 零回退），绝不凭静态字节瘦身强上 | **暂缓观察**（不与 Track 1 捆绑，等待 `T-034`/模型换代/真顶穿 `16,500 B` 时启动） |

---

## 5. 定性与立卡落点（已转出两张 `待落地` Issue）

上述四轨分流与 `PM-1..PM-4` 标定已完成收口，并按 [issues-to-openspec](../../../../openspec/methods/issues-to-openspec.md) 与 `R-049` 拆分为两张边界独立的 `待落地` Issue（Track 0 永久驳回，Track 3 锁入带 key L3.5 `repeat >= 3` 对照消融前置门槛，暂不立卡）：

1. **Track 1A（Plane 2 活体矛盾 + 闭集防泄漏 + 预算单源）**：[2026-12-27-agent-surface-truth-and-leak-guard](../../issues/2026-12-27-agent-surface-truth-and-leak-guard.md)（`agent/orchestration`, `platform/host-runtime`，建议顺序 #2）。
2. **Track 1B + Track 2（Plane 1 AST 悬空 JSDoc / `brief-core` 撒谎类型 / 封闭令牌与死 `.mjs` 锁 + Plane 3 硬事实对齐）**：[2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync](../../issues/2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync.md)（`skip_specs` + `x-conforms-to`，`seam: gate`，建议顺序 #1，零模型与录像风险）。

待两张 Issue 均落地并归档后，按研究棚规则在同一 closeout sweep 中通过 `pnpm research:archive` 归档本目录。
