# Executive UX — live checks

- date: 2026-10-28 (second pass 21:20–21:45)
- environment: `runtime/harness-home`, `bizsim` profile, port 3133 (dev server),
  headless Chrome 156 via CDP; model `DeepSeek-V4.1-Flash`
- consumer: [issue 2026-10-28-executive-ux](../../../issues/2026-10-28-executive-ux.md)

## 1. One real Lead turn — five-line brief

Probe: `probes/session/lead-turn-probe.mjs` (one turn, no file reads, no tools).

```text
进度：情景推演已完成，正在进入综合阶段。
结论：仅基准情景覆盖现金成本，其余情景均未通过该项检查。
依据：B-04、B-12。
待定：不需要你来决定；验证尚未运行，留待 PEV-A 处理。
可靠性：证据 7/9；验证未运行。
```

`systemHasBizSim: true`, one turn, one step, no tool errors. Proves the preset
rule reaches the model; not a full H0–H2 run.

## 2. Real page render (second pass)

CDP steps: open the left sidebar, open the `评估华东数据中心方案` session, open the
right sidebar, open `BizSim Cockpit` / `推演过程` / `案件`.

- shell language: Chinese (`探索未至之境`, `描述你想要构建的内容`, `工作区内修改`)
  after `locale: zh` was added to the dev profile.
- Brief: header `决策简报 · 快速评审 · case-c2-e2e`; `可逆性: 可逆`;
  `反对 cfo: … — 解决: committed cash`; gaps split into `影响` and `路径`;
  recommendation rendered once (option tag), not repeated below.
- Process: `已评审 进行中 快速评审：无需独立评审`; `候选 不适用` and
  `已验证 不适用` (no duplicated summary); `已关闭 待走 待关闭与交付`;
  HITL rows `采纳 · 人工 · 已确认`; technical detail folded with gate counts.
- Cases: groups `待你决定 / 进行中 / 已关闭`; the current case is first and
  tagged `当前`; `5 个案件`, `另有工作区不是案件: 10`.
- Terminal pane: disabled in this profile; the right-sidebar guide no longer
  lists `新建终端`.
- Case switch: opened `case-haitai-ai-cost` from Cases; its Process showed
  `DEC-002 基准授权 / DEC-003 路线选择 / DEC-004 采纳决定`, i.e. the new case,
  not the previous `case-c2-e2e`.

## 3. Defects this pass found and fixed

| Defect | Fix |
|---|---|
| dev profile had no locale → English shell | profile `locale: zh` |
| `reversibility: two_way` rendered raw | `reversibility.*` dictionary + `reversibilityLabel` |
| countercase line rendered `— 无:` | use `view.resolve` (`解决`) |
| gap impact fell back to `route` | impact and `路径` rendered separately |
| recommendation repeated below the options | render the note only when no option carries the tag |
| `候选/已验证 不适用` + `已生成/已完成` contradiction | empty summary for `n/a` phases |
| `已关闭 待走` + `已关闭并交付` contradiction | `closed` summary follows `pending`/`current` |
| HITL row `adopt · user · confirmed` | `hitl.option/owner/status` dictionaries |
| right-sidebar guide showed `新建终端` | profile disables `ui-sidebar-terminal` |

## 4. Limits

- This old case's `DECISION.json` is English (generated 2026-10-23); C1 only
  applies to new runs. UI labels are Chinese, content language is data.
- No full H0–H2 run, no three-person walkthrough, no 390/dark pass.
- The CDP scripts live under `runtime/e2e/` (gitignored) and are not a repository
  gate yet. Turning them into a gate is the follow-up.
