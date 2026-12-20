# Design

## Context

Round 1 发现了多条 owner-pair 漂移：818 的三套 Shell 解析器、838 的 writer/checkBrief、842 的 CURRENT/状态、850 的 host/client 数值、856 的 navigation/structure gate。现有测试各自覆盖一侧；Green 不代表同一问题有同一个答案。

- Checked rejected: R-049 (do not split one change by file/task), R-052 (prove gates through public entries, do not silently skip tests); this change is a test-only witness, does not add a gate or runtime rule.

## Goals / Non-Goals

- Goal: add two deterministic owner-pair witness tests that enumerate the live registries (`SHARED_FORMULAS`, `RUN_TYPES`, `RUN_PHASES`, schema versions) so a future formula/version/run type is covered without editing the test; make the pair→witness map discoverable in `docs/engineering/testing.md`.
- Non-Goal: no runtime refactor, no new registry JSON, no new gate, no performance/pre-push change.

## Decisions

1. **Use existing registries as the enumeration seed** — `Object.keys(SHARED_FORMULAS)` and `RUN_TYPES × RUN_PHASES × [undefined,7,8,9,10,11,12]`. Tests call the actual exported functions with no mocks. A new formula/run type is automatically included; a new version requires adding the list if it changes gate rules (the existing `RUN_SCHEMA_VERSION` is 12).
2. **Compare acceptance, not exception shape** — host `computeMetric` throws on rejected inputs while client returns null; the witness maps host throw to null and asserts same accept/reject plus same value. Corpus uses the base inputs for every formula and a hex literal per parameter; an extra comma-grouped revenue case checks both accept 20000. This tests the semantic contract without forcing error classes to match.
3. **Navigation uses the shared versioned table** — `nextGate` and `phaseGates` are called on the same synthetic state for every run type, every advancing phase, and every supported schema version; `target` and gates must match. `reviewed`/blocked cases are excluded because the decision facts are supplied by a higher-level route; existing `on-demand.e2e` covers the v8 structure gate line.
4. **Documentation map, not a registry** — `docs/engineering/testing.md` has an Owner-pair witnesses table pointing to existing roundtrip/e2e assets too; no new gate file or duplicated rule authority. `tests/contracts/README.md` suite count goes from 67 to 68 and gains one row, preserving the doc-structure contract.

## Alternatives

- Promote to openspec/rejected/: no (test-asset hardening covered by existing policy)
- Not chosen: per-bug literal regression only; it passes the new example but not the next sibling. Not chosen: a global "all functions must be equal" meta-test; it cannot judge semantics. Not chosen: fast-check at this seam (not a root dependency; a deterministic corpus catches the parser classes at lower cost).

## Risks / Trade-offs

- Hard-coded base values could become invalid if a formula changes domain bounds; the assertion fails loudly and is part of the pair contract to update, rather than silently disabling.
- The numeric corpus is not exhaustive; it is a seed witness. Add boundary cases beside the pair when a new parser class is found.
- `nextGate` comparisons only cover phases where no file facts are required; the decision-fact-dependent reviewed browser is covered by existing `deriveCompass`/on-demand suites.

## Migration Plan

none

## Open Questions

none
