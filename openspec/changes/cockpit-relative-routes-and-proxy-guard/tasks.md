# Tasks

## 1. Document-Relative Client Routes & Guard

- [x] 1.1 Convert all 17 root-absolute `'/bizsim/...'` `fetch(...)` and `href` literals in `packages/bizsim-pack/src/client/**` (`helpers.mjs`, `store.mjs`, `settings.mjs`, `settings-sync.mjs`, `primitives.mjs`, `surfaces/{doc-actions,viewer-lock,intake-actions,actions,brief}.mjs`) to document-relative `'bizsim/...'` and rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`.
- [x] 1.2 Add `tests/contracts/client-route-resolution.spec.mjs` with a real TypeScript AST scanner (adapted from `vendor/dsh/scripts/verify-client-route-resolution.ts`), negative controls (`'/bizsim/cases'`, `'//evil/bizsim/workspace'`, `window.location.origin`, `href: '/bizsim/final?run='`), and a real loopback `/ui/` prefix-stripping reverse proxy test.
- [x] 1.3 Update browser-side fetch stubs in `tests/contracts/cockpit-*.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/defensive-coverage.spec.mjs`, `tests/helpers/{client-hooks,cockpit-client-fixture}.mjs`, and `probes/e2e/dom-replay.mjs` (keeping host-route registrations `/bizsim/*` untouched).

## 2. Sighting & Full Verification

- [x] 2.1 Update `tests/contracts/README.md` and refresh `pnpm test:census`.
- [x] 2.2 Run `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:page`, and clean-tree `pnpm export-dist && pnpm test:mutants --record-baseline`.
- [x] 2.3 Real entry & falsifier verification recorded in Delivery Record.

## Delivery Record

- 外部行为: BizSim 客户端所有浏览器请求与 `FINAL` 链接统一使用文档相对路由 `bizsim/*`（零根绝对 `/bizsim/...`），同时兼容根目录挂载（`/`）与 DSH 0.2.2 前缀剥离反代挂载（如 `dsh web --public-url https://host/ui/`）；宿主端 HTTP 路由注册路径 `/bizsim/*` 不变
- 影响面: `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/settings-sync.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/client-route-resolution.spec.mjs`, `tests/contracts/cockpit-async-interleaving.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-client-interactions.spec.mjs`, `tests/contracts/cockpit-client-store.spec.mjs`, `tests/contracts/cockpit-client-surfaces.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-first-screen.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/helpers/client-hooks.mjs`, `tests/helpers/cockpit-client-fixture.mjs`, `probes/e2e/dom-replay.mjs`, `tests/contracts/README.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `_dist/安装手册.md`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: browser prefix-proxy 404 / client route resolution regression / client bundle drift / client coverage & mutant regressions
- 选层理由: TypeScript AST 静态守卫 + 真实 loopback `/ui/` 前缀剥离反代测试在 `tests/contracts/client-route-resolution.spec.mjs`（spec 车道，~150ms）即可精确证明客户端文档相对路由与反代行为；66 插件整端组装与真实 Chrome DOM 回放分别由 `pnpm test:client:whole` 与 `pnpm test:page` 验证
- 台阶: 2-4
- 实际跑了什么: `pnpm build:client`（9799 lines）、`pnpm test:census`（252 suites）、`pnpm export-dist`（`checks/release/artifact-manifest.json` + `_dist/安装手册.md`）、`pnpm test:mutants --record-baseline`（61/61 killed）、`pnpm verify --strict-warnings`（23/23 PASS, 0 warnings）、`pnpm test:coverage:client`（252 files, 2439/2439 PASS, client 39 files PASS 98.11% lines / 83.85% branches）、`pnpm test:coverage`（252 files, 2439/2439 PASS, host 101 files PASS 98.36% lines / 87.62% branches）、`pnpm test:client:whole`（27/27 PASS）、`pnpm test:page`（real Chrome `dom-replay` PASS）
- 证据坐标: `tests/contracts/client-route-resolution.spec.mjs`（AST 扫描全部 `src/client/**/*.mjs` + `client/client.js` + 4 项负例 + 真实 loopback `/ui/` 前缀剥离反代 200 vs 404 实测）, `tests/contracts/cockpit-client.spec.mjs:385`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`
- 先红检查: `scanClientRoutes` 负例用例验证 `fetch('/bizsim/cases')`、`fetch('//evil.example/bizsim/workspace')`、`window.location.origin + '/bizsim/run-settings'`、`href: '/bizsim/final?run='` 均被 AST 守卫精准拦截；前缀反代用例实测根绝对 `new URL('/bizsim/workspace', documentBase)` 穿透 `/ui/` 返回 `404 proxy-prefix-bypass`
- 未执行的检查: none

## Deviation Register

- none: 按既定设计落地，全部 17 处路由转为文档相对路径并保持宿主路由兼容
