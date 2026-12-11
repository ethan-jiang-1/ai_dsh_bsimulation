# Proposal: cockpit-draft-cta-hitl-precedence

## Why

右栏「简报」未就绪卡片同时给出两个「下一步」：一个待回答的 HITL（`AskOptions` / 「在对话里回答」/只读续答）
和一个 draft CTA。用户面对两个并列按钮时说不清哪个才是真正的下一步，而预填话术（「检查缺什么」）在
HITL 场景下答非所问。

BUG-712 已把该 CTA 的文案改诚实（只承诺「把问题填进输入框」并给面板内确认），但它与 HITL 并排的结构问题
被该 change 明确划出范围（"那是产品问题，见 issue 卡"）。本 change 只解决「何时出现」：
一条案件在任一时刻只给一个下一步。

## 可观察断言

- 入口: 右栏 `BizSim` 页签 →「简报」，一个 `not_ready` 且存在待回答 HITL 的 Lead 会话。
- 看到: 卡片只呈现 HITL 的回答路径（选项或只读续答提示），没有 draft CTA 按钮；HITL 回答后（无待答 HITL 的 `not_ready` 态）draft CTA 恢复，点击仍只写草稿、不发送。
- 反例: 把 `brief-not-ready.tsx` 的渲染条件改回 `canDraft`，`tests/contracts/dsh-slot-runtime.vitest.ts`
  的 `the not-ready card offers one next step: a pending HITL takes the draft CTA's place` 必须变红（已实测）。

## What Changes

- `brief-not-ready.tsx`：draft CTA 的渲染条件由 `canDraft` 改为 `canDraft && !pendingHitl`。
- `tests/contracts/dsh-slot-runtime.vitest.ts`：新增真实槽位运行时的回归（待答 HITL 并存时点不到 draft CTA，
  HITL 路径仍可见）；原 BUG-712 回归的 fixture 移到 `simulated`（无自动 `frame_run` 待答）以继续覆盖 CTA 本身。
- `openspec/specs/cockpit/ui/spec.md`：MODIFIED requirement，写入「draft CTA 仅在没有待答 HITL 时渲染」。
- 明确不做：不改文案（BUG-712 已定）；不自动发送；不改只读抑制；不新增 toast；不碰 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: 「Decision view and brief surface present evidence, countercase, and HITL cues」——draft CTA 增加
  「无待答 HITL」前置条件，并新增一个 Scenario 固化「一个下一步」。

## Impact

- Owner files: `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`、
  `tests/contracts/dsh-slot-runtime.vitest.ts`、`openspec/specs/cockpit/ui/spec.md`（归档时写入）。
- Compatibility: 纯客户端渲染条件；无协议、schema、状态文件变化。无待答 HITL 的 `not_ready` 态行为不变。
- Acceptance: `dsh-slot-runtime.vitest.ts` 5/5；`pnpm verify:fast`；`pnpm test:coverage`；`pnpm test:mutants`。

## Decomposition

- source_issue: `2026-12-10-cockpit-draft-cta-copy-and-context`
- change_count: 1
- this_change: cockpit-draft-cta-hitl-precedence
- carried_issues: none
- why_this_many: 一条可观察行为（未就绪卡片只给一个下一步），一个 capability（cockpit/ui），一个 delta。
- not_split_because: 渲染条件、回归与 spec 子句是同一条规则的三面，分开落会留下「文案诚实但仍与 HITL 竞争」的中间态。
- landing_order: 1/1；前置（BUG-712 修复归档）已满足。

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`（draft CTA 的渲染条件）
- seam: ui
- bounded question: 未就绪卡片已经有 HITL 回答路径时，再并排一个 draft CTA，会不会让「下一步」变成两个？
- adjacent contracts: `cockpit/ui`（draft CTA 与只读抑制）、`platform/host-boundary`（不接管宿主槽位）、
  `CHARTER.md` §6（HITL 归人所有，草稿-不发送）
- evidence seam: `tests/contracts/dsh-slot-runtime.vitest.ts`（真实槽位运行时 + 真实 `in-memory` 路由）
- not in scope: 文案；自动发送；只读抑制；HITL 选项内容；任何 `vendor/dsh` 改动
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/ui/spec.md`（draft CTA 的 requirement 就是这条行为的权威）
- discovery entry: `AGENTS.md` → cockpit surfaces；issue 卡 `2026-12-10-cockpit-draft-cta-copy-and-context`
- earliest capture layer: 客户端槽位回归 `tests/contracts/dsh-slot-runtime.vitest.ts`
