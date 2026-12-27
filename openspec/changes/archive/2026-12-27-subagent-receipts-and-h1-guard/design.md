# Design

## Context

- Touched DSH plugin plane(s): both (deterministic software plane for `bsim journal`, `egress.ts`, `subagent-receipt.ts`, and `gates/trace.ts`; diagnostic show plane for `probes/analyze/trajectory.ts`).
- `RUN_SCHEMA_VERSION` stays `14`; no migration or legacy-run rewrite occurs.
- Checked rejected: `R-003`, `R-019`, `R-020`, `R-021`, `R-023`, `R-024`, `R-027`, `R-028`, `R-029`, `R-060` — all honored (`subagent-receipt.ts` uses zero runtime deps per `R-003`; `bsim journal` keeps one locked writer per `R-019` with declarative flag schema per `R-027`; `checkPresentWorkArtifacts` uses `caseFiles` + `parseDocument`/`sectionBody`/`sectionContentLines` per `R-024`; `journal.md` reuses the existing `PROTECTED_WRITE_FILES` fence without extending dynamic Bash emulation per `R-060`).

## Goals / Non-Goals

- Goals:
  1. Give `journal.md` a single lock-safe CLI verb (`bsim journal`) and deny direct agent/shell writes via `BIZSIM_JOURNAL_WRITE_DENIED`.
  2. Define a strict zero-dependency structured subagent receipt validator (`artifact_path`, `status`, `basis_refs`, `gaps`, `dropped`, `stop_reason`).
  3. Enforce presence-triggered minimal quality on non-template `work/*.md` for `v14+` full-review runs without breaking `v7..v13`, `quick_review`, template-only `work/`, or runs omitting `work/`.
  4. Diagnose anchored `panelist` dispatch prompts in `probe:trajectory` by reusing `findBriefAnchoringErrors` read-only.
- Non-Goals (Deferred per Design §3 and v7..v14 compatibility spike):
  - Retiring `EXECUTE.md`.
  - Adding optional empty `DISPOSITION.md`.
  - Freezing H1 / `PLAN.md` criterion hashes.
  - Bumping `RUN_SCHEMA_VERSION` past `14`.
  - Touching `vendor/dsh/` or pre-writing `docs/reference/spec-trace.md`.

## Decisions

1. **`bsim journal` + `PROTECTED_WRITE_FILES`**: Reuses `appendJournal()` from `src/lib/ledger.ts` (already locked via `withLock` + `writeTransaction`). Calls `assertAgentPack(runDir)` before `appendJournal` (matching `session` BUG-773; `withFileLock` is re-entrant in-process, so delegating locking to `appendJournal()` keeps locking in one place without redundant nesting). Validates `--actor` against `/^[A-Za-z0-9._-]+$/` so heading injection cannot forge entries, and accepts `--text` with `allowFlagLike: true`. Adds `journal.md` to `PROTECTED_WRITE_FILES` with new `BIZSIM_ERROR_CODES.JOURNAL_WRITE_DENIED`; `caseCliVerdict` returns `'read'` for `bsim journal`, keeping the CLI permitted while refusing direct write/edit/shell mutation.
2. **Structured subagent receipt schema**: Added as pure zero-dependency `packages/bizsim-pack/src/lib/subagent-receipt.ts` (registered in `src/README.md` `evidence` group). Requires exact 6-key shape (`artifact_path`, `status`, `basis_refs`, `gaps`, `dropped`, `stop_reason`), rejects unexpected extra fields, enforces bounded string/array limits (checking raw `artifact_path` length and control characters before trimming), safe relative case paths, valid unique `B-\d+` IDs, and `status === 'completed' <=> stop_reason === 'done'`.
3. **Presence-triggered `work/` check**: Placed in `checkV14TraceIntegrity()` after `if (!fullReview) return` in `src/lib/gates/trace.ts`. Iterates `work/*.md` excluding `*.template.md`, fails closed on non-file/unreadable/empty/grammar-broken files, checks `failure modes` + `attacked assumptions` for `red-team.md` and `conclusion` + `evidence` for `<lens>.md` (including descendant-section tables within `[bodyStart, bodyEnd)` so header-only empty nested tables fail closed), and requires `B-\d+` references (`evidence` section for `<lens>.md`). Does NOT require `work/` to exist.
4. **Dispatch-prompt anti-anchoring probe**: `src/lib/trajectory-diagnose.ts` imports `findBriefAnchoringErrors` from `./gates/panel.ts` (no import cycle) and inspects every `lead.calls` entry where `call.name === 'panelist'` inside `detectPanelistDispatchAnchoring`, emitting `panelist-dispatch-anchoring` smells (and catching `GrammarError` as `panelist-dispatch-anchoring-unparsed` so malformed Markdown in ordinary prompts never crashes diagnosis) without modifying any gate decision. `probes/analyze/trajectory.ts` re-exports `findDispatchAnchoringFindings` for direct unit checks and surfaces findings through `--json` / `--strict`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `journal.md` write/shell fence (`egress.ts`) | 未绑定 case / 无 `dirs` 时委派 (`null`) | 非法 `apply_patch`/redirect/shell 目标按现有 `egress.ts` 拒绝 | 所有支持版本统一拒绝直接写 `journal.md`，允许 `bsim journal` | `BIZSIM_JOURNAL_WRITE_DENIED` 拒绝直写与 shell 改写 | 会话无关，仅保护 `scope.cases` 中 case 的 `journal.md` | 改走 `bsim journal` 即可通过；重复直写仍被拒 |
| `bsim journal` CLI (`commands/ledger.ts`) | `--actor` 默认 `lead`；缺 `--text` 报 exit 2 | 未知 flag、`--actor` 含换行/空格、空 `--text` 报 exit 2 | `assertAgentPack` 按现有支持范围检查；不匹配 pack 拒写 | 匹配 pack 持锁追加到 `journal.md` 底部 | 不依赖 `session_id`；持 `withLock` 串行化 | 失败不写入，修正参数后可重试 |
| `validateSubagentReceipt` (`subagent-receipt.ts`) | 缺任一必填键 fail-closed | 非对象、坏 JSON、额外字段、路径穿越、超长/控制字符、非法 enum、重复/非法 `B-*`、`completed` 与非 `done` 矛盾均 fail-closed | 无版本分支，按单一 6 键契约校验 | 严格返回规范化只读 `SubagentReceipt` | 纯函数，无会话状态 | 修正回执字段后重新校验通过 |
| `checkPresentWorkArtifacts` (`gates/trace.ts`) | `work/` 缺失或仅含 `*.template.md` 时直接放行 (0 errors) | 空文件、占位符文本、仅含表头空表、缺必需章节、缺 `B-*`、语法错误 (`GrammarError`) fail-closed | `v7..v13` 与 `quick_review` 豁免不触发 | `v14+` 全流程 (`stress_test`/`decision_review`) 对已存在的非模板 `work/*.md` 生效 | 仅检查磁盘上已存在的产物，与 session 切换无关 | 补齐结构化章节与 `B-*` 引用后重新执行 `checkTrace` 即可通过 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `journal.md` write/shell fence (`egress.ts`) | `canonicalPath` 解析后比对，仍以 `BIZSIM_JOURNAL_WRITE_DENIED` 拒绝 | `unreadable` run set 沿用现有 `WORKSPACE_UNREADABLE` fail-closed |
| `checkPresentWorkArtifacts` (`gates/trace.ts`) | 通过 `caseFiles(runDir)` 读取与 `kind()` 判定，非普通文件/越界链接 fail-closed | `files.read()` 异常转为 `${rel}: <error>` 记录在 gate errors，不抛未捕获异常 |

## Alternatives

- Wait for `RUN_SCHEMA_VERSION` 15 to mandate `work/*.md`, retire `EXECUTE.md`, and freeze H1/`PLAN.md` hashes: rejected for this slice because the compatibility spike proved that would break existing `v14` test runs and fixtures (`review-tamper-audit-v14.spec.ts`, `cli/surface.e2e.ts`, `cli/export.e2e.ts`).
- Duplicate anti-anchoring regexes inside `probes/analyze/trajectory.ts`: rejected because reusing `findBriefAnchoringErrors` keeps one single truth (`R-018` family).
- Promote to openspec/rejected/: no (local-only scoping and deferrals; reuses existing R-003, R-019, R-023, R-024, R-060)

## Risks / Trade-offs

- `checkPresentWorkArtifacts` inspects any non-template `work/*.md` on `v14+` full-review runs (`stress_test`/`decision_review`). If a future run writes an ad-hoc scratch note like `work/notes.md` during a full review without `## Conclusion` / `## Evidence` / `B-*`, `checkTrace` will flag it. Mitigation: `work/` is owned exclusively by analysts (`work/<lens>.md`) and Critic (`work/red-team.md`) per `OWNERS.md`; existing scratch-file tests are either `quick_review`, HITL-only, or do not call `checkTrace`.
- `findBriefAnchoringErrors` matches `Recommendation:` / `verdict:` / leaked enum tokens inside `panelist` dispatch prompts; a diagnostic false positive emits a warning in `probe:trajectory` (and exits 1 only with `--strict`) without blocking any product gate.

## Migration Plan

none (`RUN_SCHEMA_VERSION` remains `14`; all deferred schema-breaking items await a future versioned change).
