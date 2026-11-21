---
status: 已结
opened: 2026-11-21
type: Task
review: agent
reviewed: 2026-11-21
reviewer: subagent:efdec833-4e6c-4c6d-af05-606c5f6742cf
review_note: AC1: tests/evidence/recorded-turn-replay.e2e.mjs :: the recorded turn replays through the real host keylessly (vendored source CLI + llm-replay, no API key, no provider I/O). AC2: tests/evidence/recorded-turn-replay.e2e.mjs :: asserts the regenerated on-disk session log surface (agentPreset lead, persona 推演主编+Lead, 23 tool faces, answer). AC3: tests/evidence/recorded-turn-replay.e2e.mjs :: breaking the replay mount goes red (negative control); spike removed tool-present 23 to 22. AC4: e2e lane in checks/test/suite-census.json + DSH_BIN pnpm verify 21 gates + pnpm test 1550 no skip + pnpm test:mutants 20/20.
---

# Issue: 用真实 dsh-llm-replay 升级静态录制回合快照（Tier-1 keyless）

> 来源研究：[2026-11-21-preventive-quality](../../research/2026-11-21-preventive-quality/README.md)（[底座与跨仓借鉴](../../research/2026-11-21-preventive-quality/2026-11-21-foundations-and-borrowing.md) + [预防蓝图](../../research/2026-11-21-preventive-quality/2026-11-21-prevention-blueprint.md)）；执行次序：在 [2026-11-21-preventive-single-owners](../2026-11-21-preventive-single-owners.md) 落地之后推进。

## 问题与期望结果

当前 `tests/evidence/recorded-turn.spec.mjs` 仅静态读取 `snapshots/session/lead-short/session.v4.jsonl` 并检查旧日志中的字段与字符串，**并未运行今天的 `presets/`、`skills/`、`cordis.patch.yml` 或 `bsim` 工具**。这恰好命中 `deepseek-harness/_faq_on_digested/29_keyless-meaning-boundaries/` 指出的反模式（静态读录像无法捕获真实 Loader 装配退化、工具派发回归或系统提示词漂移）。

同时，本仓 pinned `vendor/dsh`（`dsh-v0.2.1-rc.5`）的 `vendor/dsh/packages/test-support/README.md` 已经自带 `llm-replay`、`session-snapshot` 与 `loader-smoke`。

**期望结果**：先做一次有时间盒（≤1 个工作日）的可行性尖峰实验，回答“能否在**不破坏 `docs/evaluation.md` clean-clone 契约、不改 `vendor/dsh`、不显著拖慢默认 `pnpm test`**的前提下，把静态 `recorded-turn.spec.mjs` 升级为真正经 `dsh-llm-replay` 执行当前 pack 装配与独立 `workspace.expected/` 断言的 Tier-1 `keyless` 回放场景”；可行则转为 1 个正式 OpenSpec change 落地，不可行则以 0-change 诚实记录边界并关闭。

## 当前情况

- 已确认 pinned `vendor/dsh/packages/test-support/` 存在 `llm-replay`、`session-snapshot`、`loader-smoke`。
- **尖峰已执行并判 GO**：`llm-replay` 经 vendored 源码 CLI 以 keyless 方式驱动真实 BizSim `lead` 装配并回放现有 `lead-short` 录制回合，详见 `## 尖峰证据`。

## 尖峰证据

在隔离临时 `DSH_HOME`（无 `.credentials.yaml`、`env -u DEEPSEEK_API_KEY -u OPENROUTER_API_KEY BSIM_INHERIT_CREDENTIALS=0`）下实测：

1. **加载路径（Q1）**：`@deepseek-ai/dsh-llm-replay` 通过 vendored 源码 CLI（`node --import tsx/esm vendor/dsh/apps/cli/src/bin.ts`，即 `pnpm dsh`）组合进 `bizsim` profile（`--dump-config` 出现 `llm-replay` 行）；源码 CLI 经 tsconfig `paths` 把该包解析到 `vendor/dsh/packages/test-support/llm-replay/src`（实测：移走 `lib/` 仍能回放，零构建）。**关键边界**：npm 全局 `dsh`（`DSH_BIN`，`0.2.1-rc.5`）不打包该 test-support 包，用它启动报 `ERR_MODULE_NOT_FOUND: Cannot find package '@deepseek-ai/dsh-llm-replay'`。因此本测试**必须**用 vendored 源码 CLI，不能走 `DSH_BIN`。
2. **真实回合执行（Q3）**：bizsim `lead` 回合经 `llm-replay`（`providers: [deepseek-official]` + `- id: llm-deepseek / disabled: true`）零 key 回放，会话日志落盘 `session.v4.jsonl`：`agentPreset: lead`、`cwd` 为隔离 workspace、`version: 4`、23 个当前工具面、persona（BizSim+Lead）由当前 Loader 重新生成、`assistant/message` 答案 `BIZSIM-LEAD-RECORD-OK`。`llm-replay` 是纯本地适配器（README：routes never perform provider I/O），无模型服务商外网请求。
3. **负控可红（Q3/AC3）**：临时从 `packages/bizsim-pack/presets/lead/preset.patch.yml` 移除 `tool-present` 后重跑，工具面 23→22、`present` 消失，答案不变——证明断言读的是**今天代码重新生成的工具面**，而非静态读旧日志；已还原，`git status` 干净。
4. **墙钟**：冷启动 + 一回合 + 读日志约 **7s**（tsx 源码 CLI 已暖）；在 `pnpm test`（现有约 42–180s）预算内。
5. **clean-clone 归属（Q2）**：`tests/lib/host/*.spec.mjs` 只 import `packages/bizsim-pack/src/`，不 import `vendor/dsh`/`@deepseek-ai/*`。回放测试用 vendored 源码 CLI，落在 `e2e` 车道（spawn 产品），归 `pnpm test`（其已要求 vendor build 供 spec 车道 `client-modules`；回放测试本身经 tsx 源码解析 llm-replay，不新增构建前提）；`pnpm verify` 不跑测试车道，不受影响。

## 未决问题

1. **Clean-clone 边界**：已答——经 tsx 源码 CLI 启动、`llm-replay` 解析到 `src`（零构建）；测试落 `e2e` 车道、归 `pnpm test`，不用 `DSH_BIN`。
2. **录制资产与隐私**：复用现有脱敏 `snapshots/session/lead-short/session.v4.jsonl`（无凭据、投影化）；工具调用/工作区副产物需要一次新 `with-key` 录制，本 change 不做（属后续 human 录制工作，独立审阅 `git diff`）。
3. **停止判据**：未触发——不改 `vendor/dsh`、keyless clean-clone 不破坏（e2e 归 `pnpm test`）、单场景 ~7s。

## 下一步

1. ~~执行 ≤1 工作日的可行性尖峰~~ 已完成并判 GO；
2. 将 `## Change map` 决断为 `1`（`keyless-llm-replay-baseline`，能力 `host-boundary`），`pnpm backlog:move` 至 `待落地`，按 Path A 落地。

## 方案与取舍

- **方案 A（推荐先做尖峰验证）**：用 pinned `vendor/dsh` 的 `llm-replay` 驱动真实 `dsh` headless profile + 本仓 `packages/bizsim-pack` 组合，执行 1 个最小工具回合（如调用 `bsim` 只读/写入动作），输出新会话日志并与独立 `workspace.expected/` 比对；**不替代** `with-key` 真实模型验收（谨守 FAQ 29：“`keyless` proves plumbing; only `with-key` proves the agent works against a real model”）。
- **方案 B（回退 / no-go 基线）**：若 `llm-replay` 强耦合 `vendor/dsh` 内部构建或无法在干净克隆稳定运行，则保留 `snapshots/surface/assembled.json`（真实 tarball 组装面）+ 显式把 `tests/evidence/recorded-turn.spec.mjs` 降级标注为“静态格式回归，不冒充回放”，避免虚假安全感。

## 验收标准

- **AC1（真实代码执行，而非静态读旧日志）**：在隔离临时工作区中通过 `dsh-llm-replay` 驱动当前 `packages/bizsim-pack` 实际装配（真实 Loader、当前 `presets/lead/preset.patch.yml` 与技能目录）执行至少 1 个完整无密钥回合，不向真实模型服务商发任何网络请求（显式使用 `*-no-call` 哨兵或纯本地 replay 适配器）。
- **AC2（独立世界状态期望）**：场景断言真实落盘的工作区/会话产物（`workspace.expected/` 或独立文件状态断言），不被 `refresh`/`record` 自动覆盖；仅靠模型自述文本不能通过。
- **AC3（负控可红）**：故意破坏当前 `packages/bizsim-pack` 的 preset 工具声明或插件装配（例如移除一个必挂工具或破坏 `cordis.patch.yml`），回放测试必须真实报红（证明跑的是今天的代码而非静态日志）。
- **AC4（车道归属与 clean-clone 诚实度）**：准确落定车道（`e2e` 或 `entry`）并实测墙钟耗时与 clean-clone 行为（`pnpm verify`、`pnpm test` 零静默 skip）；若触发 no-go 条件，则以 0-change 清晰记录实测阻塞与降级标注后关闭。

## Change map

- change_count: 1
- changes: keyless-llm-replay-baseline
- why_this_many: 尖峰已实证可经 vendored 源码 CLI 零 key 回放真实 `lead` 装配（AC1..AC3 全部满足），是一个可观察行为、归单一 `host-boundary` 能力，1 个 change 完整承载。
- not_split_because: 仅涉及单一 `keyless` 回放能力与 `host-boundary` 接缝；测试与静态降级标注同属一个可观察行为，不按文件/车道拆分。
- landing_order: 排在 [2026-11-21-preventive-single-owners](../2026-11-21-preventive-single-owners.md) 全部 3 个 change 落地之后执行。

## 落地关联

- change: `keyless-llm-replay-baseline` (archived 2026-11-21)
