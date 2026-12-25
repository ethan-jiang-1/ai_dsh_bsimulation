---
topic: e2e-quality
intent: e2e 车道最慢 5 个 suite 的下沉审计：哪些是真实进程边界、哪个能下沉
---

# e2e 车道最慢 5 个 suite 下沉审计

数据：`runtime/reports/test/junit-e2e.xml`（2026-12-25 的 test:e2e 全量，69 suite / 1607.7s 合计）。

| 排名 | suite | 时间 / tests | 失败类 | 能否下沉 |
|---|---|---|---|---|
| 1 | `tests/lib/gates/comparison-round.e2e.ts` | 108.96s / 6 | round 数绑定 gate 判定 | **可下沉 spec**：测试内已 `runGate`（in-process），慢在 `initViaCli`/`advanceViaCli`/`bsim` 的 spawn；换成 `runCliInProcess` + 缓存模板即可（类似 `reviewedViaCli`） |
| 2 | `tests/cli/concurrency.e2e.ts` | 103.56s / 14 | 真进程锁竞争 | 不能：seam 是跨进程 lock，spec 看不到 |
| 3 | `tests/cli/runs.e2e.ts` | 88.17s / 19 | CLI 命令面（exit code/list） | 不能：契约就是进程入口 |
| 4 | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` | 73.37s / 9 | CLI 对敌意输入的 containment | 不能：走的是 CLI 入口与真实文件系统 |
| 5 | `tests/cli/setup-data.e2e.ts` | 65.33s / 18 | setup 数据面 | 不能：CLI 入口 |

结论：5 个里 4 个是真正的进程边界（CLI exit code / 锁竞争），**只有 comparison-round 是可下沉候选**。
下一轮可做的下沉：把它改成 in-process CLI helper 后归 spec；预计省 ~100s（占 e2e 合计 6%）。

另：`tests/contracts/*.spec.ts` 的 spec 车道里也有大量 spawn-免费逻辑，不在本表范围。
