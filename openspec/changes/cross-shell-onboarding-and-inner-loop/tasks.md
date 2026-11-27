# Tasks

## 1. 跨壳入口与 `PATH` 自动解析（AC1）

- [x] 1.1 在 `tests/checks/dev/fresh-start.test.mjs` 先写红灯回归断言：`zsh -uc` 与 `bash -uc` 下 `source tools/dev/env.sh` 成功且不污染父 shell `-u`、`resolveInstalledDshBin` 自动从 `PATH` 解析 `dsh`、全仓活文档零 `type -P`
- [x] 1.2 修改 `tools/dev/env.sh`、`tools/dev/gui.sh`、`checks/release/smoke-run.mjs`、`checks/release/profile-smoke.mjs`、`probes/e2e/dsh-page.mjs` 实现跨壳兼容与 `PATH` 可执行 `dsh` 自动探测
- [x] 1.3 更新 `AGENTS.md`（保持 ≤140 非空行并注明 `vendor-build` 前置）、`README.md`、`docs/`、`probes/`、`tools/dev/README.md` 移除全部 `$(type -P dsh)`，运行 `node --test tests/checks/dev/fresh-start.test.mjs` 验证转绿

## 2. 内环单车道体验与 CI 门禁补齐（AC2, AC3）

- [x] 2.1 在 `tests/checks/test/suite-discovery.test.mjs` 增加单 `--lane` census 漂移输出 `WARN` 不阻断而 `--all` 退出 `2` 的测试，修改 `checks/test/run.mjs` 并验证测试通过
- [x] 2.2 更新 `.github/workflows/release-canary.yml`：放开 `dom-smoke` 在 `push` 上运行、在 `keyless`（`ubuntu-latest`）增加 `pnpm test:mutants`、移除 `dsh-page` 中的 `type -P`，并在 `docs/engineering/testing.md` 同步说明

## 3. 表面去噪、零常驻告警与 `vendor` 升级指南门禁（AC4）

- [x] 3.1 在 `tests/checks/gates/framework.test.mjs` 增加 `checkVendor` 对未登记 `upgrade-guide` 目录报红的负例测试，更新 `vendor/MANIFEST.json` 与 `checks/gates/vendor.mjs` 并对齐 `docs/distribution/contract.md`，验证测试转绿
- [x] 3.2 移除 `docs/engineering/testing.md` 硬编码字节数与 `seventeen`；同步清理 `docs/reference/surface-redirects.md`、`checks/gates/surface.mjs` 与 `tests/checks/gates/surface.test.mjs` 中无冻结引用的 5 行；压缩 `docs/reference/decisions.md` 至 `< 15,360 B`，验证 `pnpm verify:fast` 0 errors、0 warnings

## 4. Sighting

- [x] 4.1 Real entry: 在真实 `zsh -uc` 与 `bash -uc` 子进程实跑 `source tools/dev/env.sh`（输出 `ZSH_HOME=.../runtime/harness-home`、`BASH_HOME=.../runtime/harness-home`）及 `pnpm verify:fast`（19 gates PASS, 0 warnings）+ `pnpm test:checks`（465/465 PASS）
- [x] 4.2 Falsifier: 临时从 `vendor/MANIFEST.json#reviewedUpgradeGuides` 删除 `"v0.2.1-rc.4"` 实跑 `pnpm verify:fast` 确认 `vendor` 门禁报红（`upgrade-guide/v0.2.1-rc.4`），随后还原确认转绿

## Delivery Record

- 外部行为: `zsh` 与 `bash` 均可无副作用 `source tools/dev/env.sh`，Node 门禁与探针自动从 `PATH` 解析外部 `dsh`，单 `--lane` 内环对 census 差异仅告警，CI `push` 运行 `dom-smoke` 与 `mutants`，`pnpm verify` 零常驻告警并校验 `vendor` 升级指南
- 影响面: `tools/dev/env.sh`, `tools/dev/gui.sh`, `tools/dev/README.md`, `checks/release/smoke-run.mjs`, `checks/release/profile-smoke.mjs`, `checks/test/preload.mjs`, `checks/test/run.mjs`, `checks/test/suite-census.json`, `checks/gates/surface.mjs`, `checks/gates/vendor.mjs`, `probes/e2e/dsh-page.mjs`, `probes/README.md`, `probes/e2e/README.md`, `vendor/MANIFEST.json`, `.github/workflows/release-canary.yml`, `AGENTS.md`, `README.md`, `docs/README.md`, `docs/distribution/release.md`, `docs/distribution/contract.md`, `docs/engineering/dev-environment.md`, `docs/engineering/evaluation.md`, `docs/engineering/testing.md`, `docs/reference/surface-redirects.md`, `docs/reference/decisions.md`, `tests/checks/dev/fresh-start.test.mjs`, `tests/checks/test/suite-discovery.test.mjs`, `tests/checks/test/test-home.test.mjs`, `tests/checks/gates/framework.test.mjs`, `tests/checks/gates/surface.test.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm verify:fast` (19/19 PASS, 0 warnings; `docs/reference/decisions.md` 15,276 B), `pnpm test:spec` (PASS), `pnpm test:checks` (55 files, 465/465 PASS), `pnpm openspec:check` (PASS), `zsh -uc 'source tools/dev/env.sh'` & `bash -uc 'source tools/dev/env.sh'` (PASS)
- 证据坐标: `tests/checks/dev/fresh-start.test.mjs` :: `tools/dev/env.sh sources cleanly in bash and zsh without mutating caller set -u`, `tests/checks/test/suite-discovery.test.mjs` :: `single-lane inner loop warns on suite-census drift without blocking, while --all and --list still fail exit 2`, `tests/checks/gates/framework.test.mjs` :: `checkVendor fails when vendor/dsh/docs/upgrade-guide has an unreviewed release directory`
- 先红检查: 修改代码前实跑 `node --import ./checks/test/preload.mjs --test tests/checks/dev/fresh-start.test.mjs tests/checks/test/suite-discovery.test.mjs tests/checks/gates/framework.test.mjs` 观察 7 项预期红灯；落地后 `FALSIFIER_RED_CONFIRMED` 验证删 `"v0.2.1-rc.4"` 触发 `vendor` 门禁红灯并还原转绿
- 未执行的检查: `probes/e2e/session.mjs`（需真模型密钥，不在本仓库工具链收口范围）

## Deviation Register

- `checks/test/preload.mjs`, `tests/checks/test/test-home.test.mjs`: 实跑 `pnpm test:spec` 时发现开发机宿主 shell 导出的 `*_API_KEY` 会穿透至无密钥测试进程导致 `host-credentials.spec.mjs` 受宿主环境污染，顺带在测试预加载器中清理环境 `*_API_KEY` 并补齐单测断言。
