---
topic: closeout-tail-anatomy
intent: 用 git 时间账、门禁实测与 2026-12-22 这次单 change 的完整收尾记录，回答“东西做完了为什么还要再花 1.5–2 小时才能提交归档”，并列出还没被碰过的根因与下一棒可做的实验。
---

# 收尾尾部解剖

**一句话**：同类收尾修复从 11-25 到 12-22 至少出现 6 次，每次修的是当次症状（加门禁、加证据字段、把更多全量测试塞进 closeout）。单次收尾的固定成本没有降：现在一次 `verify:closeout` 实测 **5m04s**（351 文件 / 3232 测试），再加上 review 等待 44m 和共享工作树干扰。2026-12-22 这次只改 5 个文件的工具 change，从“实现完成”到 commit 仍用了 **1h49m**（整个会话 2h15m 的 81%）。

## 1. 六次修复史（git 可查）

| 日期 | 提交 | 针对的症状 | 留下的东西 |
|---|---|---|---|
| 11-25 | `073527ee` | 归档后 doc maps 缺行、树红 | `assertDocMapsGreen`：archive 前跑两个**全库** suite |
| 12-13 | `2026-12-13-closing-cost-root-cause` + `df219942` / `604d650f` / `d92c2334` / `7eda6533` / `471351e8` / `b4228981` | 每次收尾付全仓的钱、越老越慢 | verify 30s→4s、gate 并行、pre-push 收窄、CI 环境修复、archive 代谢 |
| 12-20 | `fdc8dce2` `e9760c51` | verify 绿 ≠ 测试绿 | 新增 `verify:closeout` + closeout lane 证据 gate |
| 12-21 08:54 | `d3b3d272` | 手工切 reverse patch、归属并集 | `reverse-patch` 工具 + `归属文件` manifest |
| 12-21 21:54 | `c48d575e` | `verify:closeout` 漏 `test:checks` | closeout 再长一条 lane |
| 12-22 06:19 | `a6fc6644`（本会话上一轮） | Round 3 收尾 5h31m：prove-red 逐卡跑、`-t`/trim 缺陷、收口契约没写 | batch prove-red、`--testNamePattern=`、`.trim()` 修复、bug-fix.md 收口契约（**是文字，不是机制**） |
| 12-22 06:37 | `2de1dd51` | handover gate 不可信 | `verify:closeout` = `verify && test:coverage`（**实测 5m04s**） |

读法：每次都是「发现新漏 → 加一道检查 / 一条 lane → closeout 更贵」。没有一次删掉步骤或缩短闭环；也没有任何指标在度量「一个 change 的收尾 wall-clock」。

12-13 的根因卡自己写过：「历次修复都在流程内部修流程……四条根因都没被触碰，所以每轮修复只是把下一个同类故障推后」。把它放到 12-22 看仍然成立。

## 2. 本次收尾的时间账（2026-12-22，1 个 issue / 1 个 change / 5 个系统文件）

| 阶段 | 时间（CST） | 用时 |
|---|---|---:|
| 读题 + 设计 | 04:11–04:16 | 5m |
| 实现 + 第一轮测试通过（13 tests） | 04:16–04:30 | 14m |
| typecheck / lint / 补测 | 04:30–04:44 | 14m |
| `verify:closeout` #1（主树） | 04:44–04:49 | ~5m |
| reviewer 第一轮（含 10m `wait_agent` 超时 + 一次催促） | ~04:50–05:23 | ~33m |
| 修 2 个 blocker + 重测 | 05:23–05:44 | 21m |
| reviewer 第二轮（复核） | 05:44–05:55 | 11m |
| 隔离 worktree（`cp -al node_modules` 56.6s）+ `verify:closeout` #2 | 05:46–06:07 | 21m |
| archive（隔离树）→ 拷回 → 分块 staging → commit | 06:07–06:19 | 12m |
| commit 后检查 + 清理 | 06:19–06:26 | 7m |

- **“实现完成” = 04:30；commit = 06:19 → 1h49m**。实现只占 14m，收尾 109m。
- 其中 **review 等待 ≈ 44m**（刚写进 bug-fix.md 的契约是 ≤20m/change，**没有机制执行**）。
- **全量验证 + 隔离 ≈ 30m**；修 blocker 21m；archive/commit 12m。
- Round 3（46 卡，retro 数据）：实现 2h16m、review 2h12m、证据 14.5m、收窄 16m、元数据 13.6m、归档 6m。结构相同：**review 约 40%，其余收尾约 25–30%**。

## 3. 一次 closeout 的固定成本（2026-12-22 实测）

| 步骤 | 命令 | 实测 |
|---|---|---:|
| 结构门禁 | `pnpm verify` | 34.5s（32 gates；12-21 中位 14.1s，max 38.4s） |
| 全量 closeout | `pnpm verify:closeout` | **5m04s**；test:coverage 351 files / 3232 tests / 265.7s |
| intent→contract 检查 | `pnpm openspec:check` | 6.7s |
| archive 的 doc-map guard | vitest `doc-structure` + `spec-trace` | 4.5s（24 tests） |
| commit 前结构检查 | `pnpm verify:commit` | 2.6s |

同一棵树在一次收尾里被验了多遍：`verify:closeout` 跑全量 → archive 再跑 doc-map → commit 再跑 `verify:commit` →（推的话）pre-push 再跑路径分档。**没有按 tree hash 复用的「这次已经验过」记录**；改一行再验，又从 351 个文件重来。

本次实际：`verify:closeout` 2 次（主树 + 隔离树），隔离树 archive 后又跑 1 次 `verify`，pre-commit 再跑 `verify:commit`，另有 1 次被 mutation 锁 5 秒挡回。纯门禁时间 ≈ 12–15 分钟。

## 4. 本次踩到的共享工作树事件（3 次，全部不是 change 自己的问题）

1. **archive 被别的 agent 的 untracked 测试挡下**：`pnpm openspec:archive` → `assertDocMapsGreen` → `doc-structure.spec.ts` 报
   `gates/structure-question-throw is not in the tests/lib map`、`host/host-workspace-edge-paths …`、
   `host/retry-breaker-edge-paths …`。本 change 自己的 doc maps 没有缺行。
2. **主树 typecheck / lint 被别处 WIP 打红**：`tests/lib/method/multi-period-cashflow.spec.ts` 的 TS 错、
   `tests/lib/host/host-workspace-edge-paths.spec.ts` 的 lint 错 → 主树 `verify:closeout` 不可用；只能另建隔离 worktree。
3. **mutation run 的全局锁**：09:13 `pnpm verify:closeout` 5 秒失败：
   `a mutation run owns the tree (pid 49111, started 2026-12-22T01:13:09.185Z); wait for it to finish`。
   verify 是单写者锁的读者，别的进程跑 mutants 时连验证都不能开始。

隔离代价：`git worktree add` + 拷贝 node_modules（`cp -al` 56.6s）+ vendor（硬链接；symlink 会让 git 报
`expected submodule path 'vendor/dsh' not to be a symbolic link`）+ lib 拷贝 + 手工同步 5 个文件 + 回拷
archive 结果 + 用 `git apply --cached --unidiff-zero` 只暂存 docs 里自己的 hunk（另一个 agent 在同一文件里有未提交的一行）。
**一个共享工作树被多个会话并发写时，“完成”是不可复现的。**

## 5. 假设（待下一棒继续打）

- **H1 固定成本**：收尾成本与 change 大小脱钩。1 个 issue 也要 ≈2h；小改动的收尾占 80%+。→ 需要把“收尾预算”变成可测的数。
- **H2 等待 > 计算**：review 等待 44m，timebox 只是文字。→ 为什么 reviewer 会超时？能不能硬超时 / 一次通过 / 预审清单？
- **H3 共享工作树**：门禁的输入是整棵工作树（doc-structure glob 全库、typecheck/lint 全库、mutation 全局锁），并发 agent 的 WIP 能把 closeout 卡死。→ 是否应把 closeout 的输入定义为「你的 change 的 diff/tree」，或强制隔离 worktree？
- **H4 协议棘轮**：每次修都加 gate/字段/文档。`bug-fix.md` 478→525 行、`testing.md` 231→306 行（12-21→12-22）；gate 数 31→32。没有 sunset、没有“收尾预算”。→ 是否需要一个“加一道必须删一道”的规则？
- **H5 没有 checkpoint**：整段工作到 archive 才 commit；同一工作树被并发改、需分块 staging。→ “landing 时先 commit 一个 checkpoint”是否应成为默认？
- **H6 没有连续的收尾度量**：`verify` 的 duration 有（`runtime/reports/verify/*.json`），closeout wall-clock 没有。修了六次，没有一次前后对比“closeout 时长”。

## 6. 可做的实验（下一棒）

1. 把 closeout wall-clock 做成一等指标：从“最后一次代码改动”到 archive commit，分段（等待 reviewer / 门禁 / 修 / 元数据）。
2. 验证 H3：在隔离 worktree 里跑 closeout 的成本与主树对比；能否用 `git worktree add` + 只读共享依赖（注意 vendor symlink 的 git 报错）做到 <1min 的隔离。
3. 验证「按 tree hash 复用」：`verify:closeout` 结果写 `runtime/` 收据（tree hash 绑定）；archive 只验收据，不重跑 doc-map。注意 R-053 的边界（内容寻址 vs 结果复用）。
4. 统计 reviewer 往返：历史里还有没有别的 review 轮次时长；`wait_agent` 与 timebox 如何硬执行。
5. 在 git 里对比“有 landing commit 的 change”与“一提交到底的 change”的收尾时长（需先能识别 landing）。
6. 检查 gates 的 change-scope 可行性：doc-structure / spec-trace 是否只对 change 的 影响面/新增文件断言。

## 7. 候选方向（只列，不授权）

- A. `pnpm closeout` 单入口 + 幂等可续跑；打印还差哪几步；按 tree hash 复用已通过的检查。
- B. closeout 在隔离 worktree 里跑（工具自己建、跑完销毁），不再读共享工作树。
- C. 明确“收尾预算”（例如 ≤30m）与“完成定义”；review 硬 timebox；预算超了就报而非继续加步骤。
- D. 默认 landing checkpoint commit；archive 单独提交。
- E. 协议 sunset：每加一条 closeout 规则，必须删/合并一条。

## 8. 边界

- 本研究只做证据与假设，**不改代码、不新增 issue/bug 卡**（候选留给下一棒决定是否立卡）。
- 前序：`2026-12-21-round3-closeout-speed-retro`（Round 3 时间账）、`2026-12-13-closing-cost-root-cause`（门禁成本）、`2026-12-20-closeout-test-lane-proof`。
- 未做：没有测 Windows；没有分析 `test:mutants` 的耗时；没有统计历史所有 change 的 wall-clock（没有现成数据源，只有本次会话的时间戳）。
- 时间账来自本会话的时间戳记录（tool 的 `Time sampled` 与日志 mtime），不是落盘的收据；数字与复算见测量记录。

## 9. 落地闭环与实测对照（2026-12-22）

四波根治已全部通过独立 `subagent` 复核并归档提交：

| 波次 | Commit | 根治内容 | 关键实测对照 |
|---|---|---|---|
| Wave 1 | `3c689525` | 变异锁收窄为 baseline 写锁、`pnpm wt` 隔离工作树、并发报告按 PID 隔离、`archive --isolated` | 隔离工作树 `56.6s → 10.9s`；活 PID `mutants.lock` 不再误阻 `verify` |
| Wave 2 | `927335f5` | `lane-router.ts` 单一分档真理、`closeout-receipt.ts` 内容寻址收据、`verify:closeout` 重写、四块去肥 | `docs` 冷 `19.8–22.9s` / 热收据 `0.96s`（原 `5m04s`）；`tools` 冷 `94–111s`；`dsh-client-contracts` 全矩阵 `90.3s → 30.7s`；`dsh-host-contracts` 全矩阵 `56.2s → <15s`；`eval-self-check` 去重 |
| Wave 3 | `d8e7d382` | `tooling`/`docs` 非受控 seam、`carriedCards` 严格 `R-050` 逐卡闭环、`pnpm closeout` 单入口 + 遥测 | `--review-packet` 收敛为 69 行紧凑包；首条遥测写入 `runtime/reports/closeout/history.jsonl` |
| Wave 4 | `df6a504e` | `pnpm probe:closeout` 软预算探针、方法披露预算、退役英文拼字计数、文档瘦身、`R-061` | `bug-fix.md` `437 → 141` 非空行；`issues-to-openspec.md` `202 → 97` 非空行；`R-061` 入库（17.2 KB < 35 KB） |
