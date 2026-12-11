# Proposal: windows-canary-spawn

## Why

`release-canary` 的 `windows data-path canary` job 每次运行都在第一步就失败：
`execFileSync(dsh, [...])` 把生成的 `dsh.mjs` 当成可执行程序，而 Windows 没有 `.mjs` 的可执行关联，
直接抛 `EFTYPE`（`errno -4028`），一条断言都没执行。该 job 被标为非阻塞，所以这个红灯长期没有人被提醒。

## 可观察断言

- 入口: `windows-latest` runner 上的 `node checks/release/windows-canary.ts`。
- 看到: canary 越过 `--dump-config` / `plugin add` / `setup --json` 三个断言，job 不再因 spawn 失败。
- 反例: 把 `execFileSync(process.execPath, [dsh, ...])` 改回 `execFileSync(dsh, ...)`，
  `tests/checks/release/windows-canary-spawn.test.ts` 的 `BUG-717` 用例必须变红（已实测）。

## What Changes

- `checks/release/windows-canary.ts`：两处 spawn 改为 `process.execPath` + 脚本路径。
- `tests/checks/release/windows-canary-spawn.test.ts`：源码级守卫，禁止直接执行生成的 `.mjs`。
- 明确不做：不改 job 的 `continue-on-error` 语义；不改 `makeFakeDsh` 生成方式；不碰 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: `skip_specs` —— 纯 CI 探针的启动方式，无产品可观察行为变化。

## Impact

- Owner files: `checks/release/windows-canary.ts`、`tests/checks/release/windows-canary-spawn.test.ts`、
  `checks/test/suite-census.json`。
- Compatibility: 仅 Windows canary 的启动方式；macOS/Linux 上该 canary 仍报 SKIP。
- Acceptance: 守卫先红后绿；Windows job 在远端 run 上越过 spawn。

## Decomposition

- source_issue: `BUG-717-windows-canary-spawn-eftype`
- change_count: 1
- this_change: windows-canary-spawn
- carried_issues: none
- why_this_many: 一个平台约束、一个 spawn 方式、一个 diff。
- not_split_because: 修复与守卫是同一条规则的两面。
- landing_order: 1/1

## Change Focus

- primary owner: `checks/release/windows-canary.ts`（生成脚本的启动方式）
- seam: gate
- bounded question: 一个只在 Windows 上暴露的平台约束，能不能在不跑 Windows 的仓库里被永久守住？
- adjacent contracts: `docs/distribution/release.md`（canary 的可选/非阻塞定位）
- evidence seam: `tests/checks/release/windows-canary-spawn.test.ts`（源码级断言）+ `windows-latest` job 本身
- not in scope: 真实 Windows 行为的本地复现；`continue-on-error` 语义
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: 本 change 目录（Windows 启动方式没有对应的 spec requirement；`release.md` 描述的是 job 的可选定位，未改）
- discovery entry: `AGENTS.md` → Commands；缺陷卡 `BUG-717`
- earliest capture layer: `checks` lane 的 `tests/checks/release/windows-canary-spawn.test.ts`
