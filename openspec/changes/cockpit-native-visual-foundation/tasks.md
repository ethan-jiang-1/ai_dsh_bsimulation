# Tasks: cockpit-native-visual-foundation (1/3)

## 1. Visual Foundation, Primitives Adapter & Native Document Preview

- [ ] 1.1 Red tests first: update `tests/contracts/client-modules.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, and `tests/contracts/cockpit-client.spec.mjs` for shell-static `ui-primitives` fallback, token hierarchy (`--dsw-alias-state-error-primary`, `0.5px`, `--dsw-radius-*`), `sessionFileAddress` + `openResource`, Start-page `icon`, and `conversation.hero.brand.mark`; confirm RED before editing `src/client/`.
- [ ] 1.2 Implement `dsh-primitives.mjs` under `packages/bizsim-pack/src/client/`, register in `tools/build/client.mjs` (`ORDER` + shell-static `require`), fix `style.mjs` + `shell.mjs`, upgrade `helpers.mjs`, `primitives.mjs`, `surfaces/{brief,process,cases,settings}.mjs`, `registration.mjs`, `index.mjs`, and bilingual `dictionaries-{zh,en}.mjs`; run `pnpm build:client`.
- [ ] 1.3 Update `packages/bizsim-pack/src/client/README.md`, `docs/decisions.md` (D57), `docs/design/40-cockpit.md`, and `docs/spec-trace.md`; verify `pnpm openspec:check && pnpm test && pnpm verify`.

## 2. Sighting

- [ ] 2.1 Real entry: inspect rendered HTML/CSS and/or run `probes/e2e/page-replay.mjs` / `probes/e2e/dom-replay.mjs` inside isolated `DSH_HOME=runtime/harness-home` confirming red `No-go`, hairline borders, Start-page compass icon, Hero compass mark, and document preview invocation.
- [ ] 2.2 Falsifier: temporarily reintroduce `--dsw-alias-label-error` or omit `guide[0].icon`, run contract tests to prove RED, then restore and confirm GREEN.

## Delivery Record

- 外部行为: 拟落地视觉令牌修复、`ui-primitives` 薄适配与原生 `ui-sidebar-documentpreview` / Hero 品牌标（进行中）
- 影响面: `packages/bizsim-pack/src/client/`（进行中）
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not collected
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: full suite pending implementation

## Deviation Register

- none: scoped to Change 1/3 visual foundation without altering 4-tab layout or host files
