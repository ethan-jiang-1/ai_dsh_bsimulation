# Proposal: backlog-change-cardinality

## Why

The issue → OpenSpec bridge lacked an explicit answer to "how many changes?".
Agents could over-split by file/layer/task or merge unrelated contracts. The
method also referenced a non-existent `skip_specs: true` proposal field.

## What Changes

- Define one issue → 0/1/N changes; default 1; zero for implementation/doc-only;
  N only at independent capability/contract, independent landing, or review/
  approval boundaries.
- Require a `## Change map` in the issue and `## Decomposition` in every proposal.
- Mirror the rule in `AGENTS.md`, `CONTEXT-MAP.md`, `docs/00-index.md`,
  `docs/guides/60-dev-loop.md`, `_backlog/README.md`, and the issue template.
- Add the rule to `openspec/config.yaml`; add a process gate so the bridge cannot
  silently disappear.
- Correct the archive instruction: use `openspec archive --skip-specs`; do not
  claim a proposal `skip_specs` field.
- 明确不做：no runtime behavior, no new capability, no change to `bsim`.

## Capabilities

### New Capabilities

- none: this is a governance/process change with no runtime contract delta.

### Modified Capabilities

- none: `openspec/specs/` is unchanged.

## Impact

- Owner files: `_backlog/methods/issues-to-openspec.md`, entry docs, templates,
  `openspec/config.yaml`, `checks/gates/index.mjs`.
- Compatibility: process-only; no run bundle or pack behavior changes.
- Acceptance: `pnpm verify`, `pnpm test`, `openspec validate
  backlog-change-cardinality --strict`, then archive with `--skip-specs`.

## Decomposition

- source_issue: `_backlog/issues/2026-10-22-change-cardinality.md`
- change_count: 1
- why_this_many: one governance contract owned by OpenSpec Governance; one
  reviewed landing across method, templates, config, and gate.
- not_split_because: no runtime behavior, no second capability, and the parts
  cannot land independently.
- landing_order: 1/1

## Change Focus

- primary owner: OpenSpec Governance
- seam: config
- bounded question: how many OpenSpec changes does one clarified issue need?
- adjacent contracts: `_backlog` method, proposal template, process gate
- evidence seam: `checks/gates/index.mjs` process gate + `openspec validate`
- not in scope: runtime behavior, new capability, `bsim`
- triggered policies: simple-reliable-control; evidence-and-claims

## Approval

- approver: user instruction (2026-10-22)
- date: 2026-10-22
- decision: approved
- conditions: process-only; no runtime contract delta

## Routing

- level: L2
- owner files: `_backlog/methods/issues-to-openspec.md`,
  `openspec/config.yaml`, `openspec/templates/proposal-template.md`,
  `_backlog/issues/README.md`, `checks/gates/index.mjs`
- single home: `_backlog/methods/issues-to-openspec.md`
- discovery entry: `AGENTS.md`, `docs/00-index.md`, `docs/guides/60-dev-loop.md`
- earliest capture layer: `_backlog/issues/`
