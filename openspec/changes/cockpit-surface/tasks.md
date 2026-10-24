# Tasks

## 1. Contract first

- [ ] 1.1 Red test: export `askOptions(ask, expanded, limit)` and
      `relativeTime(iso, locale, now)` from the bundle; cover three options with
      one recommended and one recorded, the no-recommendation copy, the fold past
      three, and a fixed-clock relative time in `zh`/`en` with the ISO kept on
      `title`.
- [ ] 1.2 Red test: the keyed chip title renders the 16px mark plus the
      dictionary label (`BizSim`, `案件`/`Cases`); the `Decision` table sits in an
      `overflow-x:auto` wrapper; both dictionaries keep parity.

## 2. Surface

- [ ] 2.1 Inject the token-only `bizsim-` stylesheet from `apply(ctx)`; no hex,
      no build step, hover/focus-visible, reduced motion.
- [ ] 2.2 Brief: header (mark + title + level + readiness Tag + relative time),
      filled hero with recommendation Tag and confidence meter, hairline crux and
      ask sections, sticky FINAL footer, readable loading/error/not_ready/legacy/
      degraded states.
- [ ] 2.3 Ask: labels and consequences, recommended/recorded Tags, explicit
      no-recommendation, fold past three, no answer control.
- [ ] 2.4 Cases: header count, phase dot + readiness Tag, relative updated time,
      state blocks, open button; same list language as the Brief.
- [ ] 2.5 `Decision` view: 16px inset, 720px column, scrollable wide table, same
      hero/section language.
- [ ] 2.6 Chip: 16px mark + localized label through the keyed title slot.
- [ ] 2.7 Dictionaries: the same new keys in `zh` and `en`.

## 3. Proof

- [ ] 3.1 `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [ ] 3.2 Live: light and dark at 390/575/920; hover/focus; reduced motion; 5+
      cases; docked/fullscreen/split/floating where the build exposes them.
- [ ] 3.3 Evidence README + screenshots; docs updated
      (`docs/design/40-cockpit.md`, `docs/design/45-cockpit-copy.md`); decision
      line if the token-only fallback proves durable.

## Delivery Record

- 外部行为: 右栏 Brief / Cases 与 Decision view 采用一套 token 化的 DSH 文档面板语言；Brief 显示 ask 的真实选项（推荐/已记录/折叠），时间改为本地化相对时间；chip 带 16px 标与本地化标题。
- 影响面: `packages/bizsim-pack/src/client/client.js`（视觉、组件、纯函数、字典），契约测试，`docs/design/40-cockpit.md`、`docs/design/45-cockpit-copy.md`；不改 run bundle、状态、路由、只读边界或 vendor。
- 实际跑了什么: 落修中（2026-10-25 开出 change 并通过 `pnpm openspec:check` 形状校验；实现与验证完成后更新为真实命令与数字）。
- 未执行的检查: 实现后待跑 `pnpm verify`、`pnpm test`、light/dark + 390/575/920 + hover/focus + reduced motion + 5+ cases 活体矩阵（收尾时更新）。

## Deviation Register

- none: 目前无偏差；落修时若有偏差在此登记。
