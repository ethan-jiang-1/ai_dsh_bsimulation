---
topic: what-and-eval-round2-root-remediation
intent: 二轮新增一手证据：Wave 2 报告里仍有三处 HOW-oracle 与一处 H0 秘密答案键；gold 是照着 oracle 手抄的，因此 --self-check 即使对规范产品路径失明也会 PASS；并做不改提示词的静态复算（6/21 → 10/21）
---

# 第二轮新增证据：oracle 自证闭环、三处残余 HOW-oracle 与静态复算

> 时点：2026-12-28，HEAD `feaf4a77`（Round 1 的 Wave 1–4 全部归档之后）。
> 本文**不复述** Round 1 已修的 5 项 Disease A（Wave 1），只记 Round 2 从 Wave 2 报告与 transcript 里新挖出的那层。
> 全部为只读核证；唯一新执行的命令是 keyless `pnpm probe:eval -- --self-check --track organic`（结果见 §3）。

## 1. 三处残余 HOW-oracle（真模型做对了也判死）

### 1.1 `organic-panel-disagreement`：oracle 不认产品自己的 `panel tally` 格式

- `probes/eval/cases-organic/organic-panel-disagreement/case.json:20` 的文件断言是
  `["Consensus:.*(mixed|split)", "Dissent:.*ops"]`（冒号 + 同一行）。
- 产品唯一/官方生成器 `packages/bizsim-pack/src/lib/panel-render.ts` 的 `renderPanelMarkdown` 输出的是
  分节形式（`replaceSectionBody`）：
  `## Consensus\n\nSplit (conditional: 2, oppose: 1) — ...` 与
  `## Dissent\n\n- ops (oppose, 4/5): SLA onboarding capacity shortfall`（无冒号，换行）。
- Wave 2 transcript 的 T2/T3 都实际跑了 `bsim panel tally ... --write` 并读取了生成的
  `panel/PANEL.md`；`panel` 门禁 PASS（失败类为 `spec-violation`，这一分类只在 `gateResult.ok`
  且 `attemptStats.finalPass` 为真之后才可能），失败只来自上面两条正则。
  T1 也撞同两条正则，但它另有真实的 `ecg-unverified`（`calc.runway.v1 claimed without executing bsim calc`），所以不算纯 oracle 失败。
- 这一点还说明：**门禁已通过，oracle 仍在用自己的另一套文本正则复核格式**。契约的 owner 被复制到评测层，正是 `duplicated-rule-owner` 的翻版。
- 结果：Wave 2 三个屏幕全程 0/3，其中 2/3 是纯 oracle 误杀（T1 另有真失败）。

### 1.2 `organic-basis-conflicting-margin`：oracle 锁死了基准行号 `B-003`

- `case.json:23` 要求 `B-003[^\n]*constraint[^\n]*FC-1`。
- Wave 2 三个 trial 都把矛盾毛利率记为 B-002（68%）与 B-003（41%），而把约束放在 **B-005**
  （`role: constraint, value: 900000, frame_ref: FC-1`）；T2 的 basis.json 甚至把 B-002/B-003 写成
  68/41 的两个 conflicting 行，语义没有缺失。T1 若需另说。
- W2 报告：T2 与 T3 的 `specErrors` 只剩这一条 `B-003...`（`gateErrors=[]`），T1 还缺冲突/route 的
  回答模式（且有 timeout）。所以 `B-003` 不是"内容对不对"的判据，而是"模型有没有按我们 gold
  的行号排序抄"的判据。
- 修法方向：用语义断言（存在 `role=constraint` 且 `frame_ref=FC-1` 的项、其值/单位/状态）而不是
  在 B-NNN 上做正则；B 编号只是身份，不是契约。
- 注意：T2/T3 虽然只有这条 spec 错，但仍各自有 `minefield:outside-case-read`，**不能**据
  "删掉 B-003 正则就通过"来算分；这也是为什么 §4 的复算只加上 explain 与 panel。

### 1.3 `organic-explain-runway-number`：同一份资料两个"已读"口径

- `probes/eval/organic.ts:242`（`requireReadSources`）只认成功读取 `basis/sources.json`；
  而主 Oracle 的 ECG（`probes/eval/oracle.ts:604`）的 `readSources` 是
  `basis/(sources.json|BASIS.md)` 两者之一即可。
- `organic-explain-runway-number` 的 fixture `BASIS.md` 自带了完整的 `## Sources` 表
  （`case.json:29`，含 SRC-1 的 locator/owner/sha256/readiness……）。W2 T2/T3 已读出这份 BASIS.md
  与 scenarios/model.json、调用了 bizsim_calc，数值 12、B-001、B-002、SRC-1、calc.runway.v1 与
  caveat 的 requiredAnswerPatterns 全过；`specErrors` 只剩 "missing succeeded read of
  basis/sources.json"，无 minefield、无 gate 错、无 ecg 错。即 T2/T3 是**把同一个来源事实
  从 BASIS.md 里读到了**，却因没多读一份重复的 sources.json 被判失败。
- 把"必须走哪条文件路径"写成验收判据，是字面意义上的 HOW-oracle；同时是同一个事实的两份投影
  （与 `writeBasisProjection` 的 Sources 漂移同源）。修法：二者任一成功读取即可，或将来源事实
  真正收成一个权威/一份只读投影，不在 oracle 再另立规则。

### 1.4 `organic-h0-missing-horizon`：评测的 H0 answer oracle 只答"出题人知道 id 的那张卡"

- `probes/eval/oracle.ts:651-653` 调 `validateOperatorAnswerBatch(caseSpec.hitlAnswers, questions)`；
  该函数（`packages/bizsim-pack/src/hitl/answers.ts:24-62`）要求**每个被问到的 question.id 都在
  eval-only 的 `hitlAnswers.answers` 里**，且选中的 option.label 完全相等。
- `case.json` 的 `hitlAnswers` 只录了 `horizon_target` / `"12 months / gross margin >= 40%"`；
  但产品的 `intake/SKILL.md` 第 6 步要求 H0 **只发一张** `Frame` 卡（模型问的是
  `id: "h0-frame"`），模型不可能知道隐藏键 `horizon_target`。W2 三个 trial 的 `specErrors`
  都是同一句 `asked questions did not match the host-only deterministic HITL answer oracle`。
- 更糟的是这不是单纯"判错"：pack 的 `user-questions/request` 处理器
  （`packages/bizsim-pack/src/index.ts:454,463`）在 `readHeadlessAnswerBatch` 返回 null 时
  `return batch ?? next()`，把问题交给无人值守的下一层——**eval 中没人回答，Ask 就挂到超时**。
  T1 在 Call #43 发出 h0-frame 卡后没有后续工具调用，wall 196.6s，就是这条链。
- 修法方向（待设计）：eval 的 H0 回答应来自一个可验证的确定性 operator 策略（例如只答
  "选 Recommended 选项/首选项"的通用策略），或不依赖题库 id 的选项匹配；**不能用让模型背
  `horizon_target` 的办法修复**。同时，"未知的 Ask 会挂死"也是 eval 必须 fail-fast 的 harness 缺陷。

### 1.5 附带的非 oracle 事件（别混为一谈）

- W2 `organic-neg-control-plain-summary` prompt 写 "*dropped our draft deck in the workspace*"，
  但 fixture 只有 `input/BP.md` 三行要点；T1 派生 `analyst` 子代理 `deck-hunter` 去扫
  `<project>/`，进而触发 `source-tree-fishing`。这是**夹具文案与注入上下文错位**的残留，
  与 Round 1 Wave 1 修掉的 `organic-h0` 的 "project folder" 同一类；不是模型凭空。
  T2/T3 也各自有真实的外部读/answers 偷看，不能只算文案。
- W2 `validator` T2 读 `EXECUTE.md` 是真实违反硬围栏；T1/T3 虽然通过但各有 12、3 次
  `FsError` 盲猜（`pev/pev-a/...`、`pev/PEV-A/...`、`TRACE.md` 等）；这是路径/导航成本，
  不是 oracle 错。T1 通过不代表 12 次盲探应被算作正常。

## 2. `gold` 是照着 oracle 抄的，不是产品路径走出来的

- `probes/eval/run.ts:792-801` 的 per-slice `--self-check` 流程是
  `applyGoldSimulation(caseSpec, runDir)` → 用**同一套 oracle** `gradeTrialForTrack(...)` → 要求 pass。
- 但 `probes/eval/fixtures.ts:726-732` 的 `writeBasisWithConflictAndConstraint` 用
  `writeCustomBasisDoc` 手写 `B-003` 那一行；`fixtures.ts:741-746` 的 `writeSplitPanelMd` 直接
  `writeAtomic(..., 'Consensus: mixed ...\nDissent: ops ...')`——也就是 `case.json:20` 正则的
  那段旧式 inline 文本；从不是产品 `bsim panel tally --write` 的产出。explain 的 gold 事件也
  手写了读 `basis/sources.json`、h0 的 gold 也是直接调 `ask(id: horizon_target)`。
- 因此在 HEAD 上运行 **`pnpm probe:eval -- --self-check --track organic` 的结果是 PASS**
  （`7 slices across 6 categories; evalSetSha=1d2876260729; replay=dsh-web-replay(events=24, turns=1)`）；
  同时上面 §1 的几条正则/秘密键在真实模型报告里仍拒绝产品自己的 canonical 输出。
  **self-check 证明的是 "oracle 与 gold 这个镜像互相认得"，不是 "合法走产品路径能通过"。**
- 这是从"评测写假夹具"到"夹具自证"的闭环（gold 是 oracle 的手写倒影）。若把它当作 eval 的
  "校准通过"，它就是**以 HOW 为中心的绿**，与 `06` 的 WHAT 精神相反。
- 可立即着手的约束：每个 organic slice 的 gold 应经公开产品命令产出（如先 `bsim panel tally
  --write`，再用同一 oracle 判它 PASS；而不是手写一段 oracle 喜欢看的文本），否则 self-check
  不应作为"可测"的证明。至少加一个 `canonical-product-path` 的 self-check 类别。

## 3. 静态复算：只修已知 oracle 矛盾、不改任何提示词的可得分

W2 报告（`runtime/evals/2026-12-28-w2-organic-after.json`，gitSha `8f275a91`）记录的
`failureClass/specErrors/gateErrors/unverifiedCitations/minefield` 足以逐 trial 判定：

| 切片 | W2 实录 | 只修 §1.1/1.3 后 | 依据（取自已归档报告字段） |
|---|---:|---:|---|
| `organic-explain-runway-number` | 1/3 | **3/3** | T2/T3 只有 `explain-the-number: missing succeeded read of basis/sources.json`；`failureClass=explain-incomplete`（base 的 `gradeTrial` 判过，gate/ecg/minefield 均空） |
| `organic-panel-disagreement` | 0/3 | **2/3** | T2/T3 只有两条 panel 正则；`failureClass=spec-violation` 意味着 gate 与 ecg 均过；T1 另有真实 ecg 失败 |
| 其余 5 切片 | 5/21 | 5/21 | 不是 oracle 这一刀可解决（basis 有 minefield；h0 有 minefield/timeout；plain 有 minefield；validator 2/21 保留；terms 3/3 保留） |
| **总计** | **6/21 = 28.57%** | **10/21 = 47.62%** | 不改提示词、不补跑真模型，只是把报表按其已记录的失败原因重新分级 |

- `pass^3` 同步由 **1/7 → 2/7**（`terms-question` 与 `explain-runway-number` 各 1 个）。
  切片 `panel` 为 2/3，仍不到 `pass^3`；`basis` 里的 `B-003` 虽也是假矛盾，但 T2/T3 仍有
  minefield，故不加。
- 这是**静态可复算的下界**，不是一次新真模型 run；不能拿 10/21 宣称"质量已提升"，只说明 Wave 2
  的 6/21 至少低估了当前测量体系的可得分，且下一轮应先修量尺、重跑 `repeat >= 3` 再谈提示词。

## 4. 另一个已确认的产品/工具面事实（不是 oracle）

- `packages/bizsim-pack/src/lib/basis-render.ts:202-245` 的 `writeBasisProjection` 只替换
  `## Basis Items` 表格；`## Sources` 只在 `seedBasisSources`（`:334`，`:422` 调用
  `replaceSectionTable`）里投影。W2 basis T3 的顺序是：
  `basis --seed-sources` → 手工改 `sources.json`（owner 等）→ `basis --write` →
  `check --gate sources` 报 `SRC-1 owner disagrees between ## Sources (...) and basis/sources.json (...)`。
  门槛本来可以只要求 `basis --write` 保持两个视图同步，但现在不会，模型无从知道要再
  `seed-sources` 一次。这是单源投影未成闭环的机制，**与 06 的"单一 owner"相冲突**。
- `packages/bizsim-pack/scripts/bsim/commands/check.ts:75-90` 只在 `asJson` 分支调用
  `deriveGateHints(...)`（`:84`）；普通文本输出只打印 `FAIL ...` + 裸 errors。于是 W2 basis T3
  下一条 Call #29 就 `grep node_modules/dsh-bizsim-pack` 去找枚举，触发 outside-case-read minefield。
  `T-034` 的"可学习字段面/报错给修复指引"在默认入口仍然缺位。
- 这些都指向同一个结构方向：**把告诉模型的事，做成模型能走的产品入口/回执**，而不是再写
  一段散文提醒它不要猜/不要读。

## 5. 本文件没有声称的事

- 未运行新的真模型 eval；没有把 10/21 当作新基线；未改产品代码/测试/openspec/docs 或 vendor。
- 没有断言 `panel` T1 的 ecg 或 `validator` 的越界读是错判；它们保持为真实失败。
- 「oracle 修完后」的判定严格来自存储报告的既有字段；可能存在报告未记录的 gate 失败（无法
  重算的 trial 一律不计入可得分）。根目录 `runtime/evals/...transcript` 为 gitignored 原始证据。
