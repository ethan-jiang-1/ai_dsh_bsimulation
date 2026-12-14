# Proposal: host-monotonic-role-guards-and-bash-parsegap

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

1. `packages/bizsim-pack/src/index.ts` currently registers `answersWriteDecision`, `shellEgressDecision`, `webEgressDecision`, and `askTimeoutDecision` on `ctx.on('tools/pre-execute', ...)`, which runs BEFORE `ctx.tools.guard()` and is trivially bypassed if any peer listener registers with `{ prepend: true }` and returns `{ kind: 'allow' }`.
2. Furthermore, the four subagent presets (`analyst`, `critic`, `panelist`, `validator`) mount no `tool-bash` (only `tool-fs` and `tool-skill`), yet the host enforces zero preset-scoped read/write boundaries at runtime (`panelist` can read sibling verdicts, `validator` can read PEV-A/PEV-C `EXECUTE.md` and `panel/verdicts/`, workers can write outside their lanes, and `lead` can overwrite `VALIDATE.md`/`panel/verdicts/*.json` or write/present `deliverables/FINAL.md` before H2).
3. Meanwhile, real `/bin/bash -c` + SHA-256 differential probing against `packages/bizsim-pack/src/hitl/egress.ts` and `packages/bizsim-pack/src/lib/shell.ts` exposes real ParseGap bypasses (`12 FN / 4 FP` in the initial probe plus bundled recursive `cp -af`, flagged wrappers `env -i`/`nice`, subshells `(cd ...)`, `python3 -m json.tool - state.json`, `sed -n '1s/.../iw'`, `sed -f`, and `-mjson.tool` FP — expanded to 40 samples in `bash-differential.e2e.ts`).

## 可观察断言

- 入口: `packages/bizsim-pack/src/index.ts` mounted in a live DSH Cordis `Context` / `ToolExecutionPipeline` (`tools.guard`) and `answersWriteDecision` under real `/bin/bash -c`.
- 看到: peer `{ prepend: true }` `{ kind: 'allow' }` hooks cannot bypass HITL/shell/web/role guards; all five presets are confined to their declared read/write surfaces (covering both PEV-A and PEV-C paths, `panelist` single-verdict isolation, pre-H2 `FINAL.md`/`present` blocking with `structure.ts`-aligned `reviewed`+H2 unlocking); and real-Bash ParseGap samples drop to `0 FN / 0 FP`.
- 反例: reverting `ctx.tools.guard()` back to `ctx.on('tools/pre-execute', ...)` or restoring `shell.ts`/`egress.ts` prior logic makes `tests/lib/host/host-role-guards.spec.ts` and `tests/hitl/bash-differential.e2e.ts` fail immediately.

## What Changes

- Migrate all host pre-execution enforcement (`askTimeoutDecision`, `answersWriteDecision`, `shellEgressDecision`, `webEgressDecision`, plus unified 5-role fences) onto one single monotonic `ctx.tools.guard()` registration inside `ctx.inject(['tools'], ...)` via `packages/bizsim-pack/src/hitl/` (`role-guard.ts`), and remove the `ctx.on('tools/pre-execute', ...)` listener from `packages/bizsim-pack/src/index.ts`.
- Add 6 machine error codes (`ROLE_WRITE_SCOPE`, `PANELIST_BLIND_READ`, `VALIDATOR_BLIND_READ`, `MINEFIELD_ROLE_WRITE`, `PRE_H2_FINAL_WRITE`, `PRE_H2_PRESENT`) to `packages/bizsim-pack/src/shared/contracts.ts`.
- Fix `<>` read-write redirection, subshells/brace groups, command-wrapper unwrapping, `python -m` targets, `cp -t` targets, and `sed` script flags/`-f` in `packages/bizsim-pack/src/lib/shell.ts`, and close the Bash ParseGap bypasses and FP cases (plus `unreadable` shell checks) in `packages/bizsim-pack/src/hitl/egress.ts`.
- Update existing host/HITL test stubs in `tests/hitl/egress.spec.ts`, `tests/hitl/hitl.spec.ts`, `tests/lib/host/host-apply.spec.ts`, `tests/lib/host/host-trace-log.spec.ts`, and `tests/lib/host/dsh-agent-loop-host.spec.ts`, plus `docs/architecture/traces-and-feedback.md` and `docs/reference/spec-trace.md`.
- 明确不做：do not modify `vendor/dsh/` (`R-001`), do not migrate `human/ANSWERS.json` out of `<runDir>` (`T-032`), do not add base64/obfuscation arms-race heuristics beyond shell-parser closure (`T-032`), and do not block non-BizSim workspaces (`R-059`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-boundary`: Enforce host HITL/egress fences and 5-role read/write boundaries monotonically via `ctx.tools.guard()` with Bash ParseGap closure and fail-closed `apply_patch`/`present` inspection.
- `agent/orchestration`: Enforce runtime `tool-fs`, `present`, and shell role boundaries matching each shipped preset's isolated lane and blind-review rules (PEV-A, PEV-C, sibling verdicts, and H2 gating).

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/` (`role-guard.ts`), `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/index.ts`, `docs/architecture/traces-and-feedback.md`, `docs/reference/spec-trace.md`.
- Compatibility: Existing unbound root sessions on non-BizSim directories stay untouched (`R-059`); `lead` root sessions retain normal case edits (e.g., `notes-round-1.md` via `apply_patch`), no-candidate `finalize` at `reviewed` with H2 recorded (`candidate_disposition` in `reviewed`/`validated`) unlocks `FINAL.md` and `present`, and `validator` accepts both `pev/a/.../VALIDATE.md` and `candidates/<id>/pev/c/.../VALIDATE.md`.
- Acceptance: `tests/hitl/bash-differential.e2e.ts` (initial `12 FN / 4 FP` + review bypasses RED -> `0/0` GREEN on 40 samples), `tests/lib/host/host-role-guards.spec.ts` (real `ToolExecutionPipeline` bypass + cross-role/`glob`/`grep`/subagent attacks + positive journeys RED -> GREEN), updated 5 suites + `pnpm build:pack && pnpm verify --strict-warnings && pnpm test:spec && pnpm test:checks` (plus `e2e`/`evidence` with pre-existing `lead-bsim-init` drift deferred to Phase 2).

## Decomposition

- source_issue: `2026-12-14-host-monotonic-role-guards-and-bash-parsegap`
- change_count: 1
- this_change: `host-monotonic-role-guards-and-bash-parsegap`
- carried_issues: none
- why_this_many: One cohesive contract change migrating host enforcement onto `ctx.tools.guard()` across `platform/host-boundary` and `agent/orchestration` while closing real-Bash `ParseGap` defects on the same fence seam.
- not_split_because: Migrating `tools/pre-execute` to `ctx.tools.guard()`, enforcing 5-role fences, and hardening the shared shell/egress evaluator share one runtime boundary and test fixture surface.
- landing_order: 1/4

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts`
- seam: protocol
- bounded question: How should the host enforce egress and 5-role read/write isolation monotonically on DSH `ctx.tools.guard()` without breaking `reviewed` H2 no-candidate finalization, PEV-C validation, or polite non-BizSim pass-through?
- adjacent contracts: `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`
- evidence seam: Real `/bin/bash -c` SHA-256 differential harness (`tests/hitl/`) and real Cordis `ToolExecutionPipeline` (`tests/lib/host/`)
- not in scope: `human/ANSWERS.json` path migration (`T-032`), prompt/skill copy sync (Phase 2), dynamic context re-anchoring and retry breaker (Phase 3), and repo mutant expansion (Phase 4)
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.ts`
- discovery entry: `packages/bizsim-pack/src/index.ts`
- earliest capture layer: in-process DSH `ToolsService` (`tests/lib/host/`) & `/bin/bash` differential (`tests/hitl/`)
