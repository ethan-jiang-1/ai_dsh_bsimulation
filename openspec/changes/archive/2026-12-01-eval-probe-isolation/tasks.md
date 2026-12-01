# Tasks

## 1. Isolate the keyless self-check

- [x] 1.1 Red test first: `tests/checks/eval/eval-self-check.test.mjs` asserts the keyless
  entry always reaches a verdict inside its budget, and that a populated ambient
  `DSH_HOME` does not slow it down (`.test.mjs`, checks lane)
- [x] 1.2 `runSelfCheck` points `DSH_HOME` at its own `mkdtemp` home for the slice loop and
  restores the caller's value in a `finally`
- [x] 1.3 Staged progress on stderr plus `--self-check-timeout` (default 240 s, `no verdict`
  + exit 1)
- [x] 1.4 `tools/dev/run-silent.sh --timeout` / `RUN_SILENT_TIMEOUT` stops a hung child (exit 124)
- [x] 1.5 Docs: `probes/eval/README.md` and `tools/dev/run-silent.sh --help` name the new flag

## 2. Sighting

- [x] 2.1 Real entry: `pnpm probe:eval -- --self-check` with the daily `DSH_HOME` — prints
  `[self-check] isolated DSH_HOME <tmp>` and `self-check PASS: 19 slices …` in 4.4 s
  (before: five minutes with no output)
- [x] 2.2 Falsifier: remove the isolation in `runSelfCheck`; the poisoned-home regression
  goes red; restore it and re-run

## Delivery Record

- 外部行为: the keyless eval self-check reaches a verdict in seconds and never reads the
  caller's session store
- 影响面: `tests/checks/eval/eval-self-check.test.mjs`, `probes/eval/README.md`,
  `tests/checks/README.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: dev tooling only — no schema, prompt, loader, persistence, browser, or CLI exit change
- 选层理由: the failure is a keyless probe's cost, so the keyless probe is the lowest layer
  that sees it; a unit test over the runner would miss the ambient-home dependency
- 台阶: n/a (probe, not pack behavior)
- 实际跑了什么: the probe and the wrapper landed in the two preceding commits of this
  chain (the isolation, progress, budget, and `--timeout`); this commit lands the
  regression, the probe README, and the change. Ran:
  `node --import ./checks/test/preload.mjs --test
  tests/checks/eval/eval-self-check.test.mjs` (3/3, 37 s);
  `node probes/eval/run.mjs --self-check --self-check-timeout 240000` (PASS, 4.4 s);
  `pnpm verify:fast`; `node --test tests/checks/dev/run-silent.test.mjs` after the flag
- 证据坐标: `tests/checks/eval/eval-self-check.test.mjs :: a populated ambient DSH_HOME
  does not slow the self-check down`
- 先红检查: with the isolation removed the entry either hangs on a populated home or stops
  announcing the home it used; the poisoned-home regression is the case that observes it
- 未执行的检查: the credentialed eval runner (`--case`, model turns) — it needs a provider
  key and is not part of this contract

## Deviation Register

- none: the product-side scan cost this exposed is BUG-335, carded rather than folded in
