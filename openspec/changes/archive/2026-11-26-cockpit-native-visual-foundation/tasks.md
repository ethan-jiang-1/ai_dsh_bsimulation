# Tasks: cockpit-native-visual-foundation (1/3)

## 1. Visual Foundation, Primitives Adapter & Native Document Preview

- [x] 1.1 Red tests first: update `tests/contracts/client-modules.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, and `tests/contracts/cockpit-client.spec.mjs` for shell-static `ui-primitives` fallback, token hierarchy (`--dsw-alias-state-error-primary`, `0.5px`, `--dsw-radius-*`), `sessionFileAddress` + `openResource`, Start-page `icon`, and `conversation.hero.brand.mark`; confirm RED before editing `src/client/`.
- [x] 1.2 Implement `dsh-primitives.mjs` under `packages/bizsim-pack/src/client/`, register in `tools/build/client.mjs` (`ORDER` + shell-static `require`), fix `style.mjs` + `shell.mjs`, upgrade `helpers.mjs`, `primitives.mjs`, `surfaces/{brief,process,cases,settings}.mjs`, `registration.mjs`, `index.mjs`, and bilingual `dictionaries-{zh,en}.mjs`; run `pnpm build:client`.
- [x] 1.3 Update `packages/bizsim-pack/src/client/README.md`, `docs/decisions.md` (D57), and `docs/design/40-cockpit.md`; sync `docs/spec-trace.md` at archive; verify `pnpm openspec:check`, `pnpm typecheck`, `pnpm test:census`, contract suites, and `pnpm test`.

## 2. Sighting

- [x] 2.1 Real entry: ran `node probes/e2e/dom-replay.mjs --locale zh --out runtime/e2e/dom/change1-zh.png` rendering real Chrome DOM + SettingsEntry with zero undefined/leaked keys (`runtime/e2e/dom/report.json`).
- [x] 2.2 Falsifier: temporarily reintroduced `--dsw-alias-label-error` on `.bsim-tag--danger` in `packages/bizsim-pack/src/client/shell.mjs`; `node --test tests/contracts/cockpit-surface.spec.mjs` failed on `broken error token must not regress`; restored and verified GREEN.

## Delivery Record

- 外部行为: 修复 `--dsw-alias-label-error` 断令牌并对齐 `0.5px`/`--dsw-radius-*` 与 `color-mix` 错误柔底，通过 `dsh-primitives.mjs` 安全适配 React `forwardRef`/`memo` 与函数形式 DSH `ui-primitives` 并提供完整回退，`FINAL.md` 与主要产物在绑定会话中（含 `Brief`、`DecisionView`、`Process`）通过原生 `ui-sidebar-documentpreview` 分屏打开（保留 `/bizsim/final` 降级），Start 页卡片与 `conversation.hero.brand.mark` 补齐 `BizSimMark` 图标。
- 影响面: `tools/build/client.mjs`, `packages/bizsim-pack/src/client/`, `docs/decisions.md`, `docs/design/40-cockpit.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `tests/contracts/client-modules.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`
- 验收面: L0, L1
- 证据等级: deterministic test, controlled observation
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck` (PASS), `pnpm test:census` (PASS), `pnpm openspec:check` (PASS), `node --test tests/contracts/{client-modules,cockpit-surface,cockpit-client,cockpit-documents,cockpit-shell,cockpit-settings-client}.spec.mjs` (95/95 PASS), `node probes/e2e/dom-replay.mjs --locale zh --out runtime/e2e/dom/change1-zh.png` (PASS, zero undefined/leaked keys), `pnpm test:spec` (85 files: 760/761 PASS, 唯一环境失败 `host-credentials.spec.mjs:139` 在 `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY` 下通过), 以及 `pnpm export-dist` 后执行 `pnpm verify` (21/21 gates PASS).
- 证据坐标: `runtime/e2e/dom/change1-zh.png`, `tests/contracts/client-modules.spec.mjs#L52-L90`, `tests/contracts/cockpit-surface.spec.mjs#L107-L129`, `tests/contracts/cockpit-client.spec.mjs#L1657-L1834`, `pnpm typecheck`
- 先红检查: 实现前实跑 `node --test tests/contracts/client-modules.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs` 共 7 个新断言失败（退出码 1）；归档前在 `shell.mjs` 回退 `--dsw-alias-label-error` 触发 `cockpit-surface.spec.mjs` 红灯并在恢复后转绿；复核修复阶段追加 `React.forwardRef`/`React.memo` 宿主适配与 `DecisionView` 链路断言并实跑转绿。
- 未执行的检查: `pnpm test:mutants --record-baseline` 将在 Changes 1-3 全部客户端包收口交付阶段执行并记录；`dom-replay.mjs --locale en` 的既有用例 `checks.copy` 查找无连字符 `'No go'`（`dictionaries-en.mjs` 为 `'No-go'`）属于探索脚手架既有差异。

## Deviation Register

- none: scoped to Change 1/3 visual foundation without altering 4-tab layout or host files
