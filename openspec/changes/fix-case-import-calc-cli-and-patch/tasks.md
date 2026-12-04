# Tasks

## 1. Runtime import, calculator, CLI, and profile-patch fixes

- [x] 1.1 Write failing regression tests first across `case-export.spec.mjs`, `calc.spec.mjs`, `commands-errors.e2e.mjs`, and `profile-patch.spec.mjs` (4/4 observed RED).
- [x] 1.2 Implement `validateState`/prefix checks in `case-export.mjs`, `SCALE_PATTERNS`/monthly burn enforcement in `calc.mjs`, value/help parsing in `args.mjs` + `cli.mjs`, and CRLF `splitLines` in `profile-patch.mjs`.
- [x] 1.3 Align shared `tests/helpers/bundle/basis.mjs` dummy unit (`'EUR'`) with `calc.runway.v1` monthly validation, complete all 4 bug cards (`已落修`), OpenSpec docs, and `suite-census.json`.

## 2. Sighting

- [x] 2.1 Real entry: `importCase`, `computeMetric`, `bsim feedback`, and `findBlockRow`/`removeRows` verified end-to-end.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` reproduces RED→GREEN on `BUG-517`, `BUG-506`, `BUG-493`, and `BUG-502`.

## Delivery Record

- 外部行为: 导入归档校验证书及目录规范、计算器识别混合量级与同非月周期、CLI 旗标支持 `--` 值而不误触发帮助、CRLF 补丁文件可正常识别与卸载。
- 影响面: `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/calc.mjs`, `packages/bizsim-pack/scripts/bsim/args.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/profile-patch.mjs`, `tests/lib/case/case-export.spec.mjs`, `tests/lib/method/calc.spec.mjs`, `tests/cli/commands-errors.e2e.mjs`, `tests/installation/profile-patch.spec.mjs`, `tests/helpers/bundle/basis.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: state validation / unit math / CLI argument parser / CRLF YAML parsing
- 选层理由: `.spec.mjs` and `.e2e.mjs` test `importCase`, `computeMetric`, `main`, and `profile-patch` directly against real tar archives, run dirs, and CRLF overlays.
- 台阶: 2
- 实际跑了什么: 11 Batch A suites + `bilingual-gates.spec.mjs` + `did-settlement.e2e.mjs`, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red` x4.
- 证据坐标: `case-export.spec.mjs`, `calc.spec.mjs`, `commands-errors.e2e.mjs`, `profile-patch.spec.mjs`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="..." ...` -> 4/4 fail before fix.
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, and `pnpm test:mutants` deferred to final settlement.

## Deviation Register

- none: all 4 runtime input/parser bugs share deterministic boundary verification (`state` seam) and pass `prove-red` + independent review together.
