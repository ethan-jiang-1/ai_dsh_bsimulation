# Proposal: openspec-anti-drift-and-conformance-gates

## Why

Issue 1 aligned the prompt-time OpenSpec control plane (`config.yaml`, `bizsim` schema, thin Capability Catalog), but deterministic repository gates still had four structural blind spots documented in [`diagnosis-and-guardrails.md`](../../../_backlog/research/2026-11-30-openspec-specs-truth-and-governance/diagnosis-and-guardrails.md):

1. `checks/gates/openspec.mjs` (`skipSpecsRuntimeErrors` and `isCoreImpactFile`) only guarded `packages/bizsim-pack/src/`, letting edits to shipped model-visible files (`presets/` incl. `presets/*/skills/`, `scaffold/`), `scripts/bsim/`, `cordis.patch.yml`, `client/`, `locale/`, and `package.json` bypass OpenSpec completely.
2. Banning `skip_specs: true` on `src/` contradicted `openspec/methods/bug-fix.md` ("do not change the contract"), forcing bug-fixing agents to append micro `ADDED Requirement` blocks to main specs.
3. No automated gate blocked spec pollution (`BUG-`/`ISSUE-` ticket IDs, repo-internal `checks/`/`tests/` paths, dead `run_schema_version` clauses below `compat.mjs#SUPPORTED_SCHEMA_MIN`) or enforced per-capability capacity ceilings (`<= 25` requirements / `<= 500` non-empty lines).
4. `checks/gates/{openspec,docs-links}.mjs` and `tests/contracts/spec-trace.spec.mjs` assumed 1-level flat `openspec/specs/<cap>/spec.md` layouts, blocking OpenSpec 2.1.1's native two-level `<domain>/<capability>` taxonomy planned for Issue 3.

Source card: [`2026-11-30-openspec-anti-drift-and-conformance-gates`](../../../_backlog/issues/2026-11-30-openspec-anti-drift-and-conformance-gates.md).

## 可观察断言

- 入口: `pnpm openspec:check`, `pnpm verify:fast`, `pnpm test:checks`, `pnpm test:spec`, and `node tools/openspec/new-change.mjs <id> --conforms-to <cap>::<req>`
- 看到: touching any shipped `packages/bizsim-pack` surface file (`presets/`, `scaffold/`, `scripts/`, `cordis.patch.yml`, `src/`, `src/client/`, `client/`, `locale/`, `package.json`) with `skip_specs: true` and no `x-conforms-to` fails; valid `x-conforms-to` passes with test evidence; polluted deltas and over-ceiling/growing main specs fail; nested `<domain>/<capability>` specs resolve cleanly across `openspec`, `process`, `docs-links`, and `spec-trace`
- 反例: removing `x-conforms-to` on a `presets/` edit, citing a missing requirement, adding `BUG-321` / `v5+ run` / `checks/gates/...` to a delta, or growing a legacy spec above its ratchet makes `openspec-flow.test.mjs` fail

## What Changes

- Add shared recursive spec discovery `discoverSpecFiles` in `checks/gates/lib.mjs` and wire it into `checks/gates/process.mjs`, `checks/gates/docs-links.mjs`, `checks/gates/openspec.mjs`, `checks/gates/archive-status.mjs`, and `tests/contracts/spec-trace.spec.mjs` (plus `run-gates` / `run/gates` forward-compatibility in `seamProofErrors` and `spec-trace.spec.mjs`).
- Expand `checks/gates/openspec.mjs` (`isShippedPackPath`, `skipSpecsRuntimeErrors`, `isCoreImpactFile`) to derive the full shipped pack surface directly from `packages/bizsim-pack/package.json#files` plus `src/client/**` and `package.json` (excluding non-behavior docs `LICENSE`, `README.md`, `CHANGELOG.md`).
- Implement OpenSpec-native `x-conforms-to: <capability>::<requirement>` parsing and verification (`parseConformsTo`, `conformsToErrors`) wired into `checkChangeShape`, `tools/openspec/archive-change.mjs`, and `tools/openspec/new-change.mjs --conforms-to`; align `openspec/methods/bug-fix.md` and `openspec/AGENTS.md` (within its 60 non-empty line budget).
- Add anti-pollution (`specPollutionFindings`, `deltaPollutionErrors`) and main-spec capacity ceiling + temporary legacy ratchet (`mainSpecHealthErrors`, `LEGACY_SPEC_RATCHET`, dynamic `SUPPORTED_SCHEMA_MIN` from `packages/bizsim-pack/src/lib/compat.mjs#SUPPORTED_SCHEMA_MIN`) to `checks/gates/openspec.mjs`, and make `removedRequirementErrors` skip retired/moved capability paths cleanly.
- Add positive/negative regression tests across `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`, and `tests/contracts/spec-trace.spec.mjs`, and update `checks/test/suite-census.json`.
- 明确不做：不修改 `openspec/specs/` 任何主规范正文（留待 Issue 3 受控重基线，届时一并清零 `LEGACY_SPEC_RATCHET`），不触碰 `packages/bizsim-pack/` 任何产品代码或提示词。

## Capabilities

### New Capabilities

- none: repository gate, CLI wrapper, and process-doc hardening (`skip_specs: true`)

### Modified Capabilities

- none: no externally observable product runtime behavior changes

## Impact

- Owner files: `checks/gates/lib.mjs`, `checks/gates/openspec.mjs`, `checks/gates/process.mjs`, `checks/gates/docs-links.mjs`, `checks/gates/archive-status.mjs`, `tools/openspec/new-change.mjs`, `tools/openspec/archive-change.mjs`, `openspec/methods/bug-fix.md`, `openspec/AGENTS.md`, `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `tests/contracts/spec-trace.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible with all 13 current flat specs via explicit decreasing-only `LEGACY_SPEC_RATCHET`, and forward-compatible with nested `<domain>/<capability>` specs for Issue 3.
- Acceptance: `pnpm test:checks`, `pnpm test:spec`, `pnpm openspec:check`, `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-11-30-openspec-anti-drift-and-conformance-gates`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one coherent repository gate and recursive spec-discovery package (`checks/gates/`, `tools/openspec/`, `openspec/methods/bug-fix.md`, `openspec/AGENTS.md`, tests)
- not_split_because: shipped-surface guard, `x-conforms-to` exit, anti-pollution/capacity ratchet, and recursive spec discovery share `discoverSpecFiles` and `checkChangeShape`
- landing_order: 1/1

## Change Focus

- primary owner: `checks/gates/openspec.mjs`
- seam: gate
- bounded question: how to enforce full dual-plane pack coverage, a legal contract-conforming bugfix exit (`x-conforms-to`), anti-pollution/capacity ceilings, and recursive `<domain>/<capability>` discovery deterministically without shadow schemas or breaking current flat specs
- adjacent contracts: `packages/bizsim-pack/package.json#files`, `packages/bizsim-pack/src/lib/compat.mjs`, `openspec/methods/bug-fix.md`, `openspec/AGENTS.md`
- evidence seam: `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `tests/contracts/spec-trace.spec.mjs`
- not in scope: rewriting `openspec/specs/` (Issue 3) or touching `packages/bizsim-pack/`
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.mjs` and `checks/gates/lib.mjs`
- discovery entry: `openspec/AGENTS.md` and `openspec/methods/bug-fix.md`
- earliest capture layer: `tests/checks/gates/openspec-flow.test.mjs` and `tests/checks/gates/repo-gates.test.mjs`
