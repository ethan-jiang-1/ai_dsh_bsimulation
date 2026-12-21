---
topic: round3-prevention-retro
intent: Round 3 收口后，基于三轮 126 个 bug 的数据，给出「提交时就高质量」的测试资产 / 流程 / 门禁建议与最优先行动。
---

# Round 3 复盘：让提交时就高质量，而不是靠猎虫兜底

> 依据：Round 1 47 张（BUG-810..856）、Round 2 33 张（BUG-859..891）、Round 3 46 张（BUG-892..937）
> 的归档卡、各轮 retro、`docs/engineering/testing.md`、RE-31/RE-51 手册与少量 2026 外部实践。

## 一、三轮数据说明了什么

- **量**：3 轮共 126 张；Round 3 = 11 P0 / 22 P1 / 13 P2（按 cluster：shell 7 P0、parser 10、
  case truth 24、dev tooling 5）。
- **高产角度**（Round 3 再次验证）：真实 oracle 差分（bash ↔ guard）、writer→reader
  roundtrip、状态序列、parser 预算/线性、hostile shape、client↔host 同语料。
- **三次都出现的形状**：
  1. **新守卫的相邻边界**：Round 2 刚修的 ANSI-C/line-continuation 旁边，Round 3 又找到 NUL 后缀、
     brace、locale quote、heredoc substitution、script path；刚线性化的 bfrange 旁边又找到
     重叠区间、未闭合 CMap、trailer dict、compressed-over-window tail。修一个 guard = 新开一个
     风险面（Round 1 retro §4 已预言）。
  2. **同一规则多个 owner 漂移**：session-link listener ↔ enterSession ↔ attachSession；
     `shellWriteTargets` ↔ role-guard；`renderDecisionPack` ↔ brief gate；unit 解析 ↔ scenario gate；
     client settings ↔ host truth；host projection ↔ 权威谓词。
  3. **派生/自声明证据没有从 authored truth 重算**：fingerprint 漏 `process.steps`、
     `publish.verified` 看任意 receipt、research record 写出自己 gate 拒的行、pack degraded 不跟 gate。
  4. **状态序列与失败原子性**：rerun null watermark、takeover、adopt lock、uninstall partial、
     review_route stop 被 rerun 抹掉。
  5. **开放字符域 / 单位 / 占位词**：`<!--`、CR/LF、`EUR m`、`EUR/USD`、`待定`、多 Choice。
  6. **手写简化 fixture**：v4 JSON 字符串 arguments、真实 DSH 导出带附件、`os.tmpdir()` 的
     `/var`→`/private/var` canonicalization。

## 二、为什么提交时没拦住

| 假绿机制 | 代表卡 | 缺的是什么 |
|---|---|---|
| 只测新逻辑的正路，邻域没语料 | 910–916, 928–933 | 邻域差分/fuzz + 新 guard 的 decision table |
| 同规则两个 owner 只测了一边 | 894, 899, 922, 897–898 | owner-pair 同语料 witness 的**强制登记** |
| 只测单命令，不测序列 | 908–909, 905–906 | 状态序列 PBT / 拒绝命令零副作用 |
| 测试通过不等于断言有力 | 全轮 | diff-scoped mutation（考测试的考试） |
| 夹具是想象的简化形状 | 892, 899, 935 | producer-shaped fixture + 真实导出样本 |
| 只测「存在」，不测「从权威重算」 | 918, 919, 922, 894 | 派生视图 ↔ 权威谓词同一函数 |

现有资产已经证明有效，但都是**被动登记**：owner-pair 表、hostile-artifact matrix、
state-sequence invariants 只在有人想起时加。新代码不会自动要求它们。

## 三、建议（按 ROI 排序）

### 1. Diff-scoped mutation：让「新守卫」提交时必须交 mutant（最高 ROI）
- 现状：`checks/mutants/run.ts` 是人工登记的 80+ 条，`test:mutants` 只在 pre-push / CI / release 跑。
- 做法：
  - 在 `pnpm test:mutants --changed-since <ref>` 里只跑改动文件相关 mutant（已存在，BUG-925 修过
    rename 漏选）。把它放进 pre-push 的 pack lane。
  - **新 guard 规则**：任何新增 allow/deny 分支、边界比较、索引/预算分支，必须在
    `checks/mutants/run.ts` 登记 1–2 个「反转该守卫」的 mutant；不登记则 review 不通过
    （可以先用 checklist + 一个 `checks/` 轻量 gate 检查 changed guard 文件 → mutant 数）。
  - 不设 mutation score 阈值（防止「加排除注释刷分」——见 Dentsu 2026 的实践）；
    只看「新增/改动的守卫有没有被杀」。
- 为什么能提前：Round 3 的 910–916、928–933 全是小条件/边界改动，如果 mutant 存在，
  bash-differential/parser 预算测试会立刻把缺口暴露。

### 2. Owner-pair 同语料强制登记（同一条规则的第二个 owner）
- 现状：`tests/contracts/owner-pair-parity.spec.ts` 只覆盖 5 对（numeric、nextGate、
  writeBrief→checkBrief、shell↔bash、protocol）。
- 做法：把 `docs/engineering/testing.md` 的 owner-pair 表变成 gate 可检查的清单：
  每一对必须有一个 `tests/...` 的 shared-corpus 断言；新增第二 owner 时必须加一行。
  优先补 Round 3 暴露的对：`installSessionLink ↔ validateEnterTarget/attachSession`、
  `client settings ↔ host run-settings`、`renderDecisionPack ↔ checkBrief`、
  `formulaUnitError ↔ scenario gate`、`shellWriteTargets ↔ role-guard`。
- 这比「再写十个用例」便宜，而且直接消灭「两边都自洽、彼此不相等」。

### 3. 真实 oracle 的差分 fuzz（小而持续）
- shell：生成组合语料（quotes/expansions/heredoc/comment/script path），对每个命令：
  (a) 在 seeded case 上跑真 `/bin/bash -c` 看是否改受保护文件；(b) 断言 guard 的 deny 与
  实际一致。失败的种子落到 `bash-differential.e2e.ts` 的语料表里。每夜跑 1–5 分钟即可。
- parser：旧/新解码器差分（Round 3 已做 300 个 CMap 样本的差分），或属性：
  bounded / linear / lossless。把种子写盘（lock seed）。
- 这正是 Round 3 里 913/914/915/916 这些「手写语料想不到」的类别的唯一可持续来源。

### 4. 状态序列 PBT（fast-check）扩展
- 现有 `state-sequence-invariants.spec.ts` 有 seeded walk 与 2 条命名序列。
- 扩：对 `decisions + advance + rerun + takeover` 生成 10–30 步合法序列；每一步断言
  CURRENT = deriveCompass、projection = 权威谓词、被拒命令不改 state/artifacts、
  失效证据不再生效（receipt / H2 / route / watermark）。把失败序列缩成最小反例。

### 5. 提交时的 cheap lanes：补齐 closeout + pre-push 路由
- `pnpm verify:closeout` 现在 = verify + test:spec + test:e2e；**不含 `test:checks`**。
  Round 3 就出现过 test:checks 的 document-only 失败（新代码 raw fs 读）而 closeout 看不见。
  建议把 `test:checks` 也纳入 closeout（~30s）。
- UI 改动把 `test:client:whole` 纳入；pre-push 已按路径路由，可加「改了 shell → 跑
  bash-differential」「改了 parser → 跑 round2-parser-budgets」的窄跑映射。
- 让 `未执行的检查` 不能以 `none` 通过未实际跑的 lane（已有规则，继续硬）。

### 6. Guard Decision Table 从「review 时看」变成「提交时必填」
- 每张 bug 卡 / 新 guard 已经要求 6 格表（缺省 / malformed / 旧身份 / 新身份 / 同 session & 新 session /
  失败后重试；governance guard 加 symlink / unreadable）。Round 3 的 review 正是靠它发现缺口。
- 机械化的最小版本：在 `openspec:new` 的 design 模板里放表格骨架；`openspec:check` 对带
  guard 字样的 change 要求该表存在；reviewer 第一轮逐格 falsify（不读绿测试）。

### 7. 每轮收口的「家族元数据 + 逃逸率」闭环
- Round 3 的 `family` 已经写进 frontmatter（`round3-*`），但 `probes/analyze/defect-families.json`
  还没有这 3 个新 family 的 owner/asset/status 元数据；`probe:escape-rate --families` 只能列裸名。
  下一轮开始前补上，并把「哪类测试能拦住」写进 asset 字段，下一轮探针地图才不是从零开始。
- 同时做 nightly：全量 mutation、全量 differential fuzz、coverage；白天只做分诊。

### 8. 反奖励投机（边界）
- 测试通过不等于意图实现；Agent 可能改测试/夹具/评分器。现有 `baseline-guard`、
  `prove-red`、`guard decision table` 已挡住一部分；继续坚持「测试数据/Runner/产品」三区
  隔离，并把 reviewer 的 independent subagent 固定为 gate/protocol/state 面的要求。
- 外部研究（2026）也把「验证器可被同权限 Agent 修改」列为核心风险（Tencent 2026-08）。

## 四、如果只做 3–5 件事

1. **Diff-scoped mutation + 新 guard 必带 mutant**（把「测试有没有牙齿」放到 pre-push）。
2. **Owner-pair 同语料登记表变成 gate**（优先补 Round 3 的 5 对）。
3. **verify:closeout 补 test:checks**（+ UI 的 client:whole）+ pre-push 按路径窄跑。
4. **状态序列 PBT**（fast-check 生成 10–30 步 + 不变量 + 最小反例）。
5. **每轮结束补 defect-family 元数据 + escape-rate 复盘**（让下一轮的探针地图有分母）。

## 五、外部参考（2026 前后，供判断）

- Gartner（2026-04）AI mutation testing webinar：AI 写的测试需要 mutation 来验牙齿。
  https://www.gartner.com/en/webinar/830638/1839333-use-ai-mutation-testing-to-improve-software-quality
- catchscore（2026-10）：对 diff 注入真实 bug 看测试是否放行，再建议补测试。
  https://pypi.org/project/catchscore/
- 電通総研（2026-11）：diff-scoped mutation；明确不设 mutation score 阈值，避免刷分。
  https://tech.dentsusoken.com/entry/2026/11/27/133501
- Generative Specification（Zenodo 2026）：new/changed code 的 mutation score 阈值样例。
  https://zenodo.org/records/19073544
- Constraint Gauntlet（2026）：diff-scoped mutation gate + PBT exemplar。
  https://github.com/gaborage/go-bricks/blob/a5089f009a1afd11aa5baf252e75f612547e3027/docs/superpowers/specs/2026-07-26-constraint-gauntlet-design.md
- Tencent Cloud（2026-08）：Agent 可能优化验证器、需权限分离。
  https://cloud.tencent.com.cn/developer/article/2725984

## 六、边界

- 本文只给候选，不新增 issue/bug 卡，不修改任何门禁；需要用户决定哪几条升格。
- 没有重新跑全量 mutation/coverage；数据来自三轮归档卡与已跑过的 test lanes。
- 外部链接为检索到的 2026 实践样例，不是本仓的合同；本仓合同仍以 `openspec/specs/` 为准。
