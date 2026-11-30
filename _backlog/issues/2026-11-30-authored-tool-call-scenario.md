---
status: 推敲中
opened: 2026-11-30
type: Task
---

# Issue: authored 工具调用场景：T-027 之下的无钥台阶

## 问题与期望结果

**问题。** 本仓产品是"BP 进 → 治理下的 what-if 推演、专家面板、决策简报出"，全部靠工具调用完成。`snapshots/session/` 唯一的录制 `lead-short` 的 prompt 是 "Do not read files, call tools"，23 → 20 个事件里零 `tool/call`——它证明 preset 装配到达模型，**证明不了任何 BizSim 工具流**。DSH 政策（`vendor/dsh/docs/testing.md` L55）："Every non-trivial model-, protocol-, or human-visible change adds or updates a keyless recorded-session scenario in the same PR"。`bsim init`、`panelist`、`validator`、skill 加载——没有一条被组装转录钉住。

归档卡 `2026-11-30-dsh-test-doctrine-internalization` 把这件事留给 T-027，偏差理由是"需要真实密钥"。**这个理由只对 `recording: live` 成立。** 原计划 Change C 本来就是 `recording: authored`（手写 JSONL）。DSH 自己的 `vendor/dsh/snapshots/session/skill-load/` 就是 `recording: authored`：手写的 `tool/call`（可读 `callId`）、`{{message:N}}` id、手工 `stream` 数组，与 live 录制的 `tool-call-turn` 走同一条回放路径。64 个 web 场景也全是 authored。authored 是 T-027 之下的合法台阶，**今天就能做，不需要密钥**。

**期望结果。** `snapshots/session/` 下出现第一条工具调用场景：用户让 Lead 跑 `bsim init`，assistant 发 `bash` tool-call，真 `bsim` 落盘，assistant 收尾；`workspace.final: true` + `workspace.expected/` 整树 oracle；keyless 回放绿且有两个负控。它不证明"今天的模型会这么选"（那是 T-027 的 live 录制），它证明"**今天的装配 + 今天的 `bsim` 在这条已知的工具调用轨迹上产出已知的世界**"。

## 当前情况

- 模板：`vendor/dsh/snapshots/session/skill-load/`（authored，含 `tool/call` + `tool/result`，`snapshot.yml` 用 `systemPromptSource`/`toolSchemasSource` 借 `text-turn` 的 sidecar）；`vendor/dsh/snapshots/session/fs-write/`（`workspace.final: true` + `workspace.expected/`）。
- 投影工具：`tools/evidence/project-session.mjs`（2026-11-30 落地）——手写完的 JSONL 可以跑一遍确认是不动点。
- 回放驱动：`tests/evidence/recorded-turn-replay.e2e.mjs`（`bootAndReplay`：临时 home → 装 pack → 写 patch（禁 title-llm、挂 llm-replay）→ Web RPC 一回合 → 收割日志）。它现在硬编码 `lead-short` 与 prompt；要遍历场景需抽 helper。
- 守卫：`tests/evidence/snapshot-manifests.spec.mjs` 已对"每个带 `snapshot.yml` 的目录"检查 manifest、世代、pin owner、不动点、`workspace.final` 配 oracle。新场景自动进守卫。
- DSH 纯函数可用（vendored `lib/index.js`，`node:test` 下已验证）：`captureExpectedWorkspaceSnapshot`（整树 oracle）、`captureWorkspaceSnapshot`、`EMPTY_WORKSPACE_MARKER`、`normalizeSessionSnapshots`。
- `bsim init` 的落盘形状：`<workspace>/runs/case-<slug>/state.json` + run 目录（`bsim` 是唯一 state writer，CHARTER）。
- 依赖：无前置。`snapshots-fixed-point`（2026-11-30）已把不动点规则与投影工具落地，本卡直接用。

## 未决问题

1. **手写 `assistant/message.stream` 的格式**：DSH `skill-load` 的 stream 是 `block-start` / `reasoning-chunks` / `tool-call-chunks` / `block-end` 序列。需要确认 `llm-replay` 对 authored stream 的最小合法形状（`vendor/dsh/packages/test-support/llm-replay/README.md` "How the fixture works"），以及 `replayState` 对 authored 场景是否可省。
2. **工具结果正文**：`tool/result` 事件要写真的 `bsim init` stdout 吗？DSH 的 `tool-call-turn` 带真结果。但 `bsim init` 的输出含 slug、路径（已 `{{cwd}}`）、可能含时间戳。倾向于：结果正文写实但经投影 tokenize；`workspace.expected/` 才是世界 oracle。
3. **驱动放哪**：扩展 `recorded-turn-replay.e2e.mjs` 遍历场景，还是在 `tests/evidence/` 下新建一个遍历场景的 e2e 套件。倾向新建（原归档卡 Change C 第 4 条的计划），把 `bootAndReplay` 抽到 `tests/helpers/`。
4. **`assertConsumed()`**：`llm-replay` 的"录制脚本被全部消费"断言，现驱动没调。authored 场景有 2 个 model call（tool-call 步 + 收尾步），值得加。

## 下一步

回答未决 1（读 llm-replay 源码确认 authored stream 最小形状）→ 写一张 `待落地` 卡：`## Change map` 1 个 `skip_specs` 变更 → 落地。

## 方案与取舍

**方案（草案）。** 一个 `skip_specs: true` 变更：

1. `snapshots/session/lead-bsim-init/`：
   - `snapshot.yml`：`version: 1`、`scenario: lead-bsim-init`、`profile: web`、`recording: authored`、`header: {class: lead, systemPromptSource: lead-short, toolSchemasSource: lead-short}`（借 pin owner 的 sidecar——同 class 字节相同）、`workspace: {final: true}`。
   - `session.v4.jsonl`：header（`{{session:1}}`/`{{cwd}}`/`agentPreset: lead`）+ permission/sandbox/approval + user 任务（"用 bsim 给这份 BP 建案，slug 用 auth-test"）+ `{{system}}` + `request/header` `{{tools}}` + `assistant/message`（`bash` tool-call：`./bin/bsim init …`）+ `tool/call` + `tool/result` + `assistant/message`（收尾文本）+ `turn/end`；全部 `{{message:N}}`，经 `project-session.mjs --check`。
   - `workspace.expected/runs/case-auth-test/state.json` + run 目录（真跑一次 `bsim init` 收割，再人审）。
2. 驱动：从 `bootAndReplay` 抽出 `tests/helpers/` 下的共享驱动（参数化 prompt / fixture / workspace），再新建一个遍历 `snapshots/session/` 每个 manifest 的 e2e 套件（原归档卡 Change C 第 4 条的计划名是 snapshot-scenarios）；每场景：回放 → 读日志 → 比 sidecar（pin owner）→ 比 `workspace.expected`（`captureExpectedWorkspaceSnapshot` vs `captureWorkspaceSnapshot`）→ `assertConsumed()`。
3. 负控：篡改 `workspace.expected` 一字 → 红；篡改 `tool/call` 的 arguments → 回放出的 `state.json` 落在不同 slug → 整树比对红。
4. `snapshots/session/README.md`、`snapshots/AGENTS.md` 登记场景；`pnpm test:census`。

**取舍。**
- 用 authored 不等 live：live 需要 maintainer 有签名模型且在场；authored 今天就能把"工具流被组装转录钉住"这件事从 0 变 1。live 版本（T-027）来时直接用 `project-session.mjs` 投影，替换或并列。
- 借 sidecar 不复制：同 header class 字节相同，DSH 规则是一个 pin owner 其他借用。
- `bsim init` 而非 `panelist`：`init` 落盘最确定（`state.json` 一个文件），`workspace.expected` 最小；`panelist` 涉及模型子调用，是下一张卡。
- 不引入 vitest / `defineAcpSnapshotSuite`：纯函数够用，现驱动是 `node:test`。

## 验收标准

（草案，`待落地` 时定稿）

- AC1：`snapshots/session/lead-bsim-init/` 经 `snapshot-manifests.spec.mjs` 全部守卫绿（manifest 闭集、世代、不动点、`workspace.final` 配 oracle）。
- AC2：keyless 回放绿——真 Loader 启动、真 `bsim` 被调用、`runs/case-auth-test/state.json` 真落盘、`workspace.expected` 整树相等、`assertConsumed()` 通过、无 provider I/O。
- AC3：两个负控实跑红：改 `workspace.expected` 一字；改录制 `tool/call` 的 arguments。
- AC4：`lead-short` 两条用例不受影响；`pnpm verify`、受影响 lane 绿；census 同步。

## Change map
- change_count: pending
- changes: none
- why_this_many: capability boundary open — awaiting 未决 1（authored stream 最小形状）before deciding whether the driver extraction is part of the same change or a prerequisite.
- not_split_because: pending — decided at `待落地`; if the driver extraction stays inside the one change, it is because the scenario cannot replay without it.
- landing_order: pending — single change expected.
