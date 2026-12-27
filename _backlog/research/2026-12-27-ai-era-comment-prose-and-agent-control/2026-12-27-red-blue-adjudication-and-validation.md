---
topic: ai-era-comment-prose-and-agent-control
intent: 记录两路独立只读红蓝对抗的逐条交锋与源码裁决、ACH 竞争性假设证伪矩阵、事前验尸（Pre-Mortem）与动手前验真门槛（Kill Criteria）
---

# 红蓝对抗裁决、ACH 证伪矩阵与动手前验真门槛（2026-12-27）

> 目的：回答「怎么在动手改代码之前，有足够置信度证明方案真有效、不误杀、不制造新熵？」
> 参评独立只读子代理：
> - **蓝方（激进反影子散文 / 减法与约束升维攻方）**：独立只读会话 `a5ebefae`
> - **绿方（契约保真 / DSH 原生 & ROI 反过纠防方）**：独立只读会话 `cfade4cd`
> 裁决原则：不采信任何一方未经主线源码逐行核验的指控；凡双方共同否决者直接出局，凡双方正面交锋者以源码、AST 标定与逃逸历史为准绳。

---

## 1. 红蓝对抗逐条交锋与源码裁决

### 1.1 双方无争议一致否决（100% 收敛）

| 争议对象 | 蓝方意见 | 绿方意见 | 最终裁决 |
|---|---|---|---|
| **v1 候选项 B**：在 `code-discipline.md` 新加注释规范散文章节 + 手工清单 | **驳回**：“用新影子散文治旧影子散文”，违背 `DSH G.3` | **驳回**：违背 `CHARTER §8`/`§15` 与 `charter-detectors.ts` 反纯散文规则，重复 `vendor/dsh` 既有技能 | **REJECT（永久淘汰）** |
| **v1 候选项 D**：把 `backlog:gc` 纳入本专题 | **剥离**：低优常规运维，稀释焦点 | **驳回立卡**：默认仅裁 14/279 文件，距 `T-033` 阈值极远 | **REJECT 立卡（归常规运维）** |
| **v1 遗漏 `gate-hints.ts`（`T-034`）现状** | 指出 v1 盲区，`gate-hints.ts` 已落地但有 3 个结构短板 | 指出 v1 盲区，`gate-hints.ts` 已接双入口且有测试锁定 | **采纳纠偏**（彻底重写 Plane 2 诊断） |
| **未经 L3.5 消融直接砍提示词护栏** | 要求任何 skill 精简须配 L3.5 `repeat >= 3` 对照消融 | 强硬禁止静态字节驱动删提示词（`R-015`/`R-054`/`dsh-prose-standard:62`） | **强制锁定为 Track 3 前置红线** |

### 1.2 双方正面交锋的 7 个焦点（逐行回源码裁决）

| 焦点 | 蓝方攻点 | 绿方防点 | 独立源码核验结果与裁决 |
|---|---|---|---|
| **1. 191 处 `BUG-NNN` 代码注释** | 建议在 diff/pre-commit 拦截新增冷归档 `BUG-NNN` | 191/191 全部命中 `ledger.json` 在 `HEAD` 可解析、0 裸卡号、DSH 白名单允许、不违 `CONTEXT-MAP` 活页面规则 | **判绿方胜**：撤回 v1“98.4% 死引用”定性与蓝方新建拦截门禁；只修 5 处真正不可解析的 `reviewer\d` / CI `run <id>` |
| **2. `FORBIDDEN_SUPPRESSION` 扩至 `checks/tools/probes`** | 0 债务零成本锁边，建议并入防线包 | 0 现状债务、0 历史复发、`.oxlintrc.json` 已开 `ban-ts-comment` + `reportUnusedDisableDirectives`，且易触碰 `STRICT_FILES === checkedFiles` 耦合 | **判绿方胜**：遵循 `simple-reliable-control.md`（不加零复发门禁），**REJECT 扩面** |
| **3. Plane 2 是“正常按需分布”还是“存在活体打架”** | 举证 6 处活体矛盾（`OWNERS.md`/`egress.ts:229`/`lead/preset.patch.yml:21`/`multi-period-cashflow/SKILL.md:8`/`scaffold/AGENTS.md:17-18`/`COMMUNICATION-{ZH,EN}.md:48,57`）与 6 处发版外泄 | 驳斥 v1“15 文件重复 H0/H1/H2 即病灶”的粗暴口径；指出 `doc-contract.spec.ts:435-451` 与 `dsh-prose-standard:45` 合法授权局部契约复述 | **分层各胜一半**：① 采纳绿方——**不把跨阶段合法复述砍成 1 行空指针**；② 采纳蓝方——**6 处逐行核实的确定性活体矛盾与 6 处发版外泄是真 bug**（且历史逃逸 22+ 起），归入高置信 **Track 1A** |
| **4. `brief-core.ts:31-35,59,108` 是否该改** | 指出 L31-35 JSDoc 宣称仅验证器产出，但 L108 直接传入未校验 JSON 静默通过编译，属真实撒谎类型 | 强调 `adoptionGuardsOpen` 内部运行时校验符合 `R-030` 纵深防御，不可删校验 | **判蓝方结构改进胜 + 守绿方底线**：**绝对保留运行时 fail-closed 校验**，同时修实签名/brand 使 L31-35 JSDoc 不再撒谎并删掉 L59 供词（归入 **Track 1B**） |
| **5. 12 处悬空/错挂 JSDoc 与 AST 检测器** | 声称 12 处 100% 真阳性，建议加 ~25 行 TS AST 堆叠检测 | （绿方未检查此新发现）强调任何门禁须标定防误报且不增 `GATE_LIST` | **独立 AST 标定裁决**：蓝方 12 处里混入了 2–3 处合法无 `import` 文件顶模块头；**过滤 `sf.statements[0]` 后实测 9/9 真阳、0/8 误报**（另加 `egress.ts:46-56` 1,260 行孤立错位）。合入既有门禁且零新增 `GATE_LIST`，归入 **Track 1B** |
| **6. Worker 常驻 preset 禁未挂载工具 & `16,500 B` 减压** | 指出 `totals.patchBytes = 16,404/16,500 B`（余 96 B）、`surface-source.ts:40` 双轨分裂（`6800` vs `6200`），并主张删 worker 未挂载工具禁令 | 指出宿主工具受 `CHARTER §1` + `P.1 Exception` 不可改；无 L3.5 消融不可动热路径提示词 | **精准切割**：① `surface-source.ts:40`（`6800→6200`）双轨分裂属确定性错误，立刻归 **Track 1A**；② 实读 `analyst/preset.patch.yml:19` 证实“你不直接上网：把缺口写入产物交 Lead”包含业务升级路径，不可盲删——所有预算瘦身与 `gate-hints` 联动升级统一锁入需 L3.5 证据的 **Track 3** |
| **7. Plane 3 权威与衍生文档事实错误** | 举证 `R-052`、`orchestration/spec.md:218`、`run-state.md:50-53`、`roles-and-pev.md:21,56`、`surfaces.md:23`、`code-discipline.md:45`、`testing.md:36-49` 均为已发生的实锤错位 | 主张除 `PHASES.md:73` 搭便车外全零改动归档 | **判蓝方事实核查胜**：逐行复核确认上述 5+ 处确为客观撒谎（如 `run-state.md:50` 与同页 L140 自相矛盾、`surfaces.md:23` 写 21 门实为 32 门），归入独立净减字节的 **Track 2** |

---

## 2. ACH 竞争性假设证伪矩阵（Analysis of Competing Hypotheses）

对比 4 套互斥行动假设（把**零假设 H0** 放在第一列公平受审），按“能否被硬证据证伪（`❌` 不一致/被反证打中，`⚠️` 部分张力，`✅` 一致）”打分，**反证最少的假设胜出**：

| 硬实证条目 | **H0：零改动（仅归档研究，不修任何项）** | **H1：确定性精准手术 + 零误报闭集锁（Track 1A+1B+2，Track 3 锁消融）** | **H2：激进全仓清注释 + 新散文规范 + 扩抑制门禁（v1 草案原版）** | **H3：立刻大瘦身重写 `presets/`/`scaffold/` 压缩千字墙（无 L3.5 消融）** |
|---|---|---|---|---|
| **E1. 逃逸考古**：Plane 1 注释逃逸 = 0；Plane 2 漂移逃逸 = 22+ 起 | `⚠️` 放任 Plane 2 活冲突继续累积 | `✅` 精准命中 22+ 逃逸家族，不对 0 逃逸面叠门禁 | `❌` 重投入在 0 逃逸面上造规范与扩门禁 | `⚠️` 虽瞄准 Plane 2 但改法反增回归风险 |
| **E2. 6 处 Plane 2 确定性活冲突**：`OWNERS.md` / `egress.ts:229` / `preset.patch.yml:21` / `multi-period-cashflow` / `scaffold/AGENTS.md:18` / `COMMUNICATION` | `❌` 明确放任围栏报错和常驻提示词继续诱导 Lead 撞墙 | `✅` 全部修实且加确定性契约锁防复发 | `❌` v1 根本漏检全部 6 处 | `⚠️` 顺带修冲突但夹带大量未消融删减 |
| **E3. 6 处发版仓内符号外泄**：`R-033`、`D89/D90`、`T-006`、`comparisonSet`、`check.mjs`、`(R-014)` | `❌` 放任已删旧账本号与仓内 ID 留在用户侧运行包 | `✅` 清理并扩强既有 `REPO_LEAK_RE` 零误报封堵 | `❌` 只修 1 处 `check.mjs`，漏 5 处且无锁 | `✅` 顺带清理 |
| **E4. AST 正反标定**：9 处中段悬空 JSDoc + 1,260 行错位 + `brief-core` 撒谎类型（排除文件头后 0 误报） | `⚠️` 留着 10 处指向错误函数的真谎言注释 | `✅` 归位并合入零误报 AST 检查，零新增 `GATE_LIST` | `❌` 漏检悬空 JSDoc，反而误伤合法 `(BUG-NNN)` 与 `trust-proof` | `⚠️` 未处理 Plane 1 |
| **E5. `CHARTER §1`/`§8`/`§15` 与 `simple-reliable-control`、`R-050`/`R-054`** | `✅` 零合规冲突 | `✅` 不改 `vendor/dsh`、不增散文规范、不增自然语言正则、不动未消融护栏 | `❌` 新增无检测器散文规范（违 `§8`/`G.3`）与零复发抑制扩面 | `❌` 直接违背 `R-054` / `agent-eval-and-harness.md` 与 `dsh-prose-standard:62` |
| **E6. 5 处 Plane 3 硬事实撒谎**：`R-052` `.mjs`、`run-state.md:50`、`roles-and-pev.md:56`、`surfaces.md:23`、`code-discipline.md:45` | `❌` 留着自相矛盾的文档误导后续 Fresh Agent | `✅` 按 `T-028` 净减字节修实 | `❌` 漏检全部 5 处 | `⚠️` 未处理 Plane 3 |
| **E7. `16,404/16,500 B` 紧余量与 `6800` vs `6200` 双轨分裂** | `❌` 放任预算双事实源；下次加 100 B 特性直接撞墙 | `✅` 先修双轨常量源（Track 1A），真减压等 L3.5 消融（Track 3） | `❌` 漏算 96 B 总余量与双轨分裂 | `❌` 靠破坏性删减换空间，可能打爆 10 套契约测试与线上面向用户红线 |
| **反证计数汇总（`❌` 越少越优）** | **4 个 `❌`，2 个 `⚠️`** | **0 个 `❌`，0 个 `⚠️`（胜出）** | **6 个 `❌`** | **3 个 `❌`，3 个 `⚠️`** |

---

## 3. 事前验尸（Architectural Pre-Mortem）

> **前提假设**：“现在是 2027 年 6 月，我们按 **H1（Track 1A + 1B + 2，Track 3 延后）** 落地了改动，结果半年后发现这次整治彻底翻车或被迫回滚。具体是怎么翻车的？”

| 翻车场景（从失败倒推） | 触发机制 | 前置缓解护栏 | 否决 / 中止条件（Kill Criteria） |
|---|---|---|---|
| **PM-1：改 `lead/preset.patch.yml:21` 或 `scaffold/AGENTS.md:17-18` 击穿 `lead-short` 录像或既有契约测试** | `lead/preset.patch.yml` 是录像基线输入（`4156c26b` 曾特意避开它）；改 `scaffold/AGENTS.md` 可能触碰 `doc-contract.spec.ts:116-135` 的精确字符串断言 | 实施 Track 1A 前，先只读检查 `snapshots/session/lead-short/` 对 `preset.patch.yml` 的哈希/内容依赖与全部 10 套契约测试断言；优先修 `OWNERS.md`/`egress.ts:229`/`COMMUNICATION`/`OPERATIONS-STATE`/`PHASES`/`simulate`/`multi-period-cashflow`，若 `lead/preset.patch.yml:21` 确会破坏 keyless 录像则显式评估重录成本 | 若改 `lead/preset.patch.yml:21` 导致 keyless `dsh-llm-replay` 无法稳定复现且无 signed-in 重录窗口，则将 L21 从 Track 1A 剥离、留待下次正式 preset 变更合入 |
| **PM-2：悬空 JSDoc AST 检测在未来合理写法上频繁误报，拖慢开发被大家讨厌** | 例如文件顶有多段许可头/模块说明、或带 `@overload` 函数重载的多块 JSDoc | 检测器严格限定 **同一语法声明节点前存在 `>= 2` 块无声明间隔的 `/** ... */` 且非 `sf.statements[0]` 文件头**；正反双标定夹具覆盖：多行模块头、函数重载（每个重载签名各自是独立声明节点，不会叠加）、注释掉的旧 JSDoc | 若在全仓 805 文件（含 `tests/`）试跑时出现任何合法写法误报且无法用纯语法规则消除，则放弃合入门禁，仅做一次性手工归位 |
| **PM-3：`REPO_LEAK_RE` 扩充误杀合法业务标识符（`D-1`、`B-1`、`SRC-1`、`T+1`、`R&D`）** | 正则边界不严，把合法业务编号当成仓内 ID | 严格匹配封闭仓内模式：`\bR-\d{3}\b`（3 位连字符，不碰 `R&D`）、`\bT-\d{3}\b`（不碰 `T+1`）、`\bBUG-\d+\b`、`\bD\d{2,3}\b`（无连字符，不碰合法 `D-1`/`D-12`）；在 `tests/contracts/carrier-consistency.spec.ts` 配齐正反夹具 | 若在全量 `presets/` + `scaffold/` + `specimens/` 上跑出任意 1 条业务词误报，立刻收窄正则而非豁免白名单 |
| **PM-4：`brief-core.ts` 给 `DecisionBrief` 加 brand 引发连锁类型迁移大扩散（几十个文件改型）** | 上游 `ProjectionBrief` 被 cockpit/client/tests 广泛共用，贸然给别名加 brand 造成大范围编译爆红 | 优先走最小爆破面：**不破坏外部 `ProjectionBrief` 兼容**，直接把 `adoptionGuardsOpen` 参数类型改实为 `unknown`（或 `DecisionBrief \| Readonly<Record<string, unknown>> \| null \| undefined`）并删 L32-33 虚假“唯一产出者”宣称与 L59 供词——或者只给内部已校验子类型加 brand | 若 brand 方案波及超过 5 个非 `brief-core` 文件，直接切换至“参数改 `unknown` + 删虚假 JSDoc”的零扩散方案 |
| **PM-5：Track 3 急于给 `16,500 B` 瘦身，在无 L3.5 消融下删掉某条“看似冗余”的提示词，导致真实 BP 推演复发旧 bug** | 模型在不同 phase 忘记边界约束或漏调用 `bizsim_enter_case` / `create_goal` | Track 3 物理隔离在独立议题，任何提示词字节删减必须携带 `probes/eval/` `repeat >= 3` 对照报告（`Mb = 0`、核心红线 `M_old = 1` 零回退） | 无带 key L3.5 消融证据时，Track 3 只允许做**增量增强**（如 `gate-hints.ts` `field_enums` 与 CLI 输出），**严禁删任何既有提示词护栏** |

---

## 4. 动手前验真门槛总表与终极标定实跑结果（`PM-1..PM-4` 全部收口）

本轮已把全部 4 项事前验尸对应的只读标定在 `f35ca518` 上实跑完毕：

| 事前验尸项 | 实跑标定结果（100% 源码实证） | 对落地设计的确定性裁决 |
|---|---|---|
| **`PM-1`（录像与工作区预期树）** | `snapshots/session/lead-short/` 可通过 `BSIM_SNAPSHOT_REFRESH=1` **无 key** 重刷 3 个 sidecar（见 `tests/evidence/recorded-turn-replay.e2e.ts:62-72`）；`snapshots/session/lead-bsim-init/workspace.expected/` 拷贝整棵 `scaffold/`，变动 `scaffold/` 须同步通过 harvest 刷新该目录与 `snapshots/surface/assembled.json` | **完全可控，零带 key 阻塞**；把所有 Plane 2 确定性修正收进单次原子 change，一次性刷新 `assembled.json` + `lead-short` + `lead-bsim-init` 摊薄成本 |
| **`PM-2`（全仓 805 文件 AST 悬空 JSDoc 标定）** | 精确规则：任意语句/成员前存在 `>= 2` 块无声明间隔的 `/** ... */`，排除 `firstNonImport` 处带空行分隔的合法「模块头 + 首导出」双块。**全仓 805 文件 / 264,435 行（含 436 个测试文件）实跑：精确命中 12 处，人工逐条复核 12/12 为 100% 真阳性，0 误报**（9 处中段错挂 + `tools/openspec/delta.ts:4-8` 与 `tools/release/dist-refresh.ts:5-13` 2 处无空行孤立函数 JSDoc + `tests/checks/gates/surface.test.ts:72-74` 1 处） | **100% 精确度、0 误报，具备直接合入既有门禁（不增 `GATE_LIST`）的充分信心** |
| **`PM-3`（发版闭集泄漏 & 模板禁词标定）** | 在全量 `presets/` + `scaffold/` + `specimens/cafe-payback/` 实跑封闭模式 `\b(?:R-\d{3}\|T-\d{3}\|BUG-\d+\|D\d{2,3})\b\|\bcheck\.mjs\b\|\.\/bin\/bsim\s+init\b\|\bcomparisonSet\(` 与 `COMMUNICATION*.md` `text` 围栏禁词检查：**精确命中全部 7 处真实外泄/自违，对合法 `B-*`/`D-*`/`SRC-*` 0 误报** | **100% 精确度、0 误报，可直接扩入既有 `tests/contracts/carrier-consistency.spec.ts`** |
| **`PM-4`（`brief-core.ts` 调用面爆破半径）** | `rg` 全仓核查：`adoptionGuardsOpen` 仅有 **1 个调用点**（`brief-core.ts:111` 传入 `readJsonObject` 原始对象）；`DecisionBrief` 被 9 个文件复用为 `ProjectionBrief` 别名 | **爆破半径锁死为 1 个文件**：不动 `ProjectionBrief` 全局兼容性，改为收窄 `adoptionGuardsOpen` 入参为 `unknown` / 联合类型、修实 `brief-core.ts:31-35` JSDoc、删 L59 供词并保留 L63 全部 `R-030` 校验 + 补负向契约测试 |

| 轨道 | 门类型 | 动手前硬门槛状态 | 不达标时的动作 |
|---|---|---|---|
| **Track 1A**（Plane 2 活冲突 + 闭集防泄漏 + 预算单源） | 双向门（联动 `assembled.json` / `lead-short` / `lead-bsim-init`） | **已全部跨过**（`PM-1`、`PM-3` 实跑确认无阻塞、0 误报） | 单次原子 change 一次性刷新快照与预期树 |
| **Track 1B**（Plane 1 12+1 处错挂 JSDoc + `brief-core` + 零误报 AST 检查） | 双向门（纯代码静态面，零模型风险） | **已全部跨过**（`PM-2` 805 文件 12/12 真阳 0 误报、`PM-4` 爆破半径 = 1 文件） | 合入既有门禁，`GATE_LIST` 数量不变（≤ 32） |
| **Track 2**（Plane 3 5+ 处硬事实对齐） | 双向门（纯文档与 spec 纠偏） | **已全部跨过**（逐行核实对应源码/门禁真相） | 净减字节，过 `verify:fast` + `test:docs` |
| **Track 3**（`gate-hints` 升级 + Plane 2 预算减压） | **单向/高风险概率门** | **刻意暂缓**（等待 `T-034`/模型换代 + 带 key L3.5 `repeat >= 3` 对照消融） | 绝不混入本次确定性落地，不删任何未消融护栏 |
