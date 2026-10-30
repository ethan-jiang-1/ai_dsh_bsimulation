# Proposal: new-simulation-entry

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The original create cleanup could remove a winner’s completed case;
> D83 / `case-entry-integrity` replaced it with a reservation-safe path. The sole
> route and `not_ready` entry survive. See [STATUS.md](../STATUS.md).

## Why

管理者点“新会话”时，DSH 默认沿用上一个 workspace。这个 workspace 通常就是一个已经跑完的 case 目录，于是右侧栏立刻显示旧 case 的 `DECISION.json` / `state.json`，看起来像“还没开始跑就有内容”。用户无法区分“继续一个案件”和“研究一个新问题”，也不知道该不该新建 workspace。

产品缺的不是提示，是一个**新建推演入口**：把“新问题 → 新 case 目录 → `bsim init` → 注册 workspace → 打开 Lead 会话”做成一个动作。来源是 [issue 2026-10-29-new-simulation-entry](../../../../_backlog/_archive/issues/2026-10-29-new-simulation-entry.md)。

## What Changes

- host 新增 `POST /bizsim/cases/new`：在配置的 case 根目录下创建 `case-<slug>`，写入 `input/BP.md`，调用 `bsim init`，返回 `{ casePath, runId }`；失败不留半成品。
- 客户端新增“新建推演”入口（Start 页 + 案件页）：表单收决策问题、BP（粘贴文本或选择文件读取内容）、评审类型；成功后注册 workspace、创建 Lead 会话并打开。
- 右侧栏在会话尚未开始时明确标注“案件已有记录，本次会话尚未开始”；新建的 case 显示 `not_ready` 空态。
- 明确不做：不改 `bsim` 的状态写入口；不做“空 case 后补 BP”；不做多 case 合并；不覆盖已有目录；不引入第二份 case 元数据。

## Capabilities

### New Capabilities

- none: `cockpit` owns the entry and the surfaces; `deployment` owns the case root.

### Modified Capabilities

- `cockpit`: a new-simulation entry that creates a case and opens a Lead session, plus a fresh-session marker on the right sidebar.
- `deployment`: the new-case route resolves the configured case root, never overwrites, and leaves no partial case.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/new-case.mjs` (new); `packages/bizsim-pack/src/cockpit/routes.mjs`; `packages/bizsim-pack/src/client/client.js`; `tests/lib/cockpit/new-case.test.mjs`; `tests/contracts/cockpit-client.test.mjs`.
- Compatibility: additive host route and client entry; existing cases and the CLI contract unchanged.
- Acceptance: keyless host tests create a case from fixture BP text and reject a bad root/slug/oversize; a keyless client test renders the form and the fresh-session marker; a live E2E creates a case and opens it.

## Decomposition

- source_issue: `2026-10-29-new-simulation-entry`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one entry, one host write path, one client form — the same observable behavior; splitting would leave half a path each.
- not_split_because: the acceptance is one end-to-end path; host, client, and copy must land together.
- landing_order: new-simulation-entry

## Change Focus

- primary owner: the host new-case route and the client entry
- seam: ui
- bounded question: can a manager start a new question in one action and see only that case's empty state?
- adjacent contracts: `deployment` case root, `bsim init` as the only state writer, workspace registration
- evidence seam: `tests/lib/cockpit/new-case.test.mjs` plus one live create-and-open
- not in scope: editing a case, multi-case merge, changing `bsim init`, host shell changes
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/spec.md` and `openspec/specs/deployment/spec.md`
- discovery entry: Start page and Cases page “新建推演”; the right sidebar shows the new case immediately
- earliest capture layer: the host route resolves the root and runs `bsim init`; the client never writes the case
