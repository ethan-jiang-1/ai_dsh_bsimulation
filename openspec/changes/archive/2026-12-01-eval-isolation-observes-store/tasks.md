# Tasks

## 1. Make the regression observe the isolation

- [x] 1.1 Red first: `tests/checks/eval/eval-self-check.test.mjs` replaces the eight
  megabytes of `0x28` with a sealed store (`sessions` root at `000`, one plausible zstd
  log inside) and drops the announcement assertion; the named case is
  "an unreadable ambient DSH_HOME does not change the verdict" (checks lane, `.test.mjs`)
- [x] 1.2 No product change: the probe still isolates the home; the repair is the
  observation, so nothing under `probes/` moves
- [x] 1.3 Boundary kept: the budget case ("self-check reaches a verdict inside its
  budget"), the `--list` case, and the 90 s hang cap stay green
- [x] 1.4 Docs: none — the probe's comment already explains the isolation; the test
  comment now explains why cost is not the discriminator

## 2. Sighting

- [x] 2.1 Real entry: `DSH_HOME=<sealed home> node probes/eval/run.mjs --self-check`
  reaches `self-check PASS: 19 slices` in ~8 s; with the isolation line commented out
  the same command dies at ~2 s on `EACCES` in `describeSessionLookup` (`publishRun` ->
  `applyGoldSimulation`) — no verdict
- [x] 2.2 Falsifier: comment out `process.env.DSH_HOME = isolatedHome`; the named case
  goes `not ok 3` (`2 pass / 1 fail`); restore it and the file is `3/3`

## Delivery Record

- 外部行为: the keyless self-check's isolation regression fails when the isolation is
  removed, and its poison no longer depends on the machine's session history
- 影响面: `openspec/changes/eval-isolation-observes-store/`,
  `_backlog/bugs/BUG-336-eval-isolation-regression-observes-announcement.md`,
  `tests/checks/eval/eval-self-check.test.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: test assertion strength; no product behavior, schema, or browser surface
- 选层理由: the contract is "this regression can go red on the violation it names",
  which only the regression itself can show; a slower end-to-end rung adds the probe's
  whole run to a question about one assertion
- 台阶: n/a (test-only)
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test
  tests/checks/eval/eval-self-check.test.mjs` (3/3); the same file with the isolation
  line commented out (2 pass / 1 fail, the named case); the probe directly against a
  sealed home (PASS, 19 slices, 8.3 s) and without isolation (EACCES at 2.0 s);
  `node runtime/tmp/bug336/measure.mjs 300 1` (163 ms per lookup over 300 x 1 MB)
- 证据坐标: `tests/checks/eval/eval-self-check.test.mjs :: an unreadable ambient
  DSH_HOME does not change the verdict`
- 先红检查: remove the isolation assignment; the case fails on `res.status !== 0`
  because the sealed store makes the run throw
- 未执行的检查: the Windows canary (it does not run this lane)

## Deviation Register

- The card's 修好判据 proposed valid zstd poison plus a tightened time bound. That is
  measured useless (163 ms per lookup after BUG-335's head read), so the poison is a
  sealed store instead. The card records the measurement and the revised criterion.
