---
topic: mutation-audit
intent: 12 个手工 mutant 在两轮测试补充前后是否被杀；survivor 说明什么；是否值得设 gate
---

# 12-mutant audit — 2026-11-04

## 方法

12 个手工 mutant，每个指向一个真实决策点；每个 mutant 只改一处，运行最窄的
测试文件，测试进程非零即“killed”，然后恢复源文件。五个基线测试先各跑一次，
必须全绿，避免把环境失败当成 kill。源文件在 `finally` 中恢复；审计后
`git diff --exit-code` 为空。

这不是一个变异测试框架：没有算子枚举、没有覆盖率插桩、没有全量 979 tests。
它回答的是“这 12 个具体决策点，现有测试是否能分辨”。

## 结果

| # | 文件 | mutant | 测试 | 第一轮 | 第二轮 |
|---|---|---|---|---|---|
| M01 | `state.mjs` | `isTransitionAllowed` 永远 true | `phase-graph` | killed | killed |
| M02 | `state.mjs` | `validateState` 放过未知 phase | `state` | survived | killed |
| M03 | `state.mjs` | `mutateState` revision +2 | `state` | survived | killed |
| M04 | `state.mjs` | `isStaleLock` 的 EPERM 分支关掉 | `run` | survived | survived |
| M05 | `state.mjs` | 新 run `iteration: 1` | `state` | survived | killed |
| M06 | `state.mjs` | `isTransitionAllowed` 取反 | `phase-graph` | killed | killed |
| M07 | `decisions.mjs` | candidate 路由接受 `stop` | `review-route` | killed | killed |
| M08 | `decisions.mjs` | 未 validated 也允许 candidates 关闭 | `review-route` | killed | killed |
| M09 | `decisions.mjs` | close 接受 `stop` 而非 `finalize` | `review-route` | killed | killed |
| M10 | `gates/structure.mjs` | BP digest 比较取反 | `run` | killed | killed |
| M11 | `gates/pev.mjs` | v4 规则套到 v3 | `comparison-round` | survived | survived |
| M12 | `gates/authorize.mjs` | basis digest 比较取反 | `artifact-gates` | survived | killed |

第一轮 **6/12 killed**。补了四个断言后（state：未知 phase、iteration 0、
revision +1；authorize：digest mismatch）第二轮 **10/12 killed**。

## Survivors

- **M04 / EPERM**：`isStaleLock` 在 `process.kill(pid, 0)` 抛 EPERM 时判定
  “活着”。要构造一个同机、另一用户拥有的 pid；不可移植，也不值得为一个
  分支做平台注入。标为 `human:`：靠代码审阅，不靠测试。
- **M11 / v4 边界**：`checkPev` 的 `>= 4` 改成 `>= 3` 没有测试发现，因为
  comparison-round 测试都跑当前 schema，legacy 测试没有覆盖 v3/v4 的 PEV
  分支。已产出卡 [`2026-11-04-pev-v3-boundary`](../../../issues/2026-11-04-pev-v3-boundary.md)，
  要求一个 v3 断言让 M11 被杀死。

## 结论

**不设变异 gate（本轮）。**

- 12 个 mutant 是抽样，不是全量；一个 survivor 只说明“这个测试文件没杀死
  它”，不说明没有别的测试能杀死。
- 全量变异会显著拖慢 pre-commit；Stryker 等框架会引入新依赖与配置面。
- 更有价值的做法：每次新增/改动一个 gate 的谓词时，用同样方法挑 3–5 个
  mutant 做一次窄审计；survivor 直接变成测试卡。
- 本轮的两个真实缺口（M02/M03/M05/M12）已补测试；M11 已转卡；M04 标为人工
  审查边界。

## 限制

- 每个 mutant 只跑一个测试文件；一个测试文件没杀死不等于全仓没杀死。
- 没有函数级覆盖率插桩；killed 由测试进程退出码判断。
- 只覆盖 4 个模块的 12 个决策点；不是对全仓测试质量的分数。
