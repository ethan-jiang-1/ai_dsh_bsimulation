# Tasks: cockpit-route-containment-and-errors

## 1. RED Regressions & Implementation

- [x] 1.1 Add 4 RED regression tests in `tests/lib/cockpit/routes-adversarial.spec.mjs` covering `BUG-379`, `BUG-380`, `BUG-381`, and `BUG-383`, and observe 4/4 RED before implementation.
- [x] 1.2 Tighten `runInsideWorkspace` (direct non-dot/non-underscore child) and `enterSession` (`legacy-cwd-is-run` and absolute `retire` workspace) in `packages/bizsim-pack/src/host/workspace.mjs`.
- [x] 1.3 Fail closed before mutating disk in `packages/bizsim-pack/src/lib/run-settings.mjs::writeRunSettings` and map `settings-unreadable` to HTTP 500 in `packages/bizsim-pack/src/cockpit/routes.mjs`.
- [x] 1.4 Handle `ELOOP`/`ENAMETOOLONG`/`EACCES`/`EPERM` in `packages/bizsim-pack/src/lib/workspace.mjs::isDirectoryPath`, `isArtifactReadError` in `packages/bizsim-pack/src/lib/read.mjs::isRenderableRun`, and guard `runSetRefusal`/`isDshDefaultWorkspace` in `packages/bizsim-pack/src/cockpit/routes.mjs`.
- [x] 1.5 Require `path.isAbsolute` on `workspace` in `packages/bizsim-pack/src/cockpit/routes.mjs::workspaceOfRequest` and `packages/bizsim-pack/src/cockpit/new-case.mjs::createCase`, and refuse `POST /bizsim/run-settings` on DSH `default-workspace`.

## 2. Sighting & Closeout

- [x] 2.1 Align stale test assertions in `tests/lib/cockpit/cockpit-cases.e2e.mjs` (`status` field from `BUG-373`) and `tests/contracts/defensive-coverage.spec.mjs` (`not_ready` degradation from `BUG-382`), verify 89/89 GREEN across 6 suites, and refresh `checks/test/suite-census.json`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on `BUG-379`, `BUG-380`, `BUG-381`, `BUG-383`, move all 4 to `已落修`, verify `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: Cockpit HTTP 路由边界（`/bizsim/session/enter`、`/bizsim/run-settings`、`/bizsim/cases/new`、`/bizsim/projection`、`/bizsim/final`）统一收口：`session/enter` 拒绝 `.archive/*`、深层嵌套 `runs/sub/*`、`cwd-is-run` 旧会话及 `mode=retire` 相对路径；`POST /bizsim/run-settings` 对 symlink/目录/非普通文件及不可读 `runs/` 返回 `500 settings-unreadable` 且不改磁盘（同时保留 `2026-11-22-read-failure-attribution` 的普通损坏 JSON 显式保存修复契约）；读路由（含 `runsIn`）对 `ELOOP`/`ENAMETOOLONG`/`EACCES` 返回结构化 JSON 错误；`run-settings` 与 `cases/new` 强制绝对路径，且 `POST /bizsim/run-settings` 拒绝 DSH 通用 `default-workspace`（`400 dsh-default-workspace`）。
- 影响面: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/cockpit/new-case.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol / cockpit HTTP route containment and error boundaries (F5)
- 选层理由: `tests/lib/cockpit/routes-adversarial.spec.mjs` 直接驱动注册后的路由处理器验证全部 4 类边界攻击与磁盘不变式（<2s），并回归验证 `run-settings.spec.mjs`、`new-case.e2e.mjs`、`cockpit.e2e.mjs`、`cockpit-cases.e2e.mjs`、`reachability.spec.mjs`、`host-workspace.spec.mjs`、`defensive-coverage.spec.mjs`。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (228 suites); `node --test tests/lib/cockpit/routes-adversarial.spec.mjs tests/lib/run/run-settings.spec.mjs tests/lib/cockpit/new-case.e2e.mjs tests/lib/cockpit/cockpit.e2e.mjs tests/lib/cockpit/cockpit-cases.e2e.mjs tests/lib/cockpit/reachability.spec.mjs tests/lib/host/host-workspace.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (127/127 pass); `pnpm backlog:prove-red` (`BUG-379`, `BUG-380`, `BUG-381`, `BUG-383` 4/4 RED→GREEN PASS); `pnpm verify:fast` (21/21 PASS)
- 证据坐标: `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/session/enter refuses archived, nested, and cwd-is-run sessions and requires absolute workspace for retire`, `POST /bizsim/run-settings refuses symlink, directory, and unreadable _run-settings.json leaving disk unchanged`, `/bizsim/projection, /bizsim/final, and GET /bizsim/run-settings return structured JSON errors on ELOOP, ENAMETOOLONG, and EACCES`, `/bizsim/run-settings and /bizsim/cases/new require absolute workspace and POST /bizsim/run-settings refuses DSH default-workspace`
- 先红检查: 4/4 FAIL before implementation (`bind on .archive/* 200 !== 400`, `POST over symlink 200 !== 500`, `Error: ELOOP` uncaught in `isDirectoryPath`, `GET run-settings relative workspace 200 !== 400`), verified via `pnpm backlog:prove-red`
- 未执行的检查: Cluster C3 full `pnpm test:spec` (run right after archive)

## Deviation Register

- `tests/lib/cockpit/cockpit-cases.e2e.mjs`: added `'status'` to the expected sorted key array on line 139, which lagged behind `BUG-373` (archived in `2026-12-03-projection-reader-single-owner`).
- `tests/contracts/defensive-coverage.spec.mjs`: updated line 257 from `null` to `'not_ready'` because `BUG-382` (archived in `2026-12-03-cockpit-projection-symlink-degradation`) now degrades escaping `assessment/DECISIONS.md` cleanly inside `brief-readiness.mjs::judgmentState`.
