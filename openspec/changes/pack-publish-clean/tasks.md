# Tasks

## 1. Publish-clean manifest

- [x] 1.1 Red: `tests/checks/manual-facts.test.mjs` and the pack gate pin the manifest facts; `npm publish --dry-run` is the manual check
- [x] 1.2 `packages/bizsim-pack/package.json`: drop `private`, add `author`/`keywords`/user-facing `description`, npm-style `bin`, floor-only `engines.dsh`, ship `CHANGELOG.md`
- [x] 1.3 `packages/bizsim-pack/CHANGELOG.md` records 0.3.0 (ownership, uninstall, publishable manifest, web-only)

## 2. One fact source and an artifact digest

- [x] 2.1 `checks/release/manual-facts.mjs` owns name/version/tarball/engines/baseline/date/digest/profile/port
- [x] 2.2 `checks/release/export-dist.mjs` renders the template from those facts and writes the `SHA-256` row
- [x] 2.3 `checks/gates/release.mjs` requires the row and recomputes the digest when the tarball is present
- [x] 2.4 `tests/checks/manual-facts.test.mjs`: manual repeats every fact, digest matches the tarball, template hardcodes neither profile nor port

## 3. Market index

- [x] 3.1 `checks/release/market-index.mjs` builds the format-1 document and refuses a missing `engines.dsh` or a non-integer publish time
- [x] 3.2 `tests/checks/market-index.test.mjs` validates the generated document with the pinned host's `parseMarketIndex` (source via `tsx`) and asserts `name@version`
- [x] 3.3 `npm publish --dry-run` inspected by hand: no auto-corrected fields

## 4. Docs, trace, closeout

- [x] 4.1 `docs/guides/65-release.md` (four manual rows, facts source, publish → index → host procedure) and `docs/guides/67-dsh-pack-conformance.md` (floor range, new proofs)
- [x] 4.2 `packages/bizsim-pack/README.md` opens with the seven-question plugin card; limits say web-only
- [x] 4.3 `docs/spec-trace.md` gains one row per new `distribution` requirement
- [x] 4.4 `pnpm openspec:check`, `pnpm verify`, `pnpm test`, `pnpm export-dist`; Delivery Record filled with what actually ran

## Delivery Record

- 外部行为: pack manifest 可发布（无 `private`、有 `author`/`keywords`/用户语言 `description`/npm 形态 `bin`、`engines.dsh` 只写下界）、tarball 内含 `CHANGELOG.md`；`pnpm export-dist` 从单一事实源渲染手册并写入 `SHA-256` 行，`pnpm verify` 在 tarball 存在时复算比对；`checks/release/market-index.mjs` 生成 format-1 索引，缺 `engines.dsh` 或非法时间戳即拒绝。
- 影响面: `packages/bizsim-pack/package.json`、新 `CHANGELOG.md`、`packages/bizsim-pack/README.md`、新 `checks/release/manual-facts.mjs`、`checks/release/export-dist.mjs`、新 `checks/release/market-index.mjs`、`checks/gates/release.mjs`、`docs/guides/65-release.md`、`docs/guides/67-dsh-pack-conformance.md`、`_dist/安装手册.md`（生成物）、新 `tests/checks/{manual-facts,market-index}.test.mjs`。
- 实际跑了什么: 生成索引 → 用 pinned host `parseMarketIndex`（source via tsx）校验通过，`marketInstallTarget` 返回 `dsh-bizsim-pack@0.3.0`；`tests/checks/market-index.test.mjs` 5 pass；`tests/checks/manual-facts.test.mjs` 3 pass；`pnpm export-dist` 重生成手册（含 SHA-256 行）；`pnpm verify` 13 gates PASS；`pnpm test` 817 pass。真实 pinned CLI（隔离 home）装上重打后的 tarball：roster 含 `dsh-bizsim-pack`、`CHANGELOG.md` 随包安装、启动返回 401。
- 未执行的检查: 真实 `npm publish`（无 registry 凭据；属人的一步，见 `docs/guides/65-release.md`）；market index 未托管到公网（同上）；Windows/Linux 未跑。`npm publish --dry-run` 已跑，无 auto-corrected 警告。
- Active triggers: 与 change 1 相同——`_backlog/triggers.md` 的活跃项都是产品范围（finance preset、UI、Monte Carlo、非 BP 输入等），与本 change 的制品/发布面无关，无一触发。

## Deviation Register

- `_dist/` 不新增 `SHA256SUMS`/`CHANGELOG.md` 文件（卡里原写“四件”）：`_dist/` 只允许一个被跟踪文件（`AGENTS.md`、`docs/guides/65`、release gate 三处一致）。改为手册内的 `SHA-256` 行 + 包内 `CHANGELOG.md`，验证能力不减。依据记录在 design D-B/D-C。
- 索引的自校放在测试而非生成器：子模块的 `lib/` 构建产物不被 git 跟踪，生成器直接 import 会在 fresh clone 上断掉。测试用 `tsx` 读宿主 **source**。依据 design D-D。
- 上一轮 gap-audit 的 P2「去掉 `engines.node`」作废：`checks/gates/hygiene.mjs` 与 `release/tag-manifest.mjs` 都要求它。记录在 issue 的已定决策表。
