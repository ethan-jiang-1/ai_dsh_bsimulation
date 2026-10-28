# Issue: P3a 真实 DSH 页面 fixture gate

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

Phase 3 的 P3a 曾被 onboarding/session cache 挡住；spike 已经证明真实页面可以打开
Decision 文档：用隔离 home、合成 case、一个**无业务内容的 sanitized session fixture**
（session log + projection cache），在真实 npm `dsh` 页面里打开 `决策 · run` 并渲染
`不进入`/brief。现在把它做成可重复 gate：一条命令生成 home/case/session，启动真实
页面，产出 report + PNG。

关键修复：页面中文 aria-label 是 `搜索会话`，不是 `Search sessions`；之前 sidebar
一直没打开，看起来像 session 不存在。

## 当前情况

- P3b `pnpm test:page` 已覆盖真实 Chrome client document。
- P3a spike 证据：`runtime/p3a.o04tv7/report.json` 的 `surface:"document"`，页面文本
  含 `决策 · run`、`不进入`、`关键点`。
- 没有可重复脚本；fixture 仍是手工 `runtime` 文件。
- 不能提交 dev home 凭据，也不启动模型；fixture 来自无业务内容的 audit session。

## 方案与取舍

- 新增 `probes/e2e/dsh-page.mjs`：
  1. `bsim setup` 到临时 home/profile；
  2. 用 test helper 生成合成 case；
  3. 写入 sanitized session log + cache + workspace store；
  4. 调 `page-replay`（中文 `搜索会话` 修复）打开 Decision，断言 `不进入`；
  5. 复制 report/PNG，失败给出 server/page 错误。
- fixture 只含 `P3A-FIXTURE`、`fixture answer` 等占位文本；cwd/title 在运行时替换。
- 新增 `pnpm test:page:dsh`；CI 用 `workflow_dispatch` 手动 job（需要 npm dsh + Chrome），
  不放进 keyless 默认矩阵。
- 不做：不提交凭据、不跑模型、不把 P3a 说成完整 host slot 覆盖。

## 验收标准

- `pnpm test:page:dsh` 在真实 Chrome+npm dsh 下绿，report `surface=document`，
  PNG 可见 Decision 文档。
- fixture 不含真实 BP/凭据；可在 fresh clone 重生成。
- `pnpm test` 647、`pnpm verify` 13 gates 不变；P3b 不回归。

## Change map
- change_count: 1
- changes: `2026-10-28-p3a-page-fixture`
- why_this_many: 一个 fixture+probe 交付；page-replay 的 aria 修复与 gate 共享验收。
- not_split_because: fixture、gate、report 必须一起才能复跑。
- landing_order: `2026-10-28-p3a-page-fixture`

## 落地关联

- change: `2026-10-28-p3a-page-fixture` (archived 2026-10-28)
