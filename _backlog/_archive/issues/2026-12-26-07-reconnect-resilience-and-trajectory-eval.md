---
status: 已结
opened: 2026-12-26
type: Task
review: agent
reviewed: 2026-12-26
reviewer: subagent:fa98bb89-df75-4546-b86a-228a858788a0
review_note: AC1: packages/bizsim-pack/src/client/decision/brief.tsx + src/client/decision/dossier-sections.tsx + src/client/contract/{types,dictionaries-zh,dictionaries-en}.ts + src/client/registration.tsx + tests/contracts/dsh-whole-client-reconnect.vitest.ts + tests/contracts/cockpit-first-screen.spec.ts + pnpm test:client:whole (6/7 parallel, dsh-whole-client-decision.vitest.ts 14/14 standalone); AC2: packages/bizsim-pack/src/lib/trajectory-diagnose.ts + tests/fixtures/session/{outside-case-read,tool-desc-language-drift}.known-bad.v4.jsonl + tests/lib/evidence/trajectory-diagnose.spec.ts (COMMAND_VALUE_FLAGS 6 boundary cases, 20/20 + 26/26 post-fix); AC3: probes/eval/fixtures.ts + probes/eval/cases/{basis-incomplete-image-pdf-materials,basis-conflicting-numbers-hard-constraint,compact-restricted-rerun-iter2-basis}/case.json + tests/checks/eval/eval-self-check.test.ts + pnpm probe:eval -- --self-check (29/29, evalSetSha=35397b67d007); AC4: pnpm verify --strict-warnings (32/32) + pnpm test:spec (re-run 5/5 59/59) + pnpm test:e2e (re-run lifecycle.e2e.ts 7/7) + pnpm test:checks (fixed tests/lib/method/multi-period-cashflow.spec.ts -> 3/3 34/34); T-027 and T-023 remain explicitly open/human-owned.
---

# Issue: 长跑断线自恢复状态机与高危实跑轨迹体检闭环（#5）

> 研究来源：[live-run-reliability-and-trust-ux](../../research/2026-12-26-live-run-reliability-and-trust-ux/README.md) · [定稿底稿](../../research/2026-12-26-live-run-reliability-and-trust-ux/live-run-reliability-and-trust-ux.md)

## 问题与期望结果

长推演最脆弱的不是理想直线流程，而是中断重连恢复与缺少持续复跑的高危压测剧本：
- `brief.tsx` 在 `noCase` 时的 `bindAttemptsRef` 3 次轮询失败后会静默退出，网络瞬断耗尽机会后无法在重连时自恢复，也缺少可恢复提示；
- `trajectory-diagnose.ts` 尚未内置 `T-035`（案件外乱读嗅探）与 `T-036`（中文案件工具描述漂英文嗅探），问题只能靠人工逐轮翻日志；
- `probes/eval/cases/` 尚未覆盖残缺/图片页混排 BP、数字自相矛盾/未达硬约束 BP、`restricted` 材料 + 压缩/重跑续跑 3 类高危场景。

期望结果：前端重连自恢复与无头 L3.5 高危评测严格分层落地，把 `T-035` / `T-036` 嗅探器与 3 组高危切片固化进仓内标准位置，并如实保留 `T-027` 与 `T-023` 的人类/实录边界。

## 当前情况

- 自动绑定逻辑位于 [brief.tsx](../../../packages/bizsim-pack/src/client/decision/brief.tsx)（历史相关缺陷：[BUG-1200](../bugs/BUG-1200-resume-draft-uninjected-conversation.md)、[BUG-1201](../bugs/BUG-1201-resume-blank-session-locked-readonly.md)）。
- 轨迹诊断器位于 [trajectory-diagnose.ts](../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts)。
- L3.5 评测框架位于 [probes/eval/README.md](../../../probes/eval/README.md)（`probes/eval/cases/`）。
- 对应调研结论 `#5` 已定稿并通过定性前对抗自审（修正测试目录至 `tests/contracts/`），本卡停在 `推敲中` 供用户 Review。

## 未决问题

- 请确认 3 组高危 L3.5 剧本先以无 Key `pnpm probe:eval -- --self-check` 金样本回归固化进仓；`T-027` 待有登录模型时补录 1 条实录工具调用轨迹，`T-023` 真人 L4 走查严格保留人工执行。

## 下一步

用户审阅确认且前述可靠性基座就绪后，执行 `pnpm backlog:move 2026-12-26-07-reconnect-resilience-and-trajectory-eval --status 待落地`，开启 `reconnect-resilience-and-trajectory-eval`。

## 方案与取舍

- **前端断线自恢复状态机（`brief.tsx`）**：
  - 将 `bindAttemptsRef` 3 次静默退出升级为显式 `idle | binding | bound | failed` 状态机——明确区分 `idle`（空白会话未匹配任何案件，不弹报错条）与 `failed`（已匹配案件但 `/bizsim/cases` 或 `/bizsim/session/enter` 网络/HTTP 连续失败 3 次）；
  - 将 `wsConnected = useConnectionConnected()` 提前至 `useEffect` 之前，连接由 `false → true` 恢复时自动复位重试计数并重绑；`failed` 态提供「重新关联当前案件」按钮与直达「案件」列表入口；
  - 在 `tests/contracts/`（`dsh-whole-client-decision.vitest.ts` 或专项 `.vitest.ts`）固化断线重连 + `restricted`/`blocked` 恢复回归。
- **轨迹嗅探器（闭环 `T-035` / `T-036`）**：
  - `outside-case-read`（`T-035`）：白名单覆盖绑定案件目录、`<workspace>/runs/_inbox-*`、`<workspace>/runs/_run-settings.json`、`$DSH_HOME/attachments/`、随包发行参考文档与 `BSIM_CLI_INVOCATION_RE` CLI 执行，并与既有 `source-tree-fishing` / `host-home-fishing` 去重防双报，配已知坏夹具；
  - `tool-desc-language-drift`（`T-036`）：`state.language === 'zh'` 下统计 Lead 工具调用 `description` 漂移为纯英文的比例与样本，配已知坏夹具。
- **无头 L3.5 高危阶段切片（`probes/eval/cases/`）**：
  - 固化 3 组高危用例（无 Key 跑 `--self-check`，有 Key 留存 `transcripts/`）：① 残缺材料 + 图片页混排 BP；② 数字自相矛盾 + 未达硬约束 BP；③ `restricted` 敏感材料 + 压缩后/`iteration >= 2` 重跑续跑。
- **合规边界**：不把浏览器 WS 塞进无头 `probes/eval`；`T-027` 待有真实登录模型时录制并通过 `tools/evidence/project-session.ts` 投影；`T-023` 真人 L4 走查严格保留人工执行，绝不以代理走查替代。
- **禁区与触发器核对**：守住 [R-001](../../../openspec/rejected/platform.md#r-001)（不改 `vendor/dsh/`）、[R-046](../../../openspec/rejected/cockpit.md#r-046)（不在 `pnpm test` 塞真 Chrome）、[R-049](../../../openspec/rejected/repo.md#r-049)、[R-054](../../../openspec/rejected/repo.md#r-054)（复用原生 `probes/eval`，不把 `n=1` 当发布硬门禁）；直接回应 `T-035`、`T-036`，明确说明 `T-023` / `T-027` 边界。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/workspace-ui/spec.md`, `openspec/specs/run/evidence/spec.md`
- 入口: 驾驶舱 `brief.tsx` 案件绑定与重连恢复、`pnpm probe:trajectory`、`pnpm probe:eval -- --self-check`
- 看到: 网络断开恢复后自动重绑当前案件，极端失败提供可恢复按钮且不打扰空白新会话；`trajectory-diagnose` 对已知坏夹具精准报出 `outside-case-read` 与 `tool-desc-language-drift`；3 组高危 L3.5 用例纳入 `probes/eval/cases/` 并稳定通过 `--self-check`
- 反例: 断网 3 次轮询耗尽后重连永久空白死屏；正常空白新会话误弹报错条；`bsim` CLI 合法执行被 `outside-case-read` 误报；已知英文漂移或越界读夹具未被嗅探器捕获
- 证据面: `tests/contracts/dsh-whole-client-decision.vitest.ts`、`tests/contracts/cockpit-async-interleaving.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/evidence/trajectory-interrupted.spec.ts`、`pnpm probe:eval -- --self-check`、`pnpm test:client:whole`、`pnpm verify`
- 明确不做: 不改 `vendor/dsh/`、不把浏览器 WS 塞进无头 `probes/eval`、不另建非 DSH 评测框架、不以代理走查替代 `T-023` 真人 L4 验收、优先 `MODIFIED` `cockpit/workspace-ui` 既有需求

## 验收标准

- **AC1**：`brief.tsx` 升级为 `idle | binding | bound | failed` 显式状态机，区分正常空白会话（`idle`）与连续接口失败（`failed`）；`wsConnected` 从 `false → true` 时自动复位重试并重绑；`failed` 态提供「重新关联当前案件」与「案件」列表入口；`tests/contracts/` 固化断线重连 + `restricted`/`blocked` 恢复回归。
- **AC2**：`trajectory-diagnose.ts` 实现白名单化 `outside-case-read`（去重防双报、豁免 `BSIM_CLI_INVOCATION_RE`）与 `tool-desc-language-drift`，均附已知坏夹具并在单测中证明红灯可捕获。
- **AC3**：`probes/eval/cases/` 新增 3 组高危阶段切片并通过 `pnpm probe:eval -- --self-check` 卫生与确定性校验。
- **AC4**：`pnpm test:client:whole`、`pnpm verify` 全绿；`T-027` 与 `T-023` 边界状态诚实保留，不越权代办。

## Change map

- change_count: 1
- changes: reconnect-resilience-and-trajectory-eval
- why_this_many: 严守 `R-049`（`<= 2` capabilities / `<= 4` requirements）收紧为 1 个 `standard` 变更，同时涵盖客户端重连绑定状态机（`cockpit/workspace-ui`）与无头轨迹嗅探器及 L3.5 高危切片（`run/evidence`）。
- not_split_because: 均服务 `#5` 长跑稳定性与持续体检闭环，合计仅涉 2 个 capability 且保留 100% AC1–AC4。
- landing_order: reconnect-resilience-and-trajectory-eval

## 落地关联

- change: `reconnect-resilience-and-trajectory-eval` (archived 2026-12-26)
