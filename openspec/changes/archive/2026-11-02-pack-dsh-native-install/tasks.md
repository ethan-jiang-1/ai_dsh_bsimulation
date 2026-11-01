# Tasks

## 1. Host-native install surface

- [x] 1.1 `tests/checks/install-surface.test.mjs`: README opens with the three commands, no `bsim` before them, setup marked optional, Discover steps present (red first)
- [x] 1.2 `packages/bizsim-pack/README.md`: replace the product-install section with the three-command flow, the Discover steps, and the optional `bsim setup`
- [x] 1.3 `checks/release/export-dist.mjs`: the manual's §2 follows the same shape, rendered from `manual-facts.mjs`; regenerate `_dist/安装手册.md`

## 2. Market entry

- [x] 2.1 `checks/release/market-index.mjs`: inline icon, `metadata.category/labels/sortKeys`, `--registry`, default output `market-index.json`
- [x] 2.2 `pnpm market:index` script; `checks/gates/release.mjs` accepts an absent index and checks a present one against the manifest
- [x] 2.3 `tests/checks/market-index.test.mjs`: icon/metadata assertions and the committed-file consistency case, validated by the pinned host parser

## 3. Manifest shape

- [x] 3.1 `main` added; `checks/gates/pack.mjs` asserts it
- [x] 3.2 Peer consolidation recorded as a separate item on the source card (lockfile churn), not done here

## 4. Docs, trace, closeout

- [x] 4.1 `docs/guides/65-release.md`: the publish → index → host procedure; `docs/guides/66-standalone.md`: setup optional in the install path
- [x] 4.2 `docs/spec-trace.md` gains one row per new `distribution` requirement
- [x] 4.3 `pnpm openspec:check`, `pnpm verify`, `pnpm test`, `pnpm export-dist`; Delivery Record filled with what ran

## Delivery Record

- 外部行为: pack README 与生成手册的安装节改为三行 DSH 命令（建 profile → `dsh plugin add` → `dsh --profile`），`bsim setup` 标为可选，并补上 Discover 索引源步骤；`market-index.mjs` 生成带内联图标、分类/标签/排序键与可选 registry 的 format-1 索引，`pnpm market:index` 落仓库根；`pnpm verify` 在索引存在时校验它与 manifest 的 name/version/engines 一致，缺省则放行；manifest 增加 `main`。
- 影响面: `packages/bizsim-pack/README.md`、`packages/bizsim-pack/package.json`（`main`）、`checks/release/market-index.mjs`、`checks/release/export-dist.mjs`、`checks/gates/pack.mjs`、`checks/gates/release.mjs`、`package.json`（`market:index`）、`docs/guides/65-release.md`、`docs/guides/66-standalone.md`、`_dist/安装手册.md`、`tests/checks/market-index.test.mjs`、新 `tests/checks/install-surface.test.mjs`。
- 实际跑了什么: 生成索引并用 pinned host `parseMarketIndex`（source via tsx）校验通过、`marketInstallTarget` 返回 `dsh-bizsim-pack@0.3.0`；`pnpm export-dist` 重生成手册；`pnpm verify` 13 gates PASS；`pnpm test` 822 pass（首次全量有 1 次 cockpit 并发用例 flaky，单跑与重跑均通过）。
- 未执行的检查: 真实 `npm publish` 与索引托管（无凭据/需公网）；Windows/Linux 未跑；peer 收敛未做（见 Deviation）。
- Active triggers: 与发布面无关，T-001…T-023 均不触发。

## Deviation Register

- 本轮**不做** peer 收敛：把 17 条按包 peer 改成一条 `@deepseek-ai/dsh` 会触发工作区 lockfile 整体重解析（实测约 1 万行），而 `engines.dsh` 已是准入权威。依据：design D-D；落在源卡 `2026-11-02-dsh-native-install` 的独立条目。
- 索引文件**不预提交**：索引列出未发布版本会让 Discover 给出装不上的卡片。依据：design D-A；发布步骤在 `docs/guides/65-release.md`。
