# Proposal: openspec-control-plane-and-catalog

## Why

After 381 archived changes, `openspec/specs/` grew to 327 requirements / 7,451 lines with a 10:1 add-to-remove ratio, leaked internal implementation symbols and repo-side linters, while shipped model-visible changes (`presets/` incl. `presets/*/skills/`, `scaffold/`) drifted outside OpenSpec control. Research [`2026-11-30-openspec-specs-truth-and-governance`](../../../_backlog/research/2026-11-30-openspec-specs-truth-and-governance/README.md) traced the root cause to gaps in the OpenSpec control plane: `openspec/config.yaml` lacked `rules.specs` and mixed bloated workflow prose into `context`; `openspec/schemas/bizsim/schema.yaml` left `design` independent of `specs` (`design.requires: [proposal]`) and shipped generic CSV examples with an `ADDED`-only `templates/spec.md`; `issues-to-openspec.md` lacked a thin Capability Catalog and controlled-rebaseline playbook; `triggers.md` lacked a periodic spec-truth inspection trigger.

Source card: [`2026-11-30-openspec-control-plane-and-catalog`](../../../_backlog/issues/2026-11-30-openspec-control-plane-and-catalog.md).

## 可观察断言

- 入口: `openspec schema validate bizsim` and `openspec instructions {proposal,specs,design,tasks,apply,archive} --change <id> --json`
- 看到: `bizsim` validates cleanly; `specs` receives 6 `rules.specs` constraints; `design` declares `dependencies: [proposal, specs]`; `apply` and `archive` receive dual-plane operation guidance; `process` gate accepts the 5-column Capability Catalog (including nested `<domain>/<capability>` paths)
- 反例: removing a row from the Step 2 Capability Catalog in `openspec/methods/issues-to-openspec.md` or omitting a nested `cockpit/ui` spec row in the unit fixture makes `checkProcess` fail

## What Changes

- Refine `openspec/config.yaml`: slim `context` to invariant DSH dual-plane plugin facts and main-spec boundaries, add `rules.specs` (6 rules), tighten `rules.proposal`/`design`/`tasks`, and update `operations.{apply,archive}.guidance`.
- Upgrade `openspec/schemas/bizsim/schema.yaml` (`design.requires: [proposal, specs]`, `apply.requires: [proposal, design, tasks]`, DSH-native artifact instructions) and align `templates/spec.md` (`MODIFIED`/`ADDED`/`REMOVED`/`RENAMED`) and `templates/design.md`.
- Upgrade `openspec/methods/issues-to-openspec.md` Step 2 into a 5-column thin Capability Catalog plus the "daily iteration vs controlled rebaseline" section, and update `checks/gates/process.mjs#parseCapabilityCatalog` (backward-compatible with 2-column fixtures) with regression tests in `tests/checks/gates/repo-gates.test.mjs`.
- Add `T-028` (periodic spec-truth inspection and deprecation sweep) to `openspec/triggers.md` and update `tools/openspec/new-change.mjs` next-step hints to guide two-step narrow discovery.
- 明确不做：不修改 `openspec/specs/` 任何主规范正文（留待 Issue 3 受控重基线），不修改 `checks/gates/openspec.mjs` 的打包面/反污染/容量门禁（留待 Issue 2），不触碰 `packages/bizsim-pack/` 任何产品代码或提示词。

## Capabilities

### New Capabilities

- none: tooling, schema, and process control-plane change (`skip_specs: true`)

### Modified Capabilities

- none: no externally observable product runtime behavior changes

## Impact

- Owner files: `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, `openspec/schemas/bizsim/templates/spec.md`, `openspec/schemas/bizsim/templates/design.md`, `openspec/methods/issues-to-openspec.md`, `openspec/triggers.md`, `tools/openspec/new-change.mjs`, `checks/gates/process.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `tests/checks/openspec/openspec-config.test.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible with existing 2-column capability-table test fixtures and `skip_specs: true` changes (`ArtifactGraph` auto-skips `specs` to unlock `design`).
- Acceptance: `openspec schema validate bizsim`, `openspec instructions` JSON inspection across all 6 surfaces, `pnpm openspec:check`, `pnpm verify:fast`, `pnpm test:checks`.

## Decomposition

- source_issue: `2026-11-30-openspec-control-plane-and-catalog`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one cohesive OpenSpec control-plane and catalog contract (`config.yaml`, `schemas/bizsim`, `issues-to-openspec.md`, `process.mjs`, `triggers.md`, `new-change.mjs`)
- not_split_because: `config.yaml` rules, `schema.yaml` artifact DAG/templates, and the Catalog parser in `process.mjs` must stay aligned in one landing
- landing_order: 1/1

## Change Focus

- primary owner: `openspec/config.yaml` and `openspec/schemas/bizsim/schema.yaml`
- seam: gate
- bounded question: how to align OpenSpec's native prompt-injection control plane, DAG, templates, and thin Capability Catalog to DSH's dual-plane plugin architecture without introducing a second schema or breaking existing gates
- adjacent contracts: `checks/gates/process.mjs`, `tests/checks/test/lane-ssot.test.mjs`, `openspec/AGENTS.md`
- evidence seam: `openspec instructions` CLI JSON output + `tests/checks/gates/repo-gates.test.mjs` + `tests/checks/test/lane-ssot.test.mjs`
- not in scope: modifying `openspec/specs/` content, expanding `checks/gates/openspec.mjs` pack-surface/anti-pollution gates (Issue 2), or touching `packages/bizsim-pack/`
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/config.yaml` and `openspec/schemas/bizsim/schema.yaml`
- discovery entry: `openspec/methods/issues-to-openspec.md`
- earliest capture layer: `tests/checks/gates/repo-gates.test.mjs` and `tests/checks/test/lane-ssot.test.mjs`
