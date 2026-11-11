# Tasks

## 1. State, init, and compass

- [x] 1.1 Add failing tests for `newState` default `language: zh`, `--language en`,
  invalid value, legacy absent reads `zh`, and `CURRENT.md` carrying
  `- language:`; run `node --test tests/lib/state/state.test.mjs tests/lib/state/phase-graph.test.mjs`.
- [x] 1.2 Add `LANGUAGES`/`DEFAULT_LANGUAGE`/`languageOf`/`assertLanguage` to
  `src/lib/state.mjs`, wire `newState`/`validateState`/`deriveCurrent`/
  `deriveCompass`, `src/lib/init.mjs`, `scripts/bsim/commands/lifecycle.mjs`,
  and `scripts/bsim/args.mjs`; run the same tests green.
- [x] 1.3 Add a CLI/fixture check that `bsim init` without `--language` writes
  `zh` and `--language en` writes `en`; verify with
  `node --test tests/cli/*.test.mjs` or the narrow init test.

## 2. Presets and communication reference

- [x] 2.1 Change `tests/contracts/executive-language.test.mjs` to require the
  dynamic case-language rule in all five presets and both template sets in
  `COMMUNICATION.md`; see it red.
- [x] 2.2 Replace the five preset rules with the dynamic rule; add the paired
  English templates to `COMMUNICATION.md`; run the test green.
- [x] 2.3 Update `docs/guides/61-run-playbook.md` for the English H0 label and
  the case-language `ANSWERS.json`; verify the doc links/contract.

## 3. One-page pack

- [x] 3.1 Add failing zh/en pack tests (ready, legacy, not-ready) in
  `tests/lib/core/pack.test.mjs`; run it and see the English cases red.
- [x] 3.2 Add the local `zh`/`en` copy table to `src/lib/pack.mjs`, read the
  case language from state, and render both; run the pack tests green.
- [x] 3.3 Verify `bsim pack` on a real `language: en` fixture prints English
  labels and keeps ids/paths; record the command.

## 4. Docs and gates

- [x] 4.1 Update `docs/design/50-run-state.md` (state field),
  `docs/design/80-case-data.md` (state row), and the generated manual if a
  described command/field changes; verify the doc-contract tests.
- [x] 4.2 Run `pnpm verify`, `pnpm test`, and `pnpm openspec:check`; record the
  real output below; update `docs/spec-trace.md` after archive.

## Delivery Record

- 外部行为: `state.json` records `language` (`zh` default, `en` optional); `bsim
  init --language` sets it; `CURRENT.md` shows it; the five presets and
  `COMMUNICATION.md` follow the case language; `bsim pack` renders zh/en,
  including the legacy/not-ready markers; old cases read as `zh`.
- 影响面: `state.mjs`/`init.mjs`/`navigation.mjs`/`lifecycle.mjs`/`args.mjs`;
  five presets; `COMMUNICATION.md`; `pack.mjs`; `50`/`80`/`61`; tests.
- 验收面: L0, L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/state/state.test.mjs
  tests/lib/state/phase-graph.test.mjs tests/lib/state/navigation.test.mjs
  tests/lib/state/on-demand.test.mjs tests/cli/case-creation.test.mjs
  tests/lib/core/pack.test.mjs tests/contracts/executive-language.test.mjs
  tests/contracts/module-surface.test.mjs` (64 pass); `pnpm verify` PASS (17
  gates incl. `pack-install`); `pnpm openspec:check` PASS. `pnpm test` and
  `docs/spec-trace.md` run after archive, when the renamed requirement lands.
- 未执行的检查: full `pnpm test` and the trace/map rows after archive; a real
  model-authored English case is a controlled observation, not a machine
  claim.

## Deviation Register

- deviation: the English one-page pack is proven by zh/en fixtures, not by a
  model-authored English case; basis: the renderer is deterministic and the
  prose is an input; landing: recorded here; a real English case remains a
  controlled observation, not a gate.
- deviation: `docs/spec-trace.md` and the run-protocol map are updated after
  archive, when the renamed/additional requirements exist in `openspec/specs`;
  basis: the trace test reads current specs; landing: same closeout.
