# Design

## Context

- Touched plane: repository tooling, tests, and probes (`deterministic software plane` + keyless `model-visible agent plane` verification); zero modifications to shipped `packages/bizsim-pack/**` or read-only `vendor/dsh/**`.
- Checked rejected: `R-001` (vendor strictly read-only, zero edits), `R-003` (zero runtime npm deps), `R-006` (no custom `SessionEvent` writes), `R-046` (keep `pnpm test` browser-free), `R-049` (2-change split at OpenSpec boundary only), `R-051` (judge/show/operate separation), `R-052` (non-overlapping test lane suffixes, executedTests > 0, no skips), `R-053` (baseline ratchets stay monotonic), `R-054` (reuse `vendor/dsh` native test/replay primitives; keyless replay never substitutes for L3.5/L4), `R-059` (dev-only inspector overlay never enters user profile or shipped pack).

## Goals / Non-Goals

- Goals:
  1. One-flag dev observability via `tools/dev/gui.sh --inspector` mounting prebuilt `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml`.
  2. Strengthen `tests/contracts/dsh-whole-client.vitest.ts` with 8-locale `LOCALE_IDS` sweep, closed-world slot occupancy assertions, `TestClientOptions.access` (`staticAccessPlugin`), and deterministic `fast-check` state-machine property tests.
  3. Adopt prebuilt `@deepseek-ai/dsh-tool-testkit`, `@deepseek-ai/dsh-llm-mock-server`, KV-Cache `expectPrefixExtension`, dual-mount-order `shutdown-drain`, atomic `--port 0` in `snapshot-replay.mjs`, and `replay.override.json` (`hang` + `readyFile`) / `childFiles` support.
  4. Harden `probes/e2e/dom-replay.mjs` (`elementFromPoint` occlusion + 390px extreme content stress), add `web boot: warning` + failure timeline to live CDP probes, and add `tests/contracts/tool-parity.spec.mjs` to lock model-visible `toolSet` closed sets across all 5 presets.
- Non-Goals:
  - Installing Playwright or adding new npm dependencies to root `package.json`.
  - Modifying `packages/bizsim-pack/**` (deferred to change 2/2).
  - Running live Chrome inside `pnpm test` (`R-046`).

## Decisions

1. **Dev-only `--inspector` overlay in `tools/dev/gui.sh`**: passes `--patch "$ROOT/vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml"` only when `--inspector` is explicitly passed; checks file existence fail-loud and records `inspector: 0|1` in `--check`/`--json` output. Keeps `captureFetch: true` and local CDP strictly opt-in for trusted dev.
2. **Whole-client 0.2.2 upgrades in `tests/contracts/dsh-whole-client.vitest.ts`**:
   - Import `LOCALE_IDS` from `vendor/dsh/packages/client/locale/src/index.ts` and assert all 8 locales hide coding-view chrome and keep clean surfaces.
   - Assert exact closed-world slot entry IDs on key slots (`sidebar.right.tab`, `conversation.input.left`, `conversation.input.dock`, `conversation.view`, `settings.section`) after mounting `webApp` + BizSim so upstream DSH additions fail loud immediately.
   - Use `TestClient.start(..., { access: ... })` (0.2.2 `staticAccessPlugin`) to verify read-only/denied-access behavior without unhandled rejections.
   - Use `vendor/dsh/node_modules/fast-check` with fixed seed (`seed: 20261207`) to fuzz interleaved Cockpit UI state sequences (case select / filter / locale switch / readonly viewer / settings save ok|500 / Escape) and assert core invariants on every step.
3. **Host pipeline, wire-fault E2E, and zero-sleep hang/interrupt replay**:
   - Use `vendor/dsh/packages/test-support/tool-testkit/lib/index.js` (`defineContentToolFixture`, `executeModelToolFixture`) in `tests/lib/host/dsh-agent-loop-host.spec.mjs` alongside `expectPrefixExtension` and dual-mount-order (`backend-first` vs `loop-first`) teardown drain checks.
   - Use `vendor/dsh/packages/test-support/llm-mock-server/lib/index.js` (`startMockLlmServer`) in `tests/evidence/llm-fault-recovery.e2e.mjs` against real `dsh --profile headless` (or `dsh` with `DEEPSEEK_BASE_URL`) to verify real HTTP/SSE wire fault recovery (`partial_disconnect`, `rate_limit`, `malformed_json`, `success`) and honest `bsim trace` / `probe:trajectory` attribution.
   - In `tests/helpers/snapshot-replay.mjs`, eliminate `freePort()` TOCTOU by launching `dsh web --port 0 --no-open` and scraping the actual assigned `http://127.0.0.1:<port>/?token=...` URL; add optional `childFiles` and `overrideFile` env/patch wiring (`DSH_SNAPSHOT_CHILD_FILES`, `DSH_SNAPSHOT_OVERRIDE`) plus a browserless mid-turn hang/interrupt test (`tests/evidence/replay-hang-interrupt.e2e.mjs`) synchronized solely via `readyFile` (zero `sleep`).
4. **Browser probes & tool-parity closed-set**:
   - Add `document.elementFromPoint` occlusion sampling and 390px extreme long/short content checks inside `probes/e2e/dom-replay.mjs` using existing native Chrome CDP.
   - Add `web boot: warning` matching and failure timeline summary to `probes/e2e/{dsh-page,page-replay,journey,session}.mjs`.
   - Add `tests/contracts/tool-parity.spec.mjs` composing real presets (`lead`, `analyst`, `critic`, `panelist`, `validator`) with real DSH tool registry + `system-prompt/assemble` observation (borrowing `tool-parity.mjs`) to enforce exact closed `toolSet` per role.

## Alternatives

- **Adopt Playwright from `vendor/dsh` instead of native Chrome CDP**: Rejected because Playwright is not installed in root `node_modules` or top-level `vendor/dsh/node_modules`; adding it inflates CI and local setup while native Chrome CDP (`ws`) already runs `dom-replay.mjs` reliably in seconds.
- **Put `inspector-profile` into `packages/bizsim-pack/cordis.patch.yml`**: Rejected (`R-003`/`R-059`); `captureFetch: true` captures unredacted credentials and exposes local CDP arbitrary code execution.
- Promote to openspec/rejected/: no (all rejected alternatives are already covered by R-003, R-046, R-059)

## Risks / Trade-offs

- Adding new `.spec.mjs` / `.e2e.mjs` suites updates `checks/test/suite-census.json`; run `pnpm test:census` and verify `baseline-guard` passes (test count strictly increases).
- `tests/evidence/llm-fault-recovery.e2e.mjs` and `replay-hang-interrupt.e2e.mjs` spawn real `dsh` processes; keep them minimal (1–2 focused cases each) with strict deadlines and clean temp-dir teardown so `pnpm test:e2e` runtime stays fast and deterministic.

## Migration Plan

none
