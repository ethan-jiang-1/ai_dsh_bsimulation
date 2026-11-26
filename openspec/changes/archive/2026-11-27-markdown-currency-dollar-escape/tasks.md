# Tasks

## 1. Escape currency dollar signs in DshMarkdown host handoff

- [x] 1.1 Write red test `DshMarkdown preserves currency dollar signs without hijacking prose bolding` in `tests/contracts/cockpit-client.spec.mjs`
- [x] 1.2 Implement `escapeCurrencyDollars` and wire it into `DshMarkdown` in `packages/bizsim-pack/src/client/dsh-primitives.mjs`, then rebuild `client.js`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`) and add `docs/spec-trace.md` row on archive closeout

## 2. Sighting

- [x] 2.1 Real entry: brief call reasons containing `$12k/mo` alongside `$50k` or `$k=0.05$` render through host `MarkdownText` with escaped currency dollars and intact bolding
- [x] 2.2 Falsifier: revert via `pnpm backlog:prove-red BUG-286-markdown-currency-dollar-triggers-katex` and verify RED then GREEN

## Delivery Record

- 外部行为: `DshMarkdown` 向宿主 `PRIMITIVES.MarkdownText` 传递正文时，自动将代码块、行内代码、`$$...$$` 公式及已转义 `\$` 之外的货币前缀 `$[0-9]` 转义为 `\$`，防止 KaTeX 误配对吞掉美元符号与加粗格式；无宿主回退 `<p>` 保持原样显示。
- 影响面: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs`
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` (`DshMarkdown preserves currency dollar signs without hijacking prose bolding`)
- 先红检查: RED observed (`$12k/mo` unescaped), re-verified via `pnpm backlog:prove-red BUG-286-markdown-currency-dollar-triggers-katex`
- 未执行的检查: none (L0 host markdown handoff boundary)

## Deviation Register

- none: single boundary transformation in `DshMarkdown` when delegating to `PRIMITIVES.MarkdownText`.
