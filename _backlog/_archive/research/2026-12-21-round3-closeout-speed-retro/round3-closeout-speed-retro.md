---
topic: round3-closeout-speed-retro
intent: 复盘 Round 3 收口（46 卡修复→证据→评审→归档）为什么花了 5.5 小时，并给出下一轮可执行的提速方案。
---

# Round 3 收口为什么慢了 5.5 小时

数据来源：`git log --format='%ci %s'` 的提交时间戳（2026-12-21），与本会话各次等待的 wall-clock。
口径：从 46 张卡落地（14:50:28）到三个 change 归档（20:21:59）= **5h31m31s**；到预防 research（20:24:17）= 5h33m49s。

## 1. 时间账（git 时间戳）

| 阶段 | 区间 | 耗时 | 占比 |
|---|---|---:|---:|
| 计划 + 开 change（含 46 卡 修就绪 / 3 change） | 14:50:28 → 15:03:36 | 13m08s | 4% |
| 实现 + 整合（6 implementer、2 次 follow-up、complexity/dup 返工） | 15:03:36 → 17:19:17 | **2h15m41s** | **41%** |
| 证据 + prove-red 46 | 17:19:17 → 17:33:47 | 14m30s | 4% |
| **评审 + 返修（CHANGES_REQUESTED → 修 → 复核）** | 17:33:47 → 19:46:01 | **2h12m14s** | **40%** |
| reviewer 要求后收窄 reverse patch | 19:46:01 → 20:02:26 | 16m25s | 5% |
| 元数据 / U1 patch 修正 | 20:02:26 → 20:16:03 | 13m37s | 4% |
| 归档 3 个 change + 46 卡 | 20:16:03 → 20:21:59 | 5m56s | 2% |
| 预防 research | 20:21:59 → 20:24:17 | 2m18s | 1% |

**对比 Round 2**（33 bug，单 change）：11:28:18 → 13:50:33 = 2h22m15s = 4.3 min/bug。
**Round 3**：5h31m / 46 = **7.2 min/bug**（+68%）。按 46/33 线性外推应 ~3h18m，实际多花 ~2h13m。

## 2. 慢在哪：根因（按耗时）

### 2.1 评审回环 2h12m（40%）
- 三个 independent reviewer 都给了 CHANGES_REQUESTED。功能类问题（heredoc 未引号替换、脚本路径未展开、
  brace 溢出 fail-open、trailer dict 二次方、文本预算计费、settings loading 泄漏）修完（`4ba60bb8`）。
- **但 reviewer 随后仍卡「reverse patch 不是逐 hunk 最小」**（`openspec/methods/bug-fix.md:292`），
  而我们用的是 Round 2 已接受的 **file-level** patch。开工前没把这个口径定死 → 46 张卡重生成 → 再等
  3 个 reviewer 复核（每个 30–60 分钟）→ 还发现 `redGreenEvidence` 的 `.trim()` 会吃掉以空白 context
  行结尾的 patch（`-U1` 才稳）。
- reviewer 还各自重跑全量 prove-red（10/29 张）、长探针；CPU 争用 + 等待。
- 结果：功能问题 30 分钟能修，但「口径争议 + 复核等待」吃掉了 2 小时。

### 2.2 实现 + 整合 2h16m（41%）
- 6 个 implementer 并行：每个都在跑 `test:spec`（58–110s）+ `test:e2e`（60–110s）+ `typecheck` +
  `verify:fast` + `build:pack`。CPU 争用 → timing 类测试 flaky、client bundle stale、要重跑；
  多个 implementer 都等别人改完才绿。
- 集成后发现 complexity 超限（egress/shell/session-link/pev）与 jscpd clone → 返工。
- shell implementer 在 `TRANSPORT` 中途失败（canonicalPath 未用、test 没加），我手工补完。
- 期间我用 `wait_agent(300000)` 空等了很多轮。

### 2.3 中途改 cluster（隐含 20–30m）
- 原计划 4 个 change（shell / parser / case-truth / dev-tooling）。dev-tooling 的 `skip_specs` 被
  union git diff 的 shipped pack 文件挡住 → 把 5 张卡并进 case-truth：改 46 张卡的 `共同契约`、
  `同组`、`family`，改 proposal/design/tasks。**开工前把分组/共同契约/conforms-to 定死可避免。**

### 2.4 证据 / prove-red 重复（~30m）
- 46 张卡 prove-red 至少跑了 2–3 轮：第一轮 44 pass + 2 fail（`--` 开头 title 让 `-t` 失效→改名），
  然后 review 后收窄又 46 张。每张 = worktree + 测试 ×2。
- 元数据（影响面/归属文件/数字/`trace.ts` 提及/先红文字）反复改，`openspec:check` 反复 FAIL→修。

### 2.5 为什么没有更快
- 没有 timebox、没有事前 rubric、没有 pipeline（三个 change 同时等 review）、
  中间反复跑全量 lane、没有把证据生成脚本化。

## 3. 下一轮提速 playbook（可直接执行）

**核心：预写收口契约 + 串行流水线 + timebox + 只跑 targeted + 脚本化证据。**

1. **0–10m 预写收口契约**：开工前定死 ① cluster 分组/共同契约/conforms-to（不再中途改）；
   ② reverse patch 粒度 = file-level（hunk-level 不默认要求，Round 2 先例）；
   ③ reviewer rubric（只报 blocker、抽样 3–5 张 prove-red、不重跑全量）；
   ④ 测试命名不得以 `--` 开头；⑤ 数字从脚本取。
2. **串行流水线（不要 3 个 change 同时等 review）**：一个 change 走完
   implement → targeted tests → 证据 → review(timebox) → archive，再下一个。
   3 个 change 各自闭环，整体 elapsed 最短。
3. **Timebox**：implementer ≤20m/cluster；reviewer ≤20m/change。超时默认收口，
   非阻塞意见记 follow-up（不要为「更完美」多等 1 小时）。
4. **中间只跑 targeted**：implementer 只跑自己的 suite；lead 在最后跑一次
   `pnpm verify:closeout`（2.5m）。不要每个 implementer 都跑 3 个 lane。
5. **reviewer 不重跑全量**：抽样 3–5 张 prove-red + 静态 checklist；全量 prove-red 由 lead
   在固定点用脚本跑一次。
6. **脚本化证据**：从 git diff 生成 影响面/归属文件；批量 `git apply --check` + prove-red；
   用 `-U1`（避免 trim 吃掉空白 context 行）；数字自动回填 tasks；一次
   `openspec:check` 拿全部报错批量修。
7. **别空等**：subagent 失败/超时立刻重派或自己补；用短轮询/等待通知，不 `wait 300s` ×N。

### 预期时间
| 阶段 | 现在 | 提速后 |
|---|---:|---:|
| 计划/开 change | 13m | 10m |
| 实现（3 change 顺序，targeted only） | 2h16m | 40–60m |
| 证据 + prove-red | 14m | 14m（只跑一次） |
| 评审（3×20m timebox，抽样） | 2h12m | ~30m |
| 收窄/元数据返工 | 30m | 0（事前定好） |
| 归档 | 6m | 6m |
| **合计** | **5h32m** | **~1.5–2h** |

质量不降：46 张卡的独立回归、先红后绿、prove-red、independent review、closeout 一样不少；
省掉的是等待、全量重跑与返工。

## 4. 下一轮实际顺序（我该照这个做）

1. 0–10m：分组 + 共同契约 + conforms-to + 一次 `openspec:check`。
2. 10–50m：每 cluster 一个 implementer，只 targeted，20 分钟 deadline。
3. 50–60m：lead 批量证据 + prove-red 46（一个 worktree / 批量脚本），不重跑。
4. 60–90m：3 个 reviewer（各 20m，只 blocker）+ 抽样复验。
5. 90–100m：修 blocker（如有）→ 归档。
6. 最后：一次 `verify:closeout`。
7. 复盘/研究放最后 2–5m。

## 5. 边界

- 不怪 subagent；是编排/流程（无 timebox、无 rubric、全量重跑、等待）。
- 本文只给候选，不新增 issue/bug 卡，不修改门禁。
- 数字来自 `git log` 的提交时间戳，精度到秒；阶段划分按提交边界。
