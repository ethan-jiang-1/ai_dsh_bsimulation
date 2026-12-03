# Tasks

## 1. Codify read-route root set and localhost threat model

- [x] 1.1 Update `docs/architecture/cockpit.md` (`## Limits`) with the accepted read-route root set and localhost single-user threat model.
- [x] 1.2 Add boundary tests in `tests/lib/cockpit/routes-adversarial.spec.mjs` verifying unregistered local `isRunDir` reads succeed read-only while relative paths and plain directories missing `RUN_RECORD.md`/`state.json` fail `404` (`not-a-run`).
- [x] 1.3 Run `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `pnpm openspec:check`, and `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `GET /bizsim/projection?run=<abs>` and `GET /bizsim/final?run=<abs>` exercised via `registerCockpitRoutes` in `tests/lib/cockpit/routes-adversarial.spec.mjs`.
- [x] 2.2 Falsifier: passing a relative path or a directory lacking `RUN_RECORD.md` returns `404 not-a-run`; breaking `isRunDir` or removing the non-bundle check flips the test red.

## Delivery Record

- 外部行为: `docs/architecture/cockpit.md` 与 `openspec/specs/cockpit/projection/spec.md` 成文规定 `/bizsim/*` 读路由接受任意满足 `isRunDir`（绝对路径 + `state.json` + `RUN_RECORD.md`）的本机 run bundle（受 `G17`/`G18` 保护）及 localhost 单用户非多租户威胁模型，写路由维持鉴权 + `assertWorkspace` + `enterSession` 严格边界。
- 影响面: `docs/architecture/cockpit.md`, `tests/lib/cockpit/routes-adversarial.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: contract copy / HTTP route boundary
- 选层理由: `tests/lib/cockpit/routes-adversarial.spec.mjs` exercises the real `registerCockpitRoutes` HTTP handlers in-process without needing a browser.
- 台阶: 1
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/cockpit/routes-adversarial.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs` (41/41 pass); `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/* read routes accept unregistered local run bundles under localhost single-user model and reject non-bundle or relative paths`
- 先红检查: `none: contract documentation + boundary pinning change (no runtime code bug fixed)`
- 未执行的检查: full `pnpm test` (`--all`) and `pnpm verify` (pack-artifact/pack-install) deferred to final verification

## Deviation Register

- none
