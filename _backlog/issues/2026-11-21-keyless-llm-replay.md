---
status: 推敲中
opened: 2026-11-21
type: Task
---

# Issue: 用真实 dsh-llm-replay 升级静态录制回合快照（Tier-1 keyless）

> 来源研究：[2026-11-21-preventive-quality](../research/2026-11-21-preventive-quality/README.md)（[底座与跨仓借鉴](../research/2026-11-21-preventive-quality/2026-11-21-foundations-and-borrowing.md) + [预防蓝图](../research/2026-11-21-preventive-quality/2026-11-21-prevention-blueprint.md)）；执行次序：在 [2026-11-21-preventive-single-owners](../_archive/issues/2026-11-21-preventive-single-owners.md) 落地之后推进。

## 问题与期望结果

当前 `tests/evidence/recorded-turn.spec.mjs` 仅静态读取 `snapshots/session/lead-short/session.v4.jsonl` 并检查旧日志中的字段与字符串，**并未运行今天的 `presets/`、`skills/`、`cordis.patch.yml` 或 `bsim` 工具**。这恰好命中 `deepseek-harness/_faq_on_digested/29_keyless-meaning-boundaries/` 指出的反模式（静态读录像无法捕获真实 Loader 装配退化、工具派发回归或系统提示词漂移）。

同时，本仓 pinned `vendor/dsh`（`dsh-v0.2.1-rc.5`）的 `vendor/dsh/packages/test-support/README.md` 已经自带 `llm-replay`、`session-snapshot` 与 `loader-smoke`。

**期望结果**：先做一次有时间盒（≤1 个工作日）的可行性尖峰实验，回答“能否在**不破坏 `docs/evaluation.md` clean-clone 契约、不改 `vendor/dsh`、不显著拖慢默认 `pnpm test`**的前提下，把静态 `recorded-turn.spec.mjs` 升级为真正经 `dsh-llm-replay` 执行当前 pack 装配与独立 `workspace.expected/` 断言的 Tier-1 `keyless` 回放场景”；可行则转为 1 个正式 OpenSpec change 落地，不可行则以 0-change 诚实记录边界并关闭。

## 当前情况

- 已确认 pinned `vendor/dsh/packages/test-support/` 存在 `llm-replay`、`session-snapshot`、`loader-smoke`。
- 尚未验证在无 `vendor:build` 的 clean-clone 环境下运行 `llm-replay` 的真实依赖链、墙钟耗时、以及是否与 `DSH_BIN` 策略冲突（参见 `docs/evaluation.md` clean-clone 基线）。
- 本卡保持 `推敲中` 与 `change_count: pending`，排在 [2026-11-21-preventive-single-owners](../_archive/issues/2026-11-21-preventive-single-owners.md) 之后顺序推进，避免构建不确定性阻塞确定性主干的归档。

## 未决问题

1. **Clean-clone 边界**：调用 `vendor/dsh/packages/test-support/llm-replay` 是可直接通过 `tsx`/Node 源码启动，还是强依赖 `pnpm vendor:build`？若强依赖构建产物，应放入 `entry` 车道、独立可选命令，还是判定 no-go？
2. **录制资产与隐私**：是否复用现有 `snapshots/session/lead-short/session.v4.jsonl` 作为脱敏剧本，还是需要一次新的带工具调用的 `with-key` 最小录制（由独立人工审阅 `git diff`）？
3. **停止（no-go）判据**：若实现需要修改只读 `vendor/dsh`、破坏无密钥 clean-clone `pnpm verify` / `pnpm test`、或单场景耗时超过可接受预算且无法稳定隔离，立即停止并记录边界，不强行保留脆弱资产。

## 下一步

1. 完成 [2026-11-21-preventive-single-owners](../_archive/issues/2026-11-21-preventive-single-owners.md) 后，为本卡执行 ≤1 工作日的可行性尖峰（验证加载路径、无密钥零外网请求、独立工作区期望与负控）；
2. 根据尖峰结果把 `## Change map` 从 `pending` 决断为 `1`（`keyless-llm-replay-baseline`，能力 `host-boundary`）或 `0`（`none: <no-go 证据>`），随后按 `_backlog/AGENTS.md` 流转至 `待落地` 实施或 `已结` 归档。

## 方案与取舍

- **方案 A（推荐先做尖峰验证）**：用 pinned `vendor/dsh` 的 `llm-replay` 驱动真实 `dsh` headless profile + 本仓 `packages/bizsim-pack` 组合，执行 1 个最小工具回合（如调用 `bsim` 只读/写入动作），输出新会话日志并与独立 `workspace.expected/` 比对；**不替代** `with-key` 真实模型验收（谨守 FAQ 29：“`keyless` proves plumbing; only `with-key` proves the agent works against a real model”）。
- **方案 B（回退 / no-go 基线）**：若 `llm-replay` 强耦合 `vendor/dsh` 内部构建或无法在干净克隆稳定运行，则保留 `snapshots/surface/assembled.json`（真实 tarball 组装面）+ 显式把 `tests/evidence/recorded-turn.spec.mjs` 降级标注为“静态格式回归，不冒充回放”，避免虚假安全感。

## 验收标准

- **AC1（真实代码执行，而非静态读旧日志）**：在隔离临时工作区中通过 `dsh-llm-replay` 驱动当前 `packages/bizsim-pack` 实际装配（真实 Loader、当前 `presets/lead/preset.patch.yml` 与技能目录）执行至少 1 个完整无密钥回合，不向真实模型服务商发任何网络请求（显式使用 `*-no-call` 哨兵或纯本地 replay 适配器）。
- **AC2（独立世界状态期望）**：场景断言真实落盘的工作区/会话产物（`workspace.expected/` 或独立文件状态断言），不被 `refresh`/`record` 自动覆盖；仅靠模型自述文本不能通过。
- **AC3（负控可红）**：故意破坏当前 `packages/bizsim-pack` 的 preset 工具声明或插件装配（例如移除一个必挂工具或破坏 `cordis.patch.yml`），回放测试必须真实报红（证明跑的是今天的代码而非静态日志）。
- **AC4（车道归属与 clean-clone 诚实度）**：准确落定车道（`e2e` 或 `entry`）并实测墙钟耗时与 clean-clone 行为（`pnpm verify`、`pnpm test` 零静默 skip）；若触发 no-go 条件，则以 0-change 清晰记录实测阻塞与降级标注后关闭。

## Change map

- change_count: pending
- changes: none
- why_this_many: 需先完成时间盒可行性尖峰，确认 `vendor/dsh` `llm-replay` 在 clean-clone 下的构建前提与车道归属，再决断为 `host-boundary` 1 change 落地，或触发 no-go 转 `0` change 收口。
- not_split_because: 仅涉及单一 `keyless` 回放能力与 `host-boundary` 接缝，若 go 则 1 个 change 即可完整承载。
- landing_order: 排在 [2026-11-21-preventive-single-owners](../_archive/issues/2026-11-21-preventive-single-owners.md) 全部 3 个 change 落地之后执行。
