# Proposal: closeout-latency-and-proof-tooling

## Why

Round 3 从 46 张卡落地到 3 个 change 归档用了 5h31m（7.2 min/bug，Round 2 是 4.3 min/bug；见 `_backlog/research/2026-12-21-round3-closeout-speed-retro`）。其中工具本身的成本与缺陷可以一次消掉：`prove-red` 每张卡都新建 worktree 并起 2 次 Vitest（46 卡 = 46 worktree + 92 次 Vitest，本轮跑了 2–3 轮）且没有批量入口；`-t <title>` 会把以 `--` 开头的永久回归标题当成 Vitest 选项（BUG-924/925 被迫改名）；`redGreenEvidence` 对整个 patch `.trim()` 会吃掉 unified diff 末尾的空白 context 行，`git apply` 报 corrupt patch（只能退回 `git diff -U1`）；收口契约（file-level reverse patch 合法、reviewer timebox 与抽样、中间 targeted 最后 closeout）只散在复盘里。

## 可观察断言

- 入口: `pnpm backlog:prove-red --batch <card>...`（或 `--cards-from <file>`）与 `pnpm backlog:prove-red <card>`
- 看到: 一批卡共用一个 worktree 与一个 watch-mode Vitest 实例，按输入顺序逐张打印与单卡相同的 `prove-red <id>: RED (...)` / `GREEN (file :: title)` 行；以 `--` 开头的永久回归标题能走完 RED→GREEN；末尾是空白 context 行的 reverse patch 被完整读取并通过 `git apply`
- 反例: `testNamePattern` 改回 `-t` 的独立 argv → `--` 开头的标题卡 prove-red 失败；恢复 `.trim()` → 以空白 context 行结尾的 patch 被截断、`git apply` 报 corrupt patch；batch 中某张卡的 reverse patch 不让其 named test 变红 → batch 报该卡 does not bite

## What Changes

- `tools/backlog/prove-red.ts`: 新增 `--batch <card>...` / `--cards-from <file>` 批量入口（导出 `proveRedBatch`）：先校验全部卡，只建 1 个 worktree、起 1 个 watch-mode Vitest 实例；干净树先给每张卡 GREEN，随后逐卡 apply 自己的 reverse patch（只 invalidate 它触达的路径、按标题设 global name pattern、只跑该文件）→ 要求 named test 红 → `git checkout --` 复位；最后再跑一次干净态 GREEN。单卡路径保持兼容。`selectRunner` 改为 `--testNamePattern=<pattern>` 单 argv 传标题，修掉 `--` 开头标题。
- `tools/backlog/card.ts`: `redGreenEvidence` 不再 `.trim()` 整个 patch，只剥首尾换行，保留空白 context 行。
- `tests/checks/backlog/prove-red.test.ts`: 覆盖 `--` 开头标题的 prove-red 端到端、空白 context patch 的解析与 `git apply`、batch 单 worktree、逐卡红绿与复位、non-biting 卡报错、`--cards-from` 解析。
- `openspec/methods/bug-fix.md`: file-level reverse patch 先例（hunk-level 非默认要求）、reviewer ≤20 分钟/只报 blocker/抽样 3–5 张 prove-red/不重跑全量、中间只 targeted/最后跑一次 `verify:closeout`，并指向 batch 入口。
- `docs/engineering/testing.md`: 补 batch 入口一句。
- 明确不做：不改产品代码、不碰 `vendor/dsh`、不加新依赖、不改 reviewer gate 的机械强度、不重做 Track 3 已落地的 `verify:closeout` 内容。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/backlog/prove-red.ts`, `tools/backlog/card.ts`, `tests/checks/backlog/prove-red.test.ts`, `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`
- Compatibility: 单卡 `pnpm backlog:prove-red <card>` 的调用与输出保持不变；批量入口只支持 Vitest 回归，dom-replay 卡仍单卡跑。`redGreenEvidence` 对现有卡片的解析结果不变。
- Acceptance: `pnpm test:checks`、`pnpm verify:closeout`，以及独立 reviewer 复核。

## Decomposition

- source_issue: `2026-12-21-closeout-latency-and-proof-tooling`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 工具成本 + 两个证明工具缺陷 + 收口契约文档，同一「下一轮收口快 3–4 倍」目标，一次 `--no-spec` 落地。
- not_split_because: 三件套共享同一验证入口（prove-red / redGreenEvidence / bug-fix.md），拆开只多一次 change 成本。
- landing_order: 1/1

## Change Focus

- primary owner: `tools/backlog/prove-red.ts`
- seam: gate
- bounded question: 46 张卡的 prove-red 能否在只建 1 个 worktree、起 1 个 Vitest 实例的前提下保住逐卡 RED→GREEN 的证据强度，并修掉 `--` 标题与 patch 末尾空白 context 行两个缺陷？
- adjacent contracts: `tools/backlog/card.ts`, `tests/checks/backlog/prove-red.test.ts`, `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`
- evidence seam: `tests/checks/backlog/prove-red.test.ts`
- not in scope: 产品代码；`vendor/dsh`；新依赖；新的 mutation gate / ledger；Track 3 已落地的 verify:closeout
- triggered policies: `openspec/policies/simple-reliable-control.md`（不新增第二账本），`openspec/policies/evidence-and-claims.md`（证据强度不降）

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/backlog/prove-red.ts`
- discovery entry: `pnpm backlog:prove-red` / `openspec/methods/bug-fix.md`
- earliest capture layer: `tests/checks/backlog/prove-red.test.ts`
