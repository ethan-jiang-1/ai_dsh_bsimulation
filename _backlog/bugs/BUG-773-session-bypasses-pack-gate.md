---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: lifecycle-transaction-integrity
family: lifecycle-transaction
---

# BUG-773: bsim session writes state.json on a pack-mismatched or unsupported-schema case

## 症状

把一个案件的 `agent_pack.version/digest` 改成不匹配的值后：

~~~text
bsim session <case> --id session-y-0001   -> exit 0
state.json: "session_id": "session-y-0001", "revision": 13
bsim advance <case> --to closed           -> bsim: agent pack mismatch ...
~~~

即 `session` 用了 `mutateState` 写唯一状态文件，而 `advance`/`decide`/`publish`/`rerun`/`accept-pack` 都会先过 `assertAgentPack`。`run_schema_version: 13` 同样可被链接。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts` 的 `session` handler 直接 `attachSession`，没有 `assertAgentPack`；`src/lib/trace.ts` 的 `attachSession` 内部走 `mutateState`。边界：正常 pack 的链接必须继续；遇到不支持的 schema 应像其他写者一样 fail closed。

## 复现

~~~sh
# 用 home-y 的合法日志 + 把 case.agent_pack 改成 0.0.1
DSH_HOME=<home-y> bsim session <case> --id session-y-0001   # exit 0
grep session_id <case>/state.json                            # 已写入
bsim advance <case> --to closed                              # mismatch，exit 2
~~~

## 本该红的检查

gate-space：所有状态写者的 pack-gate 一致性；BUG-723 只修了 `bsim calc`。

## 修复编组

- 编组: cluster
- 共同契约: 一次生命周期变更对目标校验前置条件，把 state/ledger/audit 作为一次事务提交，且每个结局恰好一条审计行。（family: `lifecycle-transaction`）
- 同组: BUG-765-advance-closed-route, BUG-768-decide-partial-write, BUG-774-publish-refusal-no-audit, BUG-779-research-plan-terminal-write, BUG-780-advance-audit-atomicity（主卡 BUG-768-decide-partial-write）
- 不并组: BUG-755（publish receipt 的权威）、BUG-763（checks.md 可写）
- 落地顺序: 3/3

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `bsim session refuses a mismatched or unsupported case before writing state`
- 边界: 正常 pack 的 session 链接、已链接案件的重链不变。

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts`、`packages/bizsim-pack/src/lib/trace.ts`、`tests/cli/commands.spec.ts`。
