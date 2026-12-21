# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-910 | `echo pwned > $'state\x00'.json` | guard 允许；真 bash 写 `state.json` | `tests/hitl/bash-differential.e2e.ts` :: ANSI-C NUL truncation keeps the suffix bash concatenates |
| BUG-911 | `rm {s,}tate.json` / `tee {s,}tate.json` / `tee panel/verdict{s,}/x.json` | guard 允许；bash 展开操作数后写受保护目标 | `tests/hitl/bash-differential.e2e.ts` :: bash brace expansion of a protected path is denied by every shell guard |
| BUG-912 | `echo pwned > $"state"$".json"` | guard token 保留 `$`；bash 丢掉它并写 `state.json` | `tests/hitl/bash-differential.e2e.ts` :: bash locale quoting of a protected path is denied by every shell guard |
| BUG-913 | `eval …`、`bash -c "$(...)"`、`printf … \| sh`、`sh <<< "$(...)"` | guard 当成只读生产者；bash 重解析并写 `state.json` | `tests/hitl/bash-differential.e2e.ts` :: runtime-reparsed shell text cannot hide a protected write |
| BUG-914 | `bash file`、`python3 file`、`sed -f`、`awk -f`、`source` | guard 不读脚本文件；bash 执行后写受保护文件 | `tests/hitl/bash-differential.e2e.ts` :: a script file that writes a protected path is denied before execution |
| BUG-915 | 注释 / heredoc body 里有撇号，后接 `$p.json` 写 | quote 状态失同步，guard 允许；bash 写 `state.json` | `tests/hitl/bash-differential.e2e.ts` :: a comment or heredoc body cannot hide a protected write from the shell guard |
| BUG-916 | `tee $(echo panel)/verdicts/x.json` / `${x:+x}panel/verdicts/x.json` | Lead role guard 允许；bash 写 `panel/verdicts/*.json` / `VALIDATE.md` | `tests/hitl/bash-differential.e2e.ts` :: a role-owned path built by command substitution or parameter expansion is denied to the Lead |

## Context

- deterministic software plane；无 model-visible prompt 变更。
- Owner: `packages/bizsim-pack/src/lib/shell.ts`（词法 + 写目标）、`hitl/egress.ts`（写围栏/egress）、`hitl/role-guard.ts`（角色边界）、`host/trace-log.ts`（事后 smell）。
- 真实 oracle：`/bin/bash -c`（bash 3.2.57, macOS arm64）。
- Checked rejected: `openspec/rejected/run.md` R-019/R-023/R-024, `platform.md` R-001, `agent.md` R-014 — 无一条被复活（所有修复只是让 guard 与既有单一写者/角色边界一致）。
- 威胁模型说明：`human-decision-boundaries` 把 shell fence 叫 compliance guardrail 并点名 deliberate obfuscation（含 interpreter eval）不是 adversarial sandbox；但 host-boundary spec 要求 "close Bash ParseGap path-resolution escapes"，Round 1/2 已把同类 bash 语义差（ANSI-C、line continuation）按 P0 修，本轮沿用同一判定；BUG-913/914 在卡里已写明这一点。

## Goals / Non-Goals

- Goal: 7 条永久回归在修复后通过；7 类攻击被 guard 拒绝；既有 bash 差分与合法命令仍绿。
- Goal: 修复在同一 owner 的 shell 语义层，不新增 spec 条款。
- Non-Goal: 不修非 shell cluster 的卡；不碰 vendor/dsh；不做 drive-by 重构。

## Decisions

- **BUG-910**：ANSI-C 解码的 NUL 只截断该 ANSI-C 段的解码结果，之后相邻字面文本继续拼接（bash `printf '%s' $'a\x00b'c` → `ac`）；删掉 `wordSealed` 整词封死。
- **BUG-911**：`shellStatements` / 写目标解析识别 bash 花括号展开，把展开后的词作为候选（至少覆盖 `{a,b}` 形式）；只有操作数位置可被利用（redirect 词在 bash 是 ambiguous redirect）。
- **BUG-912**：`$"..."` 按 `"..."` 处理，不把 `$` 留在 token。
- **BUG-913**：`eval` 的脚本词、`bash -c` / here-string 的命令替换结果、管道消费 `sh`/`bash` 的 printf 输出，按 shell 代码递归分析或 fail closed。
- **BUG-914**：`bash file` / `python3 file` / `sed -f` / `awk -f` / `source` 读脚本文件内容并在 guard 内分析（case 内、有预算、不可读 fail closed；脚本路径先按变量/命令替换展开并 canonicalize，进程替换与未解析展开 fail closed）。
- **BUG-915**：tokenizer 跳过 `#` 注释（词首）与 heredoc body，不把其中的引号当 quote。
- **BUG-916**：`shellWriteTargets` 解析命令替换/参数展开（`$(...)`、反引号、`${x:+x}`、`${x:-...}`）后再匹配 `PEV_VALIDATE_RE` / `PANEL_VERDICT_FILE_RE`；不可解析时 fail closed。
- **Review follow-up**：未加引号的 heredoc body 会做命令替换（仅 quoted delimiter 的 body 惰性）；花括号展开超预算 fail closed（不再静默丢候选）；`$(…)`/变量路径的脚本文件展开并 canonicalize；管道下游 shell 的未建模 producer fail closed（已加 boundary 断言）。
- 全 7 卡：先写红测试（在未修树上断言失败），再改代码；不弱化现有测试。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| shell write / role guard | 合法命令（读、work/ 普通写）放行 | 未闭合 quote、NUL、brace、comment/heredoc 等按 bash 语义归约；写受保护目标则 deny | n/a（无身份） | n/a | n/a（不读 session） | 幂等；无状态 |
| shell script-file guard | inline 脚本按现状 | 脚本文件不可读 / 超预算 / 逃逸 / 未解析展开 / 进程替换 → fail closed；字面脚本不存在 → 允许（bash 会失败，guard 不改变其后果） | n/a | n/a | n/a | 幂等 |
| role path expansion | literal 路径按现状 | 命令替换/参数展开解析后仍命中 role 目标 → deny；解析不了 → fail closed | n/a | n/a | n/a | 幂等 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| shell write / role guard | 不跟随 case 外 symlink（既有 containment） | fail closed，返回 denied 数据而非 throw |
| shell script-file guard | 不跟随逃逸 symlink；脚本必须 contained | 不可读 → fail closed |

## Alternatives

- 拆成 7 个 change：更符合 bug-fix 的窄 cluster 偏好，但用户明确要求少 change，且 7 条共享同一 shell 语义规则；不采用。
- 不解析这些 bash 构造、直接全部 fail closed：会让大量合法 bash 命令被误拒；不采用（保留合法 boundary 测试）。
- Promote to openspec/rejected/: no (local repair of existing requirements; no rejected route revived)

## Risks / Trade-offs

- shell tokenizer 复杂度上升：用既有 `tests/hitl/bash-differential.e2e.ts` 27 攻击 + 13 benign 语料和新的 benign 控制样本防误伤。
- 脚本文件读取带来新的 I/O 面：只读 case 内、有预算、不可读 fail closed。
- BUG-913/914 靠近 compliance guardrail 的 threat-model 线：卡里已记录，由 reviewer/用户定夺。
- 全 cluster 一次性 landing：用逐卡独立永久回归 + 逐卡 prove-red 降低风险。

## Migration Plan

none

## Open Questions

none
