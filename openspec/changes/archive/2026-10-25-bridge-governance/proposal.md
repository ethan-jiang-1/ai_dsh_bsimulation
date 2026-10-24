# Proposal: bridge-governance

## Why

The bridge's governance rules have drifted from their carriers. `process.mjs` requires the method's Step 2 capability table to equal `openspec/specs/` only, so a new capability cannot be registered until its spec exists after archive; `legacy-runs` needed a post-archive row commit. The archive index and envelope count only ADDED/MODIFIED, so the recent split changes show 3 or 4 requirements while they actually move 5–6 blocks. The split rule is restated in six places with different boundary lists, and `run-protocol-slim` was split by review size — the one boundary the summaries omit. The method still says "the 40 archived changes", and `docs/spec-trace.md` is required by every card but absent from the method's steps.

This change makes the capability map register at birth, makes the count show A/M/R, fixes the split rule to one owner, and removes the stale doc copies. It is the last of the three bridge-repair changes; `bridge-closeout` and `bridge-contract` already landed.

## What Changes

- `process.mjs` checks the Step 2 table against **`openspec/specs/*` ∪ every active change's `specs/*`**, so a new capability is named in the change that opens it and needs no post-archive row commit. The method is labeled a **process contract** (a gate input), while cards/research stay non-authoritative.
- Extract `deltaCounts(changeDir)` into `checks/openspec/delta.mjs`; the envelope and the archive index use the same counts.
- The archive index shows `A/M/R` (added / modified / removed) instead of a single ambiguous `Requirements` number.
- The envelope keeps `A/M ≤ 4` and adds `total (A+M+R) ≤ 6`; a pure REMOVED change can no longer pass with 0 counted. Record the choice in a D-line; do not re-grade the archive.
- The split rule has one canonical statement in the method: independent capability/contract, independent landing, or review/approval boundary. `AGENTS.md` / `CONTEXT-MAP.md` / `config.yaml` / schema / dev-loop link to it instead of restating a shorter or different list.
- `CHARTER §7` changes “one observable behavior” to “one bounded contract question / reviewable slice” (the actual unit; recent changes carry 2–4 requirements).
- Doc hygiene: replace the “40 archived changes” boundary snapshot with a count-free phrasing; add `docs/spec-trace.md` to method Step 4; make the trigger scan an expected note, not a gate; update the `config.yaml` header; remove the duplicated proposal section list from the method; split the archive audit into v1 warnings and v2 hard errors; record the multi-change protected set approval as a known limit.
- 明确不做：不改产品 `bsim` 行为、不改 `openspec/specs/` 的 requirement、不重写 archive、不把 capability table 搬出 method、不新增 workflow engine。

## Capabilities

### New Capabilities

- none: this is a repository governance/tooling change with no product behavior delta; `.openspec.yaml` carries `skip_specs: true`.

### Modified Capabilities

- none: `openspec/specs/` is unchanged.

## Impact

- Owner files: `checks/gates/process.mjs`, `checks/openspec/delta.mjs` (new), `checks/openspec/archive-index.mjs`, `checks/gates/openspec.mjs`, `checks/audit/archive.mjs`, `_backlog/methods/issues-to-openspec.md`, `_backlog/README.md`, `AGENTS.md`, `CONTEXT-MAP.md`, `CHARTER.md`, `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, `docs/00-index.md`, `openspec/changes/archive/README.md`.
- Compatibility: active changes must count A/M/R under the new envelope; archived v1 changes are not re-graded. The method remains at its current path but is labeled a process contract.
- Acceptance: a temp active change with `specs/new-cap/spec.md` and a matching method row passes process; the index renders A/M/R; a 6-block move passes, a pure 10-REMOVED change fails; the doc-contract tests stay green; `pnpm test`, `pnpm verify`, and `pnpm openspec:check` are green.

## Decomposition

- source_issue: `bridge-repair`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: three independent bridge contracts; this one owns capability birth, the review metric, the split rule, and the stale doc copies.
- not_split_because: the capability table, index counts, envelope, and split rule share the same governance surface; splitting them would leave a half-defined count between changes.
- landing_order: 1/3 closeout → 2/3 contract → 3/3 governance

## Change Focus

- primary owner: `checks/gates/process.mjs`
- seam: gate
- bounded question: can a capability be registered at birth, and does the review metric count the whole move without duplicating the split rule?
- adjacent contracts: `checks/openspec/archive-index.mjs`, `checks/gates/openspec.mjs`, `_backlog/methods/issues-to-openspec.md`, `openspec/config.yaml`
- evidence seam: process/index/envelope negative tests plus a temp active-delta fixture
- not in scope: product behavior, capability spec text, archive rewrite, moving the method
- triggered policies: `openspec/policies/simple-reliable-control.md`; `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/process.mjs`
- discovery entry: `_backlog/methods/issues-to-openspec.md` Step 2 and `pnpm openspec:check`
- earliest capture layer: `pnpm verify` + `pnpm openspec:index`
