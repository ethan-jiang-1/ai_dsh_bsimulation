# Design

## Bug cluster

One scope rule — a gate's membership is the class of live members, discovered by rule,
not a hand-maintained list — applied in two gates whose contracts differ (link
resolvability in `docs-links`, verdict/record reconciliation in `openspec`), plus the
carrier the omission had hidden.

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-099 | a dead inline path in `_dist/安装手册.md` | `checkDocsLinks` never reads the manual, so the dead path is invisible | `tests/checks/gates/repo-gates.test.mjs` :: `a dead path in the tracked install manual is red` |
| BUG-100 | a change modifies `checks/release/artifact.mjs` or `tools/release/export-dist.mjs` and omits it from `影响面` | `impactReconciliationErrors` returns `[]` (not core) | `tests/checks/gates/openspec-flow.test.mjs` :: `a Delivery Record must name a modified release gate or release act` |
| BUG-102 | a live carrier outside the old roots names a moved test | the dead path is never scanned (the pack CHANGELOG) | `tests/contracts/doc-contract.spec.mjs` :: `the pack CHANGELOG names tests that exist` |

## Context

Both gates answered "what do I judge?" with a list. A list is fail-open: the day the
class grows, the gate silently narrows. The repository has already seen this exact
drift twice — `_dist` was treated as "generated, so not checked" although the manual is
the tracked install entry, and the `checks/release/` split left the release verdicts and
acts outside the core set after the `checks/openspec|backlog → tools/` move.

The gates' own contracts describe a class, not a list: `docs-links` is the link gate
over "live carriers" (a stale inline path "reads as 'that file is gone'"), and the
`openspec` reconciliation is "no omitted core files" over files whose change can move
a verdict or the delivery record. So the repair keeps the contract and changes how the
membership is decided.

## Goals / Non-Goals

- Goal: a new live Markdown carrier is judged by default; a new judge/operate directory
  is core by default; neither needs a list edit.
- Goal: a zero-carrier scan is red, so the new rule cannot pass by finding nothing.
- Non-goal: rewrite the frozen layer or the CHANGELOG's version facts; the changelog
  stays a live carrier, but only the moved test path is corrected.
- Non-goal: unify `terms`' carrier list. `terms` judges retired vocabulary; widening it
  changes which prose is vocabulary-checked, a different contract with its own
  false-positive surface. Recorded as a non-member; no card is opened because there is
  no observed defect — the list already names the pack CHANGELOG and `_dist`, and the
  question is a policy decision, not a violation.
- Non-goal: relax the `影响面` rule. The whole face (`checks/`) is still too broad to
  name; a subdirectory or file remains required.

## Decisions

1. **Exclusion list for carriers, not inclusion.** `NON_CARRIER_ROOTS` =
   `node_modules`, `vendor`, `runtime`, `runs`; dot-directories are skipped (tool state
   such as `.agents`, `.dsh`, `.pnpm-store`, and CI config under `.github`). Everything
   else is walked, and only `.md` files are read. The old 18-root list is deleted, not
   extended: extending it is how the manual stayed invisible.
2. **The frozen layer stays exempt by prefix** (`openspec/changes/archive/`,
   `_backlog/_archive/`), checked per file as before. That exemption is narrow and
   intentional; it is not a carrier list.
3. **An empty carrier set is red.** If the discovery ever returns nothing (a broken
   root, a tree of only non-Markdown files), the gate fails with "no live Markdown
   carrier found" instead of reporting a clean scan. This closes the same hole the
   sibling change closed for the other gates.
4. **Core impact is structural: `CHARTER.md`, `packages/bizsim-pack/src/`, `checks/`,
   `tools/`.** The judge half and the operate half are the verdict/record machinery; the
   show half (`probes/`), docs, cards and the frozen layer are evidence and prose. A new
   `checks/<name>/` or `tools/<name>/` is core by default, which is fail-closed for the
   omission the card reports. Over-inclusion costs one line in the record; under-inclusion
   is the bug.
5. **`isAllowedCoreDirPrefix` mirrors the fare rule**: a declared directory must be a
   subdirectory of a core root (not the root itself), exactly as
   `packages/bizsim-pack/src/` already worked, so `checks/release/` may be declared and
   the whole `checks/` may not.
6. **BUG-102 is a data defect, not a gate defect.** Its fix is the CHANGELOG path; its
   regression is a real-tree contract test (the changelog is a shipped carrier a reader
   follows), so the proof does not depend on `docs-links`' scope. The scope change is
   what *exposed* it; the test is what keeps it corrected.

## Alternatives

- **Extend the carrier list with `_dist` and the pack CHANGELOG.** Rejected: it fixes
  the two known instances and leaves the mechanism; the next `packages/` document or a
  new top-level tree repeats BUG-099/102.
- **Add a "carrier completeness" gate that diffs `git ls-files '*.md'` against the
  scanned set.** Rejected: it makes the gate depend on git history/state (the tests run
  on temp roots without `.git`), and it is a second source of truth for the same fact.
- **Keep the core list and add the two release prefixes.** Rejected for the same reason,
  and the card explicitly asks whether the class is "core = what can move a verdict or
  the record"; a two-entry patch would leave `checks/test/` and `checks/verify/` — which
  decide what runs and what gate verdicts are reported — outside the reconciliation.
- **Exempt the pack CHANGELOG as a dated record.** Rejected: the changelog is a live,
  shipped carrier (unlike the frozen layer), and the one stale token is a moved test,
  not a historical claim; correcting the path is the honest fix.

## Risks / Trade-offs

- A wider carrier scan can surface pre-existing dead paths in files nobody was reading.
  Measured before landing: exactly one (BUG-102), now fixed; `presets/**/SKILL.md`,
  `_backlog/AGENTS.md`, `CLAUDE.md`, and the manual are green.
- Dot-directories are excluded wholesale. A future live carrier inside a dot-directory
  would be invisible; the repository keeps those for tool state, and a non-dot carrier
  is the default place for documents.
- Face-level core makes a `checks/README.md` or `tools/dev/` change appear in `影响面`.
  That is intentional: a change to the judge/operate half is a change to the machinery,
  and the cost is one line.
- The `openspec` gate still cannot see a file added *in the same commit* as the change's
  `.openspec.yaml` (the diff starts there). This change does not alter that limit.

## Migration Plan

No migration: local gates and one changelog path. Land the three tests red, the scope
rules and the path green, record each card's reverse patch, and archive the cluster with
the change.
