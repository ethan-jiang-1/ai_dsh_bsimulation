# Tasks

## 1. Slot registry, producer alignment, gate, and cleanup routine

- [x] 1.1 Red tests first at policy seam: `tests/checks/gates/repo-gates.test.mjs` (`hygiene gate parses runtime slot registry fail-closed and rejects unregistered slots or e2e chrome defaults`) and `tests/checks/dev/runtime-clean.test.mjs`
- [x] 1.2 Establish `## Runtime slot registry` in `docs/engineering/repo-hygiene.md`, make `.gitignore` ignore all of `runtime/`, realign `probes/e2e/*`, `tools/dev/acceptance-setup.mjs`, and `tools/evidence/surface.mjs`, add `parseRuntimeSlots`/`runtimeSlotViolations` in `checks/gates/hygiene.mjs`, and implement `tools/dev/runtime-clean.mjs` (`pnpm runtime:status` / `pnpm runtime:clean`)
- [x] 1.3 Update `AGENTS.md`, `tools/dev/README.md`, `probes/e2e/README.md`, `tests/checks/README.md`, `tests/checks/dev/gui-permission-mode.test.mjs`, and `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `pnpm runtime:status` inventories all 28 local `runtime/` entries with slot class, orphan tags, lock counts, and doc citations; `pnpm runtime:clean` previews safe reclaimable targets and `--apply` prunes disposable cache/legacy chrome/stale tmp/old logs while preserving `harness-home/` and `workspaces/`
- [x] 2.2 Falsifier: `tests/checks/gates/repo-gates.test.mjs` injects unregistered `runtime/wild-slot`, `runtime/ad-hoc-script`, and `probes/e2e/` Chrome default under `runtime/e2e/`, verifying `runtimeSlotViolations` fails red; `parseRuntimeSlots` fails closed on missing heading/table

## Delivery Record

- 外部行为: `docs/engineering/repo-hygiene.md`（`## Runtime slot registry`）成为 `runtime/` 顶层槽位注册表，`.gitignore` 彻底忽略 `runtime/`；`probes/e2e/*` 默认将 Chrome profile 写到 `runtime/cache/chrome/`、非默认 workspace 写到 `runtime/workspaces/`、临时目录写到 `runtime/tmp/`；`checks/gates/hygiene.mjs` 静态拒绝代码中新增未注册 `runtime/<slot>` 或追踪 `runtime/` 内文件；新增 `pnpm runtime:status` 与 `pnpm runtime:clean` 提供默认 dry-run、引用感知、活进程保护、锁权限自修复与硬保护清理。
- 影响面: `.gitignore`, `AGENTS.md`, `checks/gates/hygiene.mjs`, `checks/gates/index.mjs`, `checks/test/suite-census.json`, `docs/engineering/repo-hygiene.md`, `package.json`, `probes/e2e/README.md`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/decision-signedin.mjs`, `probes/e2e/dsh-page.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/page-replay.mjs`, `probes/e2e/session.mjs`, `tests/checks/README.md`, `tests/checks/dev/gui-permission-mode.test.mjs`, `tests/checks/dev/runtime-clean.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `tools/dev/README.md`, `tools/dev/acceptance-setup.mjs`, `tools/dev/runtime-clean.mjs`, `tools/evidence/surface.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / script path escape into `runtime/` root or `runtime/e2e/` Chrome profile accumulation / accidental deletion of persistent dev home
- 选层理由: 槽位约束与清理逻辑均属于仓库维护脚本与门禁谓词，最低可证伪层即 `checks/` 门禁策略测试与 `tests/checks/dev/` 临时仓集成测试；更便宜的纯字符串测试无法验证真实目录扫描与 `chmod 000` 删除路径。
- 台阶: n/a
- 实际跑了什么: `pnpm test:census` (230 suites)、`node --import ./checks/test/preload.mjs --test tests/checks/dev/runtime-clean.test.mjs tests/checks/dev/gui-permission-mode.test.mjs tests/checks/gates/repo-gates.test.mjs tests/checks/e2e/probes-ia.test.mjs tests/contracts/checks-layout.spec.mjs tests/contracts/doc-contract.spec.mjs tests/checks/test/suite-discovery.test.mjs` (113/113 PASS)、`pnpm verify:fast` (除并行工作树中 `client-lifecycle-and-case-scoping` 未提交的 `packages/bizsim-pack/` 引发 `openspec` 交叉对账外，其余 20 项门禁全绿)、`pnpm runtime:status`、`pnpm runtime:clean -- --apply`（回收 526.2 MB 历史 Chrome profile 并跳过活跃锁）
- 证据坐标: `tests/checks/gates/repo-gates.test.mjs` (`hygiene gate parses runtime slot registry from repo-hygiene fail-closed and rejects unregistered slots or e2e chrome defaults`)、`tests/checks/dev/runtime-clean.test.mjs`、`tests/checks/dev/gui-permission-mode.test.mjs`、`runtime/reports/verify/latest.json`
- 先红检查: `parseRuntimeSlots` 缺表/空表与 `runtimeSlotViolations` 注入 `runtime/wild-slot`、`runtime/ad-hoc-script` 及 `runtime/e2e/replay-chrome` 均直接红灯；`cleanRuntime` 默认 dry-run 不删文件且跳过有引用的 orphan。
- 未执行的检查: `pnpm test:mutants` 与 `pack-install`（未改动 `packages/bizsim-pack/`）；E2E Chrome 实机截图未重新拉起浏览器，改由静态门禁校验默认路径。

## Deviation Register

- none: all scope matches proposal (`skip_specs: true`, tooling/gate/docs only).
