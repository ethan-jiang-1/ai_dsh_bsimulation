# Design

## Context

- Touched plane: repository maintenance probes, test fixtures, and client assembly tests (`deterministic software plane` + keyless browser replay); zero changes to `packages/bizsim-pack/**` or `vendor/dsh/**`.
- Checked rejected: `R-001` (vendor strictly read-only), `R-042` (no literal UI copy/raw hex in client code; use real slot/theme contracts), `R-046` (keep `pnpm test` browser-free), `R-049` (1 change per issue; do not split by file/sub-task), `R-051` (keep `probes/` strictly `show`, colocate pipeline helpers with consumers instead of adding an unclassified `probes/lib/` root group), `R-052` (non-overlapping test lane suffixes, executedTests > 0, no silent skips), `R-053` (no baseline relaxation), `R-054` (reuse `vendor/dsh` native test/replay primitives), `R-059` (dev-only inspector never enters shipped pack).

## Goals / Non-Goals

- Goals:
  1. Extract shared `cdp-harness` under `probes/e2e/` for one-call isolated DSH + headless Chrome exploratory setup, Preview Notice dismissal, Cookie auth requests, viewport switching, and 4-in-1 oracle snapshots (DOM geometry, `workspace.json` + `_run-settings.json` + `bizsim-host.jsonl`, optional inspector dump, console/exception/boot diagnostics).
  2. Regenerate `tests/fixtures/page/session.v4.jsonl.zstd` and `tests/fixtures/page/session-cache.json` from a genuine keyless DSH `0.2.2-rc.5` session (`agentPreset: 'lead'`) passing `assertReleasedV4Relationships`, cold `GET /bizsim/projection?session=session-p3a`, and `pnpm test:page:dsh`.
  3. Add `evaluateDockAlignment` and `evaluatePopoverBounds` to `probes/e2e/dom-replay.mjs` and upgrade `composerNarrow390Replay` (390×820 & 1280×800) with real DSH `0.2.2` `--dsh-composer-side-clearance`, `CaseProgressDock`, and `SessionHeaderChip` popover measurement.
  4. Add `inspector-dump` CLI under `probes/e2e/` (`pnpm probe:inspector`) reading DSH `0.2.2` native `DSHInspector.getSources` + `DSHInspector.getCordisTree` (`CordisRuntimeTree` schemaVersion `0`) with secret/token redaction.
  5. Close remaining DSH `0.2.2` matrix gaps in `tests/contracts/dsh-whole-client.vitest.ts`: all 8 `SHIPPED_LOCALE_IDS` `syncLocale` + zero leaked BizSim keys, cold-cache `/pace` + `SettingsEntry` single-field & HTTP 500 refusal, and `Cases`/`BizSim` tab activation under `access: () => false`.
- Non-Goals:
  - Editing `packages/bizsim-pack/**` or `vendor/dsh/**`.
  - Adding npm dependencies or Playwright.
  - Spawning Chrome inside `pnpm test` (`R-046`).

## Decisions

1. **Colocate `cdp-harness` inside `probes/e2e/` (no shebang)**: keeps `probes/` group topology compliant with `checks/gates/surface.mjs` (`docs/engineering/surfaces.md`), avoids extra gate/exception table churn, and keeps all e2e helpers together (`preflight.mjs`, `report.mjs`, `cdp-harness`).
2. **Consume DSH `0.2.2` Inspector CDP natively in `probes/e2e/` `inspector-dump`**: connects either directly to inspector's DevTools endpoint (`/json/list`) or through authenticated DSH Web (`/api/experimental-inspector/bootstrap` + WS `/inspector/devtools/cdp` with session Cookie), issues `DSHInspector.getSources` and `DSHInspector.getCordisTree`, summarizes `host` and `clients` realms (`revision`, `truncated`, `connection`, context/fiber node counts), and redacts tokens/secrets via `redactIncidentText`/`redactIncidentValue`.
3. **Keyless real DSH `0.2.2-rc.5` regeneration of `tests/fixtures/page/`**: runs real `dsh-llm-replay` (`agentPreset: 'lead'`) via `bootAndReplay`, captures natural v4 multi-frame zstd log + v7 projection cache, deterministically sanitizes workspace path (`/fixture/case-fixture`), session id (`session-p3a`), and prompt/answer text while keeping header/event relationships valid under `assertReleasedV4Relationships`. Also mirrors DSH `0.2.2` `projectKey()` bucket encoding inside `probes/e2e/dsh-page.mjs`.
4. **Pure + browser geometric alignment oracle in `dom-replay.mjs`**: models DSH `0.2.2` `--dsh-composer-side-clearance: 16px` wrapper symmetry (`[data-composer-card]` inside `.dsh-composer-wrap` vs full-width `#slot-dock`/`#slot-progress-dock`), measures `.bsim-v7-cards`, `.bsim-dock`, `.bsim-pace-menu`, `.bsim-doc-actions-menu`, `.bsim-header-popover` at `390×820` and `1280×800`, and locks pure evaluators (`evaluateDockAlignment`, `evaluatePopoverBounds`) in `tests/checks/e2e/dom-replay-geometry.test.mjs`.
5. **Dev-isolation compliance**: all new scripts under `probes/` avoid literal home-path or port-`3080` substrings checked by `checks/gates/dev-isolation.mjs`.

## Alternatives

- **Create a new top-level `probes/lib/` group**: rejected because `docs/engineering/surfaces.md` requires pipeline helpers to live with their consumer (`probes/e2e/`) rather than introducing a non-surface top-level directory (`R-051`).
- **Patch `tests/fixtures/page/session.v4.jsonl.zstd` manually by editing event lines**: rejected because DSH `0.2.2` `session-format-v3-to-v4` enforces cross-event delivery/preset/seq invariants; regenerating from a genuine keyless DSH `0.2.2` run avoids brittle synthetic divergence.
- Promote to openspec/rejected/: no (all rejected routes already covered by R-001, R-046, R-051, R-059)

## Risks / Trade-offs

- Adding new `tests/checks/e2e/` test suites requires refreshing `checks/test/suite-census.json` via `pnpm test:census` and updating directory maps (`tests/checks/README.md`, `probes/e2e/README.md`, `probes/README.md`) in the same diff.
- `tests/checks/e2e/` policy suites stay 100% browserless and fast via local `node:http`/`ws` stubs and in-process DSH libraries.

## Migration Plan

none
