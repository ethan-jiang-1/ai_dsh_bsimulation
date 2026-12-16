# Tasks

## 1. Regular-file I/O guard

- [x] 1.1 Add red regression test in `tests/lib/cockpit/routes-adversarial.spec.ts` reproducing FIFO `state.json` host hang under a 3s child timeout.
- [x] 1.2 Add `assertRegularFileStat` pre-open check in `packages/bizsim-pack/src/lib/read.ts`, `src/lib/case-ops.ts`, and `src/lib/state.ts`.

## 2. Sighting

- [x] 2.1 Real entry: `GET /bizsim/projection?run=<case>` with FIFO `state.json` returns 400 `state-unreadable` immediately and `POST /bizsim/cases` returns 200.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-809-fifo-state-hangs-host` fails red on reverse patch (3s timeout) and passes green on HEAD.

## Delivery Record

- 外部行为: Case artifact readers fail closed with a coded non-regular-file error before `open(2)` whenever `state.json` or any case file is a FIFO, socket, or device, keeping the host responsive.
- 影响面: `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/case-ops.ts`, `packages/bizsim-pack/src/lib/state.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: persistence / host availability DoS on non-regular case file
- 选层理由: `tests/lib/cockpit/routes-adversarial.spec.ts` drives real HTTP route handlers (`projectionRoute`, `casesRoute`) over a real `mkfifo` on disk.
- 台阶: 2
- 实际跑了什么: `npx vitest run tests/lib/cockpit/routes-adversarial.spec.ts` (23/23 passed), `pnpm backlog:prove-red BUG-809-fifo-state-hangs-host`.
- 证据坐标: `tests/lib/cockpit/routes-adversarial.spec.ts`
- 先红检查: Observed RED (`ETIMEDOUT` in 3063ms on unpatched tree) and RED→GREEN via `pnpm backlog:prove-red BUG-809-fifo-state-hangs-host`.
- 未执行的检查: `pnpm test:mutants`, `pack-artifact`, `pack-install` (scheduled at final full verification)

## Deviation Register

- none: single isolated regular-file I/O fix.
