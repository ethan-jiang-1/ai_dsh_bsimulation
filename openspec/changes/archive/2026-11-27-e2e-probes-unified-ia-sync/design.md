# Design: e2e-probes-unified-ia-sync

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-290-e2e-probes-stale-four-tab-ia` | `journey.mjs` and `cockpit-shot.mjs` search right-sidebar guide for retired 4-tab labels (`BizSim Cockpit`, `案件`, `推演过程`, `推演设置`) | `J1 boot-and-tabs` fails immediately and `cockpit-shot` cannot switch tabs in unified IA | `tests/checks/e2e/probes-ia.test.mjs` :: `journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs` |
| `BUG-291-dom-replay-en-stale-nogo-copy` | `dom-replay.mjs` asserts stale `'No go'` string instead of `No-go` and omits radius/surface/dark tokens | `node probes/e2e/dom-replay.mjs --locale en` exits 1 (`checks.copy: false`) | `tests/checks/e2e/probes-ia.test.mjs` :: `dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens` |

## Context

Product cockpit IA was unified into left-sidebar `Cases` (`sidebar.panellist`) and a single right-sidebar `BizSim` tab with `.bsim-seg-tab` sections (`简报`/`Brief`, `过程`/`Process`, `推演设置`/`Run settings`), and `dictionaries-en.mjs` standardized `'No-go'`. `probes/e2e/` (`journey.mjs`, `cockpit-shot.mjs`, `dom-replay.mjs`, `README.md`) drifted behind these shipped product contracts.

## Goals / Non-Goals

- Goals:
  - Update `journey.mjs` and `cockpit-shot.mjs` selectors for unified IA while keeping all `J1..J19` checks intact.
  - Fix `dom-replay.mjs --locale en` copy check (`EN['recommendation.no_go']` -> `'No-go'`) and expand `THEME` tokens cleanly (including `--dark` mode support).
  - Sync `probes/e2e/README.md`.
- Non-Goals:
  - Do not change product specs (`--no-spec` / `--skip-specs` process-only probe sync).

## Decisions

- Use left-sidebar `sidebar.panellist` (`案件`/`Cases`) navigation + right-sidebar `BizSim` guide entry + `.bsim-seg-tab` clicking inside `[data-bizsim-shell="cockpit"]` uniformly in both `journey.mjs` and `cockpit-shot.mjs`.
- Derive/verify English no-go expectation `'No-go'` directly in `dom-replay.mjs` and define full DSH light/dark alias & radius tokens inside `THEME`.

## Alternatives

- Re-introducing legacy tab titles on the product: rejected because unified IA is already the settled product contract.

## Risks / Trade-offs

- Without a live DSH server running during keyless `pnpm test:checks`, static contract checks in `tests/checks/e2e/probes-ia.test.mjs` verify unified IA selectors while `node probes/e2e/dom-replay.mjs --locale zh|en` proves real headless Chrome DOM/CSS/copy execution.

## Migration Plan

- Update `probes/e2e/{journey,cockpit-shot,dom-replay}.mjs` + `README.md`, run `probes-ia.test.mjs` and `dom-replay.mjs` in Chrome for both locales, prove RED->GREEN separately for `BUG-290` & `BUG-291`, archive with `--skip-specs` + add 1 process-only row in `openspec/changes/archive/STATUS.md`.
