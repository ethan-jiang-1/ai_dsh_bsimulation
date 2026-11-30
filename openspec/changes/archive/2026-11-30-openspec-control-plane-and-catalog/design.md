# Design

## Context

This change touches the repository's OpenSpec control plane (neither runtime product plane under `packages/bizsim-pack/` is modified). `@fission-ai/openspec@2.1.1` injects `openspec/config.yaml` fields selectively by consumer (`context` + `rules.<artifactId>` into artifact instructions; `context` + `operations.{apply,archive}.guidance` into apply/archive; `rules.specs` into inline spec sync) while `openspec/schemas/bizsim/schema.yaml` owns the artifact DAG, per-artifact authoring instructions, and templates.

## Goals / Non-Goals

- Goals:
  - Fill the missing `rules.specs` slot and slim `config.yaml#context` to invariant DSH dual-plane facts and main-spec boundaries.
  - Tighten `bizsim` schema DAG to `proposal -> specs -> design -> tasks` (`design.requires: [proposal, specs]`) and align `templates/spec.md` & `templates/design.md` with DSH-native instructions.
  - Upgrade Step 2 of `openspec/methods/issues-to-openspec.md` into a 5-column thin Capability Catalog parsed by `checks/gates/process.mjs`, plus document daily iteration vs controlled rebaseline.
  - Add `T-028` periodic spec-truth inspection trigger and two-step discovery hints in `tools/openspec/new-change.mjs`.
- Non-Goals:
  - Do not edit `openspec/specs/` (Issue 3) or add `checks/gates/openspec.mjs` pack-surface/anti-pollution gates (Issue 2).
  - Do not add a second project schema beside `bizsim`.

## Decisions

1. **Tighten `design.requires: [proposal, specs]` in `bizsim` schema**: forces behavioral contracts to precede technical design on delta changes, while OpenSpec's `loadChangeContext` auto-marks `specs` as `skipped` on `skip_specs: true` changes so non-spec changes remain unblocked.
2. **Keep `config.yaml#context` thin and keep the Catalog external**: avoids bloating every prompt with a duplicate registry and preserves `checks/gates/process.mjs` 1:1 enforcement between the Catalog and `openspec/specs/`.
3. **Backward-compatible `parseCapabilityCatalog` parser in `checks/gates/process.mjs`**: accepts both the new 5-column Catalog (`| `<cap>` | ... |`) and the legacy 2-column form (`| Behavior | `<cap>` |`), supporting nested `<domain>/<capability>` paths seamlessly while rejecting truncated, empty, malformed, or duplicate rows.

## Alternatives

- **Add a second `bizsim-compact` schema for rebaselines**: rejected because OpenSpec has no capability-level `RENAMED`; structural taxonomy migrations are cleaner as controlled rebaselines documented in `issues-to-openspec.md` rather than maintaining a second drifting schema.
- **Embed the Capability Catalog directly inside `config.yaml#context`**: rejected because `context` is injected into every artifact/operation under a 50KB budget and would become a second drifting copy of the tree.

## Risks / Trade-offs

- [Tightening `design.requires` could block an author who wants to draft `design.md` before `specs/`] -> Mitigation: `skip_specs: true` auto-skips `specs`; for behavioral changes, authoring the observable contract before design is the intended spec-driven invariant.
- [Modifying `checks/gates/process.mjs` is a guarded seam] -> Mitigation: add dedicated unit regression tests for 5-column + nested catalog parsing and run independent subagent review before archiving.

## Migration Plan

none: existing `openspec/specs/` and test fixtures stay green; Issue 3 will swap the Catalog rows to the 5-domain 17-capability nested paths in the controlled rebaseline.
