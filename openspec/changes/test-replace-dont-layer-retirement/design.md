# Design

## Context

- Touched plane: test harness, repository hygiene ratchet, docs, and rejected-route ledger (`skip_specs: true`, zero product runtime changes).
- Checked rejected: `R-001` (`vendor/dsh/` untouched), `R-043` (real client bundle preserved), `R-050` (zero assertion loss or baseline relaxation), `R-054` (reuse real React / `whole-client-harness.ts` instead of fake runtimes).

## Goals / Non-Goals

- Goals: eliminate deleted `client-hooks.ts` (`__CLIENT_INTERNALS` monkey-patch) and deleted `cockpit-client-fixture.ts` completely with zero assertion loss; reduce `round[0-9]*` test files (`32 -> <= 31`) and ratchet against any new `round<N>-*`; keep `test:mutants` 100% killed and `GATE_LIST <= 32`; promote `R-063`.
- Non-Goals: no `vendor/dsh/` changes, no 33rd gate, no unrelated product changes (only the two surgical conformance fixes in `settings.ts` and `lead/preset.patch.yml` surfaced by real React 19 and `pnpm test:bilingual`/`pnpm test:spec`).

## Decisions

1. **Expand -> Migrate -> Contract via real React (`jsdom` + `react-dom/client` + `renderToStaticMarkup`)**: Every `.spec.ts` importing `/src/client/` already executes inside Vitest's `client` project with real `jsdom` and real `React` (`checks/test/lanes.ts:81`). Superseded suites migrate unique assertions to `dsh-whole-client-*.vitest.ts` (or pure server/unit suites) and are deleted; surviving suites drop fake-React `client-hooks.ts` in place.
2. **Atomic cross-reference sync**: `docs/reference/spec-trace.md`, `checks/mutants/run.ts` (`M20`, `M35`, `M43`, `M44`, `M52`, `M56`, `M57`, `M58`), `tests/contracts/client-harness.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `probes/analyze/defect-families.json`, and `tests/*/README.md` update in the same change.
3. **`round<N>-*` ratchet inside `checks/gates/hygiene.ts`**: `ROUND_TEST_ALLOWLIST` freezes the remaining 31 legacy `round\d+-` files under `tests/`; any new `round\d+-` file fails `hygieneViolations` (zero 33rd gate).
4. **Promote `R-063`**: Durable architectural prohibition against fake-React `__CLIENT_INTERNALS` harnesses and `round<N>-*` test layering.

## Alternatives

- Keeping `client-hooks.ts` as a frozen compatibility helper: rejected because it preserves React private-internals coupling and dual-track layering.
- Adding a 33rd gate for `round<N>-*` naming: rejected to keep `GATE_LIST <= 32`.
- Promote to openspec/rejected/: yes (repo: R-063 Replace, Don't Layer — ban fake-React __CLIENT_INTERNALS monkey-patching and roundN-* test layering)

## Risks / Trade-offs

- Accidentally dropping a unique assertion when deleting superseded suites: mitigated by 3 parallel read-only per-test audits before deletion, `pnpm test:mutants` (100% kill check), and fresh-context Dual-Axis Review.
- `tests/contracts/doc-structure.spec.ts` / `docs-links` flagging deleted test paths: mitigated by updating all `tests/*/README.md`, `spec-trace.md`, and `defect-families.json` atomically.

## Migration Plan

none (zero product/runtime changes; `pnpm test:bilingual` preserved on `cockpit-client.spec.ts`).
