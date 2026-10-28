# Tasks

## 1. Contract

- [x] 1.1 Write the simulation-basis delta; `pnpm openspec:check` passes.
- [x] 1.2 The source card names this change; `pnpm openspec:check` passes.

## 2. Tests

- [x] 2.1 Add restricted-run cases: `curl` denied, `./bin/bsim status .` allowed,
  chained command denied, public `curl` allowed, non-bash tool untouched.
- [x] 2.2 `node --test tests/lib/evidence/egress.test.mjs` is green.

## 3. Implementation

- [x] 3.1 `shellEgressDecision` in `src/hitl/egress.mjs` with the CLI allowlist
  and the chaining guard.
- [x] 3.2 Wire it before the web guard in `src/index.js`.

## 4. Docs

- [x] 4.1 Record the fence in `80-case-data.md` and `67-dsh-pack-conformance.md`.

## 5. Integration

- [x] 5.1 `pnpm verify`, `pnpm test`, and `pnpm openspec:check` are green.

## Workflow follow-up

- After the archive merge, add the `docs/spec-trace.md` row for "A restricted
  run fences the shell", then run `pnpm test`.

## Delivery Record

- 外部行为: restricted/secret run 的 `bash` 只允许 case CLI；链式命令拒绝；public
  run 不变。
- 影响面: `src/hitl/egress.mjs`、`src/index.js`、egress 测试、`80`、`67`。
- 实际跑了什么: `node --test tests/lib/evidence/egress.test.mjs` 9/9；`pnpm test` 668/668；`pnpm verify` 13 gates PASS；`pnpm openspec:check` PASS。
- 未执行的检查: 没有真实受限 run 的模型 turn；release smoke 未重跑。

## Deviation Register

- none: 实现与 design 一致。
