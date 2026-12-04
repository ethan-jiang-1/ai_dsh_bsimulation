# Proposal: openspec-rejected-workflow-guardrails

## Why

Change 1 (`2026-12-04-openspec-rejected-constitution-and-migration`) established the four-quadrant OpenSpec single authority with `openspec/rejected/` (`R-001..R-058`) and retired the legacy `docs/` decision ledgers. However, rejected routes only prevent regressions when surfaced *before* authoring a design or landing a fix — today `_backlog`, `openspec:new`, `design.md`, and `openspec:check` / `openspec:archive` do not automatically surface domain guardrails or enforce `Checked rejected` / `Supersedes` / `Promote to openspec/rejected/` reconciliation.

## 可观察断言

- 入口: `pnpm openspec:rejected --domain <d>`, `pnpm openspec:new <id> --issue <card> --domain <d>`, `pnpm backlog:move <card> --status 待落地|修就绪`, `pnpm openspec:check`, and `pnpm openspec:archive`
- 看到: `pnpm openspec:rejected` prints the domain's active `R-NNN` guardrails and linked active `T-NNN` triggers; `openspec:new` prints domain guardrails on creation and scaffolds `x-schema-rev: 4`; `backlog:move` emits a non-blocking reminder if a ready card lacks a rejected-route check; and `x-schema-rev: 4` changes enforce `Checked rejected`, `Supersedes`, and `Promote to openspec/rejected/` closure in `openspec:check` and `openspec:archive`.
- 反例: Citing a superseded `R-NNN` in `design.md` `Checked rejected`, leaving `Checked rejected` / `Promote to openspec/rejected/` missing or placeholder on a guarded `x-schema-rev: 4` change, or archiving a change that declared `Promote: yes` or `Supersedes: R-NNN` without updating `openspec/rejected/<domain>.md` makes `openspec:check` / `openspec:archive` fail red.

## What Changes

- Add read-only show-face query CLI `probes/analyze/rejected.mjs` (`pnpm openspec:rejected --domain <d> [--seam <s>] [--cap <domain/cap>] [--json]`) sharing `checks/gates/rejected.mjs`, surfacing Active `R-NNN` guardrails plus linked Active `T-NNN` triggers, and document it in `probes/analyze/README.md`, `probes/README.md`, `AGENTS.md`, and `openspec/AGENTS.md`.
- Add `_backlog` pre-action hooks: guidance comments in `tools/backlog/templates/issue.md` and `tools/backlog/templates/bug.md`, plus a non-blocking advisory reminder in `tools/backlog/move.mjs` when moving cards to `待落地` / `修就绪` without a `R-NNN` / `openspec/rejected` check note.
- Upgrade `tools/openspec/new-change.mjs` to support `--domain <d>`, infer domain(s) from `--domain` / `--conforms-to` / card context, print relevant Active `R-NNN` and `T-NNN` guardrails at creation, and emit `x-schema-rev: 4`.
- Update `openspec/schemas/bizsim/templates/design.md`, `openspec/schemas/bizsim/schema.yaml`, and `openspec/config.yaml` with `Checked rejected:`, optional `Supersedes:`, and `Promote to openspec/rejected/:` anchors; enforce them for `revision >= 4` in `checks/gates/openspec.mjs` (`designRejectedErrors`) and `tools/openspec/archive-change.mjs`, backed by comprehensive red-first tests and refreshed `checks/test/suite-census.json`.
- 明确不做：No modifications to `packages/bizsim-pack/**` or `openspec/specs/**`; no retroactive re-grading of `x-schema-rev <= 3` changes or archived history; no blocking gate inside `tools/backlog/move.mjs` that would stall trivial bug fixes.

## Capabilities

### New Capabilities

- none: repository tooling, probe, template, and OpenSpec gate workflow change (`skip_specs: true`).

### Modified Capabilities

- none: zero runtime product behavior change (`openspec/specs/` untouched).

## Impact

- Owner files: `probes/analyze/rejected.mjs`, `probes/analyze/README.md`, `probes/README.md`, `package.json`, `tools/backlog/templates/issue.md`, `tools/backlog/templates/bug.md`, `tools/backlog/move.mjs`, `tools/openspec/new-change.mjs`, `tools/openspec/archive-change.mjs`, `checks/gates/openspec.mjs`, `openspec/schemas/bizsim/templates/design.md`, `openspec/schemas/bizsim/schema.yaml`, `openspec/config.yaml`, `openspec/AGENTS.md`, `AGENTS.md`, `tests/checks/README.md`, `tests/checks/openspec/rejected-workflow.test.mjs`, `checks/test/suite-census.json`.
- Compatibility: All `x-schema-rev <= 3` changes and archived records remain untouched and valid; `tools/backlog/move.mjs` reminder is advisory-only (exit 0).
- Acceptance: AC6, AC7, and AC8 of `_backlog/issues/2026-12-04-openspec-rejected-and-retire-decisions.md` verified via `pnpm verify -- --strict-warnings`, `pnpm test`, `pnpm openspec:check`, `pnpm openspec:audit --strict`, and `openspec validate --all --strict`.

## Decomposition

- source_issue: `2026-12-04-openspec-rejected-and-retire-decisions`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 (`2026-12-04-openspec-rejected-constitution-and-migration`, archived) landed the `openspec/rejected/` corpus, constitution, and atomic ledger retirement; Change 2 lands pre-action workflow queries, briefing hooks, and `x-schema-rev: 4` reconciliation gates atop that live corpus.
- not_split_because: The query probe, `new-change` briefing, `backlog:move` reminder, `design.md` template anchors, and `x-schema-rev: 4` gate share one `queryRejected` / `loadRejectedCorpus` contract and deliver one coherent pre-action guardrail loop.
- landing_order: 2/2 `openspec-rejected-workflow-guardrails` (after 1/2 `2026-12-04-openspec-rejected-constitution-and-migration`)

## Change Focus

- primary owner: `probes/analyze/`, `tools/openspec/`, `tools/backlog/`, and `checks/gates/openspec.mjs`
- seam: gate
- bounded question: How to surface relevant `openspec/rejected/` (`R-NNN`) and `openspec/triggers.md` (`T-NNN`) guardrails before design/apply and enforce `Checked rejected` / `Supersedes` / `Promote` reconciliation at `x-schema-rev: 4` without creating ceremony overhead on small fixes?
- adjacent contracts: `openspec/rejected/README.md`, `checks/gates/rejected.mjs`, `docs/engineering/surfaces.md`, `CHARTER.md` §7–§8, §13
- evidence seam: `tests/checks/openspec/rejected-workflow.test.mjs`, `pnpm openspec:rejected`, `pnpm verify -- --strict-warnings`, `pnpm test`
- not in scope: `packages/bizsim-pack/**`, `openspec/specs/**`, historical `x-schema-rev <= 3` changes
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface (builds additive workflow tooling and `x-schema-rev: 4` design reconciliation atop the already human-approved Change 1 constitution; guarded `gate` seam receives independent/user review at archive).

## Routing

- class: contract
- single home: `probes/analyze/` and `checks/gates/openspec.mjs`
- discovery entry: `AGENTS.md`, `openspec/AGENTS.md`, `probes/analyze/README.md`
- earliest capture layer: `tests/checks/openspec/` policy tests and `pnpm verify`
