# Design

## Context

Plane: deterministic software plane. One `tools/pre-execute` hook in
`src/index.ts` calls `answersWriteDecision`; one `bsim check --gate pev` reads
the Lead session log. Both already read their targets through `src/lib/shell.ts`.

Constraints:

- the fence is a **compliance guardrail, not an OS sandbox**
  (`openspec/policies/human-decision-boundaries.md`): string inspection over a
  Turing-complete shell cannot be adversarial isolation, so the rule is
  "unenumerated writers fail closed", never an unbounded parser arms race;
- `R-019`/`R-023`/`R-029` forbid agent writes to `state.json`, agent-supplied HITL
  answers, and ungoverned web fetching — the fix may only narrow;
- the vendor tree is read-only.

- Checked rejected: run (R-019 second state writer, R-021 log-first publish, R-023 HITL ownership, R-029 approved research only); repo (R-050 red-first, R-053 push proof). None forbids this repair; the fix is the measured enforcement of exactly those rules.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-754 | `write {file_path:'state.json'}` | allowed; case forged as published | `tests/hitl/egress.spec.ts :: the write fence refuses state.json, CURRENT.md, RUN_RECORD.md, and logs/checks.md` |
| BUG-763 | append a PASS row to `logs/checks.md` | process view reads the forged PASS | `tests/hitl/egress.spec.ts :: the write fence refuses logs/checks.md so the process view cannot be forged` |
| BUG-755 | forged receipt + empty `DSH_HOME` | publishes with no human present | `tests/hitl/egress.spec.ts :: a publish receipt cannot be minted: present.jsonl and the product home stay product-owned` |
| BUG-752 | `printf x > hum*/ANSWERS.jso?` | allowed, file written | `tests/hitl/egress.spec.ts :: the shell fence refuses a glob that expands to a protected file` |
| BUG-762 | `find . -fprint0 human/ANSWERS.json` | treated as a read | `tests/hitl/egress.spec.ts :: find -fprint0 and -fprintf are writes, not reads` |
| BUG-772 | `git -C . diff`, `cp -t`, `cd human && cat` | allowed reads denied | `tests/hitl/egress.spec.ts :: git -C, cp -t, and cd-then-read keep protected reads allowed` |
| BUG-771 | `bsim decide --type research_approve` | human-only approval recorded by the agent | `tests/hitl/egress.spec.ts :: the research approval authority has one owner across bsim research approve and bsim decide` |
| BUG-753 | `rm state.json`, then any write | whole case out of scope | `tests/hitl/hitl.spec.ts :: a case that loses a marker file stays fenced or fails closed` |
| BUG-750 | `edit` `pev/a/iter-1/./VALIDATE.md` | payload substring misses it; unrelated mention fails | `tests/lib/gates/pev-contract.e2e.ts :: PEV attributes normalized write-tool paths and ignores unrelated mentions` |
| BUG-751 | heredoc, `$f`, `ls … \| xargs` | PEV sees no target | `tests/lib/gates/pev-contract.e2e.ts :: PEV attributes heredoc, variable-expanded, and xargs lane writes` |
| BUG-756 | tamper `iter-1` while `iter-2` exists | only the newest is audited | `tests/lib/gates/pev-contract.e2e.ts :: PEV attributes tampering in every iteration, not only the newest` |

## Goals / Non-Goals

- Goal: one declared artifact set, one statement resolver, one round scope.
- Goal: the fence's false *denials* are fixed too — a guardrail that cries wolf
  gets switched off, which is how BUG-772 became a real risk.
- Non-goal: proving a receipt's author (needs a host signature; the case cannot
  tell "moved to another home" from "empty home").
- Non-goal: an authenticated `logs/checks.md` row (no author marker exists).
- Non-goal: enumerating every shell form (policy forbids the arms race).

## Decisions

- **Declare the set, do not enumerate the writers.** `PROTECTED_WRITE_FILES`
  stays the single authority; the state trio, the audit, and the receipt join it.
  The derived basename/directory indexes follow automatically, so a new entry is
  one row, not three.
- **Unresolvable write targets fail closed, unresolvable reads do not.** The
  predicate is "a redirect target, or a destructive/tee/dd operand, carries a
  glob/variable/brace token". `grep -n foo *.md` and `find . -name '*.md'` stay
  legal, which keeps the guardrail usable (BUG-752).
- **One `redirectTargets` owner.** Two hand-rolled copies of the same redirect
  loop already existed (fence + resolver); the repair deletes one fact copy.
- **The resolver is shared, the policy is not.** `shellWriteTargets` now resolves
  heredoc bodies, `NAME=value`, and pipeline consumers; the fence asks "is it
  protected", the PEV audit asks "is it this lane file". Same attribution, two
  questions.
- **PEV attributes by resolved target, never by payload.** The payload is JSON:
  it contains the path in `./` spellings the literal comparison misses and in
  unrelated bodies it does not mean a write (BUG-750).
- **Fail closed on an unprovable case directory.** `runs/<case-*>` that is not
  renderable means the run set cannot be determined — the same state BUG-734
  already treated as unreadable (BUG-753).
- **One door for the research approval.** The fence denies both spellings and
  the intake skill stops telling the Lead to run either.
- 明确不做：no receipt signature, no audit-row authentication, no new `verify` gate.

## Alternatives

- Reject every statement containing a shell metacharacter: loses ordinary reads
  and would push agents to `python3 -c` shims — worse, since an interpreter
  inline script is already `unknown` and denied.
- Give the PEV audit the fence's `mentionsProtectedPath`: it answers a different
  question (protected vs. this lane file) and reintroduces the payload match.
- Sign `logs/present.jsonl` rows: needs a host key and a rotation story; that is
  a `platform/host-boundary` change, not a bug fix.
- Promote to openspec/rejected/: no (local; R-019/R-023/R-029 already carry the durable prohibition)

## Risks / Trade-offs

- **The deny set is now larger and the fence is a guardrail**: a statement that
  could reach a protected file is refused even when it would not have. Accepted:
  the alternative is the state authority being writable.
- **`ftok`-style false denials** (`> out-*.log`): a write-shaped statement with a
  glob target local to `work/` is refused. Accepted for now; the card's boundary
  covers reads, and an agent can use a literal path.
- **`env DSH_HOME=… bsim <any subcommand>` is refused**, including `status`.
  Accepted: which subcommand reads evidence is not the agent's choice.
- **Prompt ledger moved** because the intake skill text changed; the surface
  snapshot is re-recorded in the same landing.

## Migration Plan

none: no run, phase, artifact format, or spec identity moves. A workspace holding
a damaged `runs/case-*` directory starts failing closed for agent writes, which is
the intended repair.

## Open Questions

none
