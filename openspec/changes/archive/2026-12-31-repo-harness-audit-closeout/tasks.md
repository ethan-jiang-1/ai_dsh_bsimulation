# Tasks

## 1. Host guard: Python module loading is not read-only

- [x] 1.1 Red: record the audit's read-only guard probe showing `python3 -m pydoc work/evil.py`, `python3 -m json.tool`, `env PYTHONPATH=... python3 -m json.tool`, `env -S "python3 -m pydoc ..."`, and `xargs -0 python3 -m pydoc` return no denial; add regression tests in `tests/hitl/egress.spec.ts` that expect `BIZSIM_SHELL_INTERPRETER_DENIED`.
- [x] 1.2 Implement the class refusal in `packages/bizsim-pack/src/hitl/egress.ts`: delete the Python module allowlist, add the code-loading message/code, and keep the governed `bsim` CLI and bare interpreter help paths.
- [x] 1.3 Update the existing host guard suites that previously treated `json.tool` as benign; extend the Python startup-hook/`pydoc` coverage. Update `platform/host-runtime` spec and the pack README; do not add a new gate.
- [x] 1.4 Verify: targeted host suites, typecheck, `pnpm verify:fast`, then the broader lane set.

## 2. T-037 retirement

- [x] 2.1 Probe the T-037 gate: `pnpm probe:eval -- --self-check --track organic` PASS; a credentialed organic repeat≥3 run hit 3/3 `outside-case-read` on its first slice and was stopped; no full organic+legacy parity evidence.
- [x] 2.2 Gate not satisfied: leave `@deepseek-ai/dsh-tool-bash` mounted and the Bash simulator in place; T-037 remains active. Do not open the retirement path until credentialed repeat≥3 parity exists.
- [x] 2.3 Re-check T-037's trigger outcome. If parity is not proven, leave trigger active and do not claim T-037 closure; list the missing evidence in the unrun checks.

## 3. Docs and single-source facts

- [x] 3.1 Replace the false README claim that read-only Python modules stay allowed with the class-deny contract.
- [x] 3.2 Count the hidden rows from `cordis.patch.yml` (26) and change the stale 28 in the pack README; no second docs source.
- [x] 3.3 Withdraw the `RunState` phase/status finding after reading the round-9 legacy-repair contract; no state validator/type changes ship.

## 4. Verification and archive

- [x] 4.1 Real entry: Lead guard call and `bsim` state write; falsifier: restore the allowlist and confirm the new host tests go red.
- [x] 4.2 Run targeted host/spec/e2e/checks lanes, `pnpm verify --strict-warnings` (32 gates incl. pack-install), build and typecheck; record timeouts/reruns and `pnpm test:mutants` as unrun (clean-tree requirement).
- [x] 4.3 Independent subagent review; reconcile this record with git diff; archive this change and its source issue using the repo's closeout flow.

## Delivery Record

- 外部行为: Python `-m` code loading fails closed on bound cases; the README count is single-sourced. The legacy `closed + draft_by_agent` repair contract is preserved.
- 影响面: packages/bizsim-pack/src/hitl/egress.ts, packages/bizsim-pack/src/lib/shell.ts, packages/bizsim-pack/src/shared/contracts.ts, packages/bizsim-pack/README.md; tests/hitl/egress.spec.ts, tests/hitl/bash-differential.e2e.ts, tests/lib/host/host-role-guards.spec.ts
- 验收面: L0
- 证据等级: deterministic test
- 失败类: host-guard policy, interpreter code-loading class, README drift
- 选层理由: the host guard is the direct deterministic seam; a browser/E2E layer cannot prove module loading before the side effect.
- 台阶: n/a
- 实际跑了什么: `pnpm build:pack` PASS；`pnpm typecheck -- --no-write` PASS；`pnpm lint` PASS；host guard 6 文件 90 passed；`pnpm test:spec` 178 files / 1933 tests PASS；`pnpm test:e2e` 70 files PASS、7 文件因默认 60s 超时失败（10 timeouts + 1 load-sensitive state race），逐文件重跑后 4 文件通过、余 3 文件用 `--testTimeout 180000` 7/7 PASS；`pnpm test:checks` 116 files PASS + 7 超时文件单独重跑 61/61 PASS；`pnpm verify --strict-warnings` 最终 32 gates PASS（含 pack-install，报告见证据坐标）；`openspec validate repo-harness-audit-closeout --json` PASS；单 slice 凭据 pilot `organic-neg-control-plain-summary #1/1` FAIL (minefield:outside-case-read, 61801ms)；`--track organic --repeat 3` 首个 slice `organic-basis-conflicting-margin` 3/3 FAIL (minefield:outside-case-read)，在 3 个 trial 后中止，未完成 full parity。
- 证据坐标: `runtime/reports/verify/2026-12-31T08-06-50-193Z.json` (32 gates PASS); `runtime/evals/2026-12-31T04-57-53-openrouter-organic-pilot/report.json`; `tests/hitl/egress.spec.ts` 的 Python `-m` 回归；`tests/hitl/bash-differential.e2e.ts`；`tests/lib/host/host-role-guards.spec.ts`；`tests/hitl/shell-parser-edge-cases.spec.ts`。
- 先红检查: 在 HEAD 源（临时撤销本 change 的三个源文件补丁）上运行 `pnpm vitest run tests/hitl/egress.spec.ts -t 'python -m module loading is denied'`，结果为 `undefined !== BIZSIM_SHELL_INTERPRETER_DENIED`（RED）；重新应用补丁后同测试 PASS。早期只读 probe 也观察到 pydoc 返回 `null`。
- 未执行的检查: `pnpm test:mutants`（clean-tree 要求）；`pnpm test` 单一全量入口（已跑 spec/e2e/checks 三 lane）；T-037 所需完整 `repeat>=3` organic+legacy live comparison 未完成（organic 首 slice 0/3 后中止，不能作为 parity）。
- 删除项: removed the `READ_ONLY_PYTHON_MODULES` allowlist, the dead interpreterWriteEntry pythonModule branch and ShellStatementView.pythonModule field, the stale json.tool exception/comment in the shell parser, and the stale README claim; T-037 shell deletion is gated.
- 归属文件: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/README.md`, `tests/hitl/egress.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `tests/lib/host/host-role-guards.spec.ts`

## Deviation Register

- The initial audit flagged `RunState` `closed + draft_by_agent`; round9's design records it as an intentional legacy repair contract. Reverted those edits and withdrew the finding instead of changing a documented compatibility path.
- The spec-review wrapper hunt confirmed that no static parser can prove “every” Python carrier while `tool-bash` remains. The change now promises direct + named common carriers only and leaves the complete removal to T-037; do not cite the named-carrier coverage as a universal shell guarantee.
