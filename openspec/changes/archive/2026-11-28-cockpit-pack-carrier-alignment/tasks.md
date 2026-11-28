# Tasks

## 1. Cockpit 规范、客户端 Bundle 与 Pack 载体对齐

- [x] 1.1 在 `tests/contracts/cockpit-client.spec.mjs`、`tests/contracts/readme-facts.spec.mjs`、`tests/lib/cockpit/retired-entry-carrier.e2e.mjs` 与 `tests/cli/surface.e2e.mjs` 中补齐先红契约断言（拒绝 `client.js` 暴露 `/bizsim/cases/new` / `onCreate` / `createNewCase`、拒绝全仓活跃载体中英文旧四标签或 `new-simulation` 文案、断言 Pack README / `export-dist.mjs` 统一入口与 `bsim setup [--home <dir>]` 用法签名）
- [x] 1.2 移除 `packages/bizsim-pack/src/client/registration.mjs` 中的 `onCreate` 死属性与旧注释、更新 `packages/bizsim-pack/src/client/surfaces/actions.mjs` 注释、在 `tools/build/client.mjs` 开启 `treeshake: true` 并执行 `pnpm build:client` 重编 `packages/bizsim-pack/client/client.js`
- [x] 1.3 更新 `packages/bizsim-pack/README.md`、`tools/release/export-dist.mjs`（并重生成 `_dist/安装手册.md`）与 `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`，验证 `openspec/changes/cockpit-pack-carrier-alignment/specs/cockpit/spec.md` 通过 `pnpm openspec:check`

## 2. Sighting

- [x] 2.1 Real entry: 运行 `bsim --help` 观察 `bsim setup [--home <dir>]`，加载编译后的 `packages/bizsim-pack/client/client.js` 验证注册 `dsh-bizsim-cases` 且不含 `/bizsim/cases/new`、`onCreate` 或 `createNewCase`
- [x] 2.2 Falsifier: 在未合入实现前实跑 4 项新断言均按预期报红，合入实现并执行 `pnpm build:client` 与 `export-dist` 后全部转绿

## Delivery Record

- 外部行为: `client/client.js` 彻底剔除 `/bizsim/cases/new`、`onCreate` 与 `createNewCase`；`bsim --help` 显示 `bsim setup [--home <dir>]`；`cockpit` 规范、Pack README 与 `_dist/安装手册.md` 统一对齐右侧栏 `BizSim Cockpit` 分段页 + 左侧栏 `Cases`（`dsh-bizsim-cases`）+ 会话内 `Decision` 视图
- 影响面: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `tools/build/client.mjs`, `tools/release/export-dist.mjs`, `checks/release/artifact-manifest.json`
- 验收面: L0
- 证据等级: accepted-contract consistency
- 实际跑了什么: `pnpm build:client`, `node tools/release/export-dist.mjs --allow-dirty`, `pnpm openspec:check`, `node --import ./checks/test/preload.mjs --test tests/contracts/client-modules.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/readme-facts.spec.mjs tests/contracts/cockpit-first-screen.spec.mjs tests/lib/cockpit/retired-entry-carrier.e2e.mjs tests/cli/surface.e2e.mjs tests/checks/release/manual-facts.test.mjs`, `pnpm typecheck`
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` :: `the cases page posts only bounded workspace paths and never scans a runs root`, `tests/contracts/readme-facts.spec.mjs` :: `the README keeps the port and first-screen facts honest`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs` :: `the retired entry has no live carrier`, `tests/cli/surface.e2e.mjs` :: `help lists every command`
- 先红检查: 实现前运行上述 4 条测试为 `0 pass, 4 fail`（`surface.e2e.mjs` 因 `bsim setup --home` 失败、`cockpit-client.spec.mjs` 因 `client.js` 含 `/bizsim/cases/new` 失败、`readme-facts.spec.mjs` 因 `packReadme` 缺 `Process`/`left sidebar has **Cases**` 失败、`retired-entry-carrier.e2e.mjs` 命中旧四标签与 `new-simulation` 文案），开启 `treeshake: true`、合入实现并执行 `pnpm build:client` + `export-dist` 后全绿
- 未执行的检查: `pnpm verify` 中的 `release`/`pack-artifact`/`pack-install` 与 `pnpm export-dist` 留待紧随的 `trace` 门禁修复合入后一次性重切 `_dist/` 并执行全量 `pnpm verify` + `pnpm test`

## Deviation Register

- none: 按既定范围执行，无偏离
