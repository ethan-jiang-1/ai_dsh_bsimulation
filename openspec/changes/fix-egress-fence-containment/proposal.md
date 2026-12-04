# Proposal: fix-egress-fence-containment

## Why

The restricted-run egress fence in `packages/bizsim-pack/src/hitl/egress.mjs` had four containment bypasses: (1) `webEgressDecision` skipped checking `basis/sources.json` for `restricted`/`secret` sources whenever `run_schema_version < 2` or missing (BUG-479); (2) `SHELL_ALLOW` allowed arbitrary `node .../scripts/bsim/cli.mjs` script paths without canonicalizing against the installed pack entry (BUG-480); (3) `shellEgressDecision` ignored `args.workdir`, allowing `./bin/bsim` inside a writable subdirectory or external directory (BUG-486); and (4) `shellEgressDecision` only checked `toolName === 'bash'` instead of the shared `SHELL_TOOLS` set including `pwsh` (BUG-487).

## 可观察断言

- 入口: `packages/bizsim-pack/src/hitl/egress.mjs` (`shellEgressDecision`、`webEgressDecision`)，由宿主 `tools/pre-execute` 钩子在每次工具调用前触发
- 看到: 任何声明 `restricted`/`secret`（或损坏）`basis/sources.json` 的案件（包括 v1/无版本号）均拒绝所有 Web 工具，并在 shell 围栏上对 `bash`/`pwsh` 统一拒绝逃逸 `workdir` 与非安装包的假冒 `scripts/bsim/cli.mjs` 路径，仅放行真实 `runDir` 内的 `./bin/bsim` 与规范化的真实包 CLI。
- 反例: 若回退上述任一防线，`tests/hitl/egress.spec.mjs` 对应回归用例立即由绿转红。

## What Changes

- Check `basis/sources.json` for `restricted`/`secret` or corrupt/escaped ledger before the `run_schema_version < 2` delegation in `webEgressDecision` (`egress.mjs`).
- Verify `node .../scripts/bsim/cli.mjs` via `canonicalPath(path.resolve(runDir, expandHome(target)))` against `canonicalPath(path.join(packRoot(), 'scripts/bsim/cli.mjs'))` (`egress.mjs`).
- Enforce canonicalized `args.workdir === canonicalPath(runDir)` when `args.workdir` is set on restricted shell calls (`egress.mjs`).
- Export `SHELL_TOOLS` from `packages/bizsim-pack/src/host/trace-log.mjs` and reuse it in `shellEgressDecision` to guard both `bash` and `pwsh`.
- 明确不做：不改变公共（非受限）v1/legacy 案件的 Web/Shell 默认委托策略；不修改 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none: existing capability `run/protocol` (`platform/host-boundary` egress fence) already owns restricted-run containment.

### Modified Capabilities

- none: skip-specs bug-fix hardening existing containment guards without changing spec requirements (`x-conforms-to: run/protocol::Public research runs only from an approved frozen batch with provenance`).

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/host/trace-log.mjs`
- Compatibility: backward-compatible for valid CLI invocations inside `runDir` and public legacy runs; closes bypasses on restricted/secret runs.
- Acceptance: `tests/hitl/egress.spec.mjs`, `tests/hitl/hitl.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x4.

## Decomposition

- source_issue: `BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema`
- change_count: 1
- this_change: fix-egress-fence-containment
- carried_issues: `BUG-480-egress-shell-allow-permits-arbitrary-cli-mjs-path`, `BUG-486-egress-shell-ignores-bash-workdir`, `BUG-487-egress-shell-ignores-pwsh-tool`
- why_this_many: All four bugs share the restricted-run `web`/`shell` egress containment boundary in `packages/bizsim-pack/src/hitl/egress.mjs`.
- not_split_because: They reinforce the exact same `tools/pre-execute` restricted-source containment contract and test suite (`tests/hitl/egress.spec.mjs`).
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.mjs`
- seam: gate
- bounded question: Does the restricted-run egress gate uniformly block secret/restricted exfiltration across v1/v2+ web calls, pwsh, workdir escapes, and spoofed pack CLI paths?
- adjacent contracts: `SHELL_TOOLS` (`packages/bizsim-pack/src/host/trace-log.mjs`), `canonicalPath`/`packRoot` (`packages/bizsim-pack/src/lib/paths.mjs`)
- evidence seam: `tests/hitl/egress.spec.mjs` + `tests/lib/host/dsh-agent-loop-host.spec.mjs`
- not in scope: HITL operator answer validation (`answers.mjs`), `vendor/dsh/` tool-bash/tool-pwsh implementations
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run/protocol/spec.md`
- discovery entry: `packages/bizsim-pack/src/hitl/egress.mjs` (`shellEgressDecision`, `webEgressDecision`)
- earliest capture layer: `tests/hitl/egress.spec.mjs`
