# Proposal: canary-cache-native-lib

## Why

`release-canary` 的 `keyless` job 在缓存命中时恒红（run `49005021229`）：vendored-build 缓存只收集 `native/system/packages/*/bin`，漏了同包的 `lib/`。`@deepseek-ai/node-addon-system` 链接到 `native/system/packages/entry`，其 `lib/index.js`/`lib/flock.js` 是构建产物；缓存命中跳过构建后，`session-persistence-jsonl` 与 `sandbox-local` 导入失败，`sessionPersistence`/`workspaceRegistry` 不注册，`pack-install` 的干净 profile boot 以 pending 级联失败。同一 commit 在本机（完整构建）通过。

## 可观察断言

- 入口: GitHub Actions `release-canary` 的 `keyless (macos-latest)` job（`pnpm verify --strict-warnings`）。
- 看到: 缓存键升到 v3 后，命中缓存的 runner 也能 boot 干净 profile，`pack-install` PASS；三个缓存块都包含 `vendor/dsh/native/system/packages/*/lib`。
- 反例: 去掉该路径或把 key 退回 v2，`tests/checks/release/canary-job-prerequisites.test.ts` 的 BUG-720 断言立即变红。

## What Changes

- `.github/workflows/release-canary.yml`：三个 vendored-build 缓存块增加 `vendor/dsh/native/system/packages/*/lib`；key `vendor-build-v2-` → `vendor-build-v3-`（强制下一次 run 重新构建并回填完整产物）。
- `tests/checks/release/canary-job-prerequisites.test.ts`：新增/收紧断言——每个缓存块都带该 lib 路径，key 为 v3。
- 明确不做：不改 `vendor/dsh`；不改 `tools/dev/vendor-build.sh` 的产物断言；不动 `packages/*/*/lib`/`apps/*/lib`/native `bin` 的既有缓存项；不动产品代码。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: `skip_specs` —— 纯 CI 缓存接线与测试守卫，产品可观察行为零变化。

## Impact

- Owner files: `.github/workflows/release-canary.yml`、`tests/checks/release/canary-job-prerequisites.test.ts`、`checks/test/suite-census.json`、`docs/engineering/repo-hygiene.md`。
- Compatibility: 只影响 CI 缓存命中效率；本机完整构建与非缓存 run 不变；首次 v3 run 会重新构建 vendored artifacts（时间换完整性）。
- Acceptance: BUG-720 的永久回归 + 远端 `keyless` 绿；本机 `pnpm verify` 保持 31 门禁。

## Decomposition

- source_issue: `BUG-720-canary-cache-native-lib`
- change_count: 1
- this_change: canary-cache-native-lib
- carried_issues: none
- why_this_many: 一个缓存完整性契约（key 代表一次完整构建）只有一个 owner 文件与一个守卫。
- not_split_because: 路径与 key 必须一起改；拆开会让 v2 缓存继续命中旧 key。
- landing_order: 1) canary-cache-native-lib

## Change Focus

- primary owner: `.github/workflows/release-canary.yml`
- seam: gate
- bounded question: 缓存键命中时，恢复出的 vendored 树是否包含每个 workspace 包 manifest 入口所需的全部构建产物？
- adjacent contracts: `platform/host-boundary`（不改 vendor）、`docs/engineering/evaluation.md` 的 clean-clone 基线
- evidence seam: `tests/checks/release/canary-job-prerequisites.test.ts` + 远端 `release-canary` run
- not in scope: Windows canary（T-019）、`test:coverage`/`test:mutants` 的 CI 行为
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface (CI 缓存接线与测试基建，无 spec delta)

## Routing

- class: contract
- single home: 本 change 目录；缓存块与守卫测试同源
- discovery entry: `AGENTS.md` → Commands/`pnpm verify`；缺陷卡 `BUG-720`
- earliest capture layer: `checks` lane 的 `tests/checks/release/canary-job-prerequisites.test.ts`
