# Proposal: host-write-egress-fence-coverage

## Why

The host `tools/pre-execute` fence decides whether an agent may write a human-owned case file or fetch the web. It resolves the target from a fixed list of path field names, enforces against one bound case, and trusts an agent-writable file as the approval. Three observed defects share that one contract:

1. **BUG-732**: `apply_patch` (the only batch writer DSH registers) carries its targets inside `input` patch headers, so the fence read an empty path and allowed the patch to create `human/ANSWERS.json` and rewrite `bin/bsim` while `write` was denied.
2. **BUG-733**: `research/plan.json` and `decisions/DECISIONS.md` were not on the protected list, and web egress trusted `plan.json`'s `status: approved` without any `research_approve` row, so an agent could self-approve a research batch and then fetch its arbitrary URL.
3. **BUG-734**: the fence compared against the session's single bound case, so a bound session could write a sibling case's `human/ANSWERS.json`, and a workspace with several cases that resolves to no single case fell through to "allow" for both writes and web.

## 可观察断言

- 入口: a Lead session bound to a case the way `POST /bizsim/session/enter` binds it (workspace header + working-directory service) calling `write`, `apply_patch`, `bash`, and `web_fetch` in the real DSH `AgentLoop`.
- 看到: every human-owned file (`human/ANSWERS.json`, `research/plan.json`, `decisions/DECISIONS.md`, `bin/bsim*`) is refused for every mutating tool schema in every case of the workspace, `web_fetch` needs a recorded human `research_approve` rather than a file status, a session that resolves to no single case fails closed in a workspace with cases, and ordinary case files stay writable.
- 反例: restoring the old single-path reader makes the `apply_patch` regression go red; dropping the ledger cross-check makes the self-approval regression go red; comparing only the bound case makes the cross-case regression go red.

## What Changes

- One target reader (`argPathsOf`) derives every written path from each tool's own schema: patch headers for `apply_patch`, the path field for every other writer; the runtime smell detector and the trajectory diagnoser use it too.
- One fence scope (`fenceScopeOf`) resolves the workspace and every case under `<workspace>/runs/`; the write fence compares against every case, and a session that resolves to no case denies web (and restricted shell) in a workspace that holds cases.
- One protected-file list drives both halves of the fence (a path comparison for writes, a statement-aware mutation shape for shell): `human/ANSWERS.json`, `research/plan.json`, `decisions/DECISIONS.md`, `bin/bsim`, `bin/bsim.mjs`, `bin/bsim.cmd`.
- The shell half reads statements: a statement that names a protected path is denied unless it is a recognised read shape (`cat`/`grep`/`sed -n`, a copy out, `dd if=`, a redirected-in `tee`, an interpreter with no write primitive, or the case CLI), and redirect targets, wrappers (`env`, `bash -lc`), and `$(…)` bodies are read too. An unenumerated writer therefore fails closed instead of open; the accepted cost is that a statement merely *mentioning* a protected path from an unfamiliar command is refused.
- The approval fact moves to its owner: `researchApprovalOf` (`src/lib/research.ts`) requires the plan's `approved_by` to name a confirmed `research_approve approve` row, and both the host web fence and `bsim research record` read it. An approved plan file that names no such row (or names a wrong one) is denied, and a workspace whose run set is unreadable fails closed instead of falling back to the bound case.
- 明确不做: no `vendor/dsh` edit; no new agent-unwritable approval store (`T-032` stays deferred); no redesign of the shell CLI allowlist; no change to the answerer or the HITL row.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/shared/contracts.ts`
- Compatibility: `answersWriteDecision` / `shellEgressDecision` / `webEgressDecision` still accept a bare run-directory string, so direct callers behave as before; a non-BizSim workspace (no `<ws>/runs`) keeps ambient web and shell access; public bound cases with a human-recorded batch keep fetching.
- Acceptance: `tests/lib/host/dsh-agent-loop-host.spec.ts` (three named regressions) + `tests/hitl/egress.spec.ts` (target reader, protected file list, 29-code inventory) + `pnpm backlog:prove-red` on all three cards.

## Decomposition

- source_issue: `BUG-732-apply-patch-bypasses-answers-and-wrapper-write-fence`
- change_count: 1
- this_change: `host-write-egress-fence-coverage`
- carried_issues: `BUG-733-agent-self-approves-research-plan-bypassing-web-egress`, `BUG-734-multi-case-workspace-cross-case-write-and-unbound-restricted-egress`
- why_this_many: one contract (`openspec/specs/platform/host-boundary/spec.md`, `run/protocol` research approval, `R-023`, `R-029`): a pre-execute fence must resolve the true target of a mutating call, cover every case it can reach, and read human approval from the ledger.
- not_split_because: the three symptoms are three ways the same fence under-reads its scope — one target reader, one scope resolver, and one protected list make all three false; splitting would ship the reader without the scope and leave the fence half-blind.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts`
- seam: protocol
- bounded question: can the pre-execute fence see every target a mutating call writes, in every case the session can reach, and does it read human approval from the ledger rather than an agent-writable file?
- adjacent contracts: `run/protocol` public research approval, `platform/host-boundary` session binding, `R-023` human-owned answers, `R-029` governed fetching, `artifacts/basis` restricted shell fence
- evidence seam: real DSH `AgentLoop` + `@deepseek-ai/dsh-tool-fs` (`applyPatch: true`) + `tools/pre-execute`
- not in scope: OS-level unwritable storage (`T-032`), the answerer row, the shell CLI allowlist grammar, the typed-tool `when` predicate
- triggered policies: `openspec/policies/human-decision-boundaries.md` (H1/H2 stay human-owned)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.ts`
- discovery entry: `packages/bizsim-pack/src/index.ts` (`tools/pre-execute`)
- earliest capture layer: in-process DSH `ToolsService` (`tests/lib/host/dsh-agent-loop-host.spec.ts`)
