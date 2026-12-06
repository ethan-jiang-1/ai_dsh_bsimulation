# Tasks

## 1. Settings action CSS cascade fix

- [x] 1.1 Write red regression test `tests/contracts/dsh-whole-client.vitest.ts :: hides settings.action Open configuration file button inside real ui-slots wrapper without hiding general settings` (with `settings/describe` returning `hasDocument: true`) and confirm it fails RED (`expected 'block' to be 'none'`).
- [x] 1.2 Fix `[data-slot="settings.action"] > * { display: none; }` in `packages/bizsim-pack/src/client/shell.mjs`, strengthen `tests/contracts/cockpit-surface.spec.mjs`, and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Record reverse-patch red→green evidence on `BUG-595-settings-action-inline-display-not-hidden`.

## 2. Sighting

- [x] 2.1 Real entry: 66-plugin real DSH Web runtime (`TestClient.start` + `SettingsRoot` + `SettingsDocumentAction` with `hasDocument: true`) opens the Settings modal; `[data-slot="settings.action"]` has inline `display: contents`, its child computes `display: none`, and `>= 3` `settings.general.item` rows remain visible.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-595-settings-action-inline-display-not-hidden` applies the reverse patch to `packages/bizsim-pack/src/client/shell.mjs` in a throwaway worktree, observes RED (`expected 'block' to be 'none'`), then observes GREEN on HEAD.

## Delivery Record

- 外部行为: 设置弹窗右上角「打开配置文件 / Open configuration file」按钮在真实 DSH `ui-slots` 内联 `display: contents` 外壳下被可靠隐藏，其余通用设置项不受影响。
- 影响面: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface.spec.mjs`, `checks/test/whole-client.vitest.config.ts`, `_backlog/bugs/BUG-595-settings-action-inline-display-not-hidden.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: browser CSS cascade overridden by host inline `style="display: contents;"` on `[data-slot]` outlet wrapper
- 选层理由: 静态正则测试（`cockpit-surface.spec.mjs`）看不见宿主 `scoped-slots.tsx` 注入的内联 `display: contents`，而 66 插件真实运行时（`dsh-whole-client.vitest.ts`）直接渲染真实 `SettingsRoot` + `ui-slots` 并计算 `getComputedStyle`，是看见该失败类的最低确定性层。
- 台阶: 4
- 实际跑了什么: `pnpm build:client`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-surface.spec.mjs`, `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "hides settings.action Open configuration file button inside real ui-slots wrapper without hiding general settings" tests/contracts/dsh-whole-client.vitest.ts`, `pnpm backlog:prove-red BUG-595-settings-action-inline-display-not-hidden`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts :: hides settings.action Open configuration file button inside real ui-slots wrapper without hiding general settings`, `tests/contracts/cockpit-surface.spec.mjs`
- 先红检查: 修复前执行上述 Vitest 用例报 `AssertionError: expected 'block' to be 'none'`；修复后同用例 `1 passed`。
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants`, `pnpm test:page`, `pnpm verify`（将在本批 5 个缺陷修复全部完成后统一跑全量门禁与基线结算）

## Deviation Register

- `checks/test/whole-client.vitest.config.ts`: `pnpm backlog:prove-red` symlinks `vendor/dsh` inside throwaway worktrees; added `fs.realpathSync` + `server.fs.allow` so `.vitest.ts` regressions run reliably in worktrees.
