# Policy: human decision boundaries

> role: guidance only
> scope: OpenSpec change admission; not runtime authority

## Boundary

Agents may analyze, draft, simulate, and recommend. Humans own goals,
priorities, risk appetite, internal-fact validity, organizational feasibility,
scenario choice, candidate adoption, and FINAL sign-off. Humans also exclusively
own any decision to adjust `vendor/dsh` (pin/version bumps); agents never edit,
patch, fork, cherry-pick, or autonomously bump `vendor/dsh`.

## Admission

A change that moves any of those to an agent decision SHALL be rejected or
returned for a human-owned decision. A checker PASS, a panel verdict, or a PEV
PASS is evidence, not consent. Any adjustment to `vendor/dsh` without an
explicit, deterministic human instruction (`class: protected`) or by any means
other than clean upstream sync SHALL be rejected.

## Anti-pattern

An "agent decides, human reviews later" flow that has no explicit human decision
row, or an agent-initiated `vendor/dsh` bump, local patch, fork, or cherry-pick
disguised as a bug fix or workaround. If the decision is business-owned, H0/H1/H2
must record it.

## Shell regex guardrails vs OS boundaries

All existing `tools/pre-execute` fences (`answersWriteDecision`, `shellEgressDecision`,
and protected-path checks under `packages/bizsim-pack/src/hitl/` and `src/host/trace-log.mjs`)
remain mandatory (`R-023`), but their threat model is explicitly split into two classes:

- **Deterministic tool-call boundary**: intercepting structured file-write tools (`write`,
  `edit`, `multi_edit`, `delete`, etc.) targeting `human/ANSWERS.json`, `bin/bsim`, or
  validator-owned `VALIDATE.md` is a deterministic contract guard because the tool receives
  a concrete target path.
- **Compliance shell guardrail (not an adversarial OS sandbox)**: string/regex matching
  over `bash`/`pwsh` commands prevents accidental agent drift, obvious command chaining,
  and routine mistakes on an open shell. String inspection on a Turing-complete shell
  cannot provide adversarial isolation against deliberate obfuscation (base64, interpreter
  eval, indirect symlinks, nested subshells).

Do not enter an unbounded regex arms race claiming OS-level shell sandboxing. Keep
current shell compliance checks intact until upstream DSH provides host-managed,
agent-unwritable HITL storage or read-only mounts (`T-032` in
[openspec/triggers.md](../triggers.md)), at which point `human/ANSWERS.json` migrates out
of the agent-writable directory and shell regexes retire cleanly.
