# Tasks

## 1. RED Test & Implementation

- [x] 1.1 Add `buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios` to `tests/contracts/cockpit-studio.spec.mjs` and confirm RED before editing `src/`.
- [x] 1.2 Add `stripInlineMarkdown`, `deriveBasisLabel`, and localized scenario delta extraction in `packages/bizsim-pack/src/cockpit/studio.mjs`.

## 2. Sighting

- [x] 2.1 Real entry: canonical 13-column Basis returns non-empty `items[].label`, Chinese `关键差异` populates `delta`, and `outputs`/`delta` contain no dangling `**`.
- [x] 2.2 Falsifier: revert `studio.mjs`; `cockpit-studio.spec.mjs` fails RED (`pnpm backlog:prove-red`).

## Delivery Record

- 外部行为: `buildStudioDetail` 在规范 13 列 Basis 缺失显式 `label`/`title` 时由 `value`/`unit`/`time_scope`/`role`/`basis_id` 派生态可读非空 `label`（显式值仍优先），并识别中文 `关键差异`/`差异`/`vs_base` 情景列且在长度截断前剥离成对行内 Markdown 语法。
- 影响面: `packages/bizsim-pack/src/cockpit/studio.mjs`, `tests/contracts/cockpit-studio.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/contracts/cockpit-studio.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs tests/checks/gates/document-only.test.mjs && pnpm typecheck` -> 44/44 pass + typecheck PASS
- 证据坐标: `tests/contracts/cockpit-studio.spec.mjs :: buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios`
- 先红检查: `node --test --test-name-pattern="buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios" tests/contracts/cockpit-studio.spec.mjs` -> FAIL (`every basis item must carry non-empty label`)
- 未执行的检查: `pnpm verify` 与全量 `pnpm test` 将于全部 bug 收口后统一执行

## Deviation Register

- none: self-contained projection normalization in `src/cockpit/studio.mjs` | no deviation
