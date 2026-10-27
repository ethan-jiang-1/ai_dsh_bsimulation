# Issue: 测试类型矩阵与分支覆盖提升（A− Phase 2）

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

Phase 1 已把测试树按 concern 分组，但 `tests/README` 仍没有一张“类型矩阵”，
分支覆盖停在 81.24%，`case-archive`（38.10%）、`case-export`（56.60%）、
`case-tar`（71.88%）、`session-log`（80.36%）、`gates/brief`（73.91%）和
`commands/brief`（50%）的错误分支没有被系统性覆盖。

期望：固化 unit/contract/CLI/install/gate/live-probe 六类测试；补 case
lifecycle、session log、brief 命令的错误分支；加无依赖的 property/loop 测试；
把 `test:coverage` 的分支下限提高到 85%。不改产品行为、不改断言语义。

## 当前情况

- 645 tests；coverage 96.07/85.06/96.11；branch floor 85。
- 测试类型散在 README 的描述里，没有可验收的矩阵。
- `case-archive`/`case-export` 的拒绝路径主要靠 CLI happy-path 测试，单元级
  error branches 覆盖不足；session log 的 malformed/skip 分支也不足。
- `probes/` 是 live observation，不是 keyless 套件的一部分；矩阵必须明确这一点。

## 方案与取舍

- 在 `tests/README` 增加类型矩阵（类型、目录、运行方式、是否需要模型/浏览器）。
- 新增 `tests/lib/case/case-archive.test.mjs` 和 `case-export.test.mjs`，覆盖
  no-yes、not-found、already-archived、locked、sidecar/restore/purge 错误，
  以及 manifest/hash/target/unlisted-file 错误；复用 Phase 1 的 helper。
- 扩展现有 `session-log`、`gates/brief`、`cli/brief` 测试的 malformed/legacy 分支。
- 加 `md` 表格、`case-tar` unsafe path、session-log malformed 的 property/loop 测试。
- `test:coverage` 分支 floor 75 → 85；先确保实际值 ≥85，再改 floor，避免装饰性阈值。
- 不做：不引入 jsdom/浏览器依赖、不改产品代码、不拆 `run-protocol`、不重写已有断言。

## 验收标准

- `tests/README` 的类型矩阵与实际目录一一对应；`probes/` 明确标注为 live。
- `pnpm test` 全绿；新增测试名可读，且不依赖 cwd/模型/浏览器。
- `pnpm test:coverage` 分支 ≥85%，floor 改为 85；行/函数不低于现有水平。
- `pnpm verify` 13 gates；`spec-trace` 1:1；无产品行为变化。

## Change map
- change_count: 1
- changes: `2026-10-28-test-coverage-uplift`
- why_this_many: 类型矩阵、错误分支测试和 coverage floor 共享同一验收面；没有独立 capability/landing 边界。
- not_split_because: 按模块拆会留下半套 coverage floor 和无意义的 change 记录。
- landing_order: `2026-10-28-test-coverage-uplift`

## 落地关联

- change: `2026-10-28-test-coverage-uplift` (archived 2026-10-28)
