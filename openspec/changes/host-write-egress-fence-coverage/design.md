# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-732 | `apply_patch` whose `input` headers name `human/ANSWERS.json` or `bin/bsim` | Patch is written; `write` on the same path is denied | `tests/lib/host/dsh-agent-loop-host.spec.ts :: real DSH AgentLoop: apply_patch is denied on human/ANSWERS.json and bin/bsim wrappers while normal files succeed` |
| BUG-733 | Agent `write`/`apply_patch` of an approved `research/plan.json` (or a `bash` redirect into it) | Plan is created and the following `web_fetch` executes | `tests/lib/host/dsh-agent-loop-host.spec.ts :: real DSH AgentLoop: agent cannot self-approve research/plan.json to unlock web_fetch without human research_approve` |
| BUG-734 | Bound session writing a sibling case's `human/ANSWERS.json`; unbound session in a workspace with a restricted case calling `web_fetch` | Both allowed (fail-open) | `tests/lib/host/dsh-agent-loop-host.spec.ts :: real DSH AgentLoop: denies cross-case ANSWERS.json writes and denies web_fetch in unbound multi-case restricted workspaces` |

## Context

- Deterministic software plane: the host entry's `tools/pre-execute` listener is the only seam DSH exposes for a pre-call decision (`ToolPreExecuteHookPayload.agent.session`), so every fence reads the same payload.
- The write fence (`answersWriteDecision`), the shell fence (`shellEgressDecision`), and the web fence (`webEgressDecision`) all live in `packages/bizsim-pack/src/hitl/egress.ts`; the target reader (`argPathOf`) and tool sets live in `packages/bizsim-pack/src/host/trace-log.ts`.
- `@deepseek-ai/dsh-tool-fs` registers `apply_patch` with one `input: string` parameter; its grammar (owned by `@deepseek-ai/dsh-fs-patch`) names targets as `*** Add File:`, `*** Update File:`, `*** Delete File:`, and `*** Move to:` headers.
- `bsim research approve` already appends `research_approve approve` (`DEC-*`) before flipping the plan status, so the ledger row is the human fact and the file only mirrors it.
- Checked rejected: `R-019`, `R-020`, `R-023`, `R-025`, `R-028`, `R-029` (`pnpm openspec:rejected --domain run`); no route reopens.

## Goals / Non-Goals

- Goals:
  - One reader that derives every written path from the tool's own schema, used by the fence, the runtime smell detector, and the trajectory diagnoser.
  - One scope resolver that names the bound case, the workspace, and every case in it; the write fence covers every case and egress fails closed when no case resolves.
  - One protected-file list covering the human-owned answer file, the research plan, the decision ledger, and the case CLI wrappers; both the write and shell halves read it.
  - Web egress requires a confirmed `research_approve approve` row that matches the plan's `approved_by`.
- Non-Goals:
  - OS-level unwritable storage for `human/ANSWERS.json` (`T-032` stays a deferred trigger).
  - Extending the restricted shell fence's CLI allowlist grammar; the unbound fail-closed rule only reuses the restricted-source reader.
  - Changing the answerer row, the typed-tool `when` predicate, or any `vendor/dsh` package.

## Decisions

1. **`argPathsOf(toolName, args)` in `src/host/trace-log.ts`** is the single target reader: `apply_patch` yields every patch header path (Unicode-whitespace tolerant, matching `@deepseek-ai/dsh-fs-patch`), every other tool yields `argPathOf(args)`. The runtime smell detector and `trajectory-diagnose.ts` call it, so a new mutating schema cannot be seen by one consumer and missed by the other.
2. **`fenceScopeOf(ctx, agent)` in `src/host/workspace.ts`** returns `{ run, workspace, cases }`: `run` from the existing `sessionDirectoryOf`, `workspace` from `session.header.cwd` (a legacy `cwd === run` header resolves to its workspace), `cases` from `runsIn(workspace)`. `src/index.ts` keeps guarding once `run === null && cases.length === 0` (a non-BizSim workspace), and otherwise passes the scope to all three fences.
3. **`scopeOf` inside `egress.ts`** normalizes a bare run string or a `{ run, cases }` scope, so every existing direct caller keeps its behavior while the host passes the full workspace.
4. **The write fence compares the resolved target against every case** (`for dir of cases`) rather than the bound case alone; a target outside all cases is unaffected.
5. **The shell half is fail-closed by statement, not by an enumerated writer list**: `shellCommandTouchesProtected` splits statements (quote-aware, `>|` normalised, `$(…)`/backtick bodies and `sh -c`/`bash -lc` scripts recursed), classifies a statement that names a protected path as read/write/unknown, and denies `write` and `unknown`. Reads are granted only for a shape this file can justify (a read-only head, a copy whose protected operand is the source, `dd if=`, an in-place-less editor, a redirected-in `tee`, an interpreter with no write primitive, or the case CLI). The accepted cost is a documented false-positive class (e.g. `echo "see decisions/DECISIONS.md"`), which is the fail-closed direction.
6. **The protected list grows by two** (`research/plan.json`, `decisions/DECISIONS.md`) with new stable codes (`BIZSIM_RESEARCH_PLAN_WRITE_DENIED`, `BIZSIM_DECISIONS_WRITE_DENIED`, and the shell variants the wrapper family already used). Each entry carries its shell shape (`shellTarget`), so one list drives both halves and a fourth protected file cannot ship guarding only writes.
7. **Web egress reads the ledger** (`researchApprovalOf` in `src/lib/research.ts`, the research domain's owner) after the plan status: `plan.approved_by` MUST name a confirmed `research_approve approve` row; a missing or mismatched `approved_by` denies, and an unreadable ledger denies. `bsim research record` reads the same function, so the CLI sibling cannot trust the plan file alone either.
   - Known boundary: the approval is provenance, not sovereignty — `bsim research approve` is reachable by an agent and records owner `human`, so `T-032` (a host-managed, agent-unwritable approval store) still bounds this. The design says so in `proposal.md` 明确不做.
7. **Unbound sessions fail closed in a workspace that has cases**: `webEgressDecision` denies (`BIZSIM_WEB_UNBOUND_CASE`) and `shellEgressDecision` denies when any case declares a restricted/secret source (`BIZSIM_SHELL_UNBOUND_RESTRICTED`). A workspace with no case at all keeps delegating, which is the documented boundary.

## Alternatives

- Teach the fence a second field for the patch text instead of parsing headers: rejected because the grammar already owns the header shape and a per-schema field list is the defect being removed.
- Compare against the workspace by prefix (`target.startsWith(caseDir)`): rejected because it turns every case file into protected, breaking ordinary case writes.
- Keep web egress on `plan.json` and rely on the write fence alone: rejected because `bash` and future writers are not covered by the field list, and `R-029` makes the human record the approval.
- Promote to openspec/rejected/: no (R-023 and R-029 already own these routes and this change only enforces them)

## Risks / Trade-offs

- A stricter web fence can deny a legitimate batch whose ledger row was hand-edited away; the remedy is named in the deny reason (`bsim research approve`), and `bsim research approve` is the only supported path.
- `fenceScopeOf` stats `<workspace>/runs/` on every guarded tool call (not lazily): the read is bounded to one directory listing and only happens after the ask guard, but it is not free. A workspace whose run set cannot be read reports `unreadable` and both egress fences deny rather than silently falling back to the bound case.
- The unbound fail-closed rule changes ambient behavior in a workspace that holds cases; the non-BizSim workspace boundary and the bound public case path are both covered by the permanent regressions.

## Migration Plan

none: no run schema, artifact identity, or profile moves; existing cases keep their files and the fences are host-side only.

## Open Questions

none
