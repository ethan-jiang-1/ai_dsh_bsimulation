---
topic: release-flow-evidence-in-the-loop
intent: 0.7.4 发布为什么跑了 5 轮预检（并且 CI 仍判红）——把现象、成本与设计结论留成可复核的证据。
---

# 0.7.4 发布复盘：证据为什么这么贵

日期：2027-01-01（Asia/Shanghai）。对象：`0.7.4`（tag `c530955ae`，已推送）。

## 事实：这次发布实际花了什么

`0.7.4` 是一个版本号 bump（内容自 `0.7.3` 以来 600 个提交），本地走了 5 轮
`release:preflight` 才把「非 coverage」步骤跑绿，推送后 tag 的 CI 仍在
`export-dist -- --check` 判红（见 `2027-01-01-artifact-reproducibility.md`）。

| 轮 | 结果 | 原因 | 处理 |
|---|---|---|---|
| r1 | `verify` 32 gate 过；`release` gate 红 | `mutants baseline` 的 pack digest 过期 | 重录 99/99 变异体（3m12s），提交 `56248eac1` |
| r2 | `test:coverage` 3737 例中 3 例红 | `release-status` 测试要「最新 tag」存在；`worktree` 测试的 pack peer 被 lockfile 刷成 registry rc.5；wire snapshot 还是 0.7.3 | 先打 tag；恢复 19 条 `link:`；重生 snapshot |
| r3 | `verify` 过；4 个 `snapshot-scenarios` e2e 60s 超时 | 4 worker + 机器 load 18–26 | 单独跑该文件 36s 通过 → 判定负载抖动 |
| r4 | `test:coverage` 超过 preflight 的 900s 单步超时，另有多例超时 | 2 worker 跑满 15 分钟 | 清理 33 个超时留下的孤儿 dsh host（load 20+） |
| r5 | 3737 例全过；`coverage:gate` 红 39 条 host | ledger 自 12-27 未维护，只收紧不放宽 | 只能 `--skip-coverage` |
| r6 | test/openspec/smoke/home-canary 过；`upgrade-smoke` 红 | `npm pack` 写 `~/.npm` EPERM | `npm_config_cache` 指向可写目录后手工跑过 0.0.9→0.7.4 与 0.7.3→0.7.4 |

之后 `tag-manifest --at-head`、`tag-smoke`、pre-push 的 full profile
（verify + spec 178 + checks 124 + whole-client 7 + dom-replay）过；push 成功。
**然后 tag 的 CI 在 `export-dist -- --check` 判红**：artifact 1100108 字节 /
`31db2235…` 与 CI 新构建的 1100112 字节 / `a8c3335d…` 不一致。

## 设计结论（待落 issue）

古怪的不是「预检跑了 10 分钟」，是这五件事同时成立：

1. **证据是发布时现造的，不是随改动长出来的。** 日常 109 个提交（自 0.7.3
   起 600 个）没有 push，CI 从未看过；release 用本地 preflight 把全套
   verify/test/coverage 再跑一遍，跑完就丢。同一棵树两套证据、两种环境。
2. **不在循环里的门禁，只在终点出现。** `test:coverage` 被 R-053 人工关掉
   （CI/本地都不跑），却仍是 `release:preflight` 的默认步骤；ledger 自 12-27
   无人维护 → 39 条超标 → 棘轮只收紧不放宽 → 发布时修不回来 → 只能跳过。
   一个只在终点出现的门禁是地雷，不是门禁。
3. **检查写成了「事后的结果」，不是「事前的输入」。** `release-status.test.ts`
   用「最新 git tag」算期望，所以必须先 tag 再预检；`verify --strict-release`
   的 cut-lag 又要求 export-dist 先于预检。release.md 的步骤顺序是反的。
4. **重复劳动。** preflight 里的 `openspec:check` 与 verify 的 `openspec`
   gate 调同一个 `checkOpenSpecAsync`；`release:smoke` 里又跑一遍 99 个变异体
   （verify --strict-release 刚校验过 baseline digest）；`test:coverage` 就是
   CI 的 `test` 套件加 V8 覆盖率；push 的 pre-push hook 又跑了 verify +
   spec + checks + whole-client + page。同一棵树被反复证明。
5. **没有确定性，也没有人为门禁总成本负责。** 60s 超时在 load 20 的机器上
   随机红；超时的测试留下 33 个孤儿 dsh host，把 load 再推高；npm cache 权限
   也能拦发布。每次事故加一个 gate（32 gate / 380 测试文件 / 3737 例 /
   99 变异体 / 若干 ledger），没人算总账。flaky 的门禁比没有更糟——它训练
   「重跑就好」。

## 方向（长线）

- **证据属于树，不属于时刻**：一棵树（digest）要么有证据，要么没有；由 CI
  产生一次，发布只是读它（`closeout-receipts` 已经是这个形状，preflight 没用）。
- **门禁必须在循环里**：不在每次改动上跑的 gate，要么进循环，要么删掉。
- **前置条件必须能在动作前判定**：只依赖输入（树、版本、上一个 tag），
  不依赖动作的结果（新 tag）。
- **发布是机械动作**：挑 CI 绿的 commit → tag → 从它出 tarball → 验 artifact
  事实 → 推 tag。发布时不再跑测试。
- **确定性是门禁的一部分**：flaky 就是坏；修超时与进程清理，不靠重跑。
- **门禁要有预算**：每个 gate 说清抓哪类缺陷、有 red proof、成本可承受，
  定期退役。
- **本地永远不是判据**：这次 CI 抓到的问题（incremental tsc 的 union 顺序）
  本地 `export-dist -- --check` 是 PASS 的——因为本地有 tsbuildinfo 的
  增量状态，CI 是 fresh。fresh 环境才是判据。

## 这次 CI 抓到的具体 bug（已实验定性）

见 `2027-01-01-artifact-reproducibility.md`：`tsc -b` 增量声明生成会改变
union 成员顺序（`2 | 0` ↔ `0 | 2`），fresh build 与 incremental build 的
`.d.ts` 不同 → 同一 tag 两套 tarball 字节。修法：声明生成总是 `--force`。
