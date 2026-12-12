# Proposal: handoff-cold-start-evidence

## Why

L1 接手体检（视角 A，`01e150f9`）把三处"要猜一次才能继续"的缺口列为交接成本：

1. `pnpm bootstrap` 被称为 fresh-clone 的单命令，但 `tools/dev/bootstrap.ts` 只探测 `node_modules`、pack `lib/`、vendor Web，不探测 `vendor/dsh` 子模块；冷克隆的 `pnpm install` 会先因 `workspace:*` 失败，错误不点名子模块。其步骤模型也只表达 `pnpm <script>`，写不出 `git submodule update` 或 `pnpm --dir vendor/dsh install`；顺序还与 CI 相反（bootstrap 先 root install，CI 要求 vendored install 在前，`BUG-715`）。
2. `probes/e2e/dsh-page.ts` 已把真实页面断言写成 `dsh-page-report.json`，但没有消费者；`README.md` 与 `docs/engineering/evaluation.md` 的 L1 证据只能以散文声明。证据不成物、无新鲜度、无宿主基线，release act（`pnpm handoff` / `release:preflight`）也不读它。
3. `README.md` 声称"clean clone 用 `pnpm export-dist` 复现同一 digest"，但 `tools/release/export-dist.ts` 只有写盘路径；CI 不验证这条声称。

## 可观察断言

- 入口: `pnpm bootstrap --check`（源码树首跑计划）、`pnpm test:page:dsh` + `pnpm release:page-evidence`（真页面证据）、`pnpm handoff`（交接裁决）、`pnpm export-dist -- --check`（tarball 复现）。
- 看到: 缺子模块的树上，bootstrap 计划第一行是 `git submodule update --init --recursive`，且 vendored 依赖安装排在 root install 之前；页面探针写出一份带 `version`/宿主基线/实测宿主版本/时间戳的 `runtime/reports/e2e/page-evidence.json`，`release:page-evidence` 与 `pnpm handoff` 对缺失、失败、过期、宿主不符分别报具名错误；`export-dist -- --check` 在临时目录打包并逐字段比对 tag 记录，不写 `_dist/` 或 tracked manifest。
- 反例: 把 `readBootstrapState` 的 `submodule` 探测删掉，或把 `pageEvidenceProblems` 的 `ok`/基线分支短路，或让 `export-dist --check` 改写 tracked manifest——对应 `tests/checks/dev/bootstrap.test.ts`、`tests/checks/release/page-evidence.test.ts`、`tests/checks/release/handoff.test.ts`、`tests/checks/release/export-dist.test.ts` 立即变红。

## What Changes

- `tools/dev/bootstrap.ts`：`BootstrapState` 增加 `submodule` 与 `vendorDeps`；步骤模型改为可执行 argv（`pnpm`/`git`/`pnpm --dir`）；顺序改为 submodule → vendored install → root install → pack build → vendor build → `verify:fast`；`--check` 打印同一计划。
- `tests/checks/dev/bootstrap.test.ts`：覆盖缺子模块、缺 vendor 依赖、暖树、单缺 pack/vendor Web 五类计划。
- 新增 `checks/release/page-evidence.ts`：`pageEvidenceProblems(record, { baseline, now, maxAgeDays })` 的纯判定 + 只读 CLI（`--check [--evidence <path>] [--max-age-days N]`）；默认读 `runtime/reports/e2e/page-evidence.json`。
- `probes/e2e/dsh-page.ts`：summary 增加 `version: 1` 与 `host: { baseline, version, dsh }`（`version` 来自实测 `dsh --version`），并写 canonical evidence 文件（`--evidence` 可覆盖）；开跑前清除旧 evidence，崩溃不会留下上一轮的新鲜记录。
- `tools/release/handoff.ts` + `checks/release/handoff.ts`：handoff verdict 读取页面证据，缺失/失败/过期/基线不符并入 `errors`；成功时打印 `evidence` 行。
- `checks/release/preflight.ts`：增加 `page-evidence` 步骤（在 `verify` 之前 fail-fast）。
- `tools/release/export-dist.ts`：新增 `--check`，只打包到临时目录，复用 `artifactManifestFor` + `taggedArtifactProblems` 比对 tag 记录与工作树记录；不写 `_dist/` 与 tracked manifest。
- `package.json`：新增 `release:page-evidence` 脚本；`export-dist` 沿用现有脚本配 `-- --check`。
- CI：`keyless` 在 `build:pack` 后跑 `pnpm export-dist -- --check`；`dsh-page` 在上传证据后跑 `pnpm release:page-evidence`。
- 文档：`checks/README.md`（新 verdict 模块）、`docs/distribution/release.md`（handoff 五事实 + 复现检查）、`docs/engineering/evaluation.md`（L1 证据落物）、`docs/engineering/dev-environment.md`（bootstrap 顺序与子模块）、`README.md`（提交/交接路径）。
- 明确不做：不改 `vendor/dsh`；不动 `packages/bizsim-pack` 运行态代码；不新增 `GATE_LIST` 门禁；不引入第三方依赖；不把本地 `runtime/` 变成 `pnpm verify` 的输入；不收集 L4 人走查（`T-023`）。

## Capabilities

### New Capabilities

- none: 纯仓内工具、证据与 CI 接线，无新增产品能力。

### Modified Capabilities

- none: `skip_specs` —— 产品可观察行为零变化；`handoff`/`preflight`/`bootstrap` 是仓库 release act 与开发入口，不属于 `openspec/specs/` 的产品契约。

## Impact

- Owner files: `tools/dev/bootstrap.ts`、`tests/checks/dev/bootstrap.test.ts`、`checks/release/page-evidence.ts`、`tests/checks/release/page-evidence.test.ts`、`checks/release/handoff.ts`、`tests/checks/release/handoff.test.ts`、`tools/release/handoff.ts`、`checks/release/preflight.ts`、`checks/release/tag-artifact.ts`、`tools/release/export-dist.ts`、`tests/checks/release/export-dist.test.ts`、`tests/checks/release/canary-job-prerequisites.test.ts`、`probes/e2e/dsh-page.ts`、`package.json`、`.github/workflows/release-canary.yml`、`checks/test/suite-census.json`、`checks/README.md`、`tests/checks/README.md`、`tools/dev/README.md`、`AGENTS.md`、`docs/distribution/release.md`、`docs/engineering/evaluation.md`、`docs/engineering/dev-environment.md`、`README.md`。
- Compatibility: `pnpm verify` 的 31 个门禁与干净克隆语义不变（页面证据只在 release act 消费）；`handoff` 新增一个必填证据，旧证据文件缺失时给出可执行的生成命令；`export-dist` 无 `--check` 时的写盘行为逐字节不变；bootstrap 的暖树路径仍只跑 `verify:fast`。
- Acceptance: 本卡 `AC1`–`AC5`；本地 `pnpm verify`、`pnpm verify:fast`、`pnpm test:checks`、`pnpm test:docs`、`pnpm lint`、`pnpm typecheck`、`pnpm openspec:check`、`pnpm test:census` 全绿；真页面探针与 `export-dist --check` 各留下一次 O 证据。

## Decomposition

- source_issue: `2026-12-12-handoff-cold-start-evidence`
- change_count: 1
- this_change: handoff-cold-start-evidence
- carried_issues: none
- why_this_many: 三处缺口共享同一不变量（接手的下一位 agent 必须能无猜测地复跑交接物）与同一组消费者（bootstrap 入口、release act、CI），一次评审可同时验证。
- not_split_because: 页面证据的消费点在 `handoff`，而 `handoff` 的复现检查与 `export-dist --check` 共用 tag 记录；拆开会让 review 边界横跨两件变更，且容易只修一侧。
- landing_order: 1) handoff-cold-start-evidence

## Change Focus

- primary owner: `tools/dev/bootstrap.ts`、`checks/release/page-evidence.ts`、`tools/release/handoff.ts`、`tools/release/export-dist.ts`
- seam: gate
- bounded question: 交接物（冷克隆入口、页面证据、tarball digest）能不能在没有作者记忆、没有本地 runtime 的前提下被下一位 agent 一次复跑并拒绝过期/伪造证据？
- adjacent contracts: `platform/deployment`（`R-001` vendor 只读、`R-012` 版本/上限）、`docs/engineering/evaluation.md`（L1/L2 证据等级）、`docs/distribution/release.md`（handoff 事实）、`openspec/policies/evidence-and-claims.md`
- evidence seam: `tests/checks/dev/bootstrap.test.ts`、`tests/checks/release/page-evidence.test.ts`、`tests/checks/release/handoff.test.ts`、`tests/checks/release/export-dist.test.ts` + 一次真实页面探针 + 一次 `export-dist --check`
- not in scope: 产品运行时代码与 spec；L4 人走查（`T-023`）；registry 发布（`T-024`）；Windows 阻塞化（`T-019`）
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface (仓内工具、证据与 CI 接线，无 spec delta)

## Routing

- class: contract
- single home: 本 change 目录；证据判定逻辑只在 `checks/release/page-evidence.ts`，消费点（`handoff`、`preflight`、CI）只调用它，不各自复制阈值或字段名。
- discovery entry: `AGENTS.md` → Commands（`pnpm bootstrap` / `pnpm handoff` / `pnpm export-dist`）；`docs/distribution/release.md` → Handoff。
- earliest capture layer: `checks` lane 的四个窄面测试；页面证据与 digest 的真跑分别由 `dsh-page` job 与 `keyless` job 承接。
