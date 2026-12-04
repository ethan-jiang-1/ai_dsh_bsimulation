# Proposal: fix-pre-execute-containment-and-egress

## Why

Five runtime tool-execution containment defects in `packages/bizsim-pack/src/hitl/egress.mjs` and `packages/bizsim-pack/src/index.js` (`tools/pre-execute`) allow crashes or bypasses of HITL / restricted-source / research-batch fences:
1. `webEgressDecision` does not validate that `research/plan.json` `plan.urls` is an array of plain objects before reading `entry.url`, and `tools/pre-execute` does not catch unexpected errors fail-closed, crashing with `TypeError` on `[null]`, `{}`, or strings (`BUG-519`).
2. `answersWriteDecision` shell inspection matches only literal `human[/\\]ANSWERS\.json` with a narrow command regex, letting `human/./ANSWERS.json`, `human//ANSWERS.json`, `ln -sf`, `python3`, `dd`, or `node -e` bypass the HITL write guard (`BUG-520`).
3. `tools/pre-execute` allows Lead `write`/`edit`/`str_replace_editor` to overwrite `bin/bsim*` inside a restricted case, and `shellEgressDecision` allows `./bin/bsim` / `node ./bin/bsim.mjs` without checking that the case wrapper matches the canonical pack launcher or is symlink-free (`BUG-521`).
4. When DSH `workingDirectory` is still the project workspace `<ws>` while `sessionDirectoryOf` resolves `<ws>/runs/case-a`, `answersWriteDecision` resolves relative `runs/case-a/human/ANSWERS.json` against `runDir` instead of DSH's actual `workingDirectory` (`<ws>`), letting `tool-fs` write `human/ANSWERS.json` (`BUG-538`).
5. In the same pre-`enter` workspace-cwd state on a restricted run, `shellEgressDecision` only checks `args.workdir` when explicitly supplied, letting `./bin/bsim` run in `<ws>` when `args.workdir` is omitted (`BUG-540`).

## 可观察断言

- 入口: `packages/bizsim-pack/src/index.js` (`tools/pre-execute` 钩子) 与 `packages/bizsim-pack/src/hitl/egress.mjs` (`answersWriteDecision`、`shellEgressDecision`、`webEgressDecision`)
- 看到: `tools/pre-execute` 基于 DSH 真实 `workingDirectory` 解析相对路径并校验受限 shell 默认工作目录，拦截所有绕过路径/软链/脚本对 `human/ANSWERS.json` 和 `bin/bsim*` 的篡改，拒绝被篡改 wrapper 的受限执行，并在畸形 `plan.urls` 或异常时 fail-closed 返回 `deny` 而不抛错。
- 反例: 回退 `tests/hitl/egress.spec.mjs` 或 `tests/hitl/hitl.spec.mjs` 中任一补丁 hunk，对应永久回归用例立即由绿转红（`pnpm backlog:prove-red`）。

## What Changes

- Resolve effective session working directory (`effectiveWorkingDirOf(ctx, agent)`) in `packages/bizsim-pack/src/index.js`, wrap guarded `tools/pre-execute` decision evaluation in a fail-closed `try/catch` returning `{ kind: 'deny', ... }`, and pass `{ cwd }` to `answersWriteDecision` and `shellEgressDecision`.
- Validate `Array.isArray(plan.urls)` and plain-object elements in `webEgressDecision` (`packages/bizsim-pack/src/hitl/egress.mjs`).
- Harden `answersWriteDecision` (`egress.mjs`) to protect both `human/ANSWERS.json` and `bin/bsim*` (`bin/bsim`, `bin/bsim.mjs`, `bin/bsim.cmd`), resolve relative write paths against `cwd ?? runDir`, and normalize/block shell path variants, symlinks, and script/redirect mutations targeting `ANSWERS.json` or `bin/bsim*` while preserving pure read-only inspection (`cat human/ANSWERS.json`).
- Harden `shellEgressDecision` (`egress.mjs`) to enforce `{ cwd }` equals `runDir` when `args.workdir` is omitted (and resolve relative `args.workdir` against `cwd ?? runDir`), and verify `./bin/bsim*` wrappers are non-symlink regular files matching the canonical pack wrappers from `init.mjs` / `scaffold/templates/run/bin/bsim.mjs`.
- 明确不做：不修改 `vendor/dsh/`，不改变公共案件的常规 `work/` 文件读写或合法 `./bin/bsim` / `node <packRoot>/scripts/bsim/cli.mjs` 调用。

## Capabilities

### New Capabilities

- none: existing capabilities `run/protocol` and `artifacts/basis` own HITL answers, research batch egress, and restricted shell containment.

### Modified Capabilities

- none: skip-specs bug-fix hardening existing containment guards (`x-conforms-to` recorded in `.openspec.yaml`).

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/lib/init.mjs`
- Compatibility: backward-compatible for valid approved `research/plan.json`, read-only `cat human/ANSWERS.json`, normal case work files, and canonical case CLI wrappers when `workingDirectory` is `runDir`.
- Acceptance: `tests/hitl/egress.spec.mjs`, `tests/hitl/hitl.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`, `pnpm backlog:prove-red` x5.

## Decomposition

- source_issue: `BUG-519-web-egress-crashes-on-malformed-plan-urls`
- change_count: 1
- this_change: `fix-pre-execute-containment-and-egress`
- carried_issues: `BUG-520-answers-write-guard-shell-bypass`, `BUG-521-restricted-egress-bin-bsim-overwrite`, `BUG-538-answers-write-relative-path-workspace-cwd-bypass`, `BUG-540-shell-egress-missing-working-directory-check`
- why_this_many: All five defects violate the single `tools/pre-execute` fail-closed containment boundary shared by `src/index.js` and `src/hitl/egress.mjs`.
- not_split_because: They execute inside the same `tools/pre-execute` hook dispatch and share the same session `workingDirectory` + path/shell guard primitives in `egress.mjs`.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`
- seam: gate
- bounded question: Does `tools/pre-execute` fail closed without throwing on malformed `plan.urls` and block all relative-cwd, path-variant, symlink, script, and wrapper-tamper bypasses against `human/ANSWERS.json`, `bin/bsim*`, and restricted shell execution?
- adjacent contracts: `packages/bizsim-pack/src/lib/init.mjs` (`RUN_CLI_SCRIPT`), `packages/bizsim-pack/src/lib/paths.mjs` (`assertContainedPath`, `canonicalPath`), `packages/bizsim-pack/src/host/trace-log.mjs` (`argPathOf`, `argCommandOf`, `SHELL_TOOLS`, `WRITE_TOOLS`)
- evidence seam: `tests/hitl/egress.spec.mjs`, `tests/hitl/hitl.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`
- not in scope: post-hoc `checkPev` session-log tamper regex (`BUG-522` in `src/lib/gates/pev.mjs`), single-run owner fallback (`BUG-539` in `src/host/workspace.mjs`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.mjs`
- discovery entry: `tools/pre-execute` in `packages/bizsim-pack/src/index.js`
- earliest capture layer: `tests/hitl/egress.spec.mjs` / `tests/hitl/hitl.spec.mjs`
