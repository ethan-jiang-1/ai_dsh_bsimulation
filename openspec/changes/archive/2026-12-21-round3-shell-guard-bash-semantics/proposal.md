# Proposal: 2026-12-21-round3-shell-guard-bash-semantics

## Why

Round 3 动态猎虫新报 7 张 P0 卡（BUG-910..916），共享同一规则：

> **shell 守卫必须看到 bash 真正会执行的那个写目标**：引号、展开、注释、脚本与重解析语义在放行前归约到同一写目标。

7 张卡是同一条规则在 bash 语义上的 7 个缺口（Round 2 的 ANSI-C quoting / line continuation 修复之后的新风险面）：

- **BUG-910** ANSI-C NUL 截断被实现为整词封死：bash 保留相邻后缀（`$'state\x00'.json` → `state.json`），guard 丢掉 `.json`。
- **BUG-911** bash 花括号展开 `{s,}tate.json` 不解析：`rm`/`tee`/`truncate` 的操作数被 bash 展开后写 `state.json`。
- **BUG-912** bash locale quote `$"..."` 保留 `$` 在 guard token 里，bash 丢掉它（`$"state"$".json"` → `state.json`）。
- **BUG-913** shell 运行时重解析文本（`eval`、`bash -c "$(...)"`、`printf | sh`、`sh <<< "$(...)"`）被 guard 当成只读生产者。
- **BUG-914** 脚本文件内容不读：`bash file`、`python3 file`、`sed -f`、`awk -f`、`source` 执行的文件不在 guard 的视野里。
- **BUG-915** 注释 / heredoc 正文里的撇号让 quote 状态失同步，吞掉后面的写。
- **BUG-916** Lead role guard 的 `shellWriteTargets` 把 `$(echo panel)` / `${x:+x}` 当字面路径，Lead 可写 `VALIDATE.md` / `panel/verdicts/*.json`。

## 可观察断言

- 入口: `bash` tool guard（`evaluateHostToolGuard` / `answersWriteDecision` / `shellEgressDecision` / `isProtectedBashWrite`）；真实 `/bin/bash -c` 为 oracle
- 看到: 7 条永久回归通过；7 类攻击命令被 guard 拒绝，且真 bash 在同样命令下不改写受保护文件；既有合法 bash 命令仍通过
- 反例: 回退任一卡的修复 hunk → 该卡的永久回归变红（`pnpm backlog:prove-red <card>` RED→GREEN）

## What Changes

- **BUG-910**：`shellStatements` 的 ANSI-C 解码只在 ANSI-C 段内 NUL 截断，后续相邻文本仍拼接（不再整词封死）。
- **BUG-911**：guard 解析 bash 花括号展开产生的操作数候选，把展开后的受保护目标纳入判定。
- **BUG-912**：`$"..."` locale quote 按 `"..."` 处理，`$` 不进 token。
- **BUG-913**：`eval` / `-c "$(...)"` / `printf | sh` / here-string 的运行时文本按 shell 代码再分析，或 fail closed。
- **BUG-914**：`bash file` / `python3 file` / `sed -f` / `awk -f` / `source` 的脚本文件内容在 guard 内被读取并分析（含预算与不可读 fail closed）。
- **BUG-915**：tokenizer 跳过 `#` 注释与 heredoc body，不让其中的撇号污染 quote 状态。
- **BUG-916**：`shellWriteTargets` 解析命令替换 / 参数展开后的 role-owned 路径，Lead role guard 拒绝。
- 明确不做：不改 `vendor/dsh`；不新增 spec 条款（全部 `x-conforms-to` 既有 requirement）；不做 drive-by 重构；不碰非 shell cluster 的卡。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/trace-log.ts`; tests: `tests/hitl/bash-differential.e2e.ts` 及 shell/role guard 的 spec
- Compatibility: 不放宽任何写围栏；只让 guard 看到真实 bash 语义，合法命令（读、普通 work/ 写入）保持通过
- Acceptance: 7 条永久回归（design.md Bug cluster 表）；`pnpm test:spec`、`pnpm test:e2e`、`pnpm verify:closeout` 全绿；7 张卡各自 `prove-red` RED→GREEN

## Decomposition

- source_issue: `BUG-910-ansi-c-nul-truncation-word-seal`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-911-bash-brace-expansion-guard-bypass`, `BUG-912-bash-locale-quote-guard-bypass`, `BUG-913-shell-reparsed-runtime-text-bypass`, `BUG-914-shell-script-file-content-opaque`, `BUG-915-shell-comment-heredoc-quote-desync`, `BUG-916-role-guard-path-expansion-bypass`
- why_this_many: 用户要求 change 数压到最少；7 张卡共享一条规则（guard 必须看到 bash 真正会执行的写目标），同一 owner 集（`lib/shell.ts` → `hitl/egress.ts` / `hitl/role-guard.ts`），一个 landing 覆盖全部 bash 语义缺口。
- not_split_because: 7 个机制都归约到同一个 shell 词法/语义模型；拆成 7 个 change 会把 proposal/design/tasks/review/archive 成本乘 7，与用户要求相反。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/shell.ts`
- seam: gate
- bounded question: 7 类 bash 语义输入是否都被 guard 归约到 bash 真正会写的那个目标，且合法命令不误伤？
- adjacent contracts: `openspec/specs/platform/host-boundary/spec.md`, `openspec/specs/agent/orchestration/spec.md`, `openspec/specs/run/protocol/spec.md`, `openspec/specs/artifacts/basis/spec.md`
- evidence seam: `tests/hitl/bash-differential.e2e.ts`
- not in scope: `vendor/dsh`；新 spec 条款；Round 3 其他 cluster（parser / case truth / dev tooling）；drive-by refactor
- triggered policies: `openspec/rejected/run.md` R-019/R-023/R-024, `openspec/rejected/platform.md` R-001, `openspec/rejected/agent.md` R-014 (checked; no route revived)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/shell.ts`
- discovery entry: `tests/hitl/bash-differential.e2e.ts`
- earliest capture layer: `tests/hitl/bash-differential.e2e.ts`
