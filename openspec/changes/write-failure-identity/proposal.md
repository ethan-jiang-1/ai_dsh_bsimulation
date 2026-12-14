# Proposal: write-failure-identity

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

A failed case-file write or audit append currently shows the host's absolute path,
the temp file name, and the kernel errno:

```text
bsim: could not append the check audit row: G19: append failed for checks.md: EISDIR: illegal operation on a directory, open '/var/folders/.../case/logs/checks.md'
G18: /private/var/folders/.../case/logs/checks.md is a symlink -> /etc/hosts; refusing to write through it
```

`CHARTER.md` §3 says a gate returns data, never a raw fs exception; the existing
requirement in `run/lifecycle` already makes CLI diagnostics name the artifact.
BUG-775/778 landed that sentence for gate and read paths; the write, append, and
transaction surfaces kept `errorMessageOf(error)`, which carries `open '<absolute>'`.
The identity of a write failure is *which run-relative artifact* and *which class*,
not which directory the operator's machine happened to use.

## 可观察断言

- 入口: `bsim check` on a case whose `logs/checks.md` is a directory or a symlink; `bsim research plan` whose derived Markdown target is a directory. The same sentences reach `publish`, `rerun`, and every `writeTransaction` caller.
- 看到: a failed write or audit append names the run-relative artifact (`logs/checks.md`, `research/RESEARCH_PLAN.md`) and the failure class (directory / symlink / permission / space / missing / atomic), keeps the rule id `G18`/`G19`/`G20`, and contains no host path, temp name, or errno text.
- 反例: restoring the raw `errorMessageOf` rendering in `writeAtomic`, `appendContained`, `writeTransaction`, or the containment walker makes `tests/cli/commands-errors.spec.ts :: a failed audit append names the artifact, not the host path` fail on `/var/`, `EISDIR`, or the temp name.

## What Changes

- One failure classifier (`value.fsFailureCategoryOf`) maps an fs failure to a bounded class; the reader and the writer both ask it instead of each keeping an errno table.
- `writeAtomic`, `appendContained`, and `writeTransaction` render `<run-relative artifact>: <class>` and never the kernel text; `writeTransaction` names the entry whose commit broke and its rollback entries.
- The containment walker (`paths.ts`) renders the run-relative path in its `G18`/`G17` sentences, keeping the symlink target.
- 明确不做：no change to the success path, the audit row format, the rule ids, the read-path status classification, or any gate's acceptance. No spec delta: the existing requirement already forbids raw errno.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

This is a conforming repair of `run/lifecycle::CLI commands report missing, unreadable, malformed, or non-object artifacts by name`; the cited requirement already forbids raw errno, so no delta is written.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/value.ts`, `packages/bizsim-pack/src/lib/read.ts`, `tests/cli/commands-errors.spec.ts`
- Compatibility: read-path messages keep their exact sentences; only the write-side sentence and the absolute path in the containment sentence change.
- Acceptance: the permanent regression above, plus the existing artifact-gate, archive, and publish suites staying green.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-787-write-failure-absolute-path`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one contract: a case diagnostic names the run-relative artifact and the failure class.
- not_split_because: `writeAtomic`, `appendContained`, `writeTransaction`, and the containment walker are one rendering surface with one classifier; splitting them would leave two vocabularies.
- landing_order: 1/1

## Change Focus

- primary owner: `src/lib/write.ts` (write failure rendering), with `paths.ts` as the containment sentence it delegates to
- seam: state
- bounded question: what may a failed write tell the operator?
- adjacent contracts: `run/lifecycle` CLI diagnostics, `CHARTER.md` §3 (a gate returns data), BUG-775/778's read-path sentence
- evidence seam: the shipped CLI over a real case with a fault-injected sink
- not in scope: audit row format, success messages, read `ReadResult` status vocabulary, `case-ops` directory-move errors
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `src/lib/write.ts` (G17-G20 channel, `R-024`)
- discovery entry: AGENTS.md → run-playbook → `bsim check`; the failure text itself names the artifact
- earliest capture layer: the writer's one sentence, asserted at the CLI entry in `tests/cli/commands-errors.spec.ts`
