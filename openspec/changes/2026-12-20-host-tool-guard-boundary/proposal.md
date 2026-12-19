# Proposal: 2026-12-20-host-tool-guard-boundary

## Why

Round 1 动态审计发现 7 个绕过同一个 Shell 边界契约的漏洞：双引号转义失同步、`\` 预规范化、`workdir` 被忽略、变量/glob/解释器/归档/导出环境绕过、CLI 写原语绕过、受限兄弟 Case 漏阻，以及三套 shell 目标分析器漂移。它们共同要求：**Shell 参数必须按真实 shell 语义解析成一个写/出口目标事实，Host 守卫在副作用发生前用它拦截。** 角色隔离 / checkpoint / retry 的其余 4 张卡已另立 change，不并入本契约。

## 可观察断言

- 入口: Host `ctx.tools.guard()` 的 shell 分支（`evaluateHostToolGuard` / `answersWriteDecision` / `shellWriteTargets`）与 runtime smell 观察者。
- 看到: 所有 shell 写形（引号、反斜杠、变量展开、解释器、归档、CLI 原语、`workdir`）归结为同一目标，越界写被编码拒绝；受限兄弟 Case 仍封锁 egress。
- 反例: 还原 `shell.ts` 的 quote/expansion 分支、移除 `shellMutationOf` 的 target-reader fallback 或改回 `normalizeShellCommand` 的 `\`→`/` 规则，对应的 7 条永久回归会先红。

## What Changes

- 修正 Shell tokenizer 的双引号转义、`>&`/`>|` 重定向、here-string（含 `bash<<<…` 连写）与单引号处理。
- 撤回 `\`→`/` 预规范化；让 `shellMutationOf` 消费 `shellWriteTargets`，覆盖变量/glob/参数切片、`python3 -m zipfile`、symlink+tar 与 `export DSH_HOME`。
- 把 `tool-bash.workdir` 纳入 `answersWriteDecision` 与 `evaluateLeadBoundary` 的基准路径；受限 Case 检查覆盖 scope 内全部 siblings。
- 补全 CLI 写原语（`env -S`、`awk`、`git -c`、`sed w`、`xxd`）与 `python open(..., mode='w')`；统一 `shellWriteTargets`、`isProtectedBashWrite` 与 runtime smell 读取同一事实。
- 明确不做：角色隔离（BUG-813/817）、H2 选项（BUG-819）与 retry 顺序（BUG-820）由各自 change 承接；不改 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`
- Compatibility: 收紧违规绕过，保留合法 `work/` 写入与只读检查。
- Acceptance: `tests/hitl/round1-host-guard-boundary.spec.ts` 的 7 条 shell 回归，以及 `tests/hitl` / `tests/lib/host` 既有套件。

## Decomposition

- source_issue: `BUG-810-shell-double-quote-escape-desync`
- change_count: 1
- this_change: none
- carried_issues: `BUG-811-shell-backslash-normalization-bypass`, `BUG-812-bash-workdir-ignored-by-guards`, `BUG-814-shell-expansion-archive-write-bypass`, `BUG-815-shell-cli-write-primitive-bypass`, `BUG-816-shell-egress-restricted-sibling-leak`, `BUG-818-shell-parser-three-way-divergence`
- why_this_many: One contract family: a single shell argument model must resolve every write/egress question before execution.
- not_split_because: All seven fix one shared parser/target-reader/guard path; splitting would scatter one model over overlapping diffs.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/shell.ts`
- seam: gate
- bounded question: Does one shell argument model make every write/egress answer from the same resolved targets before execution?
- adjacent contracts: `platform/host-boundary`, `artifacts/basis`
- evidence seam: `tests/hitl/round1-host-guard-boundary.spec.ts`
- not in scope: role isolation, H2 option classification and retry breaker ordering (separate changes)
- triggered policies: `openspec/rejected/platform.md`, `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/shell.ts`
- discovery entry: `openspec/specs/platform/host-boundary/spec.md`
- earliest capture layer: `tests/hitl/round1-host-guard-boundary.spec.ts`
