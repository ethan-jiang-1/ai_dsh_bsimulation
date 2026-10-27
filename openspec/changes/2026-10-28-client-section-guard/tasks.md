# Tasks

## 1. Guard

- [x] 1.1 Add the section-title vs map alias test.
- [x] 1.2 Pin the public bundle exports.
- [x] 1.3 Record the delivery and archive.

## Delivery Record

- 外部行为: test-only; no product behavior change.
- 影响面: cockpit client contract test.
- 实际跑了什么: `pnpm test` 646/646; section/export guard green; `pnpm verify` 13 gates.
- 未执行的检查: full page P3a; L4 clean run.

## Deviation Register

- none: the guard is the planned landing; no file split.
