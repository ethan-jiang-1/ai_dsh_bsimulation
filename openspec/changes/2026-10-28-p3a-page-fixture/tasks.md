# Tasks

## 1. Fixture and probe

- [ ] 1.1 Add sanitized session log/cache fixtures.
- [ ] 1.2 Add `dsh-page.mjs` temp home/case/session setup.
- [ ] 1.3 Fix `page-replay` Chinese `搜索会话` and deterministic exit.
- [ ] 1.4 Add `pnpm test:page:dsh` and optional CI job.

## 2. Verification

- [ ] 2.1 Run `pnpm test:page:dsh`; inspect report/PNG.
- [ ] 2.2 Run `pnpm test`/`pnpm verify`; record and archive.

## Delivery Record

- 外部行为: test infrastructure only; no product behavior change.
- 影响面: probes, page fixtures, package script, workflow, page-replay.
- 实际跑了什么: not run yet at open; update after the gate.
- 未执行的检查: full host slot hydration; model turn; L4 clean run.

## Deviation Register

- none: P3a is now the selected real-page fixture path; P3b stays as the DOM gate.
