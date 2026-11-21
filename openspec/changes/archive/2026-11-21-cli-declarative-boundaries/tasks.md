# Tasks

## 1. Red tests

- [x] 1.1 `tests/cli/commands-errors.e2e.mjs` :: `trace --events before the run directory keeps the positional` (red on HEAD `50a8749`: `--events` eats `<runDir>`)
- [x] 1.2 `tests/cli/commands-errors.e2e.mjs` :: `every registered command declares and enforces its flag schema` (dynamic matrix enumerating live `COMMANDS` + `research` subcommands: valueless valued flags exit 2 without side effects, boolean flags keep following positionals, unknown flags exit 2, schema matches `usage`)

## 2. Implementation

- [x] 2.1 `packages/bizsim-pack/scripts/bsim/args.mjs`: replace `BOOLEAN_FLAGS`/`allowFlags` with declarative `parseCommand` and `validateFlags`
- [x] 2.2 `packages/bizsim-pack/scripts/bsim/cli.mjs` and `packages/bizsim-pack/scripts/bsim/commands/*.mjs`: export `COMMANDS`, dispatch through `parseCommand`, declare `flags` schema on all 31 commands + 4 `research` subcommands, and remove ad-hoc `flags.*` coercions
- [x] 2.3 `checks/mutants/run.mjs`: add CLI flag-contract wiring mutant (`M15`) and verify `pnpm test:mutants` kills all mutants
- [x] 2.4 Update `docs/spec-trace.md`, `checks/test/suite-census.json` (`pnpm test:census`), and re-cut `_dist/` (`pnpm export-dist`)

## 3. Sighting

- [x] 3.1 Real entry: real `bsim` CLI processes across all registered commands pass the dynamic boundary matrix and existing CLI suites
- [x] 3.2 Falsifier: `pnpm test:mutants --only M15` kills the CLI parser wiring mutant and restores cleanly

## Delivery Record

- 外部行为: 每个已注册的 `bsim` 命令（31 个顶层命令 + 4 个 `research` 子命令）各自声明 `flags` 契约（含 `workspace`/`outFile` 路径角色）并由 `parseCommand`/`validateFlags` 统一解析与校验；全局 `BOOLEAN_FLAGS` 退场；无值/空白字符串选项一律 exit 2 且不产生副作用，布尔选项不再吞噬后续位置参数，`pack --out` 与 `export --out` 均拒绝符号链接目标，原型键命令被拒
- 影响面: `packages/bizsim-pack/scripts/bsim/args.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/commands/`, `tests/cli/commands-errors.e2e.mjs`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `docs/spec-trace.md`, `_dist/安装手册.md`, `checks/release/artifact-manifest.json`
- 验收面: L0, L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/commands-errors.e2e.mjs tests/cli/archive.e2e.mjs`; `DSH_BIN="$(command -v dsh)" pnpm verify`; `DSH_BIN="$(command -v dsh)" env -u OPENROUTER_API_KEY pnpm test`; `node checks/mutants/run.mjs --only M15`
- 证据坐标: `tests/cli/commands-errors.e2e.mjs :: trace --events before the run directory keeps the positional`, `tests/cli/commands-errors.e2e.mjs :: every registered command declares and enforces its flag schema`, `checks/mutants/run.mjs` (`M15`), independent review `subagent:6d9553bb-0bf7-47da-9baf-4bef338e0438` (all 7 findings resolved)
- 先红检查: 在实现前运行 `node --test tests/cli/commands-errors.e2e.mjs` 观察两条新用例真红（`trace --events <runDir>` 报错 `bsim: missing run directory` 退出码 2；动态矩阵断言 `cli.mjs must export COMMANDS` 失败）
- 未执行的检查: none: 不涉及 Web/LLM 会话面，CLI 与发布打包均已实跑

## Deviation Register

- `tests/cli/commands-errors.e2e.mjs` :: 实测标题为 `every registered command declares and enforces its flag schema`（较原草拟标题增加 `declares and`，内容与规格一致）；`cli.mjs` 入口守卫补充 `fs.realpathSync` 处理 macOS `/var` -> `/private/var` 符号链接路径。
