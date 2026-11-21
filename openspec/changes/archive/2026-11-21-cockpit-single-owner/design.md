# Design

## Context

HEAD after Change 2/3 still has the cockpit reading its documents and phase table with
private copies: `projection.mjs` (raw verdict regex + `tableRows` counting `|` rows),
`process.mjs` (three `.split('|')` parsers + a verdict regex that truncates
`human_review_required`), and a `pendingHitl` that contradicts `ledger.mjs`. `finalRoute`
checks only the leaf. The client has four async surfaces with four hand-rolled
latest-wins idioms, and `useProcess`/`resetSettings` are missing the guards the other
surfaces have.

## Goals / Non-Goals

- Goals: one `document-only` scan over `src/cockpit/`; one artifact-grammar reader and one
  shared verdict reader for every cockpit table; `pendingHitl` derived from `ledger.mjs`;
  `finalRoute` contained by `assertContainedPath`; one client latest-wins controller across
  all four surfaces; `M18`/`M19`/`M20` wiring mutants.
- Non-Goals: no new repo gate or ledger, no third-party state library, no JSON dual-write,
  no CLI change, no browser-entry change.

## Decisions

- **One reader, two failure policies.** The cockpit reads tables/verdicts through the same
  `document.mjs`/`md.mjs`/`decisions.mjs` helpers the gates use, but wraps them in
  non-throwing read-only adapters: a `GrammarError` becomes an `errors[]` row, while the
  product gates keep throwing (`fail-closed`). The shared `validationVerdict` helper lives
  in `src/lib/md.mjs` so `pev.mjs`, `decisions.mjs`, `projection.mjs`, and `process.mjs`
  all read one normalized verdict.
- **Ledger owns the HITL phase map.** Export `DECISION_PHASES` and `DECISION_OPTIONS` from
  `ledger.mjs`; `pendingHitl` derives from them plus `latestDecision`, so `basis_authorize`
  is due at `basis` and `candidate_selection` at `reviewed`. No second `options` string.
- **Containment, not leaf-lstat.** `finalRoute` calls
  `assertContainedPath(run, 'deliverables/FINAL.md', { rejectSymlinks: true })` and maps a
  `G18`/`G17` `GrammarError` to `code: 'symlink-final'`; the leaf `lstatSync` path stays
  only as a post-containment regularity check.
- **One client async controller.** A tiny `async-guard.mjs` holds a per-key generation/seq
  and the "latest-wins + keep-last-good-on-error + reset" rule; `store.mjs` and
  `settings.mjs` consume it, `useProcess` gains the sequence guard, and `resetSettings`
  gains a `settingsGeneration` counter mirroring `storeGeneration`.
- **Bootstrap storage, not a channel.** `new-case.mjs` keeps its two raw marker/BP writes
  but gives the reclaim and staging writes `flag: 'wx'` so `document-only` stays `ALLOW: {}`.

## Alternatives

- Extend `document-only` with a cockpit `ALLOW` list for each raw parser: rejected — an
  allowlist re-authorizes drift instead of deleting the second copy.
- Keep the four client surfaces hand-rolled and add more interleaving tests: rejected — the
  audit already showed the same bug family recurring per surface (BUG-140..163).

## Risks / Trade-offs

- The cockpit adapter layer changes the shape of `errors[]` for malformed documents; the
  existing `cockpit-process.spec.mjs` fixtures are valid, so their shapes stay, and a new
  malformed-document case pins the degradation.
- Exporting `DECISION_PHASES`/`DECISION_OPTIONS` widens `ledger.mjs`'s API slightly; the
  parity test is the only new consumer.

## Migration Plan

No state migration. The shared reader and controller are behavior-preserving for valid
inputs; the FINAL route additionally refuses a symlinked `deliverables/` parent (a
security tightening, not a data change).
