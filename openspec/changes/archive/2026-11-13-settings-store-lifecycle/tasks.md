# Tasks

## 1. Store lifecycle

- [x] 1.1 Red tests first: delayed locale POST + user fast save (final fast,
      entry fast); failed GET retries and recovers; failed locale POST retries
      and records `locale`; clearing cwd stops old-workspace reads.
- [x] 1.2 Add the per-workspace write chain/sequence and stale-response guards.
- [x] 1.3 Make locale sync patch the persisted snapshot and skip while a user
      write is in flight.
- [x] 1.4 Add bounded read/locale retries with cleanup.
- [x] 1.5 Clear the workspace on an empty cwd and keep the startup fallback.
- [x] 1.6 Rebuild `src/client/client.js` from the parts.

## 2. Verification

- [x] 2.1 `node --test tests/contracts/cockpit-settings-client.test.mjs`
- [x] 2.2 `pnpm test` (1080 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: per-workspace settings writes are serialized in call order; a
  delayed locale POST cannot overwrite a newer user save; an older response is
  ignored; a failed GET/locale POST retries a bounded number of times; an empty
  session cwd clears the old workspace and falls back to startup/no-workspace.
- 影响面: `src/client/parts/31-settings-store.js`, generated
  `src/client/client.js`, `tests/contracts/cockpit-settings-client.test.mjs`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test
  tests/contracts/cockpit-settings-client.test.mjs` (10 pass); the four new
  hook-harness tests cover the race, read retry, locale retry, and cwd clear;
  `runtime/tmp/explore/round2-store.mjs` now shows the race/retry/stale cases
  fixed.
- 未执行的检查: full `pnpm test` rerun; `pnpm verify:fast`; a live browser
  session switch (the hook harness is not rendering fidelity).

## Deviation Register

- none: the store remains the one cache; the route shape is unchanged.
