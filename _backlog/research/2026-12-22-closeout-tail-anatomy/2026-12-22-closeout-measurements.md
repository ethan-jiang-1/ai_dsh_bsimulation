---
topic: closeout-tail-anatomy
intent: 记录 2026-12-22 的原始测量与复算命令：closeout 各步耗时、verify 报告统计、共享工作树干扰实验、时间戳来源与可复算的 git 查询。
---

# 2026-12-22 closeout 测量

## 1. 门禁与 closeout 计时（macOS，Node 24.23.0）

```
$ time pnpm verify            → real 0m34.528s  (32 gates PASS)
$ time pnpm openspec:check    → real 0m6.728s   (openspec: PASS)
$ time pnpm verify:commit     → real 0m2.561s   (15 gates PASS; 17 skipped)
$ time pnpm exec vitest run --config vitest.config.ts --project node \
    tests/contracts/doc-structure.spec.ts tests/contracts/spec-trace.spec.ts
                              → real 0m4.479s   (24 passed)
$ time pnpm verify:closeout   → real 5m03.799s  (verify 32 gates + test:coverage)
```

verify:closeout 内的 test:coverage：351 files / 3232 tests in 265.7s
- lane: e2e 1009.2s (50.6%), spec 601.0s (30.1%), checks 360.3s (18.1%), entry 24.7s (1.2%)
- coverage: host 125 files, client 48 files → PASS

被锁挡回的那一次（09:13）:

```
$ time pnpm verify:closeout   → real 0m4.959s
verify: a mutation run owns the tree (pid 49111, started 2026-12-22T01:13:09.185Z); wait for it to finish
```

（锁文件 `runtime/mutants.lock`，代码 `checks/mutants/lock.ts`；锁消失后重跑得到上面的 5m04s。）

## 2. verify 报告统计（runtime/reports/verify）

784 个 report 文件（会被 prune）；320 个带 `durationMs`。
- 12-20：11 runs，median 13.2s，max 28.6s
- 12-21：46 runs，median 14.1s，max 38.4s
- 12-22（本次测量前）：3 runs，median 0.7s（含失败 run），max 19.8s

复算：

```python
import json, glob, statistics
ds = [json.load(open(f)) for f in glob.glob('runtime/reports/verify/*.json')]
# d['startedAt'], d['durationMs'], d['command'], d['ok']
```

## 3. 共享工作树干扰实验（复现）

```sh
printf "import { test } from 'vitest'\ntest('probe', () => {})\n" > tests/lib/zz-closeout-probe.spec.ts
pnpm exec vitest run --config vitest.config.ts --project node tests/contracts/doc-structure.spec.ts
# AssertionError: flat suites under tests/lib/: zz-closeout-probe.spec.ts
# Test Files 1 failed (1), Tests 1 failed | 14 passed (15)
rm tests/lib/zz-closeout-probe.spec.ts
```

同一个 suite 也是 `pnpm openspec:archive` 的 `assertDocMapsGreen` 跑的两个 suite 之一
（`tools/openspec/map-guard.ts` → `MAP_SUITES`）。本次 archive 实际被别的 agent 的 3 个 untracked 测试挡下：

```
gates/structure-question-throw is not in the tests/lib map
host/host-workspace-edge-paths is not in the tests/lib map
host/retry-breaker-edge-paths is not in the tests/lib map
```

（本 change 的 doc maps 没有缺行。）

## 4. 时间账的来源

- 本会话的 tool 时间戳（`Time sampled …`）与日志 mtime：
  `runtime/logs/verify-closeout-closeout-proof.log` 04:48:57、
  `runtime/logs/verify-closeout-isolated.log` 05:56:34、`runtime/logs/verify-closeout-isolated2.log` 06:07:08。
- `verify:closeout` 第一轮日志 `runtime/logs/verify-closeout-closeout-proof.log` 内：
  test:spec 84.0s / 170 files 1655 tests；test:e2e 113.8s / 68 files 644 tests；test:checks 47.4s / 106 files 884 tests；verify 32 gates PASS。
- 隔离 worktree 的 `cp -al node_modules` 56.6s（终端 `time` 输出）；vendor 用硬链接（symlink 会让 git 报
  `expected submodule path 'vendor/dsh' not to be a symbolic link`）。
- 04:30 → 06:19（109m）为“实现完成 → commit”的收尾；04:11 → 06:26 为整个会话。

## 5. git 侧复算

```sh
git log --format='%h %ci %s' --since='2026-12-13' | grep -iE 'closeout|archive'
for c in 073527ee fdc8dce2 e9760c51 d3b3d272 c48d575e a6fc6644 2de1dd51; do
  git log -1 --format='%h %ci %s' $c
done
git show --stat 2de1dd51   # verify:closeout -> verify && test:coverage
```

文档体量变化（`git show <rev>:<file> | wc -l`）:

| 文件 | 12-01 | 12-10 | 12-15 | 12-20 | 12-22 08:00 |
|---|---:|---:|---:|---:|---:|
| openspec/methods/bug-fix.md | 472 | 478 | 478 | 478 | 525 |
| docs/engineering/testing.md | 219 | 232 | 231 | 231 | 306 |
| docs/engineering/dev-loop.md | 182 | 185 | 187 | 187 | 205 |
| openspec/AGENTS.md | 68 | 71 | 61 | 61 | 64 |
| openspec/schemas/bizsim/templates/tasks.md | 30 | 30 | 30 | 30 | 31 |

verify gate 数（`checks/gates/index.ts` 的 `GATE_LIST` 条目数）：12-10 = 31，12-15 = 32，12-20 = 32，12-22 = 32。

## 6. 数字的可信边界

- 12-21 的中位数来自本地 `runtime/reports/verify/*.json`（会被 prune；本次测量时 784 个文件、320 个带 durationMs），不代表 CI。
- 本会话的时间账来自 tool 的采样时间（分钟级），不是落盘收据。
- 5m04s 是这台 macOS 上 09:23 的实测，机器有并行负载，可能偏慢；12-21 的 median 14.1s 说明 verify 本身波动很大（14–35s）。
