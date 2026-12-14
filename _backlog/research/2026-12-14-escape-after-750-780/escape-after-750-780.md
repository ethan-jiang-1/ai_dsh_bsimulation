---
topic: escape-after-750-780
intent: 解释 2026-12-14 的 31 张探索性 e2e 缺陷为什么在门禁与测试全绿时漏出，并给出下一层测试资产的单位、优先级与可证伪指标；同时记录本轮新抓到的 7 个同类缺陷。
---

# 为什么全绿还会漏出 31 个：资产单位错在「一条 bug 一条字面回归」

## 1. 结论

不是门禁不够多，也不是探索不够狠。**每张卡都按「一个症状 + 一条字面回归」修，测试资产没有按
「一个机制 + 一个输入空间」建**。所以 31 张卡全部有 `本该红的检查`、全部有 `永久回归`、全部
`prove-red` 通过（100%/100%/100%），但下一张同族卡换个拼写、换个状态、换个失败点，仍然全绿。

下一层的单位应该是三件事，而不是新门禁：

1. **输入空间矩阵**：一个谓词 × 等价类（路径拼写、执行形态、语法变体、artifact kind），
   必须同时有 deny/allow 两个方向；
2. **提交边界故障矩阵**：一条命令 × 每个写点 × 注入失败，断言「要么全提交，要么什么都不留」；
3. **变异体**：每个家族 1–2 个，kill suite 指向矩阵本身；没有 mutant 的新代码等于没测过
   断言的杀伤力。

本轮的 31 张卡里，**30 张是 cluster，只有 1 张 solo**；这不是「31 个孤立 bug」，是 3 个契约家族
（artifact-fact-propagation 13、governed-write-authority 11、lifecycle-transaction 6）在 31 个
读者/写者上的投影。按卡修，就会得到 31 条互相不可推导的字面回归。

## 2. 样本与方法

- 样本：`_backlog/_archive/bugs/BUG-750..780` 全部 31 张卡（`status: 已修`），逐卡读
  `## 症状`、`## 根因`、`## 本该红的检查`、`## 修复编组`。
- 归因：按「错误谓词/owner/copy」而不是按修复文件分 12 个机制类；按 `本该红的检查` 里缺失的
  输入维度分 11 类。
- 资产：`pnpm probe:escape-rate --days 14`、`checks/mutants/run.ts` 全表、
  `checks/quality/coverage-baseline.json`、`tests/README.md` 与 pre-push/CI 边界。
- 新缺陷：真实 CLI + 真实 case，在第二个写点注入目录/只读（见 §6），每条都有 exit code 与
  磁盘前后态；不依赖 mock。

## 3. 31 张卡的形状

### 3.1 机制分布

| 机制类 | n | 卡 |
|---|---:|---|
| artifact-fact 被读者二次推导（grammar drift / derived proxy / diagnostics） | 13 | 757,758,759,760,761,764,766,769,770,775,776,777,778 |
| 受治理写入/证据的 owner 集合不完整（protected assets / path alias / execution form） | 11 | 750,751,752,753,754,755,756,762,763,771,772 |
| 生命周期写入不是一次提交（commit ordering / writer guard parity / audit subset） | 6 | 765,768,773,774,779,780 |
| 单卡：oracle 陈旧 | 1 | 767 |

### 3.2 严重度与编组

P0 6（19.4%）、P1 15（48.4%）、P2 10（32.3%）；cluster 30（96.8%）、solo 1（3.2%）。

### 3.3 缺失的输入维度（`本该红的检查` 的实测归类）

| 缺失维度 | n | 卡 |
|---|---:|---|
| 状态组合/第二个实例（多迭代、同相位、fresh intake、终端、marker 丢失） | 5 | 753,756,765,770,779 |
| 等价命令/执行形态（heredoc、`$var`、xargs、find primary、decide alias、`-C`/`-t`/`cd`） | 4 | 751,762,771,772 |
| 降级/错误 kind（目录顶替文件、runs 不可读、state 不可解析） | 4 | 760,769,776,777 |
| 语法/形状变体（列序、bullet+全角冒号、fence 影子、不可断 token） | 4 | 757,758,764,766 |
| 路径拼写/别名（`.`、`//`、`..`、glob、绝对路径） | 3 | 750,752,761 |
| owner/受保护资产清单 vs 契约清单 | 3 | 754,755,763 |
| 提交边界故障注入 | 2 | 768,780 |
| 诊断 identity（rule id/artifact/failure code） | 2 | 775,778 |
| 分支/写者集合覆盖 | 2 | 773,774 |
| 参数透传（caller 少传 `state`） | 1 | 759 |
| oracle freshness（scaffold → snapshot 重投影） | 1 | 767 |

**27/31 写的是 `gate-space`，4/31 写的是 `contract-space`，0 张写 `execution`。** 这不是
「测试没跑」，而是「跑了，但没有一个格子在那个输入维度上」。

## 4. 为什么全绿：五个结构性原因

### 4.1 回归资产是「一条 bug 一个 literal」，不是「一个机制一个空间」

每张卡的永久回归都是把新症状的一条字面输入追加到现有 suite：`// BUG-775 regression` 一行、
`// BUG-778 regression` 一行、`// BUG-780 regression` 一行。31 张卡产生了 31 个 literal，而不是
31 个等价类。

证据：`tests/hitl/egress.spec.ts` 968 行/32 个 test，仍是 `for (const command of [...])` 的
手写字符串列表，一个 BUG 一条；`tests/lib/gates/pev-contract.e2e.ts` 11 个 test，一个绕过拼写
一条。它们能证明「这一条已修」，不能证明「这一类不会再漏」。

**后果**：BUG-750 修了 `./`/`//`/`..`，但 `tests/hitl/egress.spec.ts` 的 shell 半边仍只测字面
拼写；BUG-752 的 glob 只测 `hum*/ANSWERS.jso?`；BUG-772 的 false-positive 只测三个具名命令。
下一个兄弟只要换一个等价写法，仍然绿。

### 4.2 按文件/owner 选资产，不是按失败机制选

新增的 `egress.ts` 写了 682 行、`lib/shell.ts` 359 行、`lib/state.ts` 107 行；同期 mutant
语料仍是 62 个，baseline 冻结在 `6b4f4ada`（2026-12-13）。**62 个 mutant 里，写围栏
`answersWriteDecision`、PEV attribution、`state/ledger/decisions`、`commands/{lifecycle,ledger,
research,migrate,rerun}` 全部是 0**；`tests/hitl/egress.spec.ts` 也不是任何一个 mutant 的
kill suite。

**后果**：代码量涨了 +682/+359/+107，唯一能测「断言有没有杀伤力」的仪器没有跟着涨；覆盖率
baseline 还按文件允许 `state.ts` 18 行、`pev.ts` 9 行、`projection.ts` 9 行、`routes.ts` 8 行
未覆盖——正好是这些家族的住处。绿灯只证明「行跑过」，不证明「断言会红」。

### 4.3 fixture 是成功形状：没有第二个实例，没有失败点，没有错误 kind

现有 fixture 是「正常文件、规范列序、正常相位、一个实例」。31 张卡里：

- 4 张用同一个 primitive（把文件换成同名目录）就红了：760、768、776、780；
- 5 张需要第二个状态实例：753（marker 丢失）、756（iter-1 + iter-2）、765（target === phase）、
  770（fresh intake 无 frame_run）、779（closed/blocked）；
- 4 张需要「present but unusable」：760、769、776、777；
- 2 张需要「commit 之后失败」：768、780。

现有 BUG-768/780 的回归是在 **commit 之前** 注入失败（GOAL/CURRENT 是目录时，`deriveCompass`
先抛）；真正区分「顺序」的 **commit 之后** 失败点没有 fixture。于是修复可以是 window-swap，
测试仍然绿——reviewer4 在 C4 里实测过两次。

### 4.4 每个读者重新推导 artifact 的 grammar，测试只喂 canonical 形状

757（`cells[6]` vs header）、758（raw regex vs `unfencedText`）、764（migrate regex vs
`LABELED_LINE`）、759（`validateBrief` 少传 `state`）、770（文件存在 vs 记录的 decision）、775
（`GrammarError` 已带前缀，reader 再拼一次）——都是「同一个事实的第二份推导」。现有测试用
writer 的 canonical 形状，reader 的副本永远不会被 legal variant 打到。

这不是「实现 bug」，是 **测试没有把 reader 当成独立消费者**。`grammar-corpus.spec.ts` 有 G9
的正例，但没有「把同一份合法变体喂给每个 reader」的差分断言。

### 4.5 二值模型覆盖三值世界；流程指标奖励「有记录」而不是「有分辨力」

769（不可读 ⇒ 空）、776（目录 ⇒ 待关闭）、777（所有错误 ⇒ 一句 retry）、760（目录 ⇒ 跳过
FINAL）都是「present/missing 两分支，缺 present-but-unusable」。测试只断言「有 error」，没有
断言「两个不同 failure 渲染成不同 class」。

同时，`escape-rate` 显示 14 天内 457 张卡：**100% 有 `本该红的检查`、100% 有永久回归、100%
有 prove-red**。这是记录合规，不是检测力。lane share：spec 77.7%、e2e 10.1%、
wholeClient 6.3%、checks 5.7%、entry 0.2%、**mutant 0%**。最常逃逸的 barrier 恰好是
client/host UI（147）、gates/contracts（85）、containment/fs（54）——也就是 mutant 为 0 的
地方。

## 5. 为什么「补上」没有发生：修复轮的边界

- 30/31 cluster 说明作者知道它们是家族；但落地仍按卡拆 hunk，review 才找兄弟（BUG-754 的
  reviewer2 找到两个真缺陷；BUG-768 的 reviewer4 找到两个 counterexample）。**review 是最后
  一道，不是第一道**。
- `lifecycle-transaction` 的记录自己写了：`mutateStateWithAudit` 写了又 revert 两次，因为四个
  既有 suite 钉住了旧失败形状；最终只落了 `advance` 和 `decide` 的两处。其余命令（publish 成功、
  rerun、research approve/record/plan）没有进入同一个 skeleton——这就是 §6 的 7 个新缺陷。
- 探索脚本留在 `runtime/explore/`（gitignored），没有把「变体矩阵」变成 committed fixture；
  下一个 agent 不能重跑这一波的空间。

## 6. 本轮新抓到的 7 个同类缺陷（真实 CLI，2026-12-14）

方法：在第二个写点把目标换成同名目录（或只读父目录），跑真实 `bsim`，读 exit code、state、
ledger、feedback、audit。复现命令在各卡 `## 复现`；卡号 781–787。

| 卡 | 命令 | 注入 | 失败后世界 | 结论 |
|---|---|---|---|---|
| [BUG-781](../../_archive/bugs/BUG-781-publish-success-audit-atomicity.md) | `publish` | `logs/checks.md` 目录 | status=`accepted_working_view`，无 PASS 行，重试仍 exit 2 | P1 半提交 |
| [BUG-782](../../_archive/bugs/BUG-782-rerun-audit-atomicity.md) | `rerun` | `logs/checks.md` 目录 | phase=`basis`、iteration=1、history/iter-0 已建；重试被相位拒绝 | P1 半提交 |
| [BUG-783](../../_archive/bugs/BUG-783-block-disposition-feedback-atomicity.md) | `decide --type block_disposition` | `CURRENT.md` 目录 | feedback answer 行已写；decision 行没有；`pendingBlockRequest()` 变 null；stderr 是裸 `EISDIR read` | P1 假答复 |
| [BUG-784](../../_archive/bugs/BUG-784-research-approve-plan-atomicity.md) | `research approve` | `research/` 只读 | DEC-001 已写；plan 仍 draft；重试追加 DEC-002 | P1 重复批准 |
| [BUG-785](../../_archive/bugs/BUG-785-research-record-atomicity.md) | `research record` | `basis/BASIS.md` 目录 | results.json/SRC-2、sources.json/SRC-2 已写；BASIS 无行；重试分配 SRC-3 | P1 孤儿记录 |
| [BUG-786](../../_archive/bugs/BUG-786-research-plan-derived-atomicity.md) | `research plan` | `RESEARCH_PLAN.md` 目录 | plan.json 已更新；Markdown 未更新；重试仍失败 | P2 半提交 |
| [BUG-787](../../_archive/bugs/BUG-787-write-failure-absolute-path.md) | `check`/`publish`/`rerun`/`research plan` | 目录/符号链接 | 错误行泄漏 `/var/...`、`EISDIR`、`.tmp` 名 | P2 诊断 identity |

这 7 个都不是「新机制」：781/782 是 BUG-780 的兄弟命令，783 是 BUG-768 的 feedback 前置写，
784/785/786 是「两个 writer 不是一次提交」，787 是 BUG-775/778 的 audit 半边。它们证明：
**修完一个 owner 不等于关掉家族；下一个兄弟在同一个 skeleton 的另一个 call site。**

## 7. 测试资产应该怎么增强

单位：**机制 × 输入空间 × 失败点**。不做新 gate，不加散文规则；把已有检查放到正确的边界。

### 7.1 五个资产（按 ROI）

**A. 提交边界故障矩阵（最高优先，直接覆盖 §6）**

- 形状：`(命令, 目标 artifact, 注入方式) → 断言 exit≠0 + 每个 artifact 的 before==after + 恰好
  0 或 1 条 audit/ledger 行`。
- 注入：目录顶替、只读父目录、符号链接目标、`writeTransaction` 的 `deps.rename` 第 N 次失败
  （library 层）；必须至少有一个 **commit 之后** 的失败点。
- 落点：`tests/cli/commands.spec.ts`（命令层）+ `tests/lib/run/state.e2e.ts`（library 层）；
  一个共享 `withFaultInjection()` helper，一张表覆盖 `advance/decide/publish/rerun/research
  plan|approve|record|accept/block_disposition`。
- 为什么能第一下抓到：§6 的 7 个全部是这张表里的格子；BUG-768/780 也是。

**B. 输入空间矩阵（P0 家族，第二优先）**

- 路径：protected file × 12 种拼写（`./`、`//`、`..`、绝对、symlink、大小写、尾随 `/`、glob、
  brace、`$var`、heredoc、xargs），deny/allow 双向；写工具 × 6 种 schema（`write`/`edit`/
  `multi_edit`/`apply_patch`/`str_replace_editor`/shell）。
- 语法：每个 artifact 的 legal variants（列序、bullet/冒号、fence/comment 影子、表格宽度、
  placeholder、Unicode 标点）喂给 **每个 reader**，断言 reader 之间的结论一致。
- 落点：`tests/helpers/adversarial.ts`（corpus）+ `tests/hitl/egress.spec.ts` /
  `tests/lib/gates/pev-contract.e2e.ts` / `tests/lib/gates/grammar-corpus.spec.ts` 的表驱动调用。
- 边界：shell 半边保持 policy 声明的「合规护栏，不是对抗性 OS sandbox」；不要把 base64/无限
  变形重新拉回 P0 军备竞赛；矩阵只覆盖 **deterministic 写工具 + 只读 allowlist + 常规执行形态**。

**C. artifact kind × consumer 矩阵（P1 家族，第三优先）**

- 每个 consumer（gate / CLI / projection / render）喂 6 种 kind：missing、file、dir、symlink、
  unreadable、truncated；断言 `(exit/status, code, rendered class)` 四元组，且 raw text 只在
  detail slot。
- 落点：`tests/lib/gates/adversarial-matrix.spec.ts`（已有 auto-enumerated GATES）+
  `tests/cli/commands-errors.spec.ts` + `tests/lib/cockpit/routes-contract-hardening.spec.ts`。
- 覆盖 760/769/776/777/778/787。

**D. 读者差分（P1 家族，第四优先）**

- 对每条「有两个以上读者」的规则，断言 `readerA(x) === readerB(x)` 在 legal variant corpus 上；
  读者清单：assessment header vs final status、panel label vs migrate rewrite、document fence
  vs structure compass、gate `validateBrief` args vs pack、file presence vs recorded decision。
- 落点：`tests/lib/gates/grammar-corpus.spec.ts` + 各 gate suite；不新增 gate。
- 覆盖 757/758/759/764/770/775。

**E. 变异体 + 边界（持续，第五优先）**

- 每个新家族 1–2 个 mutant，kill suite 必须是 A–D 的矩阵（不是单条 literal）；新增 product
  file 至少 1 个 mutant 或一条 `缺口:` 记录。
- 把 `test:mutants` 从 CI-only 移到 pack/security/state 路径的 pre-push（现在 pre-push 只在
  pack 变更跑 mutant；`egress.ts`/`pev.ts`/`state.ts` 不在）。
- 不做「按文件凑数」的 mutant；每个 mutant 必须对应一个真实逃逸机制。

### 7.2 流程上的三条硬规则（低成本）

1. **每张 bug 卡的永久回归必须是矩阵的一行，不是新脚本**；矩阵行在 `已落修` 前必须真实红过
   （`prove-red` 跑该行，不是跑整文件）。
2. **AC 里禁止 `X or Y`**：BUG-759 的 `validateBrief` 少传 `state`、BUG-758 的 structure 读
   raw text，都是「or」让盲区搬家；改成 `X and Y`，两个 reader 都进差分。
3. **`未执行的检查` 必须点名矩阵/套件**；`pnpm test` 全绿不等于矩阵跑过（14 天 77.7% 是 spec，
   e2e 只 10.1%）。

### 7.3 本轮已落地的两件（green，spec lane）

- `tests/hitl/write-fence-matrix.spec.ts`：2 个 test，覆盖 protected file × 14 种路径拼写、
  5 种 apply_patch 头、multi_edit/str_replace_editor，以及 15 个 shell deny + 7 个 read allow。
  它把 BUG-750/751/752/762/772 的类别变成表；单条字面回归不再是唯一防线。
- `tests/lib/run/transaction-matrix.spec.ts`：2 个 test，对 3-entry commit 的第 1/2/3 次
  rename 注入失败，断言每个既有文件字节不变、新文件不存在；第二个 test 断言纯新建 commit
  失败后不留文件。它把 G20 的 rollback 从「一个 fixture」变成「每个位置」。

两者都在 `pnpm test:spec`（144 files / 1485 tests，2026-12-14）全绿；它们是 A/B 的最小切片，
不是完整矩阵。命令层的 A（`publish/rerun/research *` 的失败格）仍必须先修 BUG-781..786 才能
落成 green gate，否则就是 red test——这正是 §6 的 7 张卡要先决策的原因。

### 7.4 不应做的事

- 不再新增 meta-gate/流程字段；31 张卡 100% 合规已经证明「记录」不是瓶颈。
- 不把 shell 正则升级成「对抗性沙箱」承诺；policy 已声明诚实边界，重开只会制造 P0 工厂。
- 不为每个 bug 建一个家族资产；资产单位是机制，不是卡。
- 不用截图/单条 e2e 作为 UI/UX 的唯一证据；但也不把探索脚本留在 `runtime/` 当资产。

## 8. 可证伪指标（30 天）

1. 下一波同族新卡的 `本该红的检查` 中，`gate-space` 占比从 87%（27/31）降到 **<30%**；每张
   新卡的失败面能指到 A–D 的某一行。
2. 任何新增/修改的多写命令，在 `tests/cli/commands.spec.ts` 有至少一个 **commit 之后** 的
   故障格；§6 的 7 张卡全部由这些格变红。
3. 新 product file 的 mutant 覆盖：`egress.ts`、`pev.ts`、`state.ts`、`commands/*` 各至少
   1 个 mutant，且 `test:mutants` 在相关路径的 pre-push 跑；survivor = 缺格，不是产品判决。
4. `probe:escape-rate` 的 lane share 中 `mutant` 从 **0%** 升到 ≥5%，`spec` 从 77.7% 降到
   <65%；不是硬阈值，是方向。
5. 若下一波 **同族** 仍出现 ≥5 张新卡，且都能指到已有矩阵行却仍然漏，说明矩阵单位选错，
   回退到「按 owner 的契约测试」而不是继续加矩阵。

## 9. 本轮没有做的事

- 没有修 §6 的 7 张卡；它们已按 `调查中` 建档，等待用户决定是否开一个
  `command-commit-atomicity` change。修复顺序建议：781（publish）→ 783（feedback）→ 782
  （rerun）→ 785（record）→ 784（approve）→ 786（plan）→ 787（diagnostics）。
- 没有把 A–D 的矩阵全部落地；本轮只落了 A/B 的最小切片（见 7.3）与卡、探针、设计。完整矩阵的落点是下一张
  `待落地` issue（建议按 A → B → C → D 分四刀，而不是一次铺开）。
- 没有改 `vendor/dsh`，没有新增 gate，没有改 `family` 字段，没有动 `runtime/` 之外的本地材料。

## 10. 附：本轮探针与可复跑命令

探针是本地脚本（`runtime/` gitignored），卡里的 `## 复现` 是自足命令；需要重跑时：

~~~sh
node --import tsx/esm runtime/explore/escape-wave2/probe-atomicity.ts
node --import tsx/esm runtime/explore/escape-wave2/probe-atomicity2.ts
node --import tsx/esm runtime/explore/escape-wave2/probe-research-record.ts
node --import tsx/esm runtime/explore/escape-wave2/probe-research-archive.ts
node --import tsx/esm runtime/explore/escape-wave2/probe-diagnostics.ts
node --import tsx/esm runtime/explore/escape-wave2/probe-fence-matrix.ts
~~~

已跑：`pnpm test:spec` 144 files/1485 tests 全绿（2026-12-14，Node 24.23.0；含本轮新增的
`write-fence-matrix` 与 `transaction-matrix`）；`pnpm lint`、`pnpm test:docs`、
`pnpm openspec:check` 通过；`pnpm verify` 未跑（本轮只改 `_backlog/` 与测试资产，不涉及产品/
打包面）。
