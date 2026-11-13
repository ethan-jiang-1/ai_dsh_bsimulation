---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: Real Lead turn recorded; keyless llm-replay returned the same answer; fixture contract pins persona/tools/answer/projection; refresh is human-only.
---

# Issue: 录制一次真回合并回放：模型可见对话的组装证据

> 立卡：2026-11-13 ｜ 类型：Task ｜ 来源：[test-evidence-shape](2026-11-13-test-evidence-shape.md) 的第三张 change
>
> **一句话**：`snapshots/surface/assembled.json` 钉住了模型看到的"菜单"（preset、技能描述、工具面、组装行）；还缺一次**真实回合**的"对话"证据——模型实际收到什么、调了什么、落了什么状态，以及它在 CI 里可零 key 回放。
>
> **状态**：`需要人`。本机没有任何可用模型凭据，无法录制；策略与验收已定，等凭据。

## 问题与期望结果

表面快照能抓"菜单变了"，抓不到"对话变了"：同一份 preset 下，模型收到的系统提示、技能正文、工具结果、持久化事件仍可能漂移。DSH 的答案是 recorded-session replay：真实跑一次，把模型流与会话日志固化成夹具，CI 零 key 回放，每个 diff 人工评审。

**期望结果**：一次真实回合（H0 确认 → frame，或一次短对话）以明文 JSONL 形式入库；`@deepseek-ai/dsh-llm-replay` 在 test profile 里回放；断言模型可见请求与持久化事件；篡改夹具的某一工具结果 → 测试红；refresh 必须有人写 review note。

## 当前情况

- 2026-11-13 在本机执行 `DSH_HOME=runtime/harness-home dsh headless "Reply with exactly: BIZSIM-PROBE-OK"`，得到：
  `dsh: MISSING_CREDENTIAL: llm-deepseek: no API key for provider route "deepseek-official"; store DEEPSEEK_API_KEY through the credentials service (the web Models page writes it), or export DEEPSEEK_API_KEY in the launching environment`
- `DEEPSEEK_API_KEY` / `OPENROUTER_API_KEY` 均未设置；dev home 未存凭据。`probes/e2e/session.mjs` 的真回合同样需要它（evaluation.md 记录的是本机此前的一次观察，不是 CI）。
- `@deepseek-ai/dsh-llm-replay` 是 workspace 包（`vendor/dsh/packages/test-support/llm-replay`），可像 `@deepseek-ai/cordis-plugin-loader` 一样加 workspace devDependency；回放夹具要求明文 JSONL（默认 `compression: zstd` 读不了）。
- 表面快照已落地：`snapshots/surface/assembled.json`（5 presets / 197 组装行），由 `profile-smoke --record-surface` 从干净 tarball 安装录制，`pack-install` 检查。

## 未决问题

1. 录哪一个回合：H0 确认 → frame 最有价值（跨客户端/CLI/状态三层），还是先录一个最短的 ask→tool→state 回合？
2. 夹具放哪：`snapshots/session/`（与 DSH 同名）还是 `snapshots/replay/`；会话 JSONL 与 profile overlay 的归属。
3. 评审记录放哪：change 的 `tasks.md`、卡的证据段，还是在 `snapshots/` 下建一份单一账本。
4. 没有凭据时是否退而求其次做 authored 夹具：**建议不**——authored 夹具证明管线，不证明真回合；那就退化成 DSH 明确反对的替代品。

## 下一步

- 人提供任一模型凭据（`DEEPSEEK_API_KEY` 或凭据服务里存一条）后，把本卡移回 `待落地`，开 change `recorded-turn-baseline`：
  1. 临时 home/profile，`compression: none`，跑一次真回合，保存明文会话 JSONL；
  2. 挂 `llm-replay`，在同一 profile 里零 key 回放，断言模型可见请求与持久化事件；
  3. 篡改夹具里的一个工具结果 → 红；还原 → 绿；
  4. 写 review 纪律：refresh 必须附人写的 note，否则归档门拒绝。

## 方案与取舍

- **真回合 vs authored 夹具**：只认真回合。authoried 夹具不能证明"模型实际收到了什么"，会变成另一种替代品。
- **recorded 回合 vs 表面快照**：两者互补，不能替代；快照 keyless 且便宜，回合贵且需要凭据，所以先快照后回合。
- **放在 `snapshots/session/`**：与 DSH 的 recorded-session 语料同名，便于以后对齐其格式；不放 `tests/fixtures/`，因为它是证据资产，不是普通夹具。
- **不做的**：不伪造录制、不在 CI 里跑真模型（回放零 key）、不做 250 个场景。

## 验收标准

1. 一次真回合的明文会话 JSONL 入库；不含凭据、不含开发者 home 路径。
2. 零 key 回放测试通过；篡改夹具中的一个工具结果 → 该测试红；还原 → 绿。
3. 回放断言模型可见请求（系统提示/工具面）与持久化事件（tool/call、tool/result、状态写入），不只断言最终文本。
4. refresh 的每个 diff 有人写 review note；无 note 的 refresh 不算通过。
5. `pnpm test` / `pnpm test:coverage` / `pnpm verify` 绿；`pack-install` 不受影响。

## Change map

- change_count: 1
- changes: `recorded-turn-baseline`
- why_this_many: 一个证据资产面（录制夹具 + replay 接线 + 断言 + 评审纪律）必须同批落；没有夹具就没有回放，没有回放就没有断言。
- not_split_because: 录制、回放、评审是同一份证据的生产与消费，拆开会让中间态既没有夹具也没有检查。
- landing_order: `recorded-turn-baseline`

## 落地关联

- change: `recorded-turn-baseline` (archived 2026-11-13)
