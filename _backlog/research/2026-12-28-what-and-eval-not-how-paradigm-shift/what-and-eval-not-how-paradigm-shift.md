---
topic: what-and-eval-not-how-paradigm-shift
intent: 对照 ~/mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how 与 Matt Pocock 完整技能源码，整合 HEAD（252bcdd9）全仓 AST/门禁/测试/vendor/dsh 法医审计与 7 份真模型 transcript 尸检，给出自主决断的 7 项长期架构决策、4 波推进蓝图与唯二受保护战略分叉；只研究定案，待确认即启 Wave 1
---

# 06-what-and-eval-not-how 思想采纳与本仓质量范式重构（V2 深度研究版）

> 边界：本版为二轮全仓源码 + 7 份真模型 transcript + Matt 上游 `docs/` 深挖后的高置信度研究定稿（研究题仍保持 `调研中`，尚未改写任何产品代码、测试、`openspec/`、`docs/` 或 `vendor/dsh/`）。
> 配套一手证据：
> - 全仓 AST / 门禁 / 测试 / `vendor/dsh` 法医台账与完整映射：[2026-12-28-repo-diagnosis-and-06-mapping.md](2026-12-28-repo-diagnosis-and-06-mapping.md)
> - `2026-12-27` 首次真模型 `organic` eval 逐工具调用尸检：[2026-12-28-live-eval-transcript-autopsy.md](2026-12-28-live-eval-transcript-autopsy.md)

## 0. 一句话结论与 V1 → V2 四项关键纠偏

**这不是“再加第 33 道门禁或再填几张表”的小修小补。** 二轮深挖让我把 V1 里原本模糊甚至粗糙的四处判断全部校准到了精确的 `file:line` 与根因比例，也让我获得了真正推进长期改造的自信：

| # | V1 的粗略直觉 | V2 实证纠偏（真相比直觉清晰十倍） |
|---|---|---|
| **1** | “282/443 个测试直连 `src/` 都是坏测试” | **错。** 全仓 443 个 TS/TSX 测试（141,977 行）里，**50.0%（70,941 行）是高价值真公开入口 + 纯内核 Seam 测试**；真正有毒的叠层债是 **29.3%（41,543 行）**，其中最大单笔毒债是 **20 个篡改 React 19 私有内部属性的假 React 套件（22,023 行，含 3 个 helper）**——我们在接入真 `@deepseek-ai/dsh-client-test-runtime` 之后**从未删掉它们**。 |
| **2** | “90K 行元机器全都是官僚浪费” | **不准确。** 85,663 行元机器中，**51,458 行（60.1%，18/32 门禁，含 1,349 行的 `document-only.ts`）是保护真实产品不变量的硬护栏**，必须保住；真正该冻结瘦身的是 **34,205 行纯流程/文档/Backlog 自治理（39.9%，14/32 门禁）**——仅这一块就已是产品 `src/`（67,905 行）的 **50.4%**、纯推演数学内核（3,753 行）的 **9.1 倍**。 |
| **3** | “`src/lib/` 38 文件循环依赖是难啃大泥球” | **惊喜反转。** 整个 38 文件 value SCC 仅由 **1 条回边**造成：`packages/bizsim-pack/src/lib/state.ts:3`（`import { deriveCompass } from './navigation.ts'`，仅 2 处调用）。**剪断这一条边，38 文件大环瞬间坍缩成一个 2 文件小环！** 顶层 `lib → host/cockpit` 反向边也只有 **4 条 / 2 个文件**。 |
| **4** | “`2026-12-27` `organic` eval 9.5% 通过率主要是模型拉胯” | **复合炸雷。** 逐行读完 7 份 transcript 后证实，它是 **5 项评测基建/夹具/Oracle 自相矛盾（Disease A）**（如 `probes/eval/run.ts:494` 把 validator 绑成只读视图锁死 `skill`+`write`、eval 注入 `<repo>/vendor/dsh` 路径诱捕模型、45s 硬超时、`--self-check` 只测零工具 smoke 全程失明）与 **3 项真产品/提示词缺陷（Disease B）**（简单问答 19 步官僚机器人、缺失 `basis.json` schema 导致 16–25 步迷宫空转、散文禁令 3/3 失效全靠宿主硬围栏）叠加爆发的结果。 |

---

## 1. 根因总账：为什么 68 天会漏出 1,195 个 Bug

四根支柱互为因果，把团队拖进了高产却低复利的内循环：

1. **产品内核被外围手写解析器与 Markdown-as-DB 淹没**：`packages/bizsim-pack/src/` 67,905 行里，**纯推演数学/方法内核仅 12 文件 / 3,753 行（5.5%）**；而 **14.1%（9,600 行）是手写解析器**、**23.0%（15,611 行）是 Markdown-as-DB 门禁/渲染/账本/轨迹**。其背后有两大源头：① **真实宿主缺口**（`vendor/dsh` OS 沙箱无子路径只读保护 `T-032`，迫使静态 shell/tool 围栏从 `R-060` 承诺的 4,150 行继续膨胀 +929 行到 **5,079 行**）；② **`R-003` 零运行时依赖教条**（迫使手写 YAML/PDF/OOXML/ZIP/TAR/JSONL 解析器 **~4,800+ 行**，直接催生全史 Top 缺陷族 `host-grammar-parsegap`、`hostile-format-heuristic-parse`、`handwritten-yaml-rewrite`、`loose-value-coercion`）。
2. **流程把重型机械锁在了“文字合规”，放跑了“左端定 Seam/Schema 与右端双轴代码质量”**：34,205 行 B 桶自治理机器制造了全史第 3 大 Bug 落点（`tests/checks/` 145 个）；最近 65 个 Bug（`BUG-1151..1215`）里 **35.4%** 来自 `gate`/`toolchain`，真实 `runtime`/`e2e` 仅 **4.6%**。`checks/gates/openspec.ts`（2,154 行）真正护产品的检查仅约 7 项，而 `design.md` 的 `Guard Decision Table`、`UI/UX Contract` 和 `tasks.md` 的 `Sighting` 都是 **0% 机械门控**。同时，单通道 `Blocker-Only` 评审放任 12 Fowler 坏味道堆积，且 `R-050` 的事后 `prove-red` 没搭配 Matt“开工前 2 秒必红环 + 缺好 Seam 时拒绝写浅测试”的纪律。
3. **测试范式“只叠不换”（Layer, Don't Replace）**：接了真 `dsh-client-test-runtime` 却留着 **22,023 行假 React 猴子补丁**；建了领域套件却叠了 **32 个 `roundN-*` 波次倾倒文件（7,658 行）**；V8 覆盖率都已停用，仍留着 **7,519 行覆盖率凑数/私有 helper 套件**和 **5,300 行散文正则测试**。
4. **智能体质量闭环假绿断链（Layer 3 失明 + 提示词过度过程化）**：无密钥 `--self-check` 回放手写 `gold.events` + 零工具 smoke，5 项 Disease-A 缺陷全漏；`lead` + skills（51.1 KB）充斥过程式 HOW 与否定禁令，却漏掉 `basis.json` schema，把简单词汇问答扭成 19 步官僚机器人；`T-023` 真人 L4 走查至今 `not collected`。

---

## 2. 架构师自主决断（7 项长期正确、无需再甩给用户拍板的工程决定）

按你的指示，常规工程与架构判断由我基于一手证据直接做主，不再拿五道选择题浪费你的注意力：

1. **D1 · 切换质量北极星**：立即停止新一轮纯静态/代码审计猎虫波次（告别 162 卡/天的自转内循环）；以 **真实模型 `organic` Eval + 首次真人 `T-023` L4 走查**作为后续所有投入的第一排序依据（符合 Matt `SCOPE.md` “实测失败驱动”原则）。
2. **D2 · 先清 Disease A 再建基线 + 无 Key 显式阻塞**：动手改产品 Prompt 之前，先修复全部 5 项评测基建/夹具/Oracle 自相矛盾缺陷，补上 `--self-check` 真实工具调用 smoke，实跑拿到第一份干净的真模型基线。同时将模型可见资产改动的“允许填 `未执行`”收紧为 **No-Key 显式阻塞 + 一键复跑命令 + 极简人工抽验清单**（CI 无密钥仍 skip，严守 `R-054`）。
3. **D3 · 用真实 Transcript 治产品智能体体验，再做消融版 `Cut the How`**：先修轻问答无条件重路由（消灭 19 步官僚机器人）、补齐 `basis.json` 机器可读 schema 引导与 `panel tally` 清晰收口（终结 `T-034` 迷宫空转）、用宿主读围栏替代越界散文禁令；干净基线到位后，严格按 `R-062` 用 `--track organic --ablate`（`repeat >= 3`）执行真正的 `Stress-test & Strip`。
4. **D4 · 最小手术破环深化，守死 `R-060` 停止扩写 Bash 模拟器**：直接剪断 `packages/bizsim-pack/src/lib/state.ts:3 -> navigation.ts` 这 1 条边坍缩 38 文件 value SCC，清理 `lib → host/cockpit` 4 条反向边，决策 `src/lib/brief.ts` 假门面（收口或删注释），收敛 `shell.ts -> egress.ts` 剩余 8 导出；**守住 `R-060` 红线，不再为动态 Bash 写法无限堆解析分支**。
5. **D5 · 冻结 B 桶扩张，重塑“左对齐 + 右双轴”轻量流程**：保住 18 道 A 桶产品护栏，`GATE_LIST <= 32` 绝不破顶，冻结 B 桶（`checks/`/`tools/`/`tests/checks/` 中纯流程部分）净增量。把 `tools/openspec/closeout.ts` 的 `renderReviewPacket` 升级为 **单轮 Fresh-Context 双轴隔离审查**（Spec 轴 vs Standards + 12 Fowler 坏味道，<400 词/轴，分栏不合并，逐条验引、修实即停防死循环）；左端补齐 Frontier 清空 + 易变 Schema 原型先行 + 写码前 1 个预约定 Seam（附 1 行权衡），并盘点删减 `openspec` 纯表演字段。
6. **D6 · 测试严格执行 `Replace, Don't Layer`**：即日起禁止新增 `round<N>-*` 波次命名测试文件；新测试必须通过“重写内部实现不碎”的公开 Seam 试金石，排障先造 2 秒确定性必红环（不拿事后 `prove-red` 替代）。用 **Expand → Migrate → Contract** 分批退役 **22,023 行假 React 猴子补丁**（删除 `tests/helpers/client-hooks.ts`）、**5,300 行散文正则**与 **32 个 `roundN-*` 文件**（把有价值的独有断言并入对应领域公开 Seam 后整文件删除）。
7. **D7 · 保留本仓强项、主动避开 Matt 6 项上游局限**：保住 `baseline-guard`、`charter-detectors`、`Delivery Record.删除项`、`dsh-llm-replay`、`BigInt pass^k` / `Fisher INCONCLUSIVE` / raw transcript 留存与 `pnpm wt` 隔离体系；**不照搬** Matt 的 `modules-root` 目录规范、独立 tracker 插件流程、无限循环重审、无自动化 Eval 盲区，也不把无校准/同族 LLM Judge 塞进阻塞门禁（`R-054`）。

---

## 3. 长期四波推进蓝图（Wave 1 → Wave 4，按复利杠杆排序）

每波严格串行、一个活跃 OpenSpec 变更到底，每波完成后都能看到可度量的净改善（**删掉代码/假绿，而非叠加新流程**）：

| 波次 | 主题 | 具体交付物（全部可验证） | 预期根本改善 |
|---|---|---|---|
| **Wave 1**（立即可动 · 最高置信） | **Eval Layer 2/3 止血与首份干净真模型基线** | ① 修 `probes/eval/run.ts:494`（非 lead 评测角色不标 `mode: 'view'`）；② Eval 禁 `harness-dev-context` 源码路径泄露；③ 调高合理默认 `timeoutMs`；④ 修 `organic-explain-runway-number`（phase/skill 一致）与 `organic-h0-missing-horizon`（prompt/写集一致）夹具矛盾；⑤ 修 `trajectory-diagnose.ts` 对 `2>/dev/null` 与 `runs/_run-settings.json` 的误报；⑥ `--self-check` 增加真实 `validator` 工具调用（`skill`+`write`）smoke；⑦ 实跑一轮真模型 `organic` eval 留存基线 | 把“假绿 + 失明”彻底拧回“真红真绿 + 真实可信基线” |
| **Wave 2** | **产品智能体体验重构与消融版 `Cut the How`** | ① 修正 Lead 对纯问答/摘要的无条件重路由（消除 14–19 步官僚机器人）；② 补全 `basis.json` 机器可读 schema / `bsim` 引导与 `panel tally` 收口（终结 `T-034` 迷宫空转）；③ 用宿主围栏兜住越界读取；④ `--track organic --ablate`（`repeat >= 3`，`R-062`）做第一轮 Prompt/Skill 消融瘦身；⑤ 输出极简人工抽验清单并排期首次 `T-023` 真人 L4 走查 | 真正抬升 BizSim 核心 AI 产品的 `pass^3` 与真实体感，提示词开始净变短 |
| **Wave 3** | **硬功夫单刀破环深化 + 流程左右重塑** | ① 切断 `packages/bizsim-pack/src/lib/state.ts:3 -> navigation.ts`（38 文件 value SCC 坍缩为 2 文件）+ 清 `lib → host/cockpit` 4 条反向边 + 决断 `brief.ts` 门面 + 收清 `shell.ts -> egress.ts` 剩余 8 导出（严守 `R-060` 不再膨胀 bash 解析器）；② 升级 `closeout --review-packet` 为单轮 Fresh-Context 双轴隔离审查（Spec vs Standards + 12 Fowler 坏味道）；③ 落地左端 Frontier/Seam 约定、精简 OpenSpec 纯表演字段，并补入模型可见资产 No-Key 显式阻塞规则 | 产品结构摩擦与评审漏坏味道问题从根部消解，B 桶官僚停止生长 |
| **Wave 4** | **测试资产大瘦身（`Replace, Don't Layer`）** | 按热度分批用 Expand → Migrate → Contract：① 退役 20 个假 React 猴子补丁套件（删 `tests/helpers/client-hooks.ts` 等，缺口补进真 `dsh-whole-client-*.vitest.ts` / `dom-replay.ts`）；② 将 32 个 `roundN-*` 波次文件与独有断言收口回对应领域公开 Seam 后删除；③ 把 5,300 行散文正则测试收窄为结构/YAML/标识符契约（行为归 L3.5 Eval）；④ 清理无真实行为增量的覆盖率凑数测试 | 删除 **2–3 万行脆测沉渣**，实现“改内部实现测试全绿”，大幅降低维护与修 bug 成本 |

> 注：Wave 1 另附带一个超低风险小顺手项——`tools/release/market-index.ts`（221 行）位于不受 `R-003` 约束的 `tools/` 内，后续碰发布工具时顺手核查是否直接复用 `vendor/dsh` 的 `@deepseek-ai/dsh-plugin-market-index`。

---

## 4. 唯二留待长期战略层（`class: protected`）的分叉——**不阻塞 Wave 1–4**

日常工程决策我已全部自行拍板；只有以下两处触碰现有宪章/受保护 `R-NNN` 边界，**不阻塞 Wave 1–4 开工**，留到触及该边界时再正式立 `class: protected` 变更请人签名：

1. **Fork A · `R-003`（零第三方运行时依赖教条）vs 自建 4,800+ 行解析器虫窝**：
   - Wave 1–4 全程严守 `R-003`；但长远看，宿主 `vendor/dsh` 已经自带 `fflate`、`tar`、`yaml`、`dsh-config-editor`、`dsh-session-format`，继续自维护手写 YAML/ZIP/TAR/JSONL/PDF 解析器是高发 Bug 的制度性根源。未来若宿主版本升级或重新审视独立离线装包边界，可评估通过 `class: protected` 有限度开放 `peerDependencies` 复用宿主公共包。
2. **Fork B · `R-050`（每卡必交 `prove-red`）vs “缺 Seam 拒绝写浅测试”**：
   - 遇到无好 Seam 的跨层缺陷时，现行刚性容易逼迫作者在私有函数上凑一个浅测试交差。未来可评估在 `class: protected` 审查下允许“先立深化 Seam 变更，再在公开 Seam 补红绿回归”，避免制造新的耦合测试债。
3. **另注（非决策分叉，属物理前提）**：**`T-023` L4 真人端到端走查**按 `CHARTER.md` §6 必须由真人参与，任何 Agent 都不得替代。

---

## 5. 本轮研究边界与验证记录

- **只读取证范围**：`HEAD` `252bcdd9` 下的 TypeScript AST 导入图与 SCC 计算、443 个测试文件与 301 个元机器文件分类统计、`vendor/dsh` 443 包原生能力只读对照、`openspec/rejected/*.md` 与 `checks/gates/openspec.ts` 源码审计、三份本地 `runtime/evals/` 报告与 7 份原始 transcript 逐行尸检，以及 `~/mattpocock-skills/` 全套 `01`–`06`、上游 `skills/` 与 `~/mattpocock-skills/docs/engineering/` 局限实读。
- **未执行项**：本轮未修改任何产品源码、测试、`openspec/`、`docs/` 或 `vendor/dsh/`，未运行 `pnpm test`、完整 `pnpm verify`、`pnpm test:mutants` 或新的真模型 `pnpm probe:eval`；写完研究文档后仅运行 `pnpm openspec:check`、`pnpm verify:fast` 与 `pnpm backlog:status` 校验格式、链接与卫生规则。
