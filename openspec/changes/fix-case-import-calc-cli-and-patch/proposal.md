# Proposal: fix-case-import-calc-cli-and-patch

<!-- If this change records a durable decision, add one row to docs/reference/decisions.md: <a id="dN"></a>DN, a <=160-character present-tense conclusion, and one resolvable home link. Reasoning stays in design.md; a replaced row moves to ## Superseded / Void. -->

## Why

Four runtime validation & parsing gaps broke fail-closed guarantees across case import, calculator unit verification, CLI argument parsing, and profile YAML patch handling:
1. `importCase` (`packages/bizsim-pack/src/lib/case-export.mjs`) never called `validateState(state)` on imported archives and accepted unprefixed directory names inside `runs/` (`BUG-517`).
2. `parseUnitSpec`/`validateMetricUnits` (`packages/bizsim-pack/src/lib/calc.mjs`) failed to detect prefixed-currency scales (`$100K`) or compound rate scales (`EUR M/month`) and skipped non-monthly burn checks when `cash.raw === burn.raw` (`BUG-506`).
3. `parseCommand` (`scripts/bsim/args.mjs`) rejected valid `--`-prefixed string values for valued flags, while `main` (`scripts/bsim/cli.mjs`) used `raw.includes('--help')`, hijacking commands like `bsim feedback <run> --text --help` (`BUG-493`).
4. `profile-patch.mjs` split exclusively on `'\n'`, leaving trailing `'\r'` in CRLF `cordis.patch.yml` files so `findBlockRow`, `hasBlockRow`, and `removeRows` missed matching rows (`BUG-502`).

## 可观察断言

- 入口: `importCase` / `computeMetric` (`validateMetricUnits`) / `bsim feedback <run> --text --help` / `findBlockRow` & `removeRows`
- 看到: Corrupt `state.status`/`phase` archives fail import; `$100K` vs `USD`, `EUR M/month` vs `EUR`, and `EUR/year` vs `EUR/year` fail `calc.runway.v1` checks; `--foo`/`--help` persist when passed as `--text` values while standalone `--help` still prints help; CRLF `cordis.patch.yml` rows resolve and remove cleanly.
- 反例: Reverting any of the four guards breaks its corresponding regression test in `case-export.spec.mjs`, `calc.spec.mjs`, `commands-errors.e2e.mjs`, or `profile-patch.spec.mjs`.

## What Changes

- Validate imported `state.json` via `validateState(state)` and enforce `case-*` naming when importing directly under `runs/` (`lib/case-export.mjs`, preserving standalone import targets); align shared `tests/helpers/bundle/basis.mjs` dummy unit with `calc.runway.v1` monthly semantics.
- Broaden `SCALE_PATTERNS` for currency-prefixed and slash-rate unit scales (`$100K`, `EUR M/month`) without false-matching `month`, and unconditionally reject non-monthly `monthly_burn` units in `calc.runway.v1` (`lib/calc.mjs`).
- Accept `--`-prefixed values on valued CLI flags (rejecting only missing/blank values or known sibling flags in `schema`) and replace `raw.includes('--help')` with schema-aware `isHelpRequest` (`scripts/bsim/args.mjs`, `cli.mjs`).
- Normalize `\r\n`/`\r` line endings via `splitLines` in `scripts/bsim/profile-patch.mjs`.
- 明确不做：不禁止 `bsim import` 导入到独立的非 `runs/` 案件路径，也不改 `cordis.patch.yml` 非增删场景的原始换行符输出。

## Capabilities

### New Capabilities

- none: existing lifecycle, calculator, CLI, and installation contracts already govern these surfaces.

### Modified Capabilities

- none: skip-specs bug-fix hardening (`x-conforms-to: run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/calc.mjs`, `packages/bizsim-pack/scripts/bsim/args.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/profile-patch.mjs`
- Compatibility: preserves standalone `bsim import` paths, LF `cordis.patch.yml` behavior, standard `calc.runway.v1` units, and standalone `--help` usage output.
- Acceptance: 11 regression/contract suites, `pnpm typecheck`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x4 pass.

## Decomposition

- source_issue: `BUG-517-import-case-skips-validate-state-and-run-set-child-check`
- change_count: 1
- this_change: `fix-case-import-calc-cli-and-patch`
- carried_issues: `BUG-506-calc-unit-scale-and-monthly-period-check-gaps`, `BUG-493-bsim-cli-args-rejects-double-dash-value-and-help-hijacks`, `BUG-502-profile-patch-crlf-retains-cr-breaking-find-and-uninstall`
- why_this_many: consolidates the remaining deterministic runtime/CLI/storage input-validation fixes into one OpenSpec change to keep per-change overhead low while keeping independent seam verification intact.
- not_split_because: all four bugs live on the deterministic runtime input/parser layer and ship under one unified test + `prove-red` + seam-review pass.
- landing_order: 1. `case-export.mjs` & `calc.mjs` guards; 2. `args.mjs` / `cli.mjs` & `profile-patch.mjs` parsers; 3. regression tests & `prove-red` x4.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-export.mjs`
- seam: state
- bounded question: Do runtime import, metric-unit validation, CLI flag parsing, and YAML patch scanning fail closed on malformed inputs without false positives on valid inputs?
- adjacent contracts: `artifacts/scenarios`, `run/lifecycle::CLI commands report missing, unreadable, malformed, or non-object artifacts by name`
- evidence seam: `importCase` / `validateMetricUnits` / `main` / `findBlockRow`
- not in scope: cockpit UI components or agent skills/templates.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/case-export.mjs`
- discovery entry: `tests/lib/case/case-export.spec.mjs`
- earliest capture layer: `.spec.mjs` / `.e2e.mjs`
