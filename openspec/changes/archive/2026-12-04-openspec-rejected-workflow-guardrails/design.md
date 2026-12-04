# Design

## Context

- Checked rejected: R-047, R-049, R-051
- Touched plane: repository governance, probes (`show` face), backlog/openspec CLI tools (`operate` face), and `checks/gates/openspec.mjs` (`judge` face). Zero changes to `packages/bizsim-pack/**`.
- Single parser owner: `checks/gates/rejected.mjs` (`loadRejectedCorpus`, `REJECTED_DOMAINS`, `ALLOWED_SEAMS`) already parses `openspec/rejected/<domain>.md` cleanly. Every new consumer (`probes/analyze/rejected.mjs`, `tools/openspec/new-change.mjs`, `checks/gates/openspec.mjs`, `tools/openspec/archive-change.mjs`) imports from that sole owner rather than inventing regex parsers.
- Surface contract (`CHARTER.md` §13, `docs/engineering/surfaces.md`): read-only query/reporting belongs in `probes/analyze/` (registered in `probes/analyze/README.md` so `doc-maps` passes); state-changing scaffolders stay in `tools/`; blocking verdicts stay in `checks/gates/`.

## Goals / Non-Goals

Goals:
1. Give humans and fresh agents a fast, bounded (< 35 lines per domain) read-only query CLI `pnpm openspec:rejected` (`--domain`, `--seam`, `--cap`, `--json`) joining Active `R-NNN` guardrails with linked Active `T-NNN` triggers.
2. Surface domain guardrails automatically at the two decision points where mistakes happen: `tools/backlog/move.mjs` (non-blocking reminder at `待落地`/`修就绪`) and `tools/openspec/new-change.mjs` (automatic domain guardrail printout on change creation + `x-schema-rev: 4`).
3. Enforce design-time reconciliation and archive-time closure for `x-schema-rev: 4` changes in `checks/gates/openspec.mjs` and `tools/openspec/archive-change.mjs` (`Checked rejected`, optional `Supersedes`, and `Promote to openspec/rejected/`).

Non-Goals:
- Do not make `tools/backlog/move.mjs` hard-fail when a small bug card omits `R-NNN` mentions (keep backlog reminder advisory-only so routine bug triage stays low-friction).
- Do not retroactively require `Checked rejected` / `Promote to openspec/rejected/` on `x-schema-rev <= 3` changes.
- Do not touch `packages/bizsim-pack/**` or `openspec/specs/**`.

## Decisions

1. **Read-only query library + CLI in `probes/analyze/` (`pnpm openspec:rejected`)**:
   - Export pure `queryRejected(root, { domain, seam, cap })` and `formatRejectedReport(result)` alongside the `#!/usr/bin/env node` CLI entry.
   - Parse `openspec/triggers.md` active `T-NNN` rows and associate triggers to a domain when either a domain's `openspec/rejected/<domain>.md` cites `T-NNN` explicitly or trigger keywords match the domain.
2. **Non-blocking advisory reminder in `tools/backlog/move.mjs`**:
   - On `待落地` (issues) or `修就绪` (bugs), check whether card text mentions `R-\d{3,}`, `openspec/rejected`, or an explicit rejected-check `none` note; if absent, print a single advisory line to stderr suggesting `pnpm openspec:rejected --domain <domain>` without changing exit code.
3. **Domain inference + pre-action briefing in `tools/openspec/new-change.mjs` (`x-schema-rev: 4`)**:
   - Accept optional `--domain <d>` (repeatable) and also infer domains from `--conforms-to <domain>/<cap>::<req>` or explicit domain hints in the change ID.
   - Print compact Active `R-NNN` summaries + linked `T-NNN` triggers after `created ...`, and write `x-schema-rev: 4` to `.openspec.yaml`.
4. **`designRejectedErrors` in `checks/gates/openspec.mjs` + archive enforcement in `tools/openspec/archive-change.mjs`**:
   - Active only when `revision >= 4`.
   - Mandatory whenever `!skipSpecs` OR `Change Focus.seam` is in `['gate', 'protocol', 'state', 'ui', 'distribution', 'skill']` (and validated whenever present on any `revision >= 4` change).
   - `Checked rejected:`: must cite Active `R-NNN` IDs (or `none: <concrete reason>`); citing any Superseded `R-NNN` fails closed.
   - `Supersedes:`: optional; every cited `R-NNN` must exist in `openspec/rejected/`, and at archive time (`enforcingArchive: true`) must already be moved into `## Superseded`.
   - `Promote to openspec/rejected/:`: must be `yes (<domain>: <route>)` or `no (<concrete reason>)`; at archive time (`enforcingArchive: true`), `yes (<domain>: ...)` requires an Active `R-NNN` in `openspec/rejected/<domain>.md` whose `Origin` names `changeId`.

## Alternatives

- **Hard-blocking `tools/backlog/move.mjs` when `R-NNN` is missing**: Rejected because small P2 bug cards or doc-only tasks would devolve into boilerplate `none` padding; keeping `backlog:move` advisory while enforcing hard reconciliation on `x-schema-rev: 4` `design.md` protects guarded seams without ceremony overload.
- **Putting the query CLI inside `tools/openspec/` instead of `probes/analyze/`**: Rejected because `CHARTER.md` §13 (`docs/engineering/surfaces.md`) strictly assigns read-only reporters to `probes/` (`show` face) and state-mutating operators to `tools/` (`operate` face).
- **Applying `designRejectedErrors` retroactively to `x-schema-rev <= 3`**: Rejected because the repo's established precedent (`x-schema-rev: 2` observable claim, `x-schema-rev: 3` ladder fields) gates new template fields by `x-schema-rev` so in-flight or historical revisions do not break retroactively.
- Promote to openspec/rejected/: no (workflow tooling enforces existing R-047, R-049, and R-051 guardrails without introducing a new rejected architecture route)

## Risks / Trade-offs

- **Existing tests scaffolding changes without `design.md` `Checked rejected`**: Mitigated by gating `designRejectedErrors` strictly on `revision >= 4` (existing `openspec-flow.test.mjs` fixtures default to `revision: 1..3`) and updating `openspec:new` tests that assert `x-schema-rev`.
- **Complexity budget on `checks/gates/openspec.mjs`**: Keep `designRejectedErrors` decomposed into small helper functions well under the complexity ceiling (`checks/quality/complexity-budget.json`).

## Migration Plan

none — additive `x-schema-rev: 4` enforcement; `x-schema-rev <= 3` changes stay compatible.

## Open Questions

none.
