# Method: defect → fix change

A bug is a claim that the system violates a contract it already has. The issue
track asks *what is the smallest change that carries the contract?*; this track
asks *what causal claim explains the symptom, and what repair makes that claim
false?* The method owns diagnosis. The card's states are
[_backlog/AGENTS.md](../../_backlog/AGENTS.md); the bug template and fix pointer are
[_backlog/bugs/README.md](../../_backlog/bugs/README.md); the change lifecycle is
[openspec/AGENTS.md](../AGENTS.md); the red→green mechanics are
`pnpm backlog:prove-red` and [testing](../../docs/engineering/testing.md). Do not restate
them here.

**The ladder.** `症状 → 复现 → 定位 → 根因 → 编组 → 修好判据 → 红 → 绿 → 变异 → 评审`.
The four states already carry it: `调查中` owns observation through cause;
`修就绪` is the claim that the cause, the cluster, and the criterion are known;
`已落修` is the experiment; `已修` is the reviewed close. There is no fifth
state: `修就绪` already names the point where the diagnosis must be complete, so
the reproduction and the cluster decision are conditions of that state, not new
statuses.

One card's path; the arrows that go back are the model, not a failure:

```text
调查中   症状 → 复现 → 定位 → 根因
           │      │
           │      └─ 不复现 ──────────────→ 需要人
           └─ 契约未定 ───────────────────→ issue
                              ↓
修就绪   编组（solo / cluster）→ 修好判据（永久回归 + boundary）
                              ↓
         红 → 修复 → 绿 → 变异
                              ├─ 变异不咬 ───→ 回到根因
                              ↓
已落修   评审 → 已修 → 归档
```

| Step | Written in | State it supports |
|---|---|---|
| name the contract | `## 症状` | `调查中` |
| reproduce | `## 复现` | `调查中` |
| localize + explain | `## 根因` | `修就绪` |
| form the cluster | `## 修复编组` | `修就绪` |
| answer the omission | `## 本该红的检查` | `修就绪` (P0/P1) |
| scope | `## 修好判据` | `修就绪` |
| lock | `## 红绿证据` + `- 永久回归` | `已落修` |
| land | `fix: <change>` + `## 修复关联` | `已落修` |
| review | `review: ...` | `已修` |

## When to use it

Use it when **all** are true:

- the behavior violates a contract that already exists — a spec requirement, a
  CHARTER invariant, a gate, or a documented CLI behavior;
- the correct behavior is decided; the question is *why the system does not do
  it*, not *what it should do*;
- the symptom is observable on an entry that ships (CLI, tarball, client, run
  gate);
- a live card exists in `_backlog/bugs/` and is `调查中`, `修就绪`, or `已落修`
  (a closed card is history; a regression is a new card).

If the correct behavior is undecided, stop: that is an
[issue](../../_backlog/issues/README.md). If both are true — a violation plus an undecided
remedy — open the bug for the violation and an issue for the decision; the fix
must not invent the remedy. If the observation is environment, unsupported
input, or user error, it is not a bug: close `不修` with the reason, or open an
issue if support should change.

## Step 0 — name the contract

Before reproducing, quote the line the behavior violates: a requirement in
`openspec/specs/<capability>/spec.md` (flat or nested `<domain>/<capability>`),
a CHARTER invariant, a gate's failure
ledger, or a test that encodes the intended behavior. If you cannot quote it,
you have a wish or an issue, not a defect: open an [issue](../../_backlog/issues/README.md),
and use [issues-to-openspec](issues-to-openspec.md) when it is ready.

The quote goes in `## 症状` as expected vs actual. It is what makes the fix
reviewable: a repair that makes the example pass but leaves the contract
ambiguous is not a fix.

## Step 1 — reproduce (`调查中`)

The reproduction is the bug's definition. Record it in `## 复现` as the smallest
deterministic procedure that shows the defect on the entry that ships:

- the exact command / input / fixture, the environment, and the observed vs
  expected output. Run it and paste what it printed: a described reproduction
  that was not run is a claim;
- the lane that matches the evidence ([testing.md](../../docs/engineering/testing.md)); a
  hand-mounted fixture proves the contract, not the entry;
- if it is timing-dependent, the rate and the conditions; control the clock or
  order in the permanent test.

A path into `runtime/` is a convenience, not a reproduction: a fresh clone,
another OS, or the next agent cannot run it. Carry the commands and inputs in
the card, or make the permanent test the reproduction.

If it does not reproduce, stay in `调查中`. Use `需要人` when only the reporter's
environment can show it; never infer a cause from a report. A defect that
vanishes on retry is not diagnosed: record the rate, and treat retry, timeout,
or sleep as a hypothesis, not a fix.

## Step 2 — localize (`调查中`)

Narrow the failing surface until the cause is a candidate, not a guess:

- **differential** — the same input on a working path, or the failing input with
  one variable changed;
- **bisect** — the commit, config value, or data shape that flips it;
- **trace** — the stage, branch, or call that first diverges from the contract.

Record the evidence in `## 根因` (the differential, the trace, the flipped
variable). The line that throws is a symptom until the mechanism is shown; a
stack trace names where the system noticed, not why it was wrong.

Stop localizing when the candidate predicts a boundary: which neighboring
inputs, paths, or modes must remain unaffected, and why. That prediction becomes
the second half of `## 修好判据`.

## Step 3 — explain the cause (`调查中` → `修就绪`)

`## 根因` is a causal mechanism, not a location:

- **trigger** — the input, state, or environment that starts it;
- **mechanism** — which invariant is violated, in which owner (module, gate,
  protocol), and how that produces the symptom;
- **boundary** — which neighboring paths are unaffected, and why;
- **falsifier** — what observation would show the claim is wrong. At landing the
  reverse patch is that observation: re-introduce the mechanism and the
  permanent regression must go red.

Name the owner (symbol or module), not a line number; line numbers rot.
"`writeBrief` uses `writeFileSync`, which follows symlinks" is a mechanism;
"the bug is in `brief-render.mjs:172`" is a location. "It writes to the wrong
path" is the symptom restated.

Answer `## 本该红的检查` before leaving `调查中`: which existing check face should
have failed, and why it did not — a missing **space** (no test at that entry),
**execution** (the test never ran), **type** (the assertion was too weak),
**entry** (the fixture bypassed the seam), **assertion** (it asserted the
accepting path only), or **visibility** (the failure was skipped). P0/P1 must
answer; a P2 may write `none: <reason>`, which is a decision, not an omission.
`none: this is a new face` is legal; then the permanent regression is the new
face, not a duplicate.

`## 修好判据` names the permanent regression (`<file> :: <title>`) and the
boundary that must remain green. The test may not exist yet at `修就绪`; it must
exist by `已落修`, where the gate checks it.

One cause per card. If the diagnosis reveals a second mechanism, open a second
bug and cross-reference; if the same mechanism produces a second symptom, extend
`## 症状` / `## 复现`. Do not let one card become a bucket.

## Step 4 — form the repair cluster (`修就绪`)

A cluster is not "bugs found together". It is **one contract family — one rule
or invariant, in one owner or a small set of owners that must apply it — with
several symptoms**: the rule is the identity, the cards are evidence. Before
creating a change, run one cluster pass over the open bug cards:

1. **Inventory** — list the candidates. Same area, wave, or session is a hint,
   not a criterion. Include only cards that quote their contract (Step 0) and
   have a reproduction (Step 1).
2. **Normalize** — for each card, one line: trigger → path → observed vs
   expected. If two cards need different words for "expected", they may not share
   a contract.
3. **Hypothesize the shared contract** — one sentence, or a small set of clauses,
   that names the same rule and the owners that must apply it: *if this rule
   held, every member's reproduction would pass*. If the clauses are independent
   rules, they are different clusters.
4. **Falsify the grouping** — take the member whose path is most different and
   check whether the same rule explains it. If the hypothesis explains only some
   members, split; the others have a different rule. Two clauses on the same rule
   or transaction can be one cluster; two independent rules are two.
5. **Bound the cluster** — name the rule, the owners, the members, and the
   **non-members** (cards that look similar but are not this contract). The
   non-members keep the change from becoming a bucket.
6. **Decide the landing** — one change when the contract family is one and the
   fix is one coherent diff; N changes when there are N contract families, or a
   member needs a different approval or an independent landing.

| Question | One change (cluster) | Separate changes |
|---|---|---|
| Shared contract? | one rule explains every member | each member needs its own rule |
| Owner/seam? | one owner, or coupled owners applying the same rule | unrelated rules |
| Contract? | same contract; no delta, or one delta | different capabilities, or a `protected` member |
| Landing? | one diff, one review, one archive | a member is blocked, or a prerequisite must land first |
| Size? | the diff and test matrix review as one behavior | the change would mix independent behaviors |

**Card count is not the boundary; contract families are.** Seven cards with one
contract and one change is cheaper and clearer than seven changes; one change
with two contract families is a bucket. The issue side's "N > 3 is a smell"
applies to *families* here, not to cards.

### Record the cluster

The primary card carries the decision; the change repeats it.

```markdown
## 修复编组

- 编组: cluster
- 共同契约: the brief write is one transaction over regular files inside the case
- 同组: BUG-070-brief-write-partial, BUG-071-brief-write-symlink
- 不并组: none: no other open card shares this write path
- 落地顺序: 1/1
```

A solo bug writes `- 编组: solo`, `- 共同契约: none: one symptom, one contract`,
and `- 同组: none`. Every member of a cluster writes `- 编组: cluster`; the
primary names the shared contract and every member, a carried member names the
primary in `同组` and may write `- 共同契约: see <primary>`.

The change's `## Decomposition` repeats it:

```markdown
- source_issue: `BUG-070-brief-write-partial`
- carried_issues: `BUG-071-brief-write-symlink`
- why_this_many: one contract: the brief write is one transaction; 2 cards, one landing.
- not_split_because: the preflight, the atomic rename, and the symlink refusal are one write path.
```

The change's `design.md` carries the member table, one row per card:

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-070 | FINAL read-only | ASSESSMENT changed, DECISION stale | `tests/cli/commands.spec.mjs :: ...` |
| BUG-071 | ASSESSMENT symlink | outside file rewritten | `tests/cli/commands.spec.mjs :: ...` |

Name the change for the contract, not the card IDs: `brief-write-integrity`,
`case-identity-containment`. The proposal's Why lists each member with its
symptom, then the contract; What Changes is organized by the contract. A
proposal that lists only the primary bug makes the other cards invisible.

A member that turns out to need a product decision, a different contract, or a
`vendor/dsh` edit leaves the cluster: `需要人`/issue, and the rest lands. A
cluster is not a package deal.

## Step 5 — scope the repair (`修就绪`)

Fix the invariant where it belongs — one owner, or the small set of owners that
must apply the same rule. The target is the smallest diff that makes the
invariant true, not the smallest diff that makes the recorded example pass:

- **sweep the mechanism** — search for the same primitive or pattern (the same
  `has()` substring check, the same `readFileSync` + `writeFileSync` pair, the
  same suffix fallback). Fix the live siblings in this change, with a card each,
  or name them out of scope with a reason; a live sibling is another bug, not
  cleanup.
- **preserve the boundary** — the paths that must stay working get a passing
  case, not a comment.
- **do not reintroduce a rejected route** — before coding, check the owning
  domain's `openspec/rejected/<domain>.md` (`R-NNN`) so the fix does not revive
  an explicitly rejected seam or workaround.
- **do not change the contract** — no spec, test, or gate edit that accepts the
  behavior. If the correct behavior needs to change, stop: that is an issue, and
  the work is a contract change, not a bug fix.
- **do not drive-by refactor** — a rename, a move, or a cleanup the invariant
  does not require makes the reverse patch unreviewable. Land it separately.
- **fix the generator, not the artifact** — a defect in a generated file is fixed
  where it is generated; editing the output is a symptom patch the next run
  erases.

Before editing, answer three construction-time anti-drift questions:
1. **删副本（delete the duplicate）**: does this rule exist in two places? Merge to one owner instead of synchronizing two copies.
2. **上收唯一入口（hoist to the single entry）**: is every caller expected to remember a guard? Move the guard into the dispatcher, lock helper, or shared constructor so forgetting is impossible.
3. **消 fail-open 哨兵与非穷尽分支（replace sentinels & fallthroughs）**: does a nullable sentinel or `if/else` default mask "unreadable / unknown" as "ok"? Replace it with a discriminated union and exhaustive `switch` + `assertNever`.

If the fix requires `vendor/dsh`, stop: the vendor is read-only (root
[AGENTS.md](../../AGENTS.md)).

## Step 6 — lock the regression (`修就绪` → `已落修`)

Write the test first, on the tree that still has the defect:

- it must fail because the assertion observes the contract, not because the
  module is missing, the fixture is broken, or the test throws at setup. Read
  the failure and say so in `先红`;
- it asserts observable behavior, not the implementation that happens to fix it;
- it lives in the lane the evidence requires; one test per observable contract,
  plus the boundary case when the cause has a boundary. Even when reproduced
  end-to-end, demote the permanent regression to the lowest deterministic seam
  ([testing.md](../../docs/engineering/testing.md#explore-at-the-top-demote-the-defense)).
  In a cluster, each symptom gets its own case.

Then fix, re-run, and commit the touched paths. `pnpm backlog:prove-red <card>`
is the experiment: it applies the card's reverse patch in a throwaway worktree,
requires the named test to fail, and requires it to pass on the clean tree. The
reverse patch is the fix only — no test hunk, no unrelated file. If it does not
apply, regenerate it with `pnpm backlog:reverse-patch <card-id>` (it runs
`git apply --check` before printing); do not hand-edit a patch that no longer
describes the fix.

In a cluster, each card keeps its own `## 红绿证据` and `- 永久回归:`; a shared
test file is fine, but each card's case/title names its own symptom, so each
proof says what it observes. Each card's reverse patch is the fix only for its
symptom — no test hunk, no unrelated file — at **file-level granularity by
default** (`pnpm backlog:reverse-patch <card-id>` emits the card's `影响面` file
diff). Hunk-level minimality is not a review requirement; ask to cut a hunk only
when that hunk is not part of this card's fix. When coupled cluster fixes touch
one shared invariant hunk, members may share that file-level reverse patch —
provided each card still owns its own distinct symptom test and its own
`pnpm backlog:prove-red` RED→GREEN run. The change's delivery record reports the
aggregate; the cards carry the per-symptom proof.

`已落修` is the claim that the fix is in the tree and the experiment reproduces;
it is not the review. The card keeps `fix: <change>` and the evidence.

When the fix adds or changes a guard, fill the change design's
`Guard Decision Table` first: 缺省 / malformed / 旧版本或旧身份 / 新身份 /
同 session & 新 session / 失败后重试 (a governance guard also adds symlink and
unreadable input), and wire the guard into the executable harness
[guard-contract.ts](../../tests/helpers/guard-contract.ts) /
[guard-contract.spec.ts](../../tests/hitl/guard-contract.spec.ts) instead of
relying on prose checklists. A guard is a new contract, not a side effect of the
fix.

## Step 7 — land the fix change

Every bug lands through a fix change; `fix: direct` is retired. Because Step 5
forbids changing the contract, a fix whose behavior is already specified by an
existing requirement MUST NOT invent a micro `ADDED Requirement` block — create
it from `修就绪` with `--conforms-to`:

```sh
pnpm openspec:new <change> --issue <bug> [--carried <bug>]... \
  --conforms-to "<capability>::<existing-requirement>"
```

`--conforms-to` sets `skip_specs: true` and `x-conforms-to` in `.openspec.yaml`
(repeatable for multiple requirements), proves the cited requirement exists in
`openspec/specs/<capability>/spec.md`, permits touching the shipped pack surface
without a spec delta, and requires deterministic regression test evidence before
archiving with `--skip-specs`. Only omit `--conforms-to` and write a spec delta
when the fix legitimately clarifies or repairs an ambiguous contract clause
(prefer `MODIFIED Requirements` over `ADDED Requirements`).

The change's tasks start with the red tests, and its delivery record reports only
what ran. The change set is the cluster decided in Step 4: the primary is
`--issue`, the members are `--carried`, and the change's `carried_issues` is the
cluster's member list. Each card keeps its own red→green. For a cluster, the
tasks name each member's red test (one per symptom), and the delivery record's
`先红检查` covers each; a task list that names only the shared fix hides which
symptom is locked. Change cardinality and split boundaries are
[issues-to-openspec](issues-to-openspec.md); do not invent a second partition.

A defect found while applying another change is a new bug card. If it blocks
that change, land its fix change first; if it is in the change's contract family,
add it to the cluster as a new card and `--carried`; otherwise land it
separately. Never fold an unrelated fix into the diff or leave it unrecorded.
The change's `## 可观察断言` and its `Sighting` tasks are the same experiment at
the change level: a real entry and a falsifier, not a restatement of the card.

`## 修复关联` names the fix change, the landed system paths, and the sibling
sites you swept or deliberately left.

## Step 8 — review and close

Review is a guard, not a state; the level comes from the change
([openspec/AGENTS.md](../AGENTS.md)). A reviewer of a fix answers:

- does the reproduction run from the card alone, with no local-only path?
- does `## 根因` name a mechanism, an owner, a boundary, and a falsifier?
- is the reverse patch the fix only, and does the named test fail for the
  asserted behavior under it?
- does the test assert the contract, not the implementation?
- is the same mechanism swept, with live siblings either fixed or carded?
- did any spec, gate, or test get bent to accept the behavior?
- is the diff the fix, or does it smuggle a refactor or a feature?
- if a probe is cited as evidence, does it carry a committed `known-bad` fixture proving it goes red (a probe born inside the fix is never the sole E2E proof)?
- do ACs require `"X and Y"` across every affected face rather than hiding a blind spot behind `"X or Y"`?
- does `Delivery Record.未执行的检查` list every required suite that was skipped (`none` only when all required suites actually ran)?
- when the fix adds or changes a guard, does the design carry the six-cell `Guard Decision Table` (缺省 / malformed / 旧版本或旧身份 / 新身份 / 同 session & 新 session / 失败后重试; a governance guard adds symlink and unreadable input), and did the first review round falsify every cell instead of only reading the green tests?

For a cluster, also:

- does the change's Why name every member and the shared contract?
- does the primary card's `## 修复编组` match `carried_issues`, with no silent
  member?
- does every member have its own distinct regression and its own `prove-red`
  RED/GREEN?
- is the cluster one contract family, not two?
- are the non-members recorded, so a similar bug is neither silently fixed nor
  ignored?

`已修` requires the fix change archived, `review` recorded, and `review_note`
recording the `prove-red` RED/GREEN result. Before archiving the change, every
carried bug must be `已落修` (fix in the tree, evidence recorded); a member still
`修就绪` is a card the archive is about to leave behind. The primary card
archives with the change; each carried card then closes against the same
archived change with its own note:

```sh
pnpm openspec:archive <change> --issue <carried> --close --review ... \
  --note "backlog:prove-red <carried> RED then GREEN"
```

Do not close a carried card with the primary's note: that is batch evidence, not
a per-symptom proof. If the missed check face needs a new gate or test space,
open an issue; do not expand the fix into a test-infrastructure project.

- **graduate the class, not the symptom** — a fix that only patches the call
  site while the mechanism lives in a duplicated fact or a per-entry obligation
  graduates nothing. The repair must answer one question: `删掉了哪份事实副本或
  调用者义务` — which second copy of a fact, or which obligation every entry had
  to remember by hand, did this diff delete and hand to one owner? If the answer
  is "none, I fixed this one line", the same bug will reappear at the next entry.

## Closeout contract — the round default

The last mile is a pipeline, not a negotiation. These are the defaults for a
round that lands many bug cards:

- **A file-level reverse patch is a valid precedent.** The bar is the fix only —
  no test hunk, no unrelated file — not hunk-level minimality. A reviewer may
  ask to cut a hunk only when that hunk is unrelated to the card's fix. Do not
  regenerate 46 patches to chase hunks the method never required.
- **Review is time-boxed and blocker-only.** ≤20 minutes per change; the
  reviewer reports blockers only and samples 3–5 cards with
  `pnpm backlog:prove-red <card>`. The rest of the proof is the lead's batch
  run; the reviewer does not re-run the full suite or all cards. An implementer
  also gets ≤20 minutes per cluster. Optional polish is a follow-up, never a
  blocker.
- **Targeted while implementing; one `pnpm verify:closeout` at the end.**
  Implementers run only the suites their change touches. The lead runs
  `pnpm verify:closeout` once after the last code or evidence edit — not a lane
  after every fix — and quotes its numbers in the Delivery Record.
- **Evidence is scripted.** Generate reverse patches with
  `pnpm backlog:reverse-patch <card-id>`, take `影响面`/`归属文件` from the git
  diff, and prove all cards once with
  `pnpm backlog:prove-red --batch <card>...` (or `--cards-from <file>`): one
  worktree and one Vitest instance, with the per-card RED→GREEN lines unchanged.
  A permanent regression title may begin with `--`; do not rename it to dodge
  argument parsing.

## Stop conditions

Stop and return to the card, or open an issue, when:

- the behavior does not reproduce on the shipped entry;
- the cause is still a hypothesis after localization;
- the correct behavior is undecided;
- the fix would change the contract, the spec, or a gate's acceptance;
- the only reproduction is a local `runtime/` script with no durable procedure;
- the test cannot be made deterministic;
- the fix requires editing `vendor/dsh`;
- the defect is in generated output and the generator is out of scope;
- the cluster needs two contract families — split it;
- a member's contract is undecided — remove it to an issue/`需要人`, land the
  rest;
- a member has no symptom or no regression it can call its own — it does not
  belong in the cluster.

## Exploratory exit

An exploratory probe that keeps turning up neighbors is not "more testing"; it is
evidence the fact still has more than one owner. Stop widening the corpus when
the same mechanism has already produced a sibling in the same class: record the
class, name the duplicated fact or per-entry obligation the repair deletes
(`删掉了哪份事实副本或调用者义务`), and open one carrier — an issue → OpenSpec
change — that deletes it. The exit boundary is the class, not a card count or a
timebox, and the closeout is the archived change plus its mutation guard, not a
new standing ledger or gate.

## Surface-triggered adversarial review

When a bug is confirmed on one command or boundary (for instance symlink
containment, target-parent traversal, or ambient home/workspace fallback), scan
the whole surface family before writing the fix:

1. List every sibling entrypoint that shares the same structural operation
   (`archive`/`restore`/`purge`, `adopt`/`migrate-case`/`import`,
   `export`/`pack --out`, or destructive CLI commands).
2. Check whether any sibling lacks the same boundary guard or still carries a
   per-caller reimplementation of the guard.
3. Prefer moving the check into the shared operation skeleton (`case-ops` /
   `paths`) rather than patching individual handlers.
4. Keep the fix scoped to the confirmed defect class; if the scan uncovers a
   separate failure mode outside the card's contract, open a sibling bug card
   instead of expanding the patch silently.
5. Verify every sibling checked in the scan with a targeted adversarial regression
   or differential check before closing.

## Anti-patterns

- fix first, reproduce later;
- `## 根因` is the line that throws, or the symptom restated;
- the test was written after the fix and was never red;
- the test asserts the implementation, so a correct refactor breaks it;
- the reverse patch includes the test or unrelated edits;
- a symptom patch at the call site while the mechanism lives in the shared
  helper;
- relaxing a test, gate, or spec to accept the behavior;
- a drive-by refactor inside the fix;
- retry, timeout, or sleep presented as a fix;
- "it is P2, so the evidence can wait" — severity selects the `本该红的检查`
  obligation, not the method;
- batch-filling `先红` / `后绿` / `变异` lines;
- `不修` without a reason, or `需要人` as a parking lot;
- a bug found mid-change, fixed silently, and never carded;
- one change per bug by default when the cards share a contract;
- grouping by file, wave, session, or similar wording instead of the contract;
- one giant change with two contract families;
- a member riding the cluster without its own symptom and test;
- one shared test with no distinct case/title per symptom;
- a reverse patch that includes another card's fix or a test hunk (file-level
  granularity is fine; hunk-level minimality is not required);
- closing carried cards with the primary's note;
- a cluster proposal whose Why lists only the primary bug.

## See also

- Card states, guards, review matrix: [_backlog/AGENTS.md](../../_backlog/AGENTS.md)
- Bug template, fix pointer, closeout: [_backlog/bugs/README.md](../../_backlog/bugs/README.md)
- Change set, cardinality, handoff: [issues-to-openspec](issues-to-openspec.md)
- Change lifecycle and closeout: [openspec/AGENTS.md](../AGENTS.md)
- Lanes and the four evidence rules: [testing.md](../../docs/engineering/testing.md)
- Worked clusters (read archived proposals via `pnpm openspec:history <id>`):
  `2026-11-14-brief-write-integrity`
  (BUG-070/071, one write-path contract) and
  `2026-11-14-case-identity-containment`
  (BUG-073/074, one identity boundary)
- Re-runnable mutation: `pnpm backlog:prove-red <card>`
- Post-close trigger scan: [../triggers.md](../triggers.md)
