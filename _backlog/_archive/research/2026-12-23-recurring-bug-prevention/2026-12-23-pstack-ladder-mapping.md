---
topic: recurring-bug-prevention
intent: 把 pstack 04 的五层杠杆、三条反顾忌铁律与六道 eval 纪律逐条映射到本仓既有资产，判定对症、已有或不适用，并标出与本仓既有禁区的冲突
---

# pstack 04 × 本仓资产：逐条映射与判定

> 来源：`_faq_on_digested/04_stop-recurring-agentic-bugs/answer.md`（外部单文件，未做交叉验证；
> 本文只取其**机制形状**，不采其数字）。
> 判定口径：**对症** = 本仓缺且能治本仓已观测到的病；**已有** = 本仓已落地（注明是否更强）；
> **不适用** = 照搬会与本仓约束冲突或收益低于成本。
> 本轮未运行任何门禁或测试；「门禁/CI」标注来自读取接线。

## 1. 五层杠杆

| pstack 层 | 本仓资产 | 判定 | 证据 / 缺口 |
|---|---|---|---|
| **L1** 多布尔改互斥状态机 | 状态用 `TRANSITIONS` / `RUN_TYPES` 表 + `state-sequence-invariants.spec.ts` 的 fast-check PBT | 已有 | `docs/engineering/testing.md:196-214` |
| **L1** 唯一边界解析、内部全信类型 | `src/lib/document.ts` + `md.ts` fail-closed `G1`–`G21`；`paths.ts`/`write.ts` 收口写入 | 已有（更强） | `CHARTER.md:89-94` |
| **L1** 一波迁清并删旧 API | `bug-fix.md` 反漂移三问：删副本 / 上收唯一入口 / 消 fail-open 哨兵 | 已有（prose + review） | `openspec/methods/bug-fix.md:74-77` |
| **L1** 二次熔断打前提 | 无。12-14 研究提出「同族 ≥2 次强升格」，从未落地；family 键带波次前缀，连「同族」都判不出来 | **对症，缺** | `single-agent-harness-borrowing.md:144-148`；本题目 `2026-12-23-ledger-evidence.md` §3 |
| **L2** 报错写成下一步修复指令 | 自写门禁多数达标（`root` / `surface-source` / `coverage-gate` / `complexity` 清理提示 / `no-unknown-casts` prune）；弱项是 `dup` / `lint` 两个工具透传门禁与 `terms`（只引违规行，不给替代词） | 已有，个别弱 | `checks/gates/root.ts:179-182`；`checks/gates/surface-source.ts:44`；`checks/gates/dup.ts:52`；`checks/gates/terms.ts:152` |
| **L2** 只降不升棘轮 | 四本基线 + `baseline-guard` 单向 delta + CI 拉 PR base | 已有 | `checks/quality/baseline-guard.ts:206-405`；`.github/workflows/release-canary.yml:152-163` |
| **L2** 豁免三把锁（原因+到期+审批人） | 行内抑制**全仓禁止**（比 pstack 严）；台账豁免要求 `reason` + `remove`，**无到期日、无 owner**；唯一活债是裸数字 | 部分已有，缺两把锁 | `checks/gates/static-shapes.ts:152-184`；`checks/quality/coverage-gate.ts:17-30`；`checks/quality/complexity-budget.json` |
| **L2** 真红→真绿 + 删掉冗余文字 | `prove-red` 真反向补丁 + 标题级失败匹配（强）；`gate-red-proofs` 每门禁一条红证（只验标题存在、从不执行）；**「删掉冗余文档句」零机械落点** | 红绿已有；**减法缺** | `tools/backlog/prove-red.ts:246-343`；`checks/quality/gate-red-proofs.ts:39-46`；`docs/engineering/testing.md:165-168` |
| **L3** 冷启动 Agent 的五件套 | Launch（`gui.sh --verify` 要求 page 200 + workspace 一致）/ Doctor（零写调用）/ Drive（真实页面 + 真实回合）/ Evidence（报告另存 dated 副本，不被后一次运行覆盖）齐；**Cleanup 不断言证据存活** | 大部分已有 | `tools/dev/gui.sh:477-485,625-648,855-861`；`probes/e2e/report.ts:61-78` |
| **L3** Feature Map + 严禁削弱断言凑绿 | `docs/engineering/surfaces.md` 是维护面注册表 + 一次目录迁移的陷阱记录（`:222-250`），**不是按用户场景组织的特性图**（本题目之外全仓 `Gotcha` 零命中）；「不弱化断言」有 prose + 基线门禁，但**断言体与删测试无任何检测**（测试普查已退役且禁止复活） | 部分已有 | `docs/engineering/surfaces.md:222-250`；`docs/engineering/testing.md:276`；`checks/gates/hygiene.ts:273-274` |
| **L4** 盲测行为 Eval | `repeat>=3`、`pass@k`/`pass^k`、No-op 必失败 + Gold 必通过、over-refusal 反例、metamorphic 变体、全确定性 oracle（无 judge） | 约一半已有（纪律比 pstack 严） | `probes/eval/stats.ts:67-82,131-149`；`probes/eval/run.ts:594-628`；`probes/eval/oracle.ts:770-850` |
| **L4** 落地前置（prompt 改动必须过 eval） | **无**。`presets/`/`skills/` 改动只路由到 `pack` 档静态门禁；唯一硬门禁是字节快照 | **对症，缺** | `tools/dev/lane-router.ts:127`；`checks/gates/surface-source.ts:28-46` |
| **L5** 规则↔强制器对照表 | `CHARTER.md` 是弱化版（17 条 Invariant/Owner/Detector/Anti-pattern/Limit），但**没有「强制器 = 无」这一列**，也没有升维/删除铁律；`process.ts` 不校验 detector 是否真实存在 | **对症，缺关键一列** | `CHARTER.md:5,9-131`；`checks/gates/process.ts:100-141` |
| **L5** A/B/C 盲测消融砍文档 | 无。模型可见资产仅 2,275 行 | **暂不适用**（收益低于机制成本） | 本题目 `2026-12-23-ledger-evidence.md` §5 |

## 2. 三条反顾忌铁律

| 铁律 | 判定 | 理由 |
|---|---|---|
| ① 强制自证降级（落到 L5 必须逐层写出为何 L1–L4 行不通） | **对症，缺** | 本仓 `L0–L4` 是**验收面**（`evaluation.md:16-23`），不是沉淀层；`testing.md:151` 的降级序只管测试缝；没有任何地方要求为「选了更软的一层」写理由。落地时**必须换名**，否则与验收面混淆 |
| ② 二次熔断打前提 | **对症，缺** | 见 §1 L1 行。补充：本仓 `bug-fix.md:43` 已要求每张卡写 `falsifier`，但那是**单卡证伪**（反向补丁），不是**前提证伪** |
| ③ 双轨分治（确定性 → L1–L3，概率 → L4） | **对症，但方向要反过来用** | 243 张在盘卡 88% 的修复落在产品确定性代码、只有 5 张碰模型可见资产 → 本仓已经「不用 prompt 补代码洞」；真正缺的是**反向**：概率轨道从未被系统猎过，也没有强制检测 |

## 3. L4 六道纪律

| 纪律 | 判定 | 证据 / 缺口 |
|---|---|---|
| ① 禁考场词 | **不必照搬** | 目录就叫 `probes/eval`、命令叫 `pnpm probe:eval`；实测 23 个 `case.json` 的候选可见 `prompt`/`initialFiles` 无元词（仅 4 条含普通英文 pass/fail）。把纪律收窄成「候选可见输入不得含元词」即可，不要为此搬目录 |
| ② 预注册门槛 + 负向控制 | 负向控制**已有且更强**；预注册**缺** | `run.ts:594-628`（No-op/Gold）、`oracle.ts:770-850`（5 个反向用例）、2 条 over-refusal 反例、3 条 metamorphic 变体；`stats.ts:459-467` 只挡核心翻转与 metamorphic 分歧，**没有晋级线**，且 `conditionalNfr` 算了不比较 |
| ③ `pass^k` + 方差（噪声内判 inconclusive） | `pass^k` **已有**；方差**缺** | `stats.ts:35-82`；`grep -niE "variance|bootstrap|wilson|inconclusive|noise"` 在 `probes/eval/*.ts` 零命中；n=3 时点估计近乎二值 |
| ④ 确定性探针先于裁判 | **已有且更强** | oracle 全确定性（`Rc`/`Mb`/Minefield/ECG + 真 `runGates`）；`grep judge run.ts` 零命中 |
| ⑤ 异厂商盲评 + A/B 互换 | **不适用（不要补）** | 没有 judge 实现；`stats.ts:113-148` 只是为未实现的东西守门；`R-054` 已禁止同族 LLM judge 当 ship gate；12-14 引用的上游证据显示「新鲜上下文有收益、跨厂商换模型无额外增益」 |
| ⑥ 审计原始 transcript，不听自述 | **部分已有** | 判分读真实 events + 快照（不是自述），但 trial 目录在 `finally` 里 `rmSync`（`run.ts:804-806`），报告只留派生字段（`run.ts:931-943`）→ **失败样本事后不可复核** |

## 4. 流程与治理件

| pstack 件 | 判定 | 证据 / 缺口 |
|---|---|---|
| 短视 Agent 公理 | **缺** | 全仓无此公理。`openspec/rejected/README.md:38` 的 trap test 只约束 rejected 条目准入；`triggers.md` 只把「fresh agent 还会不会踩」当**触发条件** |
| 独立破壁验收（干净会话、只报不改、必须附可复现命令、`no verified findings` 合法） | **部分已有，方向相反** | 真门禁：guarded seam 必须 `review: user` 或 `reviewer: subagent:<id>`（`tools/backlog/card.ts:572-577`）；`已修` 的 `review_note` 必须含 `prove-red`/`RED`/`GREEN`（`tools/backlog/move.ts:450-452`，**字符串校验，CI 不执行**）。但 `bug-fix.md:134-136` 把评审制度化为「≤20 min、抽样 3–5 张、评审期间不重跑全套」，`closeout.ts:313-318` 只要一个 VERDICT 行 |
| 错误类编组（先归并再修） | **部分已有** | `bug-fix.md:48-63` 要求 cluster = 一个契约族并对最分歧成员证伪；但 `修复编组` **不在** `openspec.ts:1785-1787` 的必需节列表里，`move.ts` 只在作者自报 cluster 时才校验 family |
| 日落 / 减法 | **部分已有（只作用于文件）** | 有：行数预算（`process.ts:127-141`）、门禁总数冻结 32（`local-gates.test.ts:132`）、退役台账禁止复活（`hygiene.ts:273-274`）、`rejected` 35 KB 硬顶、`triggers.md` 生命周期、`dev-loop.md:185-192` 的 warrant/refute + Stress-test & Strip（prose）。缺：任何到期日、任何强制删除、任何规则层递减预算；`T-028` 弃用清扫是无人执行的 trigger |

## 5. 与本仓既有禁区的冲突检查

| 候选机制 | 冲突点 | 结论 |
|---|---|---|
| 再加一道元门禁 | `GATE_LIST <= 32` 冻结；12-05 与 12-14 两份研究都判「再加元门禁/流程字段负 ROI」 | **禁止**。新机制必须做成「卡/变更的必答判定题 + 归档校验」或「现有门禁谓词收紧」 |
| 把 `probe:escape-rate` 升成门禁 | 12-02 判「把探针升成 gate」是反模式；`probes/analyze` 明确是 controlled observation | **禁止**。要改的是消费点（开卡/归档/评审必答），不是探针地位 |
| 新增流程字段（再开一张表） | `post-ux-escape-autopsy.md:110`：「停止再新增仓库流程/文档/账本类的元门禁或模板字段」；12-14：「31 张卡 100% 合规已证明'记录'不是瓶颈」 | **禁止新增台账**。只允许「判定题」（升格/不升格 + 一句理由）与既有字段的语义修正 |
| 异厂商盲评 / LLM judge | `R-054`；`agent-eval-and-harness.md` 禁止同族自评当阻塞门禁；无 judge 实现 | **不做** |
| pstack 的 L1–L5 词汇 | 本仓 `L0–L4` 已是验收面（`evaluation.md:16-23`） | **落地必须换名**并在 `docs/glossary.md` 登记，否则一定混淆 |
| 破壁验收加到每个 change | 与活跃研究 `batch-bug-fix-velocity` 的结论（实现 25% / 收尾 75%）直接冲突 | **只加在熔断类与 guarded seam 上**，并计入收尾预算 |
| A/B/C 文档消融 | 模型可见资产仅 2,275 行 | **暂不做**；先做规则层减法 |
