---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: the gate first caught all 8 real debts; the allowlist is exact and stale/grow/under-max all fail; fixtures cover each case; no product behavior changed. verify 17 gates PASS, test 963/963.
---

# Issue: 复杂度预算门：每个函数有上限，欠债只减不增

## 问题与期望结果

产品代码没有复杂度预算。覆盖率能说明“跑过”，不能说明“一个函数是否还能读”。
启发式 cyclomatic（if/case/catch/for/while/&&/||/??，排除生成的 client）在
`src` + `scripts` 的 470 个函数里测到：95 个 ≥10，30 个 ≥20，8 个 ≥40。

期望：`pnpm verify` 里有一个复杂度门，每个函数有上限（先从 40 开始），
allowlist 只记录当前欠债；新函数超限则红，allowlist 条目改名/消失/继续增长
也红。这样欠债只能减，不能悄悄增加。

## 当前情况

| 函数 | cx | 位置 |
|---|---|---|
| `validateBrief` | 111 | `src/lib/brief-core.mjs` |
| `doctor.run` | 78 | `scripts/bsim/commands/doctor.mjs` |
| `checkPev` | 57 | `src/lib/gates/pev.mjs` |
| `appendDecision` 的 `withLock` 回调 | 50 | `src/lib/ledger.mjs` |
| `checkBasis` | 47 | `src/lib/gates/basis.mjs` |
| `validateState` | 46 | `src/lib/state.mjs` |
| `summarizeSessionLog` 的事件回调 | 42 | `src/lib/session-log.mjs` |
| `checkDerivedV6` | 42 | `src/lib/gates/scenario.mjs` |

计数是“函数自身 body”；嵌套函数单独计。`appendDecision` 本身低于 40，欠债在
它的回调里。`brief-core.mjs` 是 100% 行覆盖，所以 `validateBrief` 的 CRAP 至少
≈ cx；覆盖率救不了它。

## 未决问题

- 用纯 cyclomatic 还是完整 CRAP？——先 cyclomatic；函数级覆盖率要等 W5 的
  lcov，之后再升级为 `cx²(1−cov)³+cx`。
- 预算 40、25 还是 10？——先 40，把 8 个欠债锁住；W4 拆掉 `validateBrief` 后
  再降。10 是长期目标，不是这一轮的门。
- allowlist 的键怎么稳定？——`path::name`；同名函数加 `#2`，行号不进键。

## 下一步

1. `checks/gates/complexity.mjs` + `checks/quality/complexity-budget.json`；
2. 先在真实树上跑（预期 8 个红），记录后再写 allowlist；
3. 负例 fixture（一个超过预算的函数）与 stale/增长条目测试；
4. 接入 `verify`，写 D 记录。

## 方案与取舍

- **ESLint complexity 规则**：新依赖、只覆盖 JS 语法，且 allowlist 不在同一处。
  不选。
- **用已装 `typescript` 的 AST（选中）**：零新依赖，能按函数自身 body 计数、
  能区分嵌套函数，能在测试里喂 fixture。
- **完整 CRAP 现在做**：需要函数级覆盖率；`pnpm test:coverage` 当前只有文件级。
  等 W5 的 lcov 再升级，不把两个工具耦在一轮。
- **只加预算、不降债**：8 个函数会永远留在 allowlist；W4 先拆最大的一个，
  其余按 allowlist 逐次下降。
- **不做门**：没有任何机制阻止新函数超过 40；覆盖率不会红。不选。

## Change map

- change_count: 1
- changes: `2026-11-04-complexity-budget`
- carried_by: none
- why_this_many: 一个工具门 + 一份 allowlist + 一组 fixture，是同一验收面；
  无行为 delta，走 `skip_specs`。
- not_split_because: 门与 allowlist 必须同时落，否则门永远红或 allowlist 无主。
- landing_order: none

## 验收标准

- 真实树先在 8 个函数上红（记录在 Delivery Record），写入 allowlist 后绿；
- 负例：一个新函数 cx > 40 必须红；allowlist 条目消失或 cx 增长必须红；
- `pnpm verify` 包含 `complexity`，耗时 < 3s；
- 不改变任何产品行为，不引入新依赖；
- allowlist 的键稳定（路径 + 函数名），行号移动不触发假红。

## 落地关联

- change: `2026-11-04-complexity-budget` (archived 2026-11-04)
