# Design

## Context

- Issue: `2026-12-02-defect-family-loop` (`2/3`).
- Already landed in R2: F1 5th reader & 6 oracle cases, F2a launcher harness, F2b Cordis strict proxy test, F4 `DECISION_OPTIONS` dictionary check, F5 per-segment symlink degradation, and F6 lock primitives/writers.
- Remaining pilot seeds: F1 probe `known-bad` fixture (`consistency.mjs`), F3 `fs.readSync` byte-count scaling (`N=10 vs N=100`), F4 gate-level metamorphic EN↔ZH + currency pair.

## Goals / Non-Goals

- Goal: Prove all 3 remaining mechanism seeds run deterministically under 2s without wall-clock timing or runtime edits.
- Non-Goal: Do not duplicate already-landed F2a/F2b/F5/F6 tests or wire `consistency.mjs` as a blocking verify gate.

## Decisions

- Export `judge` from `probes/e2e/consistency.mjs` so `.spec.mjs` can test `tests/fixtures/consistency-known-bad` in-process while `cockpit.e2e.mjs` also exercises the CLI exit code (`1`) and JSON (`failing === 1`).
- Measure `fs.readSync` actual `bytesRead` in `session-log-cost.spec.mjs` instead of `Date.now()` wall time so assertions are deterministic under any CI load.
- Use a complete EN/ZH metamorphic run pair across `frame`, `basis`, `sources`, `assessment`, `panel`, and `final` gates in `bilingual-gates.spec.mjs` (both pass when valid, both fail when a structural defect is injected).

## Alternatives

- Spawn `consistency.mjs` inside `consistency-oracle.spec.mjs`: disallowed by lane grammar (`CHARTER §11` forbids spawning in `.spec.mjs`); exporting `judge` for `.spec.mjs` + keeping the subprocess check in `cockpit.e2e.mjs` respects lane boundaries cleanly.

## Risks / Trade-offs

- Committed fixture files under `tests/fixtures/consistency-known-bad/` must remain portable (zero absolute home paths or real session IDs).

## Migration Plan

- none
