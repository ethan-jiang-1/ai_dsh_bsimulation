# Method: defect → fix change

A bug claims the system violates an existing contract. States live in
[_backlog/AGENTS.md](../../_backlog/AGENTS.md); templates in
[_backlog/bugs/README.md](../../_backlog/bugs/README.md); lifecycle in
[openspec/AGENTS.md](../AGENTS.md); lanes and red→green mechanics in
[testing.md](../../docs/engineering/testing.md). This method owns diagnosis and
repair discipline without duplicating those docs.

**Ladder:** `症状 → 复现 → 定位 → 根因 → 编组 + 类别/轮次 → 修好判据 → 红 → 绿 → 变异 → 评审`

| Step | Written in | State |
|---|---|---|
| name the contract | `## 症状` | `调查中` |
| reproduce | `## 复现` | `调查中` |
| localize + explain | `## 根因` | `修就绪` |
| form the cluster, name the class and its round | `## 修复编组` | `修就绪` |
| answer the omission | `## 本该红的检查` | `修就绪` (P0/P1) |
| scope + lock | `## 修好判据` / `## 红绿证据` | `已落修` |
| land + review | `fix: <change>` + `## 修复关联` + `review:` | `已修` |

## When to use it

Use when the behavior violates an **existing** spec, CHARTER invariant, gate, or
documented shipped CLI behavior, the intended contract is decided, and a live
card exists in `_backlog/bugs/`. If the contract is undecided, open an
[issue](../../_backlog/issues/README.md) ([issues-to-openspec](issues-to-openspec.md)).
Environment/unsupported/user errors close `不修` with a reason.

**Observed-Failure Admission Bar.** Opening a bug card requires an observed
failure on a real shipped/CI/E2E/eval entry — not speculative static bug-hunt
waves. Structural debt found without an observed failure opens as an issue or
refactor change instead of inflating bug churn.

## Steps 0–3 — diagnose (`调查中` → `修就绪`)

0. **Name the contract** in `## 症状` (expected vs actual, quoting the violated
   spec/CHARTER/gate/test). If none exists, it is an issue, not a bug.
1. **Reproduce** in `## 复现`: smallest deterministic command/input on a
   shipped entry with pasted output. A `runtime/` script is never a durable
   reproduction. Flaky or non-reproducing reports stay `调查中` (or `需要人`).
2. **Localize** via differential, bisect, or trace until the mechanism predicts
   a boundary (which neighboring paths must remain unaffected).
3. **Explain the cause** in `## 根因` as mechanism (not line number):
   - **trigger** — input/state/env that starts it;
   - **mechanism** — violated invariant and owning module/symbol;
   - **boundary** — neighboring unaffected paths;
   - **falsifier** — observation that disproves it (the reverse patch at landing).
   Answer `## 本该红的检查` (space / execution / type / entry / assertion /
   visibility; P2 may write `none: <reason>`) and record `## 修好判据`
   (`- 永久回归: <file> :: <title>` + boundary). One cause per card.

## Step 4 — form the repair cluster (`修就绪`)

A cluster is **one contract family** (one rule across one owner or small set of
owners), never "bugs found together":

**Default to clustering.** Before opening a fix change, sweep the live bug pool
for every `修就绪` card that shares the contract family and include all of them
in that change (`--carried`). A solo bug is the justified exception
(`不并组`), not the default. Never merge two families to fill a change.

1. List candidates that have a contract quote and reproduction.
2. Normalize each: `trigger → path → observed vs expected`.
3. Hypothesize the shared rule and falsify it against the most divergent member.
4. Bound members and **non-members** explicitly; split if two rules are needed.
5. One change per contract family (`--issue <primary> --carried <member>...`);
   card count is not the boundary, contract families are.
   8–15 cards is a process heuristic, not a hard cap: do not split one
   contract family to fit that range, and do not bucket two families into one
   change to fill it.

Record `## 修复编组` on every card (`solo` or `cluster`, `共同契约`, `同组`,
`不并组`), mirror `carried_issues` in `proposal.md#Decomposition`, and add a
member table (`| Card | Trigger | Symptom | Permanent regression |`) in
`design.md`. Name the change after the contract, not bug IDs.

### Step 4b — name the defect class and its round (`修就绪`)

A cluster groups cards of one wave; a **defect class** groups every wave that
hit the same mechanism. `family` is the class key: a wave-free, mechanism-named
slug registered in `probes/analyze/defect-families.json` (`round6-shell-guard-parsegap`
is refused — it names the wave, so "this mechanism was already patched" stays
invisible). Read the round instead of guessing it:

```sh
pnpm probe:defect-class --card <card-id>
```

The ledger counts a **round** as a distinct `opened` date, so a wave that opens
ten cards in one day is one round, not ten recurrences. `## 修复编组` declares
the same lines the gate reads (`tools/backlog/defect-class.ts`):

- `- 类别: <family slug>` — must equal frontmatter `family`
- `- 第几轮: <n>` — must equal the ledger; a wrong belief is a red, not a pass
- `- 前提证伪: <observation>` — required from round 2: name what falsifies the
  previous round's premise, not just the next syntax case
- `- 升格: <none | input-space-matrix | fault-matrix | pbt | differential-oracle | mutant | single-owner>`
- `- 升格资产: <path>` — required unless `升格` is `none`; the path must exist
- `- 局部补丁理由: <why this round cannot delete the duplicated fact>` — required
  when `升格` is `none` from round 2 on

Round 2 demands an escalation or a written reason; **round 3 refuses both a
local patch and `input-space-matrix` outright** (`input-space-matrix` is capped
at round 2). `single-owner` requires `升格资产` to point at a real source owner
file under `packages/bizsim-pack/{src,scripts}/`, `checks/`, `tools/`, or
`probes/` (never a `tests/` or docs file). `调查中` may keep `family: none`: the
class is unknown before diagnosis. Frozen archived cards are never rewritten
(R-050) — their class comes from the registry's `bugs` mapping.

## Step 5 — scope the repair (`修就绪`)

Fix the invariant at its owner — smallest diff that makes the rule true:

- **sweep the mechanism**: fix live siblings (carded) or list them out of scope;
- **preserve the boundary** with passing tests, not comments;
- **check `openspec/rejected/<domain>.md`** (`R-NNN`) before coding;
- **do not bend specs/gates/tests**, drive-by refactor, or patch generated output.

Answer three anti-drift questions before editing:
1. **删副本** — merge duplicate rules to one owner instead of syncing two copies.
2. **上收唯一入口** — hoist per-caller checks into the dispatcher/lock/constructor.
3. **消 fail-open 哨兵** — replace ambiguous nullable fallbacks with explicit unions.

If the fix requires editing `vendor/dsh`, stop: vendor is strictly read-only.

## Step 6 — lock the regression (`修就绪` → `已落修`)

Write the red test first on the broken tree, observing a contract assertion
failure (not import/setup errors), demoted to the lowest deterministic seam
([testing.md](../../docs/engineering/testing.md#explore-at-the-top-demote-the-defense)).
Then fix, commit, and verify with `pnpm backlog:prove-red <card>` (or
`--batch <card>...` / `--cards-from <file>` for clusters — one worktree and one
Vitest instance, per-card RED→GREEN output). Regenerate reverse patches with
`pnpm backlog:reverse-patch <card-id>` (file-level granularity by default; fix
only, zero test hunks or unrelated edits).

When adding or changing a guard, fill the design's `Guard Decision Table`
(缺省 / malformed / 旧版本或旧身份 / 新身份 / 同 session & 新 session / 失败后
重试; plus symlink and unreadable input for governance guards) and wire into
[guard-contract.ts](../../tests/helpers/guard-contract.ts) /
[guard-contract.spec.ts](../../tests/hitl/guard-contract.spec.ts).

## Step 7 — land the fix change

`fix: direct` is retired; every bug lands through a fix change. When behavior
is already covered by an existing requirement, create it with `--conforms-to`:

```sh
pnpm openspec:new <change> --issue <bug> [--carried <bug>]... \
  --conforms-to "<capability>::<existing-requirement>"
```

Only write a spec delta (prefer `MODIFIED Requirements`) when clarifying or
repairing an ambiguous contract clause. Each cluster member keeps its own
distinct regression title and `## 红绿证据`; `## 修复关联` names the fix change,
landed system paths, and swept siblings.

## Step 8 — review and close

A reviewer checks: standalone repro; mechanism/owner/boundary/falsifier root
cause; fix-only reverse patch turning the named test red; contract (not
implementation) assertions; sibling sweep; zero loosened gates/specs; no drive-by
refactors; `known-bad` fixture for any cited probe; `"X and Y"` ACs; honest
`未执行的检查`; and falsified `Guard Decision Table` cells. For clusters: Why
names all members, `修复编组` matches `carried_issues`, every member has its own
regression and `prove-red` RED/GREEN, and non-members are explicit.

`已修` requires archived fix change + `review` + per-card `backlog:prove-red`
RED/GREEN in `review_note`. `pnpm closeout -- --apply` (and
`pnpm openspec:archive`) closes carried `已落修` bug cards **only** with each
card's own verified `prove-red` mutation evidence — never inheriting the primary
card's generic note (`R-050`).

Closeout archives the primary and every carried card whose evidence passes;
`skippedCarried` names any card still live, so it is not "done" yet. Finish those
cards before replying; never leave a fixed card for the user to remind about.

Graduate the class, not the symptom: answer `删掉了哪份事实副本或调用者义务`.

## Closeout contract — the round default

- **File-level reverse patches** are valid precedent (fix only; no test hunk).
- **Blocker-only, time-boxed review**: ≤20 min per change; generate a compact
  packet with `pnpm closeout -- --review-packet <change>`; sample 3–5 cards with
  `pnpm backlog:prove-red <card>`; do not re-run full suites during review.
- **Targeted while implementing; one routed closeout at the end**: run
  `pnpm verify:closeout` / `pnpm closeout -- --apply` once after the last edit
  and review approval.
- **Default closeout entry**: `pnpm closeout -- --apply`. `pnpm openspec:archive`
  with `--close` remains legal. A successful change archive is not proof that
  every carried card closed; `skippedCarried` names cards that stayed live.
- **Pack lanes stay per change**: a change that touches pack `src`/`scripts`
  still records `test:spec` + `test:e2e`. There is no wave-closeout shortcut.
- **Scripted evidence**: `pnpm backlog:reverse-patch`, `pnpm closeout --
  --sync-record`, `pnpm backlog:reverse-patch --write`, and
  `pnpm backlog:prove-red --batch --write-cards`. Identical reverse patches may
  share one apply; each card still runs its own named test for RED then GREEN.
  Different patches on the same file stay serial. Titles starting with `--`
  are supported.

## Stop conditions

Stop and return to the card/issue when: it does not reproduce; cause is still a
hypothesis; contract is undecided; fix bends a spec/gate; only a `runtime/`
script reproduces it; test is nondeterministic; fix needs `vendor/dsh`;
generator is out of scope; cluster mixes two contract families; or a member
lacks its own symptom/regression.

## Exploratory exit

When an exploratory probe keeps turning up siblings of the same mechanism, stop
widening the corpus: name the duplicated fact or per-entry obligation to delete,
and open one carrier (issue → OpenSpec change) to eliminate the class.

## Surface-triggered adversarial review

When a boundary defect is confirmed on one command, list sibling entrypoints
sharing the same structural operation, check for missing/reimplemented guards,
hoist the guard to the shared skeleton where scoped, card unrelated failure
modes separately, and verify swept siblings with targeted regressions.

## Anti-patterns

- fix first / reproduce later; line number or symptom as `## 根因`;
- test never seen red, or asserting implementation details;
- reverse patch containing tests or unrelated edits;
- symptom patch leaving shared helper broken; loosening gates/specs;
- retry/timeout/sleep as a fix; batch-filling `先红`/`后绿`/`变异`;
- closing carried bug cards with the primary's generic note (`R-050`);
- splitting one contract family into one change per card, or bucketing two
  contract families into one change;
- cluster proposal omitting carried members from `Why`.

## See also

- [_backlog/AGENTS.md](../../_backlog/AGENTS.md) · [_backlog/bugs/README.md](../../_backlog/bugs/README.md) · [issues-to-openspec](issues-to-openspec.md) · [openspec/AGENTS.md](../AGENTS.md) · [testing.md](../../docs/engineering/testing.md) · [triggers.md](../triggers.md)
- Worked clusters (`pnpm openspec:history <id>`): `2026-11-14-brief-write-integrity`, `2026-11-14-case-identity-containment`
