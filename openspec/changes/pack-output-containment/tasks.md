# Tasks

## 1. One guard for the two renderers

- [x] 1.1 Red: `tests/cli/commands.spec.mjs` :: `pack --out refuses a target inside the case`
- [x] 1.2 Red: `tests/cli/commands.spec.mjs` :: `pack --out still writes outside the case`
- [x] 1.3 `assertOutputOutsideCase` in `lib/paths.mjs`; call it in `pack.mjs` and
  `exportCase`; delete export's local `lexicalInside`
- [x] 1.4 Update `checks/test/suite-census.json`; re-cut `_dist/安装手册.md`

## 2. Sighting

- [x] 2.1 Real entry: `bsim pack <case> --out <case>/state.json` refuses and the
  case stays readable; `--out` outside still writes
- [x] 2.2 Falsifier: remove the call in `pack.mjs`; the named regression goes red
  and `state.json` becomes the Markdown page

## Delivery Record

- 外部行为: `bsim pack --out` 拒绝落在输入案例内的目标（拼写在内或经链接解析在内），点名目标且不写；案例外普通目标与 stdout 模式不变；`case-export` 的 inside-case 拒绝改为同一 guard。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/pack.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `tests/cli/commands.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：`pack --out` exit 0 且 `state.json` 被覆写为 `# 决策包`；修复后 `pack --out refuses a target inside the case` 与 `pack --out still writes outside the case` PASS，`commands.spec` 全绿、`case-export.spec` 9/9、`export.e2e` 10/10、`pack.e2e` 全绿；`pnpm backlog:prove-red` RED→GREEN；全量 `pnpm test` 除 `spec-trace :: every requirement has exactly one proof row`（新行先加，合并后转绿）外全绿；`pnpm verify:fast` 19 gates PASS。
- 证据坐标: `tests/cli/commands.spec.mjs` :: `pack --out refuses a target inside the case`
- 先红检查: 未修树上 `pack.run` 返回 0 且案例文件被写；断言“必须 throw”失败。
- 未执行的检查: none

## Deviation Register

- none: no deviation
