# Tasks

## 1. Terms gate (red first)

- [x] 1.1 Add a fixture test that fails on a live carrier containing `plugin product` and passes on the repository.
- [x] 1.2 Add `checks/terms.mjs` (retired list + registered ledger check), `checks/gates/terms.mjs`, and register it in `checks/gates/index.mjs`.
- [x] 1.3 Sweep the live carriers so the gate is green: README, AGENTS, CONTEXT-MAP, docs/CONTEXT, docs/00-index, guides 62/65/66/67, pack README, specs, manual generator.

## 2. Distribution contract page

- [x] 2.1 Add `tests/checks/distribution-contract.test.mjs` asserting six axes, an owner cell per axis, and the install triplet (red until the page exists).
- [x] 2.2 Write `docs/guides/68-distribution.md`; downgrade 67 to the plugin-publish contract and link both from AGENTS and `docs/00-index.md`.
- [x] 2.3 Replace `plugin product` / `product profile` in the specs and `docs/spec-trace.md`; rename the deployment requirement.

## 3. Manifest and install surface

- [x] 3.1 Make `checks/gates/pack.mjs` reject `bin` and an upper bound (red on the current manifest).
- [x] 3.2 Remove `bin` from `packages/bizsim-pack/package.json`; update `doctor`, `tag-smoke`, the manual generator and the README/62/66/67 commands.
- [x] 3.3 Let the run-local resolver discover the installed pack inside its `BSIM_PACK` branch; keep the `--which` branch names.

## 4. Delivery

- [x] 4.1 Run `pnpm verify` and `pnpm test`; record the commands and results.
- [x] 4.2 Add the decision line to `docs/decisions.md` (D93) and close the tasks.
- [x] 4.3 Archive the change after 2/3 and 3/3 land.

## Delivery Record

- 外部行为: 安装入口为 host-only（Plugins 页 / `dsh plugin`）；manifest 无 `bin`、`engines.dsh` 仅 floor；`terms` gate 生效；`docs/guides/68-distribution.md` 提供六轴表；manual 由同一 facts 模块渲染。
- 影响面: `distribution`/`deployment` spec、pack manifest、README/AGENTS/CONTEXT/CONTEXT-MAP/62/65/66/67/68、pack README、manual 生成器、pack/tag-manifest gate、doctor/tag-smoke、run 内 resolver。
- 实际跑了什么: `pnpm export-dist`（生成 0.3.0 手册）；`pnpm verify`（14 gates，terms 在归档前仍命中 4 条 pending spec）；`node --test tests/cli/setup.test.mjs tests/cli/uninstall.test.mjs tests/cli/resolver.test.mjs tests/checks/manual-facts.test.mjs tests/checks/install-surface.test.mjs tests/checks/tag-manifest.test.mjs tests/contracts/doc-contract.test.mjs`（43/49 起，逐条修到全绿）；`pnpm verify` 的 pack-install/profile-smoke 通过。
- 未执行的检查: 真模型 turn / 页面验收未跑；vendor 基线仍 rc.2（见 Deviation）。

## Deviation Register

- vendor 基线未升级：FAQ 26 以 rc.3 核验，本仓库钉 rc.2；升级 submodule 是 protected change 且需要网络，本轮所有 26 派生断言标注“FAQ baseline rc.3；本仓库钉 rc.2”，vendor bump 另开卡。落点：`docs/guides/65-release.md`、`68-distribution.md` 与 `vendor/MANIFEST.json` 的既有 pin。
