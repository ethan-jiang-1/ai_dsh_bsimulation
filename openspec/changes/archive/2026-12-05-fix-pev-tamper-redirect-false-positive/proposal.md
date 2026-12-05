# Proposal: fix-pev-tamper-redirect-false-positive

## Why

In `packages/bizsim-pack/src/lib/gates/pev.mjs`, `SHELL_MUTATE` matched any `>` character anywhere in a shell command payload referencing `VALIDATE.md`. When Lead ran read-only inspection commands such as `cat pev/a/iter-3/VALIDATE.md 2>/dev/null | head -30`, `check --gate pev` flagged it as `Lead session directly modified VALIDATE.md (bash)` and forced a destructive `bsim rerun`.

## 可观察断言

- 入口: Lead 执行只读检查命令（如 `cat pev/a/iter-1/VALIDATE.md 2>/dev/null | head -30`、`sed -n '1,20p' pev/a/iter-1/VALIDATE.md 2>&1`、`cat pev/a/iter-1/VALIDATE.md > /tmp/out.txt`）后运行 `bsim check . --gate pev`
- 看到: `checkPev` 不再误判为 `Lead session directly modified VALIDATE.md`；仅当重定向目标确实指向 `validate.md`（含 `>` / `>>` / `1>` / `&>`）或使用了实际写工具/写命令时才判定篡改
- 反例: 若回退 `packages/bizsim-pack/src/lib/gates/pev.mjs` 的 `SHELL_REDIRECT_VALIDATE` 改为旧的 bare `>`，则 `tests/lib/gates/gates.spec.mjs` 中 `BUG-586: a read-only cat/sed with 2>/dev/null mentioning VALIDATE.md is not tampering` 立即红灯

## What Changes

- 将 `pev.mjs` 中裸 `>` 从通用 `SHELL_MUTATE` 拆分到 `SHELL_REDIRECT_VALIDATE`，要求重定向运算符（`>` / `>>` / `1>` / `&>` 等）的目标文件以 `validate.md` 结尾，且显式排除 `/dev/null` 与 fd 重定向（`2>&1`、`>&2`）以及先指向其他文件的下游管道命令
- 新增 `shellCommandText` 提取 shell tool 的实际命令字符串，仅检查命令文本而非整段 JSON payload 包装
- 明确不做：不放宽写工具（`write`/`edit`/`patch`/`str_replace_editor` write/create/str_replace）、`tee`/`sed -i`/`mv`/`cp`/`rm`/`dd`/`node -e` 等真实写操作边界，也不修改 `bsim rerun` 归档语义

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `tests/lib/gates/gates.spec.mjs`
- Compatibility: Read-only shell commands with `2>/dev/null`, `2>&1`, or unrelated file redirects pass PEV anti-tamper; actual writes and `validate.md` redirects continue to fail
- Acceptance: `node --import ./checks/test/preload.mjs --test tests/lib/gates/gates.spec.mjs tests/lib/gates/pev-contract.e2e.mjs` + `pnpm backlog:prove-red BUG-586-pev-tamper-false-positive-forces-rerun`

## Decomposition

- source_issue: `BUG-586-pev-tamper-false-positive-forces-rerun`
- change_count: 1
- this_change: fix-pev-tamper-redirect-false-positive
- carried_issues: none
- why_this_many: 单一契约家族（`run/gates` PEV shell redirect anti-tamper 判定）
- not_split_because: 单卡片单因单改点
- landing_order: 1 of 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/pev.mjs`
- seam: gate
- bounded question: 如何让 PEV anti-tamper 仅把真正针对 `VALIDATE.md` 的 shell 重定向（`>` / `>>`）和写命令判为篡改，而放行 `2>/dev/null`、`2>&1` 与写入无关路径的重定向？
- adjacent contracts: `run/gates` anti-tamper for write tools (`write`/`edit`/`str_replace_editor`/`tee`/`sed -i`/`node -e`) and validator child session identity
- evidence seam: `tests/lib/gates/gates.spec.mjs` + `tests/lib/gates/pev-contract.e2e.mjs`
- not in scope: `host/trace-log.mjs` host audit logging; `bsim rerun` archive semantics
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/pev.mjs`
- discovery entry: `tests/lib/gates/gates.spec.mjs`
- earliest capture layer: `tests/lib/gates/gates.spec.mjs` (`mutatingValidateToolCall` via `checkGate`)
