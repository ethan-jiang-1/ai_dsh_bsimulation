# Proposal: shape-v2-closeout

## Why

01fc7e8 made the change shape explicit: `class` replaced the colliding `L2/L3`,
the project schema moved to `openspec/schemas/bizsim/`, the 2/4 envelope was
added, and the archive index became generated. The direction is right, but the
fresh-agent review found five places where the rule is declared and not
detected: `schema: spec-driven` still passes the shape gate; the process gate
only requires six capability specs; `protected` accepts `operator`/`agent`, an
unresolved `approved | rejected` placeholder, and no D-line; design sections
accept HTML comments and the proposal's Capabilities are never compared with the
delta directories; and `run-protocol-split`'s acceptance cannot be met by the
two changes it maps. The result is a shape that looks enforced but is not.

## What Changes

- The active-change gate requires `.openspec.yaml` `schema: bizsim`; a
  `spec-driven` change fails with a named error.
- `protected` requires `approver: human: <name>`, `decision: approved`, and a
  `decision_id: D<n>` that resolves in `docs/decisions.md`; `contract` writes
  `- none: not a protected surface`.
- Design sections and proposal fields are checked after stripping HTML
  comments and placeholder tokens; a comment-only design fails.
- A proposal's declared Capabilities are compared with the delta directories;
  a mismatch fails.
- The process gate parses the Step 2 capability table, requires one row per
  spec and one spec per row, and has a negative test.
- `pnpm openspec:new --no-issue` produces a shape that passes the gate; the
  scaffolder has a temp-directory test.
- `openspec schema validate bizsim` is part of `pnpm openspec:check`.
- `run-protocol-split` names its five headline requirements, scopes acceptance
  to headline requirements, and records the five embedded legacy clauses for
  `run-protocol-slim`.
- The archive index gains a Requirements column and exact decision matching; the
  docs/config/README/checks closeout includes `pnpm openspec:index`.
- 明确不做：不修改 `vendor/dsh`；不改变产品 run 的 gates（`bsim check`）或
  `runs/<slug>/state.json` 的写入路径；不迁移 40 个 archive change 的旧
  `level` shape，archive 保留 v1，active change 使用 v2。

## Capabilities

### New Capabilities

- none: tooling/gate change; `skip_specs: true`.

### Modified Capabilities

- none: no capability spec changes; this change closes the OpenSpec governance
  shape, not product behavior.

## Impact

- Owner files: `checks/gates/openspec.mjs`, `checks/gates/process.mjs`,
  `checks/openspec/new-change.mjs`, `checks/openspec/archive-index.mjs`,
  `openspec/config.yaml`, `openspec/schemas/bizsim/`,
  `_backlog/methods/issues-to-openspec.md`, `docs/00-index.md`,
  `docs/guides/60-dev-loop.md`, `docs/evaluation.md`, `checks/README.md`,
  `README.md`, `openspec/changes/archive/README.md`.
- Compatibility: active changes need `schema: bizsim` and a contract/protected
  approval; archive remains v1 and is not re-graded. The scaffolder and the
  method now name the same schema.
- Acceptance: `pnpm verify`, `pnpm test`, and `pnpm openspec:check` are green;
  each tightened rule has a negative test; `pnpm openspec:index` is idempotent.

## Decomposition

- source_issue: `shape-v2-closeout`
- change_count: 1
- why_this_many: one admission contract; the schema, process, protected, content, and index rules share the same gate and fixtures
- not_split_because: four partial changes would each need the same `openspec-flow` fixture and docs edits, and no intermediate state would review as a complete shape
- landing_order: 1/1

## Change Focus

- primary owner: `checks/gates/openspec.mjs`
- seam: gate
- bounded question: can `pnpm openspec:check` prove each shape rule it declares, without making archive history fail?
- adjacent contracts: `_backlog/methods/issues-to-openspec.md`, `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, `docs/decisions.md`
- evidence seam: negative fixtures in `tests/checks/openspec-flow.test.mjs`, `repo-gates.test.mjs`, and a temp-directory scaffolder test
- not in scope: product `bsim` gates, run state, archive migration, vendor
- triggered policies: none: repo tooling; no admission-policy path applies

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.mjs`
- discovery entry: `_backlog/methods/issues-to-openspec.md` and `pnpm openspec:check`
- earliest capture layer: `pnpm openspec:check`
