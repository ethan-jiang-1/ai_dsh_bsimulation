# Proposal: keyless-llm-replay-baseline

## Why

`tests/evidence/recorded-turn.spec.mjs` only reads the projected
`snapshots/session/lead-short/session.v4.jsonl` and checks old-log fields; it
never runs today's `presets/`, `skills/`, `cordis.patch.yml`, or the host Loader.
That static-read anti-pattern cannot catch a real assembly regression (a dropped
tool, a drifted persona, a broken plugin row). The pinned `vendor/dsh` already
ships `@deepseek-ai/dsh-llm-replay`; the 2026-11-21 spike proved the recorded
turn can be replayed keylessly through the real host in ~7s, so the static test
is upgraded to a real execution test.

## 可观察断言

- 入口: `node --test tests/evidence/recorded-turn-replay.e2e.mjs` (e2e lane, spawns the product).
- 看到: a fresh temp home boots the vendored source CLI with the live pack +
  `llm-replay` over the fixture; one Lead turn settles with `BIZSIM-LEAD-RECORD-OK`,
  `agentPreset: lead`, a regenerated persona, and the current 23-tool face.
- 反例: remove the replay mount (and the real provider stays disabled) → the
  recorded answer cannot appear, so the answer assertion goes red. The spike also
  proved that removing `tool-present` from the lead preset drops the live tool
  face 23→22 and the surface assertion goes red — the test reads today's code,
  not the static fixture.

## What Changes

- `tests/evidence/recorded-turn-replay.e2e.mjs`: new keyless runtime-replay test
  (positive + negative control), reading the on-disk session log's regenerated
  surface.
- `tests/evidence/recorded-turn.spec.mjs`: labeled as the static fixture-shape
  guard, not runtime replay.
- `snapshots/session/lead-short/README.md`: documents the automated replay and
  the vendored-source-CLI requirement.
- 明确不做：no product/preset/skill behavior change; no `with-key` recording;
  no automatic fixture `refresh`/`record`; no change to the npm `dsh` host.

## Capabilities

### New Capabilities

- none: this is evidence/tooling; no product behavior moves.

### Modified Capabilities

- none: `skip_specs: true`.

## Impact

- Owner files: `tests/evidence/recorded-turn-replay.e2e.mjs`,
  `tests/evidence/recorded-turn.spec.mjs`,
  `snapshots/session/lead-short/README.md`.
- Compatibility: the replay test uses the vendored source CLI (`pnpm dsh` path);
  the npm `dsh` (`DSH_BIN`) does not bundle `@deepseek-ai/dsh-llm-replay` and
  cannot run it. The test lives in the e2e lane under `pnpm test`, whose
  documented prerequisite already includes the vendor tree.
- Acceptance: the two replay tests; `pnpm verify`; `pnpm test`; `pnpm test:mutants`.

## Decomposition

- source_issue: `2026-11-21-keyless-llm-replay`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one observable host-boundary behavior (the pack composes and
  replays a recorded turn keylessly) and one evidence seam; the test, its
  fixture-shape guard, and its provenance README are one unit.
- not_split_because: the static guard and the runtime replay assert the same
  fixture; splitting them would let the fixture drift.
- landing_order: `keyless-llm-replay-baseline`

## Change Focus

- primary owner: `tests/evidence/recorded-turn-replay.e2e.mjs`
- seam: protocol
- bounded question: does the recorded Lead turn still replay through the live
  host with the current persona, tool face, and exact answer, keylessly?
- adjacent contracts: `llm-replay` (vendor test-support), the product session
  reader, `docs/evaluation.md` clean-clone baseline.
- evidence seam: the e2e replay test + the negative control.
- not in scope: a `with-key` tool-call recording; a browser page; the npm `dsh` host.
- triggered policies: none: evidence/tooling change.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/evidence/recorded-turn-replay.e2e.mjs`
- discovery entry: `node --test tests/evidence/recorded-turn-replay.e2e.mjs`
- earliest capture layer: the e2e replay test
