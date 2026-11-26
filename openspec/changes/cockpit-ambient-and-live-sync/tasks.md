# Tasks: cockpit-ambient-and-live-sync (3/3)

## 1. Ambient Slots, Native Commands, One-Shot Auto-Open & Event Sync

- [ ] 1.1 Red tests first: update `tests/contracts/cockpit-client.spec.mjs` and `tests/contracts/cockpit-surface.spec.mjs` for 5 ambient slots + non-BizSim `return null`, optional `ctx.inject` (`/bizsim`, `/pace`, shortcuts) + minimal host resilience, Composer quick-pace menu, strict one-shot `sidebarRight.mounted` auto-open, `workspaceFiles.changes`/`connection/reset` projection invalidation, and `subagentchat` read-only link; confirm RED before editing `src/client/`.
- [ ] 1.2 Implement ambient perception module and optional enhancements module in `packages/bizsim-pack/src/client/`, extend `store.mjs`, `surfaces/settings.mjs`, `surfaces/process.mjs`, `registration.mjs`, `shell.mjs`, `dictionaries-zh.mjs`, `dictionaries-en.mjs`, `index.mjs`, and `tools/build/client.mjs`; run `pnpm build:client`.
- [ ] 1.3 Update `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, and sync `docs/spec-trace.md` at archive; run full `pnpm typecheck`, `pnpm test:census`, `pnpm openspec:check`, `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm test:mutants`, and `pnpm verify`.

## 2. Sighting

- [ ] 2.1 Real entry: run `dom-replay.mjs --locale zh`, isolated `dsh-page.mjs` in light mode and dark-mode screenshot check under `DSH_HOME=runtime/harness-home`, verifying red `No-go`, Start icons + descriptions, left `Cases` hub, right `SegmentedTabs`, ambient perception strips, and non-BizSim silence.
- [ ] 2.2 Falsifier: temporarily drop the non-BizSim `no-case` silence guard in `SessionHeaderChip` and confirm `tests/contracts/cockpit-client.spec.mjs` fails RED; restore and verify GREEN.

## Delivery Record

- 外部行为: 待实现
- 影响面: `tools/build/client.mjs`, `packages/bizsim-pack/src/client/`, `docs/design/40-cockpit.md`, `tests/contracts/`
- 验收面: L0, L1
- 证据等级: deterministic test, controlled observation
- 实际跑了什么: 待运行
- 证据坐标: 待补充
- 先红检查: 待运行
- 未执行的检查: none

## Deviation Register

- none: scoped to Change 3/3 additive enhancements without modifying host files or bypasses
