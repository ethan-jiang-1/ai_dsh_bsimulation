---
topic: e2e-quality
intent: 记录 2026-12-25 的真实 GUI 探索：环境、fixture 基线、五条故事走过什么、被证伪的猜想
---

# 探索记录（2026-12-25）

## 环境

- E2E sandbox GUI：`pnpm dev:gui --e2e` → `127.0.0.1:3133`（`runtime/workspaces/e2e-sandbox/home` 独立 home）
- 浏览器：Chrome 159 headless，CDP `127.0.0.1:9333`（`--headless=new --remote-debugging-port=9333`）
- 所有探针脚本在 `runtime/story-2026-12-25/`（gitignored，非证据）；证据在 `runtime/story-2026-12-25/explore/`

## 基线：旧 journey 夹具已腐坏（不是产品 bug）

`pnpm exec tsx probes/e2e/journey.ts` 在旧 0.5.6 fixtures 上 19 条里 13 条失败。截图显示
`case-rich` 顶部「有内容门禁错误 … 包版本适配（0.5.6 → 0.7.3）」，`bsim check --gate all` 报
brief digest、scenario 等错误。结论：**fixture 是 0.5.6 的旧 pack，不能拿来判当前 UI**。
本轮改用 `tests/helpers/run.ts` 的 bundle builders 通过真实 CLI 生成 6 个 0.7.3 / schema 12 fixture：

- `case-story-quick-reviewed`、`case-story-quick-closed`
- `case-story-decision-reviewed`、`case-story-decision-closed`
- `case-story-blocked`（block request → `block_disposition=block`）
- `case-story-draft`（`bsim init` only）

`pnpm exec tsx probes/e2e/consistency.ts --workspace runtime/workspaces/e2e-sandbox/e2e --json`
→ `failing: 0`（state 与 projection 一致）。

## 走了什么

| 故事 | 操作 | 结果 |
|---|---|---|
| S1 | 打开 closed 决策案，简报 → 过程 → 简报；刷新 | 一致；无异常；未发现缺陷 |
| S2 | blocked 案：无回答控件；next 指名 block_disposition | 一致；未发现缺陷 |
| S3 | 点「在新建对话中继续回答」 | **BUG-1200**（strict context 读 `ctx.conversation` 抛错，draft 不进 composer） + **BUG-1201**（新 blank+run-bound 会话仍被锁 readonly，composer `aria-disabled=true`） |
| S4 | 过滤：待你决定 8 / 进行中 0 / 已关闭 5 / 全部 14；「当前」跟随打开的案 | 一致；未发现缺陷 |
| S5 | 接待台改「推演节奏」→ 快 | `_run-settings.json` 写入 `pace=fast`，按钮更新；未发现缺陷 |

另：`case-story-draft` 的「在新建对话中继续回答」点击后，host 日志出现
`session.link.pending ... session log not found ... for session-<id>`（working-directory/change 事件先到，
session log 后落盘）。它在下一个 session 事件会重试；本轮没有把它单独报 bug，作为 BUG-1200/1201 的伴随观察记在
`2026-12-25-evidence.md`。

## 被证伪的猜想（不要报成 bug）

- 「已关闭案件仍显示验证前置条件重要·待满足 + 验证通过」：`sampleBrief` 的 `conditions` 是测试 fixture
  内容，severity=major 不阻塞 adoption（`adoptionGuardsOpen` 只看 critical），不是产品矛盾。
- 「blocked 后仍显示旧问题/路线选择」：`bsim block` 只是 request，不改变 status；status=blocked 后 UI 不再给
  回答控件，符合 `docs/architecture/run-state.md` 的协议。
- 「旧 journey 13 条红」：是 0.5.6 fixture 的 pack 版本问题，不是产品回归。

## 出口

- 报卡：`BUG-1200`（已落修）、`BUG-1201`（修就绪，未修）
- 下沉：`tests/contracts/client-strict-context-matrix.spec.ts`（strict Cordis context 矩阵，spec 车道，秒级）
- change：`openspec/changes/resume-pending-chat-truth/`
