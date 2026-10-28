# Tasks

## 1. Fixture and probe

- [x] 1.1 Add sanitized session log/cache fixtures.
- [x] 1.2 Add `dsh-page.mjs` temp home/case/session setup.
- [x] 1.3 Fix `page-replay` Chinese `搜索会话` and deterministic exit.
- [x] 1.4 Add `pnpm test:page:dsh` and optional CI job.

## 2. Verification

- [x] 2.1 Run `pnpm test:page:dsh`; inspect report/PNG.
- [x] 2.2 Run `pnpm test`/`pnpm verify`; record and archive.

## Delivery Record

- 外部行为: test infrastructure only; no product behavior change.
- 影响面: probes, page fixtures, package script, workflow, page-replay.
- 实际跑了什么: `DSH_BIN=... pnpm test:page:dsh` PASS (`surface=document`, `session/decision` true, screenshot); `pnpm test:page` PASS; `pnpm test` 647; `pnpm test:coverage` 96.13/85.60/96.15; `pnpm verify` 13 gates.
- 未执行的检查: full host slot hydration; model turn; L4 clean run; CI `dsh-page` job was not run remotely.

## Deviation Register

- none: P3a is now the selected real-page fixture path; P3b stays as the DOM gate.
