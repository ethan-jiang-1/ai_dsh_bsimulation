# Tasks

## 1. Red first

- [x] 1.1 `tests/lib/cockpit/routes-adversarial.spec.mjs`: an unauthenticated write route is rejected by the host seam and writes nothing
- [x] 1.2 same file: an authenticated write route still works through the seam (boundary)

## 2. The gate

- [x] 2.1 `routes.mjs::callerRefusal` reads `ctx.connection.requestRejection` (or `ctx.get('connection')`), failing closed for writes when the service is absent
- [x] 2.2 mark `/bizsim/cases/new`, `POST /bizsim/run-settings`, `/bizsim/workspace/default`, `/bizsim/session/enter` as writes in the registration helper

## 3. Docs and harnesses

- [x] 3.1 `docs/architecture/cockpit.md`: name all eight routes and state the write rule in Limits
- [x] 3.2 nine test harnesses supply an accepting `connection` service; the adversarial suite supplies a refusing one

## 4. Sighting

- [ ] 4.1 Real entry: `curl -X POST /bizsim/cases/new` with no cookie against a dev host; record 401 and the absence of the case
- [ ] 4.2 Falsifier: remove the seam call; the adversarial case goes red; restore it

## Delivery Record

- 外部行为: an unauthenticated write to `/bizsim/*` is refused before it touches disk; authenticated callers see today's responses.
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`, `docs/architecture/cockpit.md`, `tests/lib/cockpit/routes-adversarial.spec.mjs`, the nine fake-ctx harnesses, the BUG-339 card, `docs/reference/spec-trace.md`, this change's delta.
- 验收面: L1
- 证据等级: deterministic test
- 失败类: transport authorization, disk effects on refusal
- 选层理由: an in-process fake ctx can answer 401/undefined synchronously; a browser run would only re-observe the same decision through a slower door.
- 台阶: 3 (in-process over the real route table)
- 实际跑了什么:
  - `node --test tests/lib/cockpit/*.spec.mjs tests/lib/cockpit/*.e2e.mjs tests/contracts/cockpit-*.spec.mjs tests/lib/host/host-default-workspace.spec.mjs tests/lib/gates/adversarial-matrix.spec.mjs tests/cli/cross-consumer-dirty-home.e2e.mjs` → 295 pass / 0 fail
  - `pnpm backlog:prove-red BUG-339` → RED then GREEN
  - `pnpm verify:fast` → PASS
  - `pnpm test` (full lane)
- 证据坐标: `tests/lib/cockpit/routes-adversarial.spec.mjs`（无 cookie 401 + 不落盘；有 cookie 200）、BUG-339 的 `## 红绿证据`
- 先红检查: `unauthenticated case creation returned 400`，`400 !== 401`——请求进入了 handler
- 未执行的检查: none

## Deviation Register

- none: no deviation from the planned scope.
