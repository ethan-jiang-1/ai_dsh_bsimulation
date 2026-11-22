# Tasks

## 1. Lock the card state

- [x] 1.1 Red: `tests/contracts/cockpit-client.spec.mjs` :: `a malformed case row renders its error and does not offer a failing open`
- [x] 1.2 Add `cases.unreadable` and `cases.unreadableHint` in `zh` and `en`
- [x] 1.3 Render the unreadable branch in `CaseCard`; disable Open and guard the `open` closure
- [x] 1.4 `pnpm build:client`; update `checks/test/suite-census.json`
- [x] 1.5 Add the `docs/spec-trace.md` row before the archive (the requirement merges then)

## 2. Sighting

- [x] 2.1 Real entry: the Cases page on a workspace with a `state.json` of `{` shows the
  unreadable card with a disabled Open; a readable sibling is unchanged
- [x] 2.2 Falsifier: remove the `row.error` branch; the named client case goes red and the
  card renders as a normal unstarted case

## Delivery Record

- 外部行为: a case row whose bundle cannot be read renders a localized unreadable card with a disabled Open and the raw diagnostic as a detail; readable, legacy, and not-ready rows keep their phase, readiness, and Open.
- 影响面: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：坏 row 的卡片只显示 `— / — / 未就绪`，Open 可用，点击才暴露原始路径；修复后：卡片显示 `cases.unreadableHint`（原始解析文本只在 `title`），Open 禁用且 `open` 闭包短路，正常 row 仍显示 phase/readiness/Open。定向 client+cockpit 六个 suite 124/124；`pnpm test` 全 lane 除两条 release-record 用例外绿（重切随后）；`build:client` 重建 `client.js`。
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` :: `a malformed case row renders its error and does not offer a failing open`
- 先红检查: the unreadable card renders as a normal unstarted case and Open is enabled
- 未执行的检查: J16 page observation (controlled observation; the card is covered deterministically)

## Deviation Register

- none: no deviation
