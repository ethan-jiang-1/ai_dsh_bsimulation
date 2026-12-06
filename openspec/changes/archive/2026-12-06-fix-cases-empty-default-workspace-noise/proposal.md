# Proposal: fix-cases-empty-default-workspace-noise

## Why

On a fresh DSH install, BizSim automatically creates and registers its dedicated managed default workspace (`default-bsim-workspace`, or a profile-configured `defaultWorkspace.directoryName`). When a user opens a single project workspace containing cases, `Cases` previously computed `showWorkspace = loaded.items.length > 1` and `joinCases` counted the empty default workspace under `notRun` (`另有工作区不是案件: 1`), forcing `.bsim-case-ws-pill` onto every card and breaking UX v8's single-workspace declutter (`openspec/specs/cockpit/ui/spec.md` :: `Cases hub lists, groups, previews, and opens cases read-only`).

## 可观察断言

- 入口: 在包含空置 `default-bsim-workspace` 与 1 个含案件项目工作区的 DSH Web 中打开「案件」页。
- 看到: 不显示「另有工作区不是案件」噪声提示，单项目案件卡片隐藏 `.bsim-case-ws-pill`；当存在 `>= 2` 个含案件项目工作区时，继续显示工作区胶囊以区分项目归属。
- 反例: 退回 `packages/bizsim-pack/src/client/cases.mjs` 与 `packages/bizsim-pack/src/client/surfaces/cases.mjs` 的旧逻辑；`tests/contracts/dsh-whole-client.vitest.ts` 对应回归用例必红。

## What Changes

- `packages/bizsim-pack/src/cockpit/cases.mjs` 与 `packages/bizsim-pack/src/cockpit/routes.mjs`：`casesRoute` 将已配置的 `defaultBsimWorkspacePath(defaultWorkspaceConfig)` 传入 `readCases(paths, { defaultWorkspacePath })`，对空置默认工作区标记 `isDefaultWorkspace: true`（在 `runSetDir` 符号链接安全校验之后）。
- `packages/bizsim-pack/src/client/cases.mjs`：`joinCases` 排除空置默认 BizSim 工作区（支持 `isDefaultWorkspace: true` 与 `.../deepseek-harness/default-bsim-workspace`）的 `notRun` 计数，并统计实际含案件的工作区数量 `workspaceCount`。
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`：`showWorkspace` 改为 `joined.workspaceCount > 1`。
- 重新构建 `packages/bizsim-pack/client/client.js`，并在 `tests/contracts/dsh-whole-client.vitest.ts` 与 `tests/contracts/cockpit-cases-client.spec.mjs` 补齐单工作区+空默认工作区与多工作区边界回归。
- 明确不做：不修改只读 `vendor/dsh/`，不放松普通非案件目录的 `notRun` 统计或符号链接 `runs/` 400 拒绝契约。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: 向后兼容无 `isDefaultWorkspace` 字段的旧宿主响应，且支持自定义 `defaultWorkspace.directoryName`。
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-cases-client.spec.mjs` + `pnpm backlog:prove-red BUG-598-cases-empty-default-ws-forces-pills` 全绿。

## Decomposition

- source_issue: `BUG-598-cases-empty-default-ws-forces-pills`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract: single-workspace Cases declutter and empty managed default-workspace exclusion; 1 card, 1 landing.
- not_split_because: host default-workspace tagging and client `joinCases`/`Cases` pill visibility are one coupled read path.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/cases.mjs` + `packages/bizsim-pack/src/client/surfaces/cases.mjs` + `packages/bizsim-pack/src/cockpit/cases.mjs`
- seam: ui
- bounded question: How should `Cases` avoid treating an empty managed default BizSim workspace as a second project workspace or non-case noise?
- adjacent contracts: Multi-workspace pill disambiguation (`>= 2` project workspaces with cases), ordinary non-case workspace `notRun` reporting, and symlinked `runs/` 400 refusal.
- evidence seam: 66-plugin real DSH Web runtime (`tests/contracts/dsh-whole-client.vitest.ts`) + pure `joinCases`/`readCases` tests (`tests/contracts/cockpit-cases-client.spec.mjs`).
- not in scope: `vendor/dsh`, `BUG-599`, `BUG-600/601`.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/cases.mjs` (`joinCases`) + `packages/bizsim-pack/src/cockpit/cases.mjs` (`readCases`)
- discovery entry: real DSH Web `Cases` hub with fresh `default-bsim-workspace` + 1 project workspace
- earliest capture layer: `tests/contracts/dsh-whole-client.vitest.ts`
