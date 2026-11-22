# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-196 | a live carrier copies the retired entry | the spec Purpose lists `新建推演`; the client README says "the create form" | `tests/contracts/cockpit-client.spec.mjs` :: `the retired entry has no live carrier` |

## Context

The retirement fact has many carriers by design (README, spec, design doc,
dictionary, probe, install manual). The sweep fixed eleven of them but missed the
spec Purpose and the client README module table, and the guard encodes a seventh
copy: a hand-written path list. A list cannot notice a new carrier, so the same
drift is one paragraph away.

## Goals / Non-Goals

Goals: the Purpose names the four live tabs; the module table describes the Cases
page; the guard derives the tab labels from the live registration and scans the
tracked tree (history and ledger aside) for the retired token; a new live carrier
fails without editing a list.

Non-goals: a new entry, a tab registration change, a copy change, a route change,
or rewriting archived history.

## Decisions

1. **The guard scans the tracked tree, not a list.** `git ls-files` filtered to the
   files that may carry current copy; exclusions are structural: `_backlog/**`
   (intent and its archive), `openspec/changes/archive/**` (history),
   `docs/decisions.md` (the recorded retirement row), and the two files that must
   name the token to assert its absence (this test and the e2e probe). A new
   document anywhere else is covered by default.
2. **The tab assertion derives from the registration.** The four labels come from
   the booted client's registered tab ids and the dictionary; the Purpose and the
   two READMEs are asserted to name exactly that set and no retired token.
3. **The Purpose is edited directly.** A capability Purpose has no delta channel
   (`schemas/bizsim/schema.yaml`); the sanctioned edit is the spec file itself, in
   this change. The change's delta records the carrier rule as a MODIFIED
   requirement.
4. **The module table is prose.** One row stops claiming a create form; no code
   changes.

## Alternatives

- **Keep a hand-written carrier list and add the two missed files** (lost): that
  is the current bug; the next document is missed again.
- **Scan the tree without exclusions** (lost): the retirement is history and
  intent; the guard would demand rewriting the ledger, which the repo forbids.
- **Assert the labels as constants in the test** (lost): the constants become the
  next copy; the registration is the fact.

## Risks / Trade-offs

- The tree scan reads every tracked file once; the suite budget tolerates it.
- A future file that legitimately quotes the retired entry (a new history note)
  must live under the recorded history paths or name it via the guard; that is
  the intended fail-closed behavior.
- The Purpose is hand-edited, not derived; the guard makes a drift visible.

## Migration Plan

No migration. The live tabs, the entry, and the route are unchanged.

## Open Questions

none: the scan exclusions, the derived labels, and the Purpose edit are decided
here.
