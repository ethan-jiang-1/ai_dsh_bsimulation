# Proposal: cli-declarative-boundaries

## Why

`packages/bizsim-pack/scripts/bsim/args.mjs` maintains a global hand-typed `BOOLEAN_FLAGS` set completely decoupled from each command's `allowFlags(...)` list, and parses any valueless `--flag` as `true`. As a result, every command had to remember both to register new boolean flags globally and to avoid raw `flags.<name>` coercions (`Number(true) === 1`, `String(true) === "true"`, or silent fallback to defaults).

Even after `BUG-149`, `BUG-170`, and `BUG-172` patched individual call sites, a read-only audit on HEAD `50a8749` confirmed live siblings across the remaining commands:
- `--events` in `bsim trace` is absent from `BOOLEAN_FLAGS`, so `bsim trace --events <runDir>` consumes `<runDir>` as the value of `--events`;
- valueless `--port`, `--out`, `--to`, `--workspace`, `--tail`, and `--profile` coerce to `1` / `"true"` or silently fall back in `start`, `export`, `restore`, `doctor`, `init`, `clean`, and `trace`.

Moving flag arity, type validation, and removed-flag refusals into one declarative schema owned by each command eliminates the duplicate global boolean set and per-command manual checks, and lets one dynamic matrix automatically protect every registered command and any future flag.

Card: [`2026-11-21-preventive-single-owners`](../../../_backlog/issues/2026-11-21-preventive-single-owners.md).

## 可观察断言

- 入口: `bsim` CLI (`packages/bizsim-pack/scripts/bsim/cli.mjs`) across every registered command and `research` subcommand.
- 看到: `bsim trace --events <runDir>` preserves `<runDir>` as the positional; every valued flag on every registered command rejects a valueless invocation (`--port`, `--out`, `--to`, `--workspace`, `--tail`, `--profile`, etc.) with exit 2 and no side effects; every boolean flag preserves a following positional; and every unknown flag exits 2 before running the handler.
- 反例: bypassing `parseCommand` or omitting a command's flag schema (or reverting a boolean flag to consume its following positional) causes the dynamic CLI boundary matrix and the new mutant in `checks/mutants/run.mjs` to fail red.

## What Changes

- `packages/bizsim-pack/scripts/bsim/args.mjs`: replace global `BOOLEAN_FLAGS` + untyped `parse`/`allowFlags` with declarative `parseCommand(argv, schema)` and `validateFlags(flags, schema)` supporting `boolean`, `string` (with optional `required`, `allowNumber`, `missingMessage`), and `removed` (with migration `message`).
- `packages/bizsim-pack/scripts/bsim/cli.mjs`: export the live `COMMANDS` registry, resolve command (and `research` subcommand) before parsing flags, and parse every invocation through `parseCommand`.
- `packages/bizsim-pack/scripts/bsim/commands/*.mjs`: declare `flags` schema on every command (and `research` subcommand), call `validateFlags(flags, schema)` in direct `run()` entry points, and remove ad-hoc `String(flags.*)` / `Number(flags.*)` / `BOOLEAN_FLAGS` workarounds.
- `tests/cli/`: add a dynamic all-commands boundary matrix that imports the live `COMMANDS` registry, verifies every command declares `flags` matching its `usage`, and tests valueless valued flags, boolean-before-positional, and unknown flags across real CLI invocations.
- `checks/mutants/run.mjs`: add a CLI flag-contract wiring mutant (`M15`) killed by the dynamic CLI e2e suite.
- 明确不做：changing valid CLI flags, adding third-party CLI parsers, altering `doctor --port <bad-value>` `FAIL port` reporting, or modifying `src/lib/` / `src/cockpit/` (carried by changes 2/3 and 3/3).

## Capabilities

### New Capabilities

- none: strengthens an existing deployment CLI boundary requirement.

### Modified Capabilities

- `deployment`: every registered `bsim` command declares its own flag schema (boolean, valued, or removed) enforced by one shared parser before handler execution, eliminating global boolean lists and per-command valueless-flag drift.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/args.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/commands/*.mjs`, `tests/cli/commands-errors.e2e.mjs`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (re-cut).
- Compatibility: every valid invocation and every removed-flag migration message behaves as before; valueless valued flags (`--port`, `--out`, `--to`, `--workspace`, `--tail`, `--profile`, etc.) now uniformly exit 2 with a usage error instead of coercing to `1` / `"true"` or falling back; `bsim trace --events <runDir>` now works as documented.
- Acceptance: AC1 and CLI portion of AC7/AC8 from `2026-11-21-preventive-single-owners`; red-before-fix matrix tests go green after implementation; `pnpm test`, `pnpm verify`, and `pnpm test:mutants` pass.

## Decomposition

- source_issue: `2026-11-21-preventive-single-owners`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: 按 OpenSpec 能力边界与单 change 门禁上限（最多 2 个 capability、4 条 delta requirement）切分为 3 个独立可落地的垂直切片：1) CLI 声明式边界（`deployment`）；2) 文法/载体/`shippedFiles` 契约（`run-gates`+`distribution`）；3) Cockpit 单一拥有者与客户端异步控制器（`cockpit`）。
- not_split_because: `args.mjs`、`cli.mjs` 与全部 20 个命令文件的 `flags` 声明构成同一套单拥有者解析契约，拆成部分命令会导致新旧解析双轨并存。
- landing_order: `cli-declarative-boundaries` (1/3) → `carrier-grammar-surface-contracts` (2/3) → `cockpit-single-owner` (3/3)

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/args.mjs` and `packages/bizsim-pack/scripts/bsim/cli.mjs`
- seam: protocol
- bounded question: Does every registered `bsim` command enforce flag arity, type, and unknown-flag rejection through one declarative schema before touching the filesystem?
- adjacent contracts: `deployment` setup/doctor/start/list/index/adopt/archive/export boundaries; `checks/mutants/run.mjs`.
- evidence seam: real `bsim` CLI e2e invocations (`tests/cli/`) and the live `COMMANDS` registry.
- not in scope: cockpit routes/projection/client, `document.mjs`, `shippedFiles`, `dsh-llm-replay`.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/args.mjs`
- discovery entry: `packages/bizsim-pack/scripts/bsim/cli.mjs`
- earliest capture layer: `parseCommand` / `validateFlags` before handler execution
