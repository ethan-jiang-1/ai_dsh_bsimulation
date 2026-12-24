---
topic: batch-bug-fix-velocity
intent: 记录 2026-12-23 对 Round 6/7 批量修 bug 的精确 git 时间账、closeout 缓存取证与核心源码行号证据
---

# 时点实测：Round 6/7 批量修 Bug 时间账与缓存取证（2026-12-23）

## 1. Round 6 时间账（94 bug，5 个 Change）

来源：`git log --since=2026-12-22T20:00:00+08:00 --pretty=format:"%h %ai %s"`

| Change | 卡数 | 实现提交 | 归档提交 | 实现→归档耗时 | 补丁刷新提交次数 |
|---|---:|---|---|---:|---:|
| `round6-harness-gates-and-runners` (`d87f3f62` → `859601cb`) | 12 | `01:48:58` | `02:31:31` | **42m33s** | 3 (`0c9f0c67`, `268e30ff` 等) |
| `round6-shell-and-host-fences` (`3dbf783a` → `621c0d50`) | 16 | `02:39:18` | `02:54:39` | **15m21s** | 1 (`fa31ad0b`) |
| `round6-parser-and-math-hardening` (`beb75c05` → `01bafe08`) | 18 | `03:01:49` | `03:15:51` | **14m02s** | 2 (`88e7dad8`, `941ccf0f`) |
| `round6-gates-protocol-and-cli-truth` (`b5975d68` → `953f22d7`) | 31 | `03:30:13` | `03:44:57` | **14m44s** | 1 (`5422ffdd`) |
| `round6-cockpit-and-client-truth` (`477abd70` → `96b9ec18`) | 15 | `03:57:20` | `04:03:32` | **6m12s** | 1 (`faf94426`) |

观察：
- 总窗口 `01:43:59 → 04:03:32` = **2h20m**（94 bug），仅“实现完成 → 归档”的尾段合计就占 **~1h33m**。
- **5/5 个 change 全部出现至少 1 次 `refresh reverse patches` 返工提交**，且 Round 6 Change 3 还发生了 `572db871: fix shell-expanded backticks in Change 3 card notes`。

## 2. Round 7 时间账（前 3 个 Change，57 bug）

来源：`git log --pretty=format:"%h %ai %s" -n 16`

| Change | 卡数 | 实现提交 | 归档提交 | 实现→归档耗时 | 备注 |
|---|---:|---|---|---:|---|
| `round7-harness-gates-and-runners` (`e1e2d09a` → `eb005a81`) | 14 | `09:07:37` | `09:47:12` | **39m35s** | `prove-red` 暴露 1 行 `mkdirSync` + `.trimEnd()` 损坏 2 份 patch |
| `round7-host-fences-and-session-lifecycle` (`10129650` → `4094cfb0`) | 13 | `09:58:05` | `10:36:32` | **38m27s** | `BUG-1066` 连续 4 次修 fixture（`10:01→10:35` **34m**）后才定位真根因 `010168be` |
| `round7-gates-cli-and-unit-truth` (`27953d8b`) | 30 | `10:50:54` | 未归档 | 中断时仍卡在收尾 | 独立 review 报 4 个 blocker；`prove-red --batch` 报 4/30 未咬住 |

对比：
- Change 3 实现 30 个 bug 的代码 + 测试仅 **~14m**（`~28s/bug`），而单 change 收尾耗时是实现的 **3–4 倍**。

## 3. `closeout` 遥测与收据缓存取证

### `runtime/reports/closeout/history.jsonl`（全部 6 条）

```json
{"ts":"2026-12-22T02:58:09.670Z","changeId":"closeout-orchestrator-and-review-flow","profile":"checks","durationMs":117223,"receiptHits":0,"receiptMisses":3,"commandsRun":3,"reviewMode":"agent","isolated":false,"ok":true}
{"ts":"2026-12-22T03:12:43.313Z","changeId":"closeout-metabolism-and-budget-guard","profile":"tests","durationMs":381731,"receiptHits":0,"receiptMisses":2,"commandsRun":2,"reviewMode":"agent","isolated":false,"ok":true}
{"ts":"2026-12-22T09:19:16.235Z","changeId":"2026-12-22-placeholder-field-semantics","profile":"unknown","durationMs":334764,"receiptHits":0,"receiptMisses":0,"commandsRun":0,"reviewMode":"subagent:review-placeholders","isolated":false,"ok":false}
{"ts":"2026-12-22T09:23:20.989Z","changeId":"2026-12-22-placeholder-field-semantics","profile":"unknown","durationMs":25090,"receiptHits":0,"receiptMisses":0,"commandsRun":0,"reviewMode":"agent","isolated":false,"ok":false}
{"ts":"2026-12-22T15:11:34.975Z","changeId":"2026-12-22-round4-contract-truth-remediation","profile":"unknown","durationMs":17645,"receiptHits":0,"receiptMisses":0,"commandsRun":0,"reviewMode":"agent","isolated":false,"ok":false}
{"ts":"2026-12-22T15:56:13.537Z","changeId":"2026-12-22-round4-contract-truth-remediation","profile":"pack","durationMs":398433,"receiptHits":0,"receiptMisses":6,"commandsRun":6,"reviewMode":"agent","isolated":false,"ok":true}
```

### `runtime/cache/closeout-receipts/`

共 4 个文件，最新修改时间为 `2026-12-22 23:55`（即 `round4-contract-truth-remediation`）。**2026-12-23 的 Round 6 和 Round 7 零使用、零命中。**

### Round 7 Change 3 单次全量测试实测耗时

- `pnpm test:spec`：178 文件 / 1803 用例 ≈ **63.8s**
- `pnpm test:e2e`：69 文件 / 664 用例 ≈ **98.2s**
- `pnpm verify:fast`：30 门 ≈ **9–11s**

## 4. 关键源码坐标核验

- `tools/dev/closeout-receipt.ts:59`：`DOCS_FIXED_ROOTS = ['docs', 'openspec', '_backlog', '_dist']`，`test:spec`、`test:e2e`、`verify*` 均计入 `fullPassed`（`${docsDigest}::${commandKey}`），改 `_backlog/bugs/*.md` 或 `tasks.md` 都会击穿 `test:e2e` 收据。
- `tools/backlog/prove-red.ts:437-526`：`proveRedBatch` 单 worktree + 单 Vitest，但逐卡串行 apply/run/reset，不做同补丁合并，末尾全量重跑 clean baseline，且不回写卡片。
- `tools/backlog/reverse-patch.ts:1-100`：仅单卡模式，仅输出 stdout，无 `--change --write`。
- `tools/openspec/archive-change.ts:134-143, 373-405`：已支持 `extractBugProveRedNote` 自动关闭 carried `已落修` bug 卡，但当前工具链没有自动生成其匹配格式。
- `tools/openspec/new-change.ts:1-120`：不自动生成 `design.md` `Bug cluster` 表格或 `tasks.md` `归属文件`。
- `checks/gates/openspec.ts:604`：强要求碰 `packages/bizsim-pack/src` 或 `scripts` 的 change 在 `Delivery Record.实际跑了什么` 中同时写出 `test:spec` 和 `test:e2e`。
- `tools/backlog/move.ts:547-560`：仅支持单卡 CLI 调用，无 `--batch`。
