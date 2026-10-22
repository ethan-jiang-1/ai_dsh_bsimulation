# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/sources.test.mjs`: a valid ledger + Sources table + coverage
  passes; an unknown `source_ref` fails; a `secret` source fails; a required
  missing coverage row without a route fails; a changed ledger changes the digest.
- [x] 1.2 `tests/lib/egress.test.mjs`: a restricted run denies `web_fetch` and
  `web_search`; a v2 run with a missing ledger fails closed; a legacy run delegates.
- [x] 1.3 `tests/contracts/presets.test.mjs`: analyst/critic have no `tool-web`;
  the Lead keeps it.

## 2. Implementation

- [x] 2.1 `state.mjs`: `RUN_SCHEMA_VERSION = 2`; new runs get v2.
- [x] 2.2 `init.mjs`: seed `basis/sources.json` with `SRC-1`; seed the
  `## Sources` row and add `## Coverage` to the `BASIS.md` template.
- [x] 2.3 `gates/sources.mjs`: ledger fields/enums, Sources/JSON id cross-check,
  Basis/D-ID token resolution, coverage routes, secret refusal.
- [x] 2.4 `digest.mjs`: include `sources.json` when present.
- [x] 2.5 `check.mjs`: register `sources` (`min_schema: 2`), add it to the
  `simulated` set, and use the current run version as the phase default.
- [x] 2.6 Presets + `src/index.js` + `src/hitl/egress.mjs`: remove analyst/critic
  web; add the restricted-source guard; the Lead keeps web.
- [x] 2.7 Update the Basis test helper and the `CURRENT` view (basis digest).

## 3. Docs

- [x] 3.1 `docs/design/20`, `docs/design/30`, `docs/design/50`,
  `docs/guides/61`, `workspace/AGENTS.md`, the `basis` skill, the pack README.
- [x] 3.2 `docs/spec-trace.md`: rows are added after the archive applies the
  delta.

## Delivery Record

- 外部行为: v2 runs carry `basis/sources.json` and a `## Sources` table; the
  `sources` gate enforces ids/fields/readiness/sensitivity/coverage/resolution;
  `basis_digest` includes the ledger; a restricted/secret run denies web tools;
  analyst/critic no longer have `tool-web`; the BP is `SRC-1`.
- 影响面: `state.mjs` (v2), `init.mjs` (seed), new `gates/sources.mjs`,
  `digest.mjs`, `check.mjs`, presets, `src/index.js`, new `src/hitl/egress.mjs`,
  templates, the basis skill, docs, and tests. Legacy v0/v1 runs skip the
  `sources` gate; no migration.
- 实际跑了什么: `pnpm test` — 224 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; a manual smoke of `init` (state v2, `SRC-1`) →
  `check --gate sources` PASS → `check --gate structure` PASS.
- 未执行的检查: no real model/Web tool call (the guard is a pure-function test
  plus a thin wiring; the preset config is checked), no live-run migration, no
  actual restricted fetch in a session.

## Deviation Register

- The source contract is a separate `sources` gate rather than an extension of
  the `basis` gate. Basis: a higher `min_schema` on `basis` would skip the old
  Basis checks on legacy runs; the separate gate keeps the old contract and
  skips only the new one. Recorded in `design.md`.
- The digest includes `sources.json` when the file exists rather than by a
  version flag. Basis: legacy runs have no ledger, so file presence is the same
  distinction without a second version read. Recorded in `design.md`.
