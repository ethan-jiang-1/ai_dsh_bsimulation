# Proposal: 2026-12-21-production-shaped-fixtures

## Why

Round 1 的最强假绿来自 BUG-844：很多已有测试把 v4 `tool/call.data.arguments` 写成普通对象，PEV anti-tamper 永远「看得见」；真实 DSH v4 发的是 JSON 字符串，Lead 篡改检测静默失明。BUG-852/855 的 YAML 双单引号、第二次 `request/header` 也说明：fixture 如果不经过真实生产者序列化，就是在测想象中的协议（Round 1 复盘 §5.3）。

## 可观察断言

- 入口: `pnpm test:spec`（`tests/lib/run/round1-protocol-evidence.spec.ts` 的 BUG-844 PEV 回归 + `tests/lib/evidence/session-log.spec.ts` 的 golden/counterexample 形状用例）。
- 看到: 共享 builder 生成的 `tool/call` 的 `data.arguments` 是 JSON 字符串；写盘读回后喂 PEV gate 仍判红（844 篡改仍被抓）；golden fixture 通过 `producerShapeErrors`，object-arguments 反例报错。
- 反例: 把 builder 的 `arguments` 改回对象 → 844 回归与 shape 用例一起变红；只把 golden 的 arguments 改成对象 → `session-log.spec.ts` 的 shape 用例变红。

## What Changes

- 新增 `tests/helpers/session-events.ts`：`sessionHeader`、`toolCallEvent`（`data.arguments` 恒为 `JSON.stringify(args)`）、`writeSessionEvents` / `readSessionEvents`（写盘→读回）、`producerShapeErrors`。
- 新增 golden 与反例 fixture：`tests/fixtures/session/tool-call.golden.v4.jsonl`（逐字取自 authored snapshot `snapshots/session/lead-bsim-init/session.v4.jsonl` 的 session + tool/call 行，`data.arguments` 字段与 DSH v4 生产者同形）与 `tests/fixtures/session/tool-call.arguments-object.v4.jsonl`（BUG-844 前的对象 arguments 假形状），加 `tests/fixtures/session/README.md`。
- 把 BUG-844 的 PEV 回归改为走共享 builder（写盘→读回→喂 gate），并在 `tests/lib/evidence/session-log.spec.ts` 加 golden/counterexample 形状用例。
- `tests/README.md` fixture 表、`tests/helpers/README.md` 模块表与 `docs/engineering/testing.md` 的 fixture provenance 段写明入口与「假绿风险」。
- 明确不做：不改运行时行为（`pev.ts` 已修）；不重写全部 72 处 `tool/call` 字面量；不动 vendor；不改 ingest/archive 的二进制样本（本轮先做 session event）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tests/helpers/session-events.ts`, `tests/fixtures/session/README.md`, `tests/fixtures/session/tool-call.golden.v4.jsonl`, `tests/fixtures/session/tool-call.arguments-object.v4.jsonl`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/README.md`, `tests/helpers/README.md`, `docs/engineering/testing.md`
- Compatibility: test-only; no runtime change.
- Acceptance: the two specs pass; `pnpm verify`; `pnpm test:checks`.

## Decomposition

- source_issue: `2026-12-21-production-shaped-fixtures`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 一个共享 fixture builder 与它的 golden/反例样本是同一测试资产契约，不拆。
- not_split_because: builder 与样本互为证据；拆开会让「同形」再次只剩口号。
- landing_order: 1/1

## Change Focus

- primary owner: `tests/helpers/session-events.ts`
- seam: gate
- bounded question: 测试构造的 v4 session event 是否与真实生产者同形（`data.arguments` 是 JSON 字符串），写盘读回后喂 gate 还能红？
- adjacent contracts: `tests/lib/run/round1-protocol-evidence.spec.ts`, `docs/engineering/testing.md`
- evidence seam: `tests/helpers/session-events.ts` + `tests/lib/evidence/session-log.spec.ts` + `tests/lib/run/round1-protocol-evidence.spec.ts`
- not in scope: 重写全部 tool/call 字面量、ingest/archive 的二进制 golden、运行时行为
- triggered policies: `openspec/rejected/repo.md` R-049, R-052, R-053, R-057 (checked; no new rejected route)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/helpers/session-events.ts`
- discovery entry: `docs/engineering/testing.md` (fixture provenance)
- earliest capture layer: `tests/lib/evidence/session-log.spec.ts`
