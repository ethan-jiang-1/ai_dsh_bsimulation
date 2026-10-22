# Tasks

## 1. Red test

- [x] 1.1 Add a candidate PEV-C test where the newest `VALIDATE.md` says
  `validation_verdict: fail`; assert `runGate(runDir, 'pev')` fails
- [x] 1.2 Keep the existing pass test green

## 2. Gate fix

- [x] 2.1 `checkPev` requires `validation_verdict: pass` on the newest iteration
- [x] 2.2 Missing/non-pass values produce a clear error

## 3. Contract and close

- [x] 3.1 Add the `run-protocol` delta requirement
- [x] 3.2 Run `pnpm verify`, `pnpm test`, `openspec validate --strict`
- [x] 3.3 Archive this change and update the bug card

## Delivery Record

- 外部行为: `bsim check --gate pev` fails on a newest `fail` verdict; a run cannot
  advance past an official failed PEV.
- 影响面: PEV gate, run-protocol spec, tests; `runs/sample-2` now fails the gate
  (correctly).
- 实际跑了什么: `pnpm verify`, `pnpm test`, `openspec validate
  pev-gate-requires-pass --strict`, `openspec archive --yes`.
- 未执行的检查: no fourth validator; no human H1 decision.

## Deviation Register

- none: no runtime phase was reversed; `runs/sample-2` remains at `simulated` for
  human adjudication.
