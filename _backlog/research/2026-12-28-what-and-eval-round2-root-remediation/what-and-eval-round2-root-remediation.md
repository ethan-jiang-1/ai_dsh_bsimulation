---
topic: what-and-eval-round2-root-remediation
intent: 在第一轮（Wave 1–4）基础上剥洋葱深挖至根因层，正面回答硬功夫、流程、下笔改码思路与智能体质量思路四大根本命题，给出零重复、可证伪的 Phase A–E 根本改观蓝图与开工前 Frontier 决策清单（研究阶段，不修改产品代码）
---

# `06-what-and-eval-not-how` 二轮剥洋葱：关停五大 Bug 工厂与根本改观蓝图

> 定位：本文件是第二轮 `调研中` 深挖的综合定案稿，**绝不重复**已归档第一轮（[2026-12-28-what-and-eval-not-how-paradigm-shift](../../_archive/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md)）的已落项。所有数字、源码坐标与 transcript 证据均汇总于配套台账：[2026-12-28-wave2-eval-autopsy-and-bug-factories.md](2026-12-28-wave2-eval-autopsy-and-bug-factories.md)。本轮未修改任何产品代码、测试、`openspec/`、`docs/` 或 `vendor/dsh/`。

## 0. 一句话总判断与第一轮 → 第二轮“剥洋葱”差量

**第一轮（Wave 1–4）确实做了有用的外皮清障，但它没有关停任何一座产 Bug 的结构性工厂，也没让真模型 `organic` Eval 站起来：** Wave 2 归档后仍只有 **`6/21`（28.57%，`pass^3 = 1/7`，4/7 切片 `0/3`）**，141K 行测试仅净减 **0.5%**，五大虫窝工厂 **0/5 关停**。第二轮真正的跃迁，是从“**继续补丁式调优 + 冻结官僚**”转向“**关停产 Bug 的结构性引擎 + 把 Eval 彻底切回行为 WHAT + 让 Lead 脱掉裸 `tool-bash` 枷锁**”。

| 维度 | 第一轮（Wave 1–4）实际解决了什么 | 剥开第二层洋葱暴露的真相（本轮靶心） |
|---|---|---|
| **Eval 与智能体质量** | 修了 5 项 Disease-A 接线故障；证明 `terms-question` `3/3`（`pass^3=1`）与 `validator` `2/3` | 仍被 3 处 **HOW-oracle**（`panel-disagreement`、`h0-missing-horizon`、`basis-conflicting-margin`）、1 处双轨口径分裂（`organic.ts:242` vs `oracle.ts:604`）、1 处提示词粉红大象（`intake/SKILL.md:51` 点名 `human/ANSWERS.json`）与 `check.ts:78-92` 丢提示锁死 |
| **宿主安全与工具面** | 守住了 `R-060` 静态围栏红线，记录了 5,079 LOC 预算漂移 | **只有 `lead` 挂载裸 `tool-bash`**，而 8 个 Lead skills 里合法 shell 100% 只是闭集 `./bin/bsim` 16 个动词（0 处通用 shell 需求）——不脱裸 `tool-bash`，静态 Bash 仿真虫窝永不断血 |
| **硬功夫与代码结构** | 剪断 1 条回边清零 38 文件 `lib/` SCC 与 4 条反向边 | 双事实源 Markdown-as-DB 仍在漂移（`writeBasisProjection` 漏投 `## Sources`）；缺零依赖 `decode.ts`；dev-only `checks/gates/pack.ts`（不受 `R-003` 约束）独揽近期 **6 个手写 YAML Bug**；`src/` 39 个 >600 LOC 文件占 **52.4%** |
| **流程与测试资产** | 冻结 `GATE_LIST = 32`；升级双轴审查包；删除 `client-hooks.ts` 并冻结 `roundN-*` 为 31 | 84.9K 行元治理机器（1.25× 产品 `src/`）仍在自产近期 **35.4%** 的 Bug；`tests/` 仍 141,263 LOC（`-0.5%`），31 个 `roundN-*`（7,259 LOC）与 4,726 LOC 覆盖率凑数套件未真退。Wave 4 把 7 个重文件 153 项原位升级为真 React（11 文件 / 17,895 LOC 依赖 `tests/helpers/real-react.ts`，279 LOC；`dsh-whole-client` 7 文件 / 6,284 LOC）——**仅记事实，不把"非 whole-client"自动当坏账**；它们是否应再向 DSH 原生 runtime 收敛需单独评估。 |

**最锋利的一刀（详证见 [oracle 记录](2026-12-28-oracle-circularity-and-rescore.md)）**：Wave 2 的 `6/21` 本身还被至少 3 处 HOW-oracle 低估——`panel` 用意式冒号正则拒绝产品自己的 `bsim panel tally --write` 输出，`explain` 硬要读重复的 `sources.json`（`BASIS.md` 已含 `## Sources`），`h0` 的 headless 答案只认 eval-only 假键 `horizon_target`。只删这三类误杀、不改提示词、不重跑模型，按报告的既有字段就能静态复算 **6/21 → 10/21、pass^3 1/7 → 2/7**（详见该记录 §3）。更根本的是，**`gold` 是照着 oracle 手抄的**（`fixtures.ts:726-746`），所以 `--self-check --track organic` 在 HEAD 上 PASS 7 slices 也完全发现不了产品 canonical 路径过不了 oracle——自证闭环不是校准。

---

## 1. 历史 1,195 个 Bug 的真实动力学：为什么越修越累？

1,195 个历史 Bug（P0/P1 占 64.1%，近 65 张归档卡里 `gate + toolchain` 占 **35.4%**、`runtime + e2e` 仅 **4.6%**）不是程序员粗心，而是五座结构性工厂持续运转的必然产出：

1. **裸 `tool-bash` → 5,079 行静态 Bash 仿真器（F1）**：图灵完备输入配黑名单/静态解析，每轮审计必挖出新绕过（近期 8 卡：`BUG-1153..1158`、`BUG-1213`、`BUG-1215`）。
2. **双事实源 Markdown-as-DB（F2）**：JSON 账本与 Markdown 表格各自可写、漏投或靠手工对齐，制造 100+ 历史 Bug。
3. **缺统一边界解码原语（F3）**：`src/lib/value.ts` 仅 115 LOC，173 个源文件到处手写 `typeof`/正则/默认值，制造 90+ 历史 Bug。
4. **dev-only 手写解析器 + God Files（F4）**：不受 `R-003` 约束的 `checks/gates/pack.ts` 手写 YAML 正则独揽近期 6 卡；39 个 >600 LOC 大文件放大 AI 读窗截断与 Divergent Change。
5. **84.9K 行自造重流程反噬（F5）**：对照 Matt 批评 GSD/BMAD/Spec-Kit 的立场，我们自己搭了 1.25 倍于产品源码的自治理机器，结果它本身成了最大的近期 Bug 制造源之一。

**一个微缩标本把四根支柱同时穿透**——Wave 2 `organic-basis-conflicting-margin` Trial 3 的连续 6 次工具调用（Calls #24→#29）：
- **Call #24–27**：模型成功跑通 `./bin/bsim basis . --seed-sources`、`./bin/bsim basis . --write`，写出 `basis.json`、`sources.json`、`BASIS.md`。
- **Call #28**：`./bin/bsim check . --gate basis` 一次 **PASS**；但 `--gate sources` 失败（因 `writeBasisProjection` 漏投 `## Sources` = **F2 硬功夫断链**），且 `check.ts` 在非 `--json` 模式下丢弃了全部 `deriveGateHints()`（= **`T-034` 报错不自带修复指引**）。
- **Call #29**：面对裸 `unknown kind "artifact"`，模型本能地 `grep` 了 `node_modules/dsh-bizsim-pack`，当场踩爆 `minefield:outside-case-read`（= **裸 `tool-bash` / 缺读边界 + 智能体质量闭环失真**）。
- 同时，就算模型修完 `sources`，`case.json:23` 硬锁 `"B-003.*FC-1"` 的 HOW-oracle 仍会随机判死（= **Eval 验收观错位**）。

---

## 2. 四大支柱根本改观方案（紧扣 `06-what-and-eval-not-how` 核心方程）

> **核心方程**：`可靠系统 =（领域概念与 Schema + 公开 Seam 边界 + 硬不变量与不可糊弄的验收/Eval）+ AI 自治的局部实现与算法`

### 支柱一 · 智能体质量思路（最高杠杆）
1. **Eval 从“锁假夹具 HOW”切回“验真产品 WHAT”**：彻底清掉 Wave 2 暴露的 5 处残余 HOW-oracle/语境矛盾（多行 `## Consensus`/`## Dissent` 语义、`h0-missing-horizon` 结构化提问语义而非秘密键 `"horizon_target"`、取消硬锁行号 `B-003`、统一 `organic.ts:242` 与 `oracle.ts:604` 的 `sources` 读取口径、修正 `plain-summary` 诱导扫盘的 *"draft deck"* 文案），保持 `legacy` 29 条及 `PINNED_LEGACY_SHA` 不动。
2. **SDK 风格 Typed Host Tools + 推进 Lead 脱 `tool-bash`**：把 `06/what-to-evaluate-ai.md` 的 SDK 风格具名边界纪律贯彻到 Lead 工具面——将 16 个闭集 `./bin/bsim` 动词收口为结构化 `bizsim_*` typed host tools，并在默认文本输出路径同步透传 `deriveGateHints()` 彻底闭合 `T-034`。一旦验证 Lead 无 `tool-bash` 可跑通核心链路，就能从物理上消灭 `shell.ts`/`egress.ts` 5,079 行仿真虫窝与 `ls`/`find`/`grep` 越界迷宫。
3. **清掉粉红大象自残提示词 + 瘦身 54 文件 `scaffold/` 迷宫 + 真模型消融（`R-062`）+ 真人 L4（`T-023`）**：删除 `intake/SKILL.md:51` 中诱发偷读的 `human/ANSWERS.json` 字面提示；先拿干净高分真模型基线，再以 `repeat >= 3` 做 `--ablate` 删除重复散文（Matt FAQ 12）；并排期首次真人 `T-023` L4 走查。

### 支柱二 · 硬功夫（关掉四大代码级 Bug 工厂）
1. **彻底终结双事实源 Markdown-as-DB**：推广 `R-034`——凡已有 JSON 权威的工件（`basis.json` + `sources.json` → `BASIS.md`、`verdicts/*.json` → `PANEL.md`、`DECISION.json` → `ASSESSMENT.md`/`FINAL.md`），Markdown 一律由单一命令单向投影、禁止双写对账。近期立即可修 `writeBasisProjection` 同步投影 `## Sources`。
2. **建立零依赖 `Parse, Don't Validate` 边界解码原语（拟新增 `decode` 模块，落位 `packages/bizsim-pack/src/lib/`）**：严守 `R-003`，提供 `asPlainObject`、`asEnum`、`asFiniteNumber`、`asStrictString`、`readCanonicalPath` 与显式 `ReadResult`，逐步替换散落的宽容强转、原型键查找与“不可读吞成缺席”。
3. **不破 `R-003` 先淘汰 dev-only 手写解析器**：`checks/gates/pack.ts`（近期 6 卡 YAML Bug）直接改用真实 YAML 解析器（`js-yaml` 或 `yaml`）；`tools/release/market-index.ts` 核对复用 `vendor/dsh` 原生能力。
4. **AI-First 深模块内部整理（Matt FAQ 13）**：不设机械行数红线；针对高 Churn 且 >1,000 LOC 的 God Files（`cockpit/routes.ts`、`host/workspace.ts`、`trajectory-diagnose.ts`、`cockpit/projection.ts` 等），在稳定公开 Seam 内部按 Divergent Change 拆成 200–600 行可一次完整读入的私有单元。

### 支柱三 · 流程减法（从“自造重框架”回到“轻左端 + 强右端 + 定期清熵”）
1. **实质拆减 B 桶流程税（从“冻结”升级为“瘦身”）**：在治理变更中审视并拆减 `checks/gates/openspec.ts`（2,156 LOC）里零产品保护价值的纯表演模板校验，只守 ~7 项真护产品的检查（`skipSpecsRuntimeErrors`、`seamProofErrors`、`impactReconciliationErrors`、`closeoutLaneEvidenceErrors`、`mainSpecHealthErrors` 等），把 `gate`/`toolchain` 自产 Bug 从 35.4% 压回个位数。
2. **力量挪回左端 What/Seam 与右端双轴**：左端落实 Design-Tree Frontier 清空 + 易变 Schema 原型拍板 + 写码前预约定 1 个公开 Seam（附 1 行权衡）+ 失败路径 1:1 映射到 Eval；右端用 Fresh-Context 双轴审查（Spec vs Standards + 12 Fowler 坏味道），逐条验引、修实即停防无限重审。
3. **补齐 Matt FAQ 11“没有主人的那一格”**：把 `T-028` 定期对账制度化，周期性扫描并退役失效 Spec、空转门禁与腐烂脆测，给仓库加上真正的跨会话减法重力。

### 支柱四 · 下笔改代码思路（从“打补丁+叠层”转向“结构免疫+真替换”）
1. **改码前先过“结构免疫三问”**：① 能否删掉第二事实源？② 能否上收到唯一边界解码器/工具入口？③ 能否让该类 Bug 在构造上不可能发生？
2. **排障先建 2 秒确定性红灯环再猜因**：不靠事后 `prove-red` 替补开工前紧反馈环。
3. **执行真 `Replace, Don't Layer`**：按 Expand → Migrate → Contract 真正消化 Wave 4 遗留的 17,895 LOC `real-react.ts` 双轨套件、31 个 `roundN-*`（7,259 LOC）、4,726 LOC 覆盖率凑数套件与 ~5,300 LOC 散文正则测试，直到“重写内部实现、测试全绿”。
4. **落地 `SCOPE.md` 实测失败准入门**：叫停假设性代码审计猎虫波次，一切新投入必须追溯到真实模型、真实用户或真实运行态失败。

---

## 3. 五阶段可证伪推进蓝图（Phase A → Phase E）

| 阶段 | 核心目标 | 关键动作 | 可证伪完成判据（Exit Criteria） |
|---|---|---|---|
| **Phase A**（立即可动 · 最高置信） | **Eval 行为化 + 拆掉自证闭环 + `T-034` 止血** | ① 修 `organic` 的 4 处 HOW-oracle/答案键（panel 格式、basis `B-003`、explain `sources.json`、H0 `horizon_target`）＋1 处 `plain-summary` 文案错位（不动 `legacy` 与 `PINNED_LEGACY_SHA`）；② 让 per-slice gold 经产品 canonical 入口产出（如 `bsim panel tally --write`），把“canonical-product-path”纳入 `--self-check --track organic`，禁止 gold 手写 oracle 专用文本；③ `check.ts` 默认文本模式同步输出 `deriveGateHints()`；④ `writeBasisProjection` 同步投影 `## Sources`；⑤ 删 `intake/SKILL.md:51` 的 `human/ANSWERS.json` 字面（先验证是否确为诱因）；⑥ 给 `validator` 补清晰 `pev/a/iter-1/PLAN.md` 导航，消灭 6–12 次盲探 `FsError` | `--self-check --track organic` PASS 且 canonical-product-path 也 PASS；同模型 `organic` `repeat=3` 重跑：仍是干净的（无数学不可通过切片），先验证修复后基线至少达到静态复算下界 **10/21 / pass^3 2/7**，**不得把 10/21 当新基线或质量宣称**；`basis-conflicting-margin` 不再因裸错误 `grep` 包源码 |
| **Phase B**（核心架构拐点） | **SDK 风格 Typed Host Tools + Lead 脱 `tool-bash` 原型验证** | 先用极窄垂直切片/原型验证闭集 `bizsim_*` typed host tools 覆盖 Lead 全部 16 项 `bsim` 动词；实测移除/封锁 Lead `tool-bash` 后的 `organic` 全轨表现；验证通过后分批退役 5,079 行静态 Bash 仿真器（彻底落实 `R-060` + `T-032`） | Lead 无裸 `tool-bash` 仍完整跑通核心切片、`outside-case-read` / `source-tree-fishing` 趋近 0，静态 shell 围栏净行数显著下降 |
| **Phase C**（关掉 F2–F4 工厂） | **边界解码原语 + 淘汰 dev-only 手写 YAML + God Files 内部整理** | ① 落地零依赖边界解码模块（拟新增 `decode`）并迁入高频边界；② `checks/gates/pack.ts` 改用真实 YAML 解析器（并核对 `tools/release/market-index.ts`）；③ 高 Churn God Files 按 Divergent Change 拆成 200–600 行私有单元；④ 剩余双写工件单向投影化 | `handwritten-yaml-rewrite` 根除；新代码零宽容强转/吞错；关键热点单文件回到 AI 一次读完区间且公开 Seam 测试全绿 |
| **Phase D**（流程减法 + 测试真 Replace） | **拆减 B 桶表演校验 + 真正消化已定性的测试债** | ① 通过治理变更瘦身 `openspec.ts` 纯表演字段，保留 ~7 项真护产品检查；② Expand-Migrate-Contract 逐批迁出并删除 31 个 `roundN-*`（7,259L）、覆盖率凑数与散文正则套件；对 `tests/helpers/real-react.ts`（279L，11 文件 / 17,895L 使用）与 DSH 原生 `dsh-client-test-runtime` 的关系先做评估、再决定是否收敛，**不预宣布删除**；③ 把 `T-028` 定期退役扫描落成常态动作 | `checks/`+`tests/checks/` 净LOC大幅下降，`gate+toolchain` 新 Bug 占比显著下降；`tests/` 净LOC实质下降（告别 `-0.5%`） |
| **Phase E**（活评测飞轮） | **真模型消融瘦身 + 首次真人 L4 `T-023`** | ① 基于干净高分基线按 `R-062` 对 50.4 KB 提示词/技能与 54 文件 `scaffold/` 做 `--ablate`（`repeat >= 3`）瘦身；② 协调首次真人 `T-023` L4 端到端走查，并将真实走偏样本持续回流 `organic` 活评测集 | 提示词净字节下降且 `pass^3` 无核心回退；拿到首份真实人类签名 L4 走查记录 |

---

## 4. 开工前 Frontier 决策清单（事实已查清，以下 4 项战略决定待人拍板）

1. **决策 1（最大架构杠杆）**：是否批准 **Phase B（SDK 风格 `bizsim_*` Typed Host Tools 替代 Lead 裸 `tool-bash`，验证后退役 5,079 行静态 Bash 仿真器）** 作为本轮核心架构方向？
   - **推荐**：同意。先用 Phase A 拿到干净高分基线，再用最小原型实证无 `tool-bash` 的 Lead 可跑通全流程后，再正式退役围栏代码。
2. **决策 2（Eval 修正边界）**：Phase A 修正 `organic` 轨 5 处 HOW-bug / 语境矛盾时，是否保持 `legacy` 29 条与 `PINNED_LEGACY_SHA` 完全不动？
   - **推荐**：同意。让 `organic` 彻底代表真实行为 WHAT 验收，`legacy` 保持历史锚定零污染。
3. **决策 3（B 桶流程实质减法）**：是否授权在 Phase D 通过正式治理变更**实质拆减 `checks/gates/openspec.ts`（2,156 LOC）中零产品保护价值的模板表演校验**，而非停在第一轮的“只冻结不删减”？
   - **推荐**：同意。保留 ~7 项真护产品的机械门禁，把自产 Bug 占比从 35.4% 压回个位数。
4. **决策 4（`R-003` 分层执行）**：是否同意立刻在不受 `R-003` 约束的 dev-only `checks/gates/pack.ts` 中换用真实 YAML 解析器，同时 `packages/bizsim-pack/` 继续严守 `R-003` 零第三方运行时依赖（用拟新增的零依赖 `decode` 模块治边界校验）？
   - **推荐**：同意。零破坏离线装包契约，且立竿见影消灭近期 6 个 YAML 解析 Bug。

---

## 5. 研究边界与验证记录

- **本轮只读取证范围**：`HEAD` `feaf4a77`；`runtime/evals/2026-12-28-w1-organic-baseline.json`、`runtime/evals/2026-12-28-w2-organic-after.json`（21 trials 的全部报告字段）及代表性 transcript（含 panel T2/T3、basis T2/T3、explain T2/T3、h0 T1、validator T1/T2）；`probes/analyze/defect-families.json`、`_backlog/_archive/escape-stats.json`、盘上 65 张归档 Bug 卡（`BUG-1151..1215`）；`packages/bizsim-pack/{src,scripts,presets,scaffold}`、`checks/gates/{index,pack,openspec}.ts`、`probes/eval/{oracle,organic,fixtures,cases-organic/*}`；以及 `~/mattpocock-skills/`（`_for_coding_agents/06-what-and-eval-not-how/`、`README.md`、`SCOPE.md`、`_faq_on_digest/09..13`）。
- **已执行 / 未执行**：已运行 keyless `pnpm probe:eval -- --self-check --track organic` → `self-check PASS: 7 slices ... evalSetSha=1d2876260729; replay=dsh-web-replay(events=24, turns=1)`（它仍对 §1 的 oracle 矛盾失明）；已运行 `pnpm probe:escape-rate -- --families` 核对 1,195 总量。未改动任何产品源码、测试、`openspec/`、`docs/` 或 `vendor/dsh/`；未新跑 `pnpm test`、`pnpm test:mutants` 或新的真模型 `pnpm probe:eval`。落盘后运行 `pnpm openspec:check`、`pnpm backlog:status` 与 `pnpm verify:fast` 校验研究结构、链接、术语与仓库卫生。
