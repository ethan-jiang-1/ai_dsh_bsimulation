# Tasks

## 1. Contract first

- [x] 1.1 Red test: export `askOptions(ask, expanded, limit)` and
      `relativeTime(iso, locale, now)` from the bundle; cover three options with
      one recommended and one recorded, the no-recommendation copy, the fold past
      three, and a fixed-clock relative time in `zh`/`en` with the ISO kept on
      `title`.
- [x] 1.2 Red test: the keyed chip title renders the 16px mark plus the
      dictionary label (`BizSim`, `案件`/`Cases`); the `Decision` table sits in an
      `overflow-x:auto` wrapper; both dictionaries keep parity.

## 2. Surface

- [x] 2.1 Inject the token-only `bizsim-` stylesheet from `apply(ctx)`; no hex,
      no build step, hover/focus-visible, reduced motion.
- [x] 2.2 Brief: header (mark + title + level + readiness Tag + relative time),
      filled hero with recommendation Tag and confidence meter, hairline crux and
      ask sections, sticky FINAL footer, readable loading/error/not_ready/legacy/
      degraded states.
- [x] 2.3 Ask: labels and consequences, recommended/recorded Tags, explicit
      no-recommendation, fold past three, no answer control.
- [x] 2.4 Cases: header count, phase dot + readiness Tag, relative updated time,
      state blocks, open button; same list language as the Brief.
- [x] 2.5 `Decision` view: 16px inset, 720px column, scrollable wide table, same
      hero/section language.
- [x] 2.6 Chip: 16px mark + localized label through the keyed title slot.
- [x] 2.7 Dictionaries: the same new keys in `zh` and `en`.

## 3. Proof

- [x] 3.1 `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [x] 3.2 Live: light and dark at 390/575/920; hover/focus; reduced motion; 5+
      cases; docked/fullscreen/split/floating where the build exposes them.
- [x] 3.3 Evidence README + screenshots; docs updated
      (`docs/design/40-cockpit.md`, `docs/design/45-cockpit-copy.md`); decision
      line if the token-only fallback proves durable.

## Delivery Record

- 外部行为: 右栏 Brief / Cases 与 Decision view 采用一套 token 化的 DSH 文档面板语言（38px header + hairline + 16px inset + 720px 列）；Brief 显示 ask 的真实选项（推荐/已记录/无推荐文案/超过 3 个折叠），时间改为本地化相对时间（ISO 保留在 `title`）；chip 带 16px 标与本地化标题；Decision view 有 inset/720 列，宽表在自己的 wrapper 里滚动；loading/error/not_ready/legacy/degraded 均为可读状态块。
- 影响面: `packages/bizsim-pack/src/client/client.js`（样式、组件、纯函数、字典），`tests/contracts/cockpit-surface.test.mjs`（新增 6 项），`tests/contracts/cockpit-client.test.mjs`（chip 元素），`docs/design/40-cockpit.md`、`docs/design/45-cockpit-copy.md`、`_backlog/_archive/research/evidence/2026-10-25-cockpit-surface/`；不改 run bundle、状态、路由、只读边界或 vendor。
- 实际跑了什么: `pnpm verify`（9 gates PASS）、`pnpm test`（396 pass / 0 fail）、`pnpm test:coverage`（95.71% lines / 80.51% branches / 95.94% functions）、`pnpm openspec:check` PASS。活体（3110 + CDP）：light/dark × 390/575/920 的 Cases 与 Brief；Decision view 1280/390；5 个案件；docked/fullscreen/split；hover 背景 35,35,36 → 44,44,46；键盘 focus 2px brand outline；`prefers-reduced-motion` 下 skeleton `animation-name: none`；所有尺寸 `overflowX: 0`；最终运行 0 console errors。
- 未执行的检查: 没有可用的 5+ option ask，折叠逻辑由 `askOptions` keyless 测试覆盖；floating 面板在当前 build 无入口（无 in-app affordance，headless 不能拖拽），未验；真实模型运行与 publish 不在此 change 范围内。

## Deviation Register

- none: 无偏差。唯一环境动作是给 dev workspace store 注册了既有 run `runs/case-acme-2` 以做 5 案件矩阵（gitignored 的 dev home，非产品写入），已记在证据 README。
