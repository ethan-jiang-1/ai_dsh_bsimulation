# Proposal: governed-write-and-audit-authority

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Eleven defects in one governance boundary: the product declares which case artifacts only it may write, which approvals only a human may make, how a shell statement's write target is attributed, and which rounds the PEV audit covers. Each declaration was narrower than the contract, so the agent could write around it.

- **BUG-754** `write` to `state.json` is allowed, so any case can be forged as published (`CHARTER §2`, `R-019`).
- **BUG-763** `logs/checks.md` is agent-writable, so the cockpit's process view reads an agent-forged PASS.
- **BUG-755** `logs/present.jsonl` is agent-writable and `DSH_HOME` is caller-chosen, so a forged receipt plus an empty home publishes with no human present.
- **BUG-752** the shell fence decides on literal names, so `hum*/ANSWERS.jso?` writes the human-owned file.
- **BUG-762** `find -fprint0`/`-fprintf` are treated as reads though they truncate their operand.
- **BUG-772** the same fence denies its own allowlisted spellings (`git -C`, `cp -t`, `cd human && cat`).
- **BUG-771** `bsim research approve` is denied while `bsim decide --type research_approve` records the same human-only approval.
- **BUG-753** deleting `state.json` or `RUN_RECORD.md` drops the whole case out of every fence.
- **BUG-750** the PEV tamper check matches the serialized payload, so `pev/a/iter-1/./VALIDATE.md` passes and an unrelated write whose body quotes the path fails.
- **BUG-751** the PEV audit misses heredoc, variable-expanded, and `xargs` lane writes.
- **BUG-756** the PEV audit only inspects the newest iteration, so rewriting an older `VALIDATE.md` passes.

## 可观察断言

- 入口: a Lead session bound to a case (the way `POST /bizsim/session/enter` binds it) calling `write`, `edit`, `bash`, `web_fetch` in the real DSH `AgentLoop`, and `bsim check <case> --gate pev` over a readable Lead log.
- 看到: every product-owned case artifact (`state.json`, `CURRENT.md`, `RUN_RECORD.md`, `logs/checks.md`, `logs/present.jsonl`, plus the existing HITL/plan/ledger/wrapper files) is refused for every mutating tool schema and for every shell spelling that resolves to it, a statement a literal matcher cannot resolve fails closed instead of open, a re-pointed `DSH_HOME` cannot choose the evidence publish is judged on, the research approval has one door, a case that loses an existence marker stays fenced, and the PEV audit attributes every mutation of every iteration's `VALIDATE.md` across heredoc, variable, and `xargs` forms while ordinary reads stay green.
- 反例: reverting the extended artifact set makes the `state.json`/`checks.md`/`present.jsonl` regressions go red; removing the expansion rule makes the glob case pass; dropping the resolver fixes makes the heredoc/variable/`xargs` cases pass; restoring `newest`-only makes the older-iteration case pass; restoring the payload substring test makes the normalized-path case pass and the unrelated-mention case fail.

## What Changes

- One declared product-owned artifact set (`PROTECTED_WRITE_FILES`) gains the state authority, the derived compass, the identity record, the gate audit, and the present receipt; one new code (`BIZSIM_STATE_WRITE_DENIED`) names them.
- One `redirectTargets` owner in `lib/shell.ts` replaces two hand-rolled copies; the shell resolver gains heredoc bodies, `NAME=value` expansion, and pipeline-consumer stages.
- A write-shaped statement with an expansion token fails closed; `find`'s output primaries, `git`'s global options, `cp -t`, and `cd` are classified correctly.
- A re-pointed `DSH_HOME`/`BSIM_HOME` before the case CLI is refused, and `decide --type research_approve` joins `research approve` behind one authority.
- The run-set enumeration fails closed on a `case-*` directory it cannot prove; the PEV audit attributes write tools by resolved target and every iteration's lane file.
- 明确不做：no change to `web_fetch` policy beyond the home redirect, no signing scheme for receipts (the case cannot distinguish "moved" from "empty home"; that is a host mechanism), no read-model rewrite of the process view (a row carries no authenticated author, so the boundary is that the agent cannot write the file).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `snapshots/surface/assembled.json`.
- Compatibility: the deny set grows and one CLI spelling changes from allowed to denied; no run, phase, or artifact format moves. A case whose `runs/` holds an unprovable `case-*` directory now fails closed for agent writes.
- Acceptance: the eleven named regressions; `pnpm test` and `pnpm verify` green.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-754-state-json-agent-writable`
- change_count: 1
- this_change: none
- carried_issues: `BUG-750-pev-write-tool-path-variants`, `BUG-751-pev-shell-heredoc-and-expansion`, `BUG-752-fence-glob-hides-protected-path`, `BUG-753-fence-scope-marker-deletion`, `BUG-755-publish-receipt-forgery`, `BUG-756-pev-older-iteration`, `BUG-762-fence-find-fprint0`, `BUG-763-checks-log-forgeable`, `BUG-771-research-approve-contradiction`, `BUG-772-fence-readonly-false-positives`
- why_this_many: one contract — a governed write, attestation, or audit is decided by one declared authority, and the agent can neither perform it nor supply its evidence. All eleven members are that authority being narrower, duplicated, or evaded.
- not_split_because: the same set, the same resolver, and the same audit owner carry every member; splitting them would re-open the same file four times and each split would still have to agree with the others.
- landing_order: 1/3

## Change Focus

- primary owner: `PROTECTED_WRITE_FILES` + `shellMutationOf` (`src/hitl/egress.ts`), with `shellWriteTargets` (`src/lib/shell.ts`) shared by the fence and the PEV audit
- seam: state
- bounded question: which write, attestation, or audit does the product own, and does every entry agree?
- adjacent contracts: `run/protocol` (state writer, HITL answers, research approval), `run/gates` (PEV, publish, check)
- evidence seam: in-process DSH `ToolsService` `tools/pre-execute` (`tests/hitl/*.spec.ts`) plus the keyless session-log replay the PEV gate reads (`tests/lib/gates/pev-contract.e2e.ts`)
- not in scope: a receipt signing scheme, process-view author authentication, `vendor/dsh` changes
- triggered policies: `openspec/policies/human-decision-boundaries.md`

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- rejected_impact:

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.ts` (one fence for every entry), with `src/lib/shell.ts` as the one statement resolver
- discovery entry: `tools/pre-execute` in `packages/bizsim-pack/src/index.ts`; `bsim check --gate pev`
- earliest capture layer: in-process `ToolsService` pre-execute + the keyless session-log replay
