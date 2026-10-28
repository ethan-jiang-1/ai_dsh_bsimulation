# Tasks

## 1. Contract

- [x] 1.1 Write `specs/run-protocol/spec.md` with the portable-evidence
  requirement; `pnpm openspec:check` passes.
- [x] 1.2 The source card's Change map names this change; `pnpm openspec:check`
  passes.

## 2. Red tests

- [x] 2.1 Extend the publish mismatch test: the FAIL row shows
  `./logs/present.jsonl` and `$DSH_HOME/sessions`, and the thrown error still
  names the absolute log path (`tests/lib/gates/publish.test.mjs`).
- [x] 2.2 Add a trace test: `TRACE.md` names `$DSH_HOME/sessions` and contains
  neither the temp home nor `os.homedir()`.
- [x] 2.3 Add a `portableCaseText` unit test for the case root, DSH home, and OS
  home replacements.
- [x] 2.4 `node --test tests/lib/evidence/trace.test.mjs
  tests/lib/gates/publish.test.mjs` is red for the new assertions.

## 3. Implementation

- [x] 3.1 Add `portableCaseText` to `src/lib/paths.mjs` (case root -> `.`,
  `dshHome()` -> `$DSH_HOME`, `os.homedir()` -> `~`).
- [x] 3.2 Apply it in `appendCheckLog` and `writeTrace`; leave thrown errors and
  stdout untouched.
- [x] 3.3 The two test files are green.

## 4. Docs

- [x] 4.1 State the enforcement in `docs/guides/67-dsh-pack-conformance.md` R6
  and `docs/design/80-case-data.md`.

## 5. Integration

- [x] 5.1 `pnpm verify`, `pnpm test`, and `pnpm openspec:check` are green.

## Delivery Record

- 外部行为: `logs/checks.md` 的 FAIL 行与 `TRACE.md` 用 `.` / `$DSH_HOME` / `~`
  代替绝对路径；CLI 错误与 stdout 保留真实路径。
- 影响面: `src/lib/paths.mjs`、`src/lib/ledger.mjs`、`src/lib/trace.mjs`、两个测试
  文件、`67`、`80`、`docs/spec-trace.md`（归档后加行）。
- 实际跑了什么: `node --test tests/lib/evidence/trace.test.mjs tests/lib/gates/publish.test.mjs` 36/36；`pnpm test` 658/658；`pnpm verify` 13 gates PASS；`pnpm openspec:check` PASS。
- 未执行的检查: 真模型 publish/trace 未跑；`pnpm release:smoke` 未重跑（无安装形状变化）。

## Workflow follow-up

- After the archive merge, add the `docs/spec-trace.md` row for "Persisted case
  evidence carries portable paths" (the requirement only exists in the live spec
  after archive), then run `pnpm test` so the trace contract sees it.

## Deviation Register

- none: 实现与 design 一致；run-gates 的 delta 在落地时收回到 run-protocol 单条规则，避免一个只存在于文件格式里的重复要求。
