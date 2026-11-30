# Design

## Context

This change hardens repository-side OpenSpec gates and tooling (`checks/gates/`, `tools/openspec/`, `openspec/methods/bug-fix.md`, `openspec/AGENTS.md`) without altering any shipped files under `packages/bizsim-pack/`. It completes Phase 1 (future-facing guardrails) ahead of the Phase 2 Controlled Rebaseline (Issue 3).

## Goals / Non-Goals

- Goals:
  - Derive the guarded shipped product surface directly from `packages/bizsim-pack/package.json#files` plus `src/client/**` and `package.json`, covering both the deterministic software plane and the model-visible agent plane (`presets/`, `scaffold/`).
  - Provide an OpenSpec-native, zero-warning `x-conforms-to: <capability>::<requirement>` exit alongside `skip_specs: true` for contract-conforming bugfixes/refactors, with CLI scaffolding (`--conforms-to`) and atomic alignment of `openspec/methods/bug-fix.md` and `openspec/AGENTS.md`.
  - Enforce zero-tolerance anti-pollution on active delta `ADDED`/`MODIFIED` blocks (`BUG-`/`ISSUE-`, `checks/`/`tests/` paths, dead `run_schema_version` clauses below `compat.mjs#SUPPORTED_SCHEMA_MIN`), plus per-capability capacity ceilings (`<= 25` reqs / `<= 500` non-empty lines) with an explicit temporary ratchet for current flat legacy specs.
  - Consolidate recursive `openspec/specs/**/spec.md` discovery into `checks/gates/lib.mjs#discoverSpecFiles` across all four gates/tests.
- Non-Goals:
  - Do not modify `openspec/specs/` content or remove `LEGACY_SPEC_RATCHET` yet (both belong to Issue 3).
  - Do not modify `packages/bizsim-pack/`.

## Decisions

1. **Derive shipped pack surface from `packages/bizsim-pack/package.json#files` (SSOT)**: ignores `!src/client/**` (because `src/client/**` builds the shipped `client/client.js`), excludes non-behavior docs (`LICENSE`, `README.md`, `CHANGELOG.md`), and includes `package.json`. Avoids a hand-maintained second directory list.
2. **Use OpenSpec-native `x-conforms-to` extension key in `.openspec.yaml`**: `@fission-ai/openspec@2.1.1` silently allows lowercase `x-*` keys with zero CLI warnings. Pairing `skip_specs: true` with `x-conforms-to` resolves the `bug-fix.md` contradiction while still requiring verbatim requirement resolution and deterministic test evidence at closeout.
3. **Precise dead-schema-version matcher fed by `compat.mjs#SUPPORTED_SCHEMA_MIN`**: restricts dead-version detection to `run_schema_version` phrasing (`vN+ run`, `vN-vM run`, `a/the vN run`, `run_schema_version: N` / `= N` / `(vN)`) so legitimate version identifiers (`session.v4.jsonl`, `calc.runway.v1`, `basis_digest_version = 1`) never false-positive.
4. **Explicit decreasing-only `LEGACY_SPEC_RATCHET`**: lets Phase 1 gates go green immediately on the existing 13 flat specs while blocking any further growth or new pollution, and gives Issue 3 a single table to delete after Controlled Rebaseline.
5. **Single `discoverSpecFiles(specsDir)` helper in `checks/gates/lib.mjs`**: replaces 4 separate 1-level or `.endsWith('spec.md')` scanners with one sorted, recursive, exact-basename helper.

## Alternatives

- **Custom top-level `.openspec.yaml` key (`spec_mode: conforms`)**: rejected because OpenSpec 2.1.1 warns on unknown non-`x-*` keys.
- **Hardcode `['src', 'presets', 'scaffold', ...]` in `checks/gates/openspec.mjs`**: rejected because it would create a shadow surface list that drifts from `packages/bizsim-pack/package.json#files`.

## Risks / Trade-offs

- [A bugfix author could abuse `x-conforms-to` for a true contract change] -> Mitigation: `x-conforms-to` requires verbatim resolution against an existing `### Requirement:` plus deterministic regression test evidence at applied/archive state, and reviewer checklists (`bug-fix.md` Step 8) verify no contract change was smuggled.
- [Temporary `LEGACY_SPEC_RATCHET` could become permanent if forgotten] -> Mitigation: Issue 3 AC explicitly requires deleting `LEGACY_SPEC_RATCHET` after Controlled Rebaseline.

## Migration Plan

none: existing flat specs stay green under `LEGACY_SPEC_RATCHET`; Issue 3 will rebaseline all specs into the nested 5-domain 17-capability taxonomy and delete `LEGACY_SPEC_RATCHET`.
