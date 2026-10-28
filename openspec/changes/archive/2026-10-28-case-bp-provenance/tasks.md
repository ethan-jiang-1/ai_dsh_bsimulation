# Tasks

## 1. Contract

- [x] 1.1 Write `specs/run-protocol/spec.md` with the provenance requirement;
  `pnpm openspec:check` passes.
- [x] 1.2 The source card's Change map names this change and D76 approval still
  resolves; `pnpm openspec:check` passes.

## 2. Red test

- [x] 2.1 Add `tests/lib/core/bp-source.test.mjs`: init from an absolute path
  writes `input/BP.source.json` with `schema: 1`, the basename, `bp_sha256`, and
  an ISO `captured_at`; assert the note has no directory component.
- [x] 2.2 Assert a case directory created by init contains no `/Users/` or home
  prefix in any text file.
- [x] 2.3 Assert a case with the note removed still passes `bsim status` (legacy
  compatibility).
- [x] 2.4 `node --test tests/lib/core/bp-source.test.mjs` is red.

## 3. Implementation

- [x] 3.1 Write the note inside the staging directory in `initRun` before the
  rename, using `path.basename(bpPath)`.
- [x] 3.2 `node --test tests/lib/core/bp-source.test.mjs` is green.

## 4. Docs

- [x] 4.1 Add the note to the input BP row in `docs/design/80-case-data.md` and
  to the Data section of `packages/bizsim-pack/README.md`.
- [x] 4.2 Add the `docs/spec-trace.md` row for the new requirement pointing at
  the new test; `pnpm test` passes the trace contract.

## 5. Integration

- [x] 5.1 `pnpm verify`, `pnpm test`, and `pnpm openspec:check` are green.

## Delivery Record

- 外部行为: `bsim init` 在 `input/BP.source.json` 写 schema-1 来源标签（basename、`bp_sha256`、`captured_at`）；无该文件的旧 case 行为不变。
- 影响面: `src/lib/init.mjs`、`tests/lib/core/bp-source.test.mjs`、`tests/lib/README.md`、case 模板 README、`docs/design/80`、pack README、`docs/spec-trace.md`（归档后加行）。
- 实际跑了什么: `node --test tests/lib/core/bp-source.test.mjs` 3/3；`pnpm test` 655/655（含 export/import 套件）；`pnpm verify` 13 gates PASS；`pnpm openspec:check` PASS。
- 未执行的检查: 真模型 init 未跑；`pnpm release:smoke` 未重跑（无安装形状变化）。

## Deviation Register

- none: 实现与 design 一致；无偏离。
