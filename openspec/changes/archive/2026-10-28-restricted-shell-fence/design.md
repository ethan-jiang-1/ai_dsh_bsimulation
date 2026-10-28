# Design

## Context

The guard is a `tools/pre-execute` listener in the host half. It knows the
session's effective directory and the tool name/arguments. Only the Lead preset
carries `tool-bash`; the CLI is the Lead's main write path. The source ledger
(`basis/sources.json`) is the only place sensitivity is declared, and a run
before the Basis exists has no ledger.

## Goals / Non-Goals

- Goal: a restricted run cannot send content out through the shell.
- Goal: `./bin/bsim …` keeps working in that run.
- Non-goal: OS network isolation, or defending against a user who deletes the
  ledger.

## Decisions

- **Allowlist the case CLI, not a network blacklist.** `curl|wget|nc|ssh` names
  are trivially evaded; four exact CLI forms are stable and cover the product.
- **Reject chaining/substitution first.** `;`, `&&`, `||`, `|`, backticks, and
  `$(` are denied even when the prefix is the CLI.
- **No ledger, no fence.** A missing/unreadable `basis/sources.json` means no
  restricted source is declared; fencing there would block the CLI at intake.
  The web guard keeps its own fail-closed behavior for unreadable ledgers.
- **Only `bash`.** Other tools are covered by the web guard or by the fs policy.

## Alternatives

- **Deny all bash on restricted runs.** Rejected: the Lead cannot advance or
  publish.
- **Match network client names.** Rejected: evadable (`python -c`, `node -e`).
- **Rely on the sandbox.** Rejected: the sandbox governs file effects, not
  network.

## Risks / Trade-offs

- [A user legitimately needs `grep` via bash in a restricted run] → The fs
  tools cover reads; the error names the rule, and the user can drop the
  restriction or start a new run.
- [A CLI command with shell quoting trips the chaining check] → The check only
  looks for the six characters; ordinary `./bin/bsim decide …` arguments pass.
- [A ledger deleted to bypass] → Out of scope; the gates fail without it.

## Migration Plan

None. The guard reads the same ledger; no case or state format changes.
