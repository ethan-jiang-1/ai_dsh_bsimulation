# Tasks

## 1. Contract

- [x] 1.1 Write the run-protocol delta; `pnpm openspec:check` passes.
- [x] 1.2 The source card names this change; `pnpm openspec:check` passes.

## 2. Tests

- [x] 2.1 Streaming order + early stop, a 1.5 MiB single line, and a line split
  across two zstd frames parse once.
- [x] 2.2 Existing summary/timeline/replay/publish tests stay green.

## 3. Implementation

- [x] 3.1 `forEachSessionEvent` + `findSessionEvent` in `session-log.mjs`.
- [x] 3.2 Summary, timeline, and publish scans use the streaming reader; the
  summary caps free text.
- [x] 3.3 `node --test tests/lib/evidence/session-log.test.mjs
  tests/lib/gates/publish.test.mjs` is green.

## 4. Docs

- [x] 4.1 Replace the 80 "whole-file read" limit with the streaming statement.

## 5. Integration

- [x] 5.1 `pnpm verify`, `pnpm test`, and `pnpm openspec:check` are green.

## Delivery Record

- 外部行为: summary/timeline/publish 增量读取；跨 chunk/frame 的行只 parse 一次；
  扫描可提前停止。`readSessionText`/`readEvents` 仍物化，供 fixture 使用。
- 影响面: `session-log.mjs`、`publish.mjs`、session-log 测试、`80`。
- 实际跑了什么: `node --test tests/lib/evidence/session-log.test.mjs tests/lib/gates/publish.test.mjs` 33/33；42MB 探针 96ms / 265MB RSS（旧 27ms / 336MB）；`pnpm test` 671/671；`pnpm verify` 13 gates；`pnpm openspec:check` PASS。
- 未执行的检查: 没有 500MB 级别的真实日志；release smoke 未重跑。

## Deviation Register

- none: 实现与 design 一致。
