---
topic: recurring-bug-prevention
intent: 回答「历次防漏沉淀为何收效有限」，把 pstack 04 的五层杠杆与反顾忌闸门逐条映射到本仓既有资产，给出对症、已有、不适用三类判定与落地形状；只研究，不建卡、不授权实现
---

# 复发缺陷防漏：为什么沉淀总停在文字层，以及这次该换哪个单位

> 边界：本文只做判定，不授权实现、不建卡。计数与命令见
> [2026-12-23-ledger-evidence.md](2026-12-23-ledger-evidence.md)；pstack 逐条映射见
> [2026-12-23-pstack-ladder-mapping.md](2026-12-23-pstack-ladder-mapping.md)。
> 本轮**未运行任何门禁或测试**，全部结论来自只读读取与 git 计数。

## 0. 一句话

本仓不缺 pstack 04 说的那套硬杠杆——L2 的棘轮、红绿硬证、豁免纪律、L3 的真入口驱动、
L4 的 `pass^k` 与负向控制，我们多数已经落地，有几项比 pstack 更严。
**缺的是强制使用杠杆的那个机械件**：沉淀单位仍是「波次」而不是「缺陷类」，门禁自证的是
活性而不是覆盖，账本只报告不决定，减法只作用于文件不作用于规则，概率轨道没有任何强制信号。
于是每一轮「防漏」都落在**被裁决方自己能满足的记录、字段与门禁**上——而这些恰好无法度量检测力。

**边界**：以上是从已逃逸缺陷的记录里读出的结构性诊断，不是因果证明。243 张归档卡只覆盖逃出来的
缺陷，没有拦截率或未捕获样本的分母；R1 的跨日机制归并也是人工判读（可直接核对的是
BUG-910→BUG-981、BUG-928→BUG-1016 两对），不是测量。

## 1. 先说清楚：这不是第五份「测试策略」研究

`2026-12-02-prior-art.md:96` 写过一句很硬的话：「**不要**再开一个"测试策略"研究题；本仓已经有
四份，结论互相覆盖。」这句必须正面回应，否则本题目同样会变成第五份互相覆盖的结论。

本题目与那四份的区别在于问的不是「该建什么资产」，而是**「为什么已经建好的资产没有变成下一波的
默认约束」**。仓内自己的诊断早已到位：

- `2026-12-02-prior-art.md:29`：「问题不是'研究没做'，是**研究的产物没有变成下一波的默认资产**。」
- `2026-12-13-closing-cost-root-cause.md:85`：「历次修复都在流程内部修流程：加守卫测试、升缓存 key、
  加 gate、归档卡。四条根因都没被触碰，所以每轮修复只是把下一个同类故障推后。」
- `post-ux-escape-autopsy.md:78`：「**软约束在高压迭代下必然 24 小时退化**」——`defect-family-loop`
  次日的 123 张卡即 100% `family: none`。

所以本题目要交付的不是又一份资产清单，而是**一条把结论变成默认约束的机械路径**，以及它与既有禁区
（`R-050`/`R-053`/`R-054`/`R-057`/`R-061`、`GATE_LIST <= 32` 冻结）的冲突检查。

## 2. pstack 04 的骨架（一屏版）

来源：`_faq_on_digested/04_stop-recurring-agentic-bugs/answer.md`（外部材料，只读引用）。

- **四个陷阱**：局部止血（下游加守卫藏 bug）、只修单点不归类、前提错了还在打补丁、
  「文档/测试/流程/门禁」一锅问导致端水敷衍。
- **五层杠杆（硬 → 软）**：L1 架构与边界重切 → L2 类型/Lint/运行时硬门 → L3 行为测试与真实驱动
  → L4 盲测行为 Eval（概率轨道专属）→ L5 Prompt/Skill/规则文档（最末位）。
- **三条反顾忌铁律**：① 强制自证降级（想落到 L5 必须逐层写出为何 L1–L4 行不通）；
  ② 二次熔断打前提（同前提修 ≥2 次仍复发，禁止第 3 个补丁，必须证伪前提后重切）；
  ③ 双轨分治（确定性错锁 L1–L3，概率错锁 L4，绝不用 prompt 补代码洞）。
- **L4 六道防作弊纪律**：禁考场词、预注册门槛 + 负向控制、`pass^k` 与方差（噪声内判 inconclusive）、
  确定性探针先于裁判、异厂商盲评 + A/B 互换、审计原始 transcript。
- **L5 减法**：规则↔强制器对照表（强制手段为「无」的规则再次翻车必须升维；被架构消灭的规则直接删）；
  A/B/C 盲测消融砍文档；另开干净会话做只报告不改代码的破壁验收。

## 3. 本仓已有的硬资产（不要重造）

| pstack 层 | 本仓资产 | 强度 | 证据 |
|---|---|---|---|
| L1 | 单一状态写者、fail-closed 文档语法（`G1`–`G21`）、唯一入口解析、`bug-fix.md` 三个反漂移问题（删副本/上收唯一入口/消 fail-open 哨兵） | 合同 + 门禁 | `CHARTER.md:14-20,89-94`；`openspec/methods/bug-fix.md:74-77` |
| L2 棘轮 | coverage / mutants / complexity / lint-ruleset 四本基线，delta 单向比对，CI 拉 PR base | 门禁 + CI | `checks/quality/baseline-guard.ts:206-405`；`.github/workflows/release-canary.yml:152-163` |
| L2 豁免 | **行内抑制全仓禁止**（`@ts-ignore`/`oxlint-disable`/`v8 ignore`/`jscpd:ignore` 一律红）；豁免必须进台账并写 `reason` + `remove` | 门禁（本仓比 pstack 更严） | `checks/gates/static-shapes.ts:152-184`；`checks/quality/coverage-gate.ts:17-30` |
| L2 报错指路 | 自写门禁多数直接给出修复命令或正确替代（`root`/`surface-source`/`complexity`/`coverage-gate` 等） | 门禁 | `checks/gates/root.ts:179-182`；`checks/gates/surface-source.ts:44`；`checks/quality/coverage-gate.ts:139-141` |
| L2 真红真绿 | `pnpm backlog:prove-red`：真反向补丁 + 标题级失败匹配 + 干净树 GREEN；`gate-red-proofs.json` 每门禁一条红证 | 归档时字符串校验（**CI 从不执行**） | `tools/backlog/prove-red.ts:246-343`；`checks/quality/gate-red-proofs.ts:52-112` |
| L3 真入口 | 五件套基本齐：Launch 就绪判据是真服务（`gui.sh --verify` 校验 page 200 + workspace 一致）、Doctor 零写调用、Drive 真实页面 + 真实回合、Evidence 报告另存 dated 副本不被覆盖、Cleanup 拒杀非自有端口 | 工具 + 部分门禁 | `tools/dev/gui.sh:477-485,625-648,855-861`；`probes/e2e/report.ts:61-78` |
| L3 降级纪律 | 「explore at the top, demote the defense」+ 选层理由 + 台阶必须写进 Delivery Record | 评审 + 部分门禁 | `docs/engineering/testing.md:146-161` |
| L4 | `repeat >= 3` 强制、`pass@k`/`pass^k` 精确无偏估计、No-op 必失败 + Gold 必通过、2 条 over-refusal 反例、3 条 metamorphic 变体、oracle 自检、全确定性 oracle（无 judge） | 政策 + keyless 自检 | `probes/eval/stats.ts:67-82,131-149`；`probes/eval/oracle.ts:770-850`；`probes/eval/run.ts:594-628` |
| 减法 | 行数预算（`AGENTS.md` 100 / `CHARTER.md` 135 / `bug-fix.md` 260 …）、门禁总数冻结 32、已退役台账禁止复活、`openspec/rejected` 35 KB 硬顶、`triggers.md` 生命周期 | 门禁（**只作用于文件与计数**） | `checks/gates/process.ts:127-141`；`tests/checks/verify/local-gates.test.ts:132`；`checks/gates/hygiene.ts:273-274` |

## 4. 为什么做了效果有限：五条结构性根因

### R1 沉淀单位是「波次」，跨波次复发在结构上不可见

**命题**：缺陷类（mistake class）没有稳定标识，因此「同一类第 N 次漏网」既不能被统计，也不能被门禁拦。
（下面跨波的机制归并是人工判读，不是自动测量——可直接核对的是那两对样本。）

**证据**（243 张在盘卡，BUG-878..1129，`opened` 2026-12-21..23）：

- 44 个 family 值中 42 个以 `round<N>-` 开头，覆盖 201/243 张卡；38 张 `none`；只有 4 张用了
  `placeholder-field-semantics` 这种与波次无关的名字。
- **没有任何具名 family 跨两个日期**（唯一跨日的是 `none`）。
- 「复发」二字在 243 张卡里出现 **0** 次；「同类」10 次（9 张卡）。复发按规矩被记成**新卡 + 引用旧 id**
  （`_backlog/bugs/README.md`：「a regression is a new bug referencing the old one」），196/243 张卡
  正文引用了别的 BUG id。
- 永久回归同样按波次归档：**103 张卡的回归落在 16 个 `roundN-` 命名的测试文件里**
  （`round7-gates-and-unit.spec.ts` 16 张、`round4-field-semantics.spec.ts` 16 张、
  `round7-cli-truth.e2e.ts` 14 张 …）。文件系统上看不出「同一条规则的第 N 次漏网」。
- 但**跨日期同机制是真实存在的**，只是被命名切碎了（去掉 `roundN-` 前缀后按机制聚合）：

  | 机制 | 卡数 | 跨的日期 |
  |---|---:|---|
  | 「同一条规则有第二个 owner，各自实现」（case truth） | 43 | round2(14, 12-21) + round3(29, 12-21) |
  | shell/bash 守卫与真 bash 的 parsegap | 20 | round3(7, 12-21) + round6(9, 12-23) + round7(4, 12-23) |
  | 不可信输入解析边界（正则回溯 / 无预算上界） | 18 | round3(10, 12-21) + round6 pdf(4, 12-23) + round6 ooxml(4, 12-23) |
  | gate 占位符 / 列查找（共享谓词逐调用点自愿采用） | 9 | round4(4, 12-22) + round6(5, 12-23) |

  两条跨日期样本可直接核对：shell 守卫 `BUG-910`（12-21，`round3-shell-guard-bash-semantics`）与
  `BUG-981`（12-23，`round6-shell-guard-parsegap`）根因同为「手写 tokenizer 与真 bash 不一致」；
  PDF 解析 `BUG-928`（12-21，`round3-untrusted-parser-bounds`）与 `BUG-1016`（12-23，
  `round6-pdf-parser-bounds`）根因同为「未闭合结构导致正则回溯至末尾」。

**反证与边界**：`_backlog/AGENTS.md` 定义 family = `<rule-slug>`，`bug-fix.md:50-51` 定义 cluster =
「one contract family」。所以波次前缀不是设计意图，而是**命名违例**——它恰好让跨波次聚合失效。
另外 family 机制本身已经部分修复：`tools/backlog/move.ts:286-289` 现在要求 cluster 卡在 `修就绪`
必须填非 `none` 的 family。缺的不是字段，是**键的稳定性**与**消费它的那条规则**。

### R2 门禁自证的是「活性」，不是「覆盖」

**命题**：32 道门禁 + 32 条红证齐备，但没有任何东西检查「门禁是否覆盖了它声称管的那一类形状」。

**证据**：

- `GATE_LIST.length === 32`，`gate-red-proofs.json` 一一对应；但 red proof 的语义是
  「门禁停止判断时该测试变红」（`gate-red-proofs.ts:3-14`），且只校验**测试标题字符串存在**
  （`hasExactTestTitle`），从不执行。
- round6 的 9 张 `static-gate-bypass` 卡**全部发生在已有 red proof 的门禁上**（根因一律是
  「用文本正则/字面量比对代替绑定解析」）。
- 8 张 `source: gate` 的卡**全部是门禁自身的缺陷**（`BUG-1114/1116/1121..1126`），没有一张是
  「门禁抓到了产品 bug」。
- 跨面一致性 oracle 存在但自称「an on-demand diagnostic, not a gate」（`probes/e2e/consistency.ts:5`），
  不在 `pnpm verify`；而「跨读取面一致性」正是 `本该红的检查` 里 26 张卡的主题。
- `故障注入` / `fault-injection` 在 `checks/`、`tools/` 中**零命中**；`AGENTS.md` 写了「新 defensive
  catch/guard 必须带故障注入测试」，落地只有 `tests/contracts/defensive-coverage.spec.ts` 一个套件。

**反证与边界**：CHARTER §3 的原话就是「a gate must be able to go red on the shape it claims」——
活性是它声明的目标，不是它没做到。所以这不是破承诺，而是**缺第二个性质**（覆盖度）。
另外「再加元门禁」这条路已被明确否决（`GATE_LIST <= 32` 冻结；12-05 与 12-14 两份研究都判
「再加元门禁/流程字段是负 ROI」），所以覆盖度不能靠第 33 道门禁解决。

### R3 账本只报告，不决定

**命题**：所有度量资产都是 `show`，退出码 0，不进 `pnpm verify`；而现有口径奖励「有记录」而不是「有分辨力」。

**证据**：

- `probes/analyze/escape-rate.ts:5-9` 自述「a `show` report, not a repository gate」；
  `docs/engineering/evaluation.md:76-82` 确认 `probes/analyze` 是 controlled observation，不阻塞。
- `escape-stats.json` 的 `recentDailyBuckets` 停在 2026-12-21（比在盘卡晚两天没写），
  `historicalRollup` 全 0；全期 `familyUnmapped` 504/866（58%）。
- `defect-families.json` 只注册 23 个 family（`bugs` 映射 88 条），而 `escape-stats.byFamily` 已出现
  64 个键——**注册表与台账脱节**；「每波结束登记新 family」至今只是 `dev-loop.md:161-164` 的文字职责。
- `243/243` 张卡都写了 `## 本该红的检查`，同时存在 49 张 P0——**100% 合规与 49 个 P0 并存**，
  这就是「记录不是瓶颈」的直接证据（`escape-after-750-780.md` 已有同形结论）。

**反证与边界**：`probe:escape-rate` 是只读分析器，不该被硬塞进 `pnpm verify`（12-02 已判
「把探针升成 gate」是反模式）。要变的是**消费点**（归档/评审/开卡时必须回答的问题），不是把探针变门禁。

### R4 减法只作用于文件，不作用于规则

**命题**：本仓有上限（cap）和退役（retire），但**没有到期（sunset）与删除义务**；规则、门禁、文档句
只增不减。

**证据**：

- 行数预算只覆盖 5 个文件，超限时的出路是「compress or raise the budget with a reason」
  （`checks/gates/process.ts:127-141`），预算数字本身没有棘轮。
- 门禁从 11-01 的 14 个文件涨到 12-23 的 37 个；git 全史只删过 2 个门禁
  （`ledger-routing` 12-04、`openspec-version` 10-22）。
- 豁免 schema 是 `{reason, remove}`，**没有到期日、没有 owner**；唯一一条活债
  `complexity-budget.json` 的 `pev.ts::checkPev: 57` 是一个裸数字。
- `BSIM_ALLOW_BASELINE_RELAX="<reason>"` 一次性把**所有**放松降级为 warning
  （`baseline-guard.ts:498,512-518`）——无到期、无归属，只因为 CI 跑 `--strict-warnings` 才没变成后门。
- 「门禁生效后删掉旁边重复的文档句」是 pstack L2 的硬要求；本仓只有 prose
  （`testing.md:165-168` 的「删掉了哪份事实副本或调用者义务」），该字符串在 `checks/`、`tools/`、
  `openspec/schemas/` 中零命中。
- `dev-loop.md:185-192` 已经写了「warrant / refute every rule … the condition under which it can be
  deleted」+ Stress-test & Strip——**写下来了，但没有任何机械消费**。

**反证与边界**：归档代谢（`openspec:gc` / `backlog:gc`）、复杂度预算单调不增、退役台账禁止复活，
都是真的减法——只是作用于**产物**。规则层缺的是同构的东西。

### R5 概率轨道没有强制信号（当前台账证据薄，但形状最危险）

**命题**：这是一个 agentic 插件，但模型可见资产（5 个 preset patch、12 个 SKILL.md、scaffold，共 2,275 行）
的改动**只需要过静态门禁**；行为 eval 既不在 CI，也不是落地前置。

**证据**：

- `tools/dev/lane-router.ts:127` 把 `packages/bizsim-pack/**` 整体路由到 `pack` 档
  （`verify --strict-warnings` + `test:spec` + `test:e2e`），**没有 eval 档**。
- 唯一硬门禁是 `surface-source` 的**字节快照**（`checks/gates/surface-source.ts:28-46`）——
  正是 `agent-eval-and-harness.md:68-69` 点名的「static byte diffs alone」。
- `probes/eval` 无 key 时 `SKIP` 并 **exit 0**（`run.ts:875-882`），不在
  `.github/workflows/release-canary.yml`；`openspec/methods/` 全目录零次提到 eval/preset/skill/prompt。
- eval 自身三缺：**无方差/无 inconclusive**（`stats.ts:281-308` 只给点估计）、
  **无预注册门槛**（`conditionalNfr` 算了不比较）、**原始 transcript 被 `mat.cleanup()` 删掉**
  （`run.ts:804-806`；报告只留派生字段 `run.ts:931-943`）——失败样本事后不可复核。
- 台账侧：243 张卡里只有 **5 张**提到 presets/skills/scaffold，**14 张**提到 `vendor/dsh`。

**反证与边界**：必须说清楚——**当前 bug 供给 88% 在产品确定性代码**
（213/243 张卡的 `## 修复关联` 指向 `packages/bizsim-pack`），只有 30 张在元层
（`checks`/`tools`/`probes`/`tests`）。所以「模型可见资产是当前主要漏点」**不成立**，
本条是**风险形状**而不是当前主因：它是唯一一条「我们几乎没有猎过、也没有任何强制检测」的轨道，
而产品价值恰恰在这里（L4 交付仍只有人工走查，T-023）。

## 5. pstack 逐条判定（压缩版）

完整表见 [2026-12-23-pstack-ladder-mapping.md](2026-12-23-pstack-ladder-mapping.md)。

| pstack 机制 | 判定 | 一句话理由 |
|---|---|---|
| L1 边界重切 / 删旧 API 一波迁清 | **已有且更强** | `bug-fix.md` 三个反漂移问题 + fail-closed 语法 + 单一写者；但 vendor 只读限制了「推倒重切」的范围 |
| L1 二次熔断打前提 | **对症，缺** | 12-14 研究已提出「同族 ≥2 次强升格」，从未落地；现在键不稳定，连「同族」都判不出来 |
| L2 棘轮 / 豁免三把锁 / 报错指路 / 真红真绿 | **多数已有** | 棘轮与行内抑制禁令比 pstack 严；豁免缺到期日与 owner；红证只验标题存在 |
| L2「门禁生效后删掉冗余文档句」 | **对症，缺** | 只有 prose；`dev-loop.md` 的 warrant/refute 也没有机械消费 |
| L3 五件套 + Feature Map | **大部分已有** | 五件都在但 Cleanup 不断言证据存活；`surfaces.md` 是维护面注册表 + 一次目录迁移的陷阱记录，不是按用户场景组织的特性图 |
| L4 六道纪律 | **一半已有** | `pass^k`/负向控制/确定性优先已有且更强；方差、预注册、transcript 留存、落地前置全缺；异厂商盲评**不要补**（无 judge） |
| L5 规则↔强制器对照表 | **对症，缺关键一列** | `CHARTER.md` 已是弱化版（17 条 Invariant/Owner/Detector/Anti-pattern），但没有「强制器 = 无」这一列，也没有升维/删除铁律 |
| L5 A/B/C 消融砍文档 | **暂不适用** | 模型可见资产只有 2,275 行，删减收益低于机制成本；先做规则层减法更划算 |
| 强制自证降级 | **对症，缺** | 本仓 L0–L4 是**验收面**不是**沉淀层**，没有「最硬可行层」阶梯，也没有任何地方要求为降层写理由 |
| 独立破壁验收 | **部分已有，方向相反** | guarded seam 必须 `review: user` 或 `reviewer: subagent:<id>`（真门禁）；但 `bug-fix.md:134-136` 把评审制度化为「≤20 min、抽样 3–5 张、评审期间不重跑全套」，与「只找破绽、必须附可复现命令、`no verified findings` 合法」相反 |
| 短视 Agent 公理 | **缺** | 全仓无此公理；`triggers.md` 只把「fresh agent 还会不会踩」当触发条件，不是设计公理 |
| 禁考场词 | **不必照搬** | 目录就叫 `probes/eval`；实测 23 个 `case.json` 的候选可见 prompt 无元词（只有 4 条含普通英文 pass/fail）——把纪律收窄成「候选可见输入不得含元词」即可 |
| 双轨分治 | **对症，但要反过来用** | 243 张卡几乎全在确定性轨道 → 结论是「别用 prompt 补代码洞」（本仓已如此）；真正缺的是**反向**：模型可见资产这条概率轨道从未被系统猎过 |

## 6. 值得借的 6 件（按杠杆排序，含冲突检查）

### B1 稳定缺陷类键 + 二次熔断（最高优先）

- **缺口**：R1。family 键带波次前缀 → 跨波次复发不可见；「同族 ≥2 次必须升格」12-14 提出后从未落地。
- **形状**（不是第 33 道门禁）：family 键改为**与波次无关的规则 slug**，并由一个只读聚合器给出
  「该 slug 已修几次、跨几个日期、上一轮的永久回归文件是哪个」；在**开卡/归档**两个消费点要求回答：
  「这是该类第几次？若是第 ≥2 次，本轮删掉了哪份事实副本 / 升格成什么类级资产（矩阵、PBT、差分 oracle、
  变异体）？」——第 3 次局部补丁不允许通过。
- **冲突检查**：`bug-fix.md` 已经要求 cluster = 一个契约族，且 `move.ts` 已强制 cluster 填 family；
  改动是**键的语义**（去掉波次前缀）+ **新增一个必答问题**，不是新增字段堆。必须避开
  `post-ux-escape-autopsy.md:110` 的「停止新增流程字段」——所以答案应当是**判定题**（升格/不升格 + 理由），
  而不是又一张表。
- **风险**：历史 866 张卡（ledger 段）没有在盘正文，回填不可能；只能从今往后，并接受「跨波次复发率」
  这一指标在老数据上是空的。

### B2 规则↔强制器表：只补「无」这一列 + 两条铁律

- **缺口**：R4 + R2。`CHARTER.md` 已经是弱化版（每条 invariant 有 Owner/Detector/Anti-pattern/Limit），
  但**没有「强制器 = 无」这一列**，因此「规则失败两次仍无强制器」这种状态无法被发现；
  也没有「被架构消灭的规则必须删掉」。
- **形状**：不新建文件、不新建门禁。在 `CHARTER.md` 现有 17 条上补一列「强制器」并显式允许值 `无`；
  铁律 A：`无` 的规则再次翻车 → 本轮必须升维到 L1–L4（写清为什么更高一层行不通）；
  铁律 B：已由结构消灭的规则 → 同一次改动里从 `CHARTER.md`/`AGENTS.md`/相关 docs 删除。
  可校验的部分只有形状（列存在、`无` 值被显式标注、行数预算仍满足），语义仍靠 review。
- **冲突检查**：`CHARTER.md` 有 135 行硬顶（`verify-entry.test.ts:201-203`），加列会逼近上限——
  必须同时压缩别处，这本身就是减法义务的一次演练。
- **风险**：`Detector` 字段今天是 prose 指针，是否真存在从未被校验（`process.ts` 不查）。
  把「detector 必须在 `GATE_LIST` 或具名测试里存在」变成可校验项，可能一次性暴露若干空头 detector——
  这是**收益**也是**工作量**，需要用户决定是否本轮就做。

### B3 强制自证降级（把「最硬可行层」变成必答题）

- **缺口**：本仓 L0–L4 是验收面（`evaluation.md:16-23`），不是沉淀层；`testing.md` 的降级序只管
  **测试缝**，不管**沉淀层**。没有任何地方要求「为什么不能用更强的层」。
- **形状**：在 bug 卡/变更里加一个**判定题**（不是新台账）：本次沉淀落在哪一层，以及「为什么更高一层
  行不通」的一句话。命名必须与 L0–L4 验收面错开，否则一定混淆（建议直接用 pstack 的 L1–L5 词汇并
  在 glossary 里登记「沉淀层 ≠ 验收面」）。
- **冲突检查**：`docs/glossary.md` 有 `terms` 门禁；新增词汇必须登记。
- **风险**：这道题在 243 张卡上会大量答「因为 vendor 只读」或「因为要改 host」——这本身是有用信号
  （14 张卡提到 `vendor/dsh`），但也可能变成新的仪式字段。**判定标准**：如果答案分布 90% 是同一句话，
  就说明它没有分辨力，应改为只在触发熔断时回答。

### B4 减法义务（到期日 + owner + 门禁生效后删文档句）

- **缺口**：R4。豁免无到期/无 owner；`BSIM_ALLOW_BASELINE_RELAX` 一刀切；「删掉冗余文档句」是 prose。
- **形状**：① 豁免 schema 加 `expires` + `owner`，到期自动红（`coverage-gate` / `baseline-guard` 已有
  `reason`/`remove` 校验位，扩两个字段成本低）；② `BSIM_ALLOW_BASELINE_RELAX` 拆成**逐项**授权而不是
  全局开关；③ 把 `dev-loop.md:185-192` 已写下的 warrant/refute 变成 closeout 的一个必答项
  （本轮删掉了哪条因此变多余的规则/文档句，或为什么还不能删）。
- **冲突检查**：与 `R-061`（不手抄可派生字段）不冲突；与「归档代谢」不重复（一个删产物，一个删规则）。
- **风险**：到期日会立刻让 `pev.ts::checkPev: 57` 这类活债变红——需要一次有意的处置（拆分或显式续期），
  否则第一次执行就会卡住收尾。

### B5 独立破壁验收（分层，而不是替换现有评审）

- **缺口**：现有评审被制度化为「快而只报 blocker」，与 pstack 的「只找破绽、必须附可复现失败命令、
  `no verified findings` 合法」相反；且 `已修` 的 RED/GREEN 只是**字符串校验**
  （`archive-change.ts:126-132`），CI 从不执行 `prove-red`。
- **形状**：保留 ≤20 min blocker-only 作为**默认档**；对触发熔断的类（≥2 次）与 guarded seam 增加一档
  「破壁验收」：新开干净上下文的独立 agent，只给 diff + 意图，只准报告、每条 finding 必须附可复现失败
  命令与真实输出，`no verified findings` 合法。
- **冲突检查**：与 12-23 活跃研究 `batch-bug-fix-velocity` 直接冲突——那份研究的结论是**收尾太慢**
  （实现 25% / 收尾 75%）。所以破壁验收必须**只加在熔断类上**，并计入收尾预算；否则等于给已经过载的
  收尾再加一道。
- **风险**：12-14 研究引用的上游证据显示「新鲜上下文有显著收益、跨厂商换模型无额外增益」——
  所以不要为此引入异厂商评审（成本高、无证据收益）。

### B6 概率轨道三件套 + 落地前置（当前最便宜的风险对冲）

- **缺口**：R5。方差/预注册/transcript 留存三缺；prompt/skill 改动无 eval 前置。
- **形状**：① `probes/eval` 保留失败 trial 的原始 transcript（现在 `finally` 里 `rmSync`）——
  最小改动、收益最大；② 报告加「inconclusive」带（n=3 时点估计近乎二值，需显式承认噪声）；
  ③ 为模型可见资产改动定义一个**最低证据要求**（例如：改动 `presets/`/`skills/` 且影响工具面或
  流程指令时，必须附一次 `probe:eval -- --self-check` + 一次有 key 的切片结果，或显式记为
  `未执行` 并说明）——注意这是**记录要求**而非新门禁。
- **冲突检查**：`R-054` 禁止把 n=1 探针或同族 LLM judge 当 ship gate；`agent-eval-and-harness.md`
  是 `role: guidance only`。所以只能做「要求声明」而不是「阻塞门禁」，直到有 key 的 eval 能进 CI。
- **风险**：这条轨道的当前台账证据很薄（5/243）。**不要**用它挤占 B1/B2 的排期；它的价值是
  避免下一次在模型可见资产上出大事时仍然只有字节快照作证据。

## 7. 落地路线的形状（不建卡，供 risk issue 讨论）

三张卡的形状，各自独立可验收，且都不需要第 33 道门禁：

| 形状 | 内容 | 验收面（建议） | 主要风险 |
|---|---|---|---|
| P0 · 稳定缺陷类键 + 熔断 | family 键去波次前缀；只读聚合器给出「该类已修几次/跨几日/上轮回归文件」；开卡与归档两个消费点必答「第几次 + 升格什么」；第 3 次局部补丁不通过 | 门禁形状 + 一次真实熔断演练（用 `case-truth-hardening` 或 shell parsegap 这类已有 ≥2 波的类） | 键迁移会撞上 38 张 `none` 与历史 866 张不可回填；升格判定可能变成新仪式 |
| P1 · 规则↔强制器「无」列 + 减法义务 | `CHARTER.md` 补强制器列（允许 `无`）；两条铁律；豁免加 `expires` + `owner`；`BSIM_ALLOW_BASELINE_RELAX` 逐项化；closeout 必答「本轮删掉了哪条因此多余的规则/文档句」 | `CHARTER.md` 行数预算仍绿 + 现有活债（`pev.ts::checkPev`）被显式处置 | 一次性暴露空头 detector；到期日会让活债立刻变红并卡收尾 |
| P1 · 概率轨道三件套 + 声明要求 | eval 保留原始 transcript；报告加 inconclusive 带；模型可见资产改动的最低证据声明（记录要求，非门禁） | 一次真实失败 trial 事后可复核；一次 prompt 改动的声明被归档记录 | 与 `batch-bug-fix-velocity` 的收尾预算冲突；当前证据薄，收益不确定 |

## 8. 需要用户拍板的问题

1. **稳定键的迁移范围**：只从今往后（老数据留空），还是要求把在盘 243 张卡的 `roundN-` 前缀重写为
   规则 slug？后者会动 201 张卡的 frontmatter 与 16 个测试文件名。
2. **熔断由谁判**：门禁自动（可机械判定「同 slug ≥2 次」，但「是否同一类」需要人确认），还是只在
   review 档要求回答？前者更硬，后者更省收尾时间。
3. **减法义务的力度**：只做「到期日 + owner + 必答删除项」，还是同时把「detector 必须真实存在」
   变成可校验项（可能暴露空头 detector）？
4. **B5 与收尾预算**：破壁验收只加在熔断类上，是否接受它计入收尾 wall-clock？还是先做 B1/B2，
   等 `batch-bug-fix-velocity` 的提速机制落地后再加？
5. **B6 的排期**：概率轨道现在做，还是等有 key 的 eval 能进 CI 之后再谈？（当前台账证据只有 5/243。）

## 9. 边界与未验证

- 本轮**未运行**任何门禁、测试、`prove-red`、`probe:eval` 或 `probe:escape-rate`；所有「门禁会红/绿」
  的判断来自读取门禁与 CI 接线，不是观测到的运行结果。
- 在盘 243 张卡只覆盖 BUG-878..1129（2026-12-21..23）；BUG-001..876 只有 `ledger.json` 的 id 段与
  `escape-stats.json` 的聚合桶，**没有正文**，因此「跨月复发率」「本该红的检查」主题分布无法回溯到
  那 866 张。
- 外部材料 pstack 04 是单一来源，未做交叉验证；本文只取其**机制形状**，不采其数字。
- `probes/eval` 是否曾对第二个模型家族跑过，无法判定（盘上只有两次 `openrouter` 单例 n=3 报告）。
