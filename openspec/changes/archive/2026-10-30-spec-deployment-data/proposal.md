# Proposal: 2026-10-30-spec-deployment-data

## Why

Four deployment and distribution clauses still describe an older case-root and doctor contract. D67 makes the default case root `<home>/../BizSim/cases`; D71 makes discovery explicit root → `BSIM_CASES` → setup record → `./runs`; D65 keeps the bundle a polite profile guest. The specs still say setup requires an explicit home, the default is `<home>/cases`, the resolver has three steps, the tarball example is `0.1.0`, and `distribution` repeats the doctor readiness contract.

## What Changes

- `deployment`: MODIFIED `Setup creates an isolated home and web profile` to use the precedence owned by `Setup resolves the host home and validates data roots`; MODIFIED `Case data stays outside the pack` to remove the duplicate three-step resolver and default to `<home>/../BizSim/cases`; MODIFIED `Setup can install a release tarball` to use a version placeholder.
- `distribution`: REMOVED `Installation into an existing profile is explicit` and ADDED `An existing profile installs the pack explicitly`; keep install/uninstall and drop the doctor readiness duplicate.
- 明确不做：不改 `bsim setup`/`bsim doctor` 代码，不改当前 case root 值，不新增 requirement，不动其他 capability。

## Capabilities

### New Capabilities

- none: every behavior already has an owner.

### Modified Capabilities

- `deployment`: three requirements lose the old home, resolver, and tarball wording.
- `distribution`: one requirement stops owning doctor readiness.

## Impact

- Owner files: `openspec/specs/deployment/spec.md`, `openspec/specs/distribution/spec.md`; `docs/spec-trace.md` renames the distribution row once the delta archives.
- Compatibility: text-only alignment with landed behavior; no runtime, package, or case-data change.
- Acceptance: issue items 5, 6, 7, 19, and 21 are closed; `pnpm openspec:check`, `pnpm verify`, and `pnpm test` pass.

## Decomposition

- source_issue: `2026-10-30-openspec-authority-reconciliation`
- change_count: 8
- this_change: 2/8
- carried_issues: none
- why_this_many: deployment and distribution share the case-root and doctor boundary; four requirement blocks fit one 2-capability change.
- not_split_because: one owner question (who owns case-root resolution and doctor readiness?) spans both capabilities, and the fixes are cross-references, not independent behavior.
- landing_order: after `2026-10-30-openspec-status-audit`; before the run-protocol, run-gates, cockpit, basis, legacy, and brief changes.

## Change Focus

- primary owner: `openspec/specs/deployment/spec.md`
- seam: protocol
- bounded question: which deployment text owns home resolution, case-root resolution, and doctor readiness when D65/D67/D71 already landed?
- adjacent contracts: `deployment` `Case-root discovery consults the setup record` owns the four-step resolver; `docs/decisions.md` D65/D67/D71; `packages/bizsim-pack/src/lib/paths.mjs` and `setup.mjs` are the code truth.
- evidence seam: `tests/cli/setup.test.mjs`, `tests/cli/setup-data.test.mjs`, and the spec-trace rows for both capabilities.
- not in scope: code changes, case-root migration, and new doctor checks.
- triggered policies: `openspec/policies/simple-reliable-control.md` (one owner per behavior).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: the deployment capability in `pnpm openspec:list --specs`
- earliest capture layer: the reconciliation issue's conflict list
