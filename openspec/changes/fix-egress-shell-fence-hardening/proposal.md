# Proposal: fix-egress-shell-fence-hardening

## Why

On runs with `restricted` or `secret` Basis sources, `shellEgressDecision` in `packages/bizsim-pack/src/hitl/egress.mjs` only checked `/[;|`]|&&|\$\(/` and allowed `\s` and `<`/`>` inside `SHELL_ALLOW`, allowing arbitrary command execution or exfiltration via `\n`/`\r`, `>`/`<`, `>(...)`/`<(...)`, or single `&` after a `bsim` prefix (`BUG-461`, P0).

## 可观察断言

- 入口: `shellEgressDecision(runDir, 'bash', { command })`（及宿主 `tool_call` gate hook）
- 看到: Multi-line commands (`\n`/`\r`), redirections (`>`/`<`), process substitutions (`<(`, `>(`), and `&` chaining are denied (`kind: 'deny'`) on restricted runs even when starting with `bsim`, `./bin/bsim`, or `node bin/bsim.mjs`.
- 反例: reverting `SHELL_CHAIN` / `SHELL_ALLOW` in `hitl/egress.mjs` makes `tests/hitl/egress.spec.mjs :: shellEgressDecision denies newlines, redirections, and process substitution on restricted runs` fail red.

## What Changes

- Expand `SHELL_CHAIN` in `packages/bizsim-pack/src/hitl/egress.mjs` to deny `\r`, `\n`, `;`, `|`, `&`, `` ` ``, `<`, `>`, and `$(`.
- Tighten `SHELL_ALLOW` regexes to require horizontal whitespace `[ \t]+` and exclude `[\r\n;&|`$<>]` across all `bsim` / `./bin/bsim` / `node bin/bsim.mjs` / `scripts/bsim/cli.mjs` forms.
- Add P0 security regression test in `tests/hitl/egress.spec.mjs`.
- 明确不做：不改变合法单行 `bsim` CLI 命令的放行及公开案件非受限策略。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.mjs`
- Compatibility: blocks shell-injection / redirection bypasses on restricted runs; legitimate single-line `bsim` commands unaffected.
- Acceptance: `tests/hitl/egress.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-461-egress-shell-allow-bypass-via-newline-redirection`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo P0 security fence fix under `artifacts/basis::A restricted run fences the shell`
- not_split_because: single fence module `packages/bizsim-pack/src/hitl/egress.mjs`
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.mjs`
- seam: gate
- bounded question: Does `shellEgressDecision` block multiline newlines, shell redirections, `&` backgrounding, and `<()`/`>()` process substitutions on restricted runs?
- adjacent contracts: `packages/bizsim-pack/src/index.js`
- evidence seam: `tests/hitl/egress.spec.mjs`
- not in scope: `webEgressDecision`, `askTimeoutDecision`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.mjs`
- discovery entry: `shellEgressDecision`
- earliest capture layer: `tests/hitl/egress.spec.mjs`
