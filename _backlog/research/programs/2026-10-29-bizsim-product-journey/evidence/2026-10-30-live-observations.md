# 2026-10-30 实现阶段的 live 观察

> 读者：接手本 program 的工程或产品同学。本文件只记录**实际跑过**的观察与由此修掉的缺陷；没跑的一律写在「未观察」。
> 机读产物在 gitignored 的 `runtime/e2e/`；本文件是可入库的摘要。会话 id 用占位符。

## 1. 观察清单

| 观察 | 方式 | 结果 |
|---|---|---|
| 新案件创建与问题交接 | 真实 `createCase`（隔离 home，`runs/case-live-e2e`） | 案件建成，`RUN.md` 保留提交问题；H0 未确认前列表显示 `(H0 pending)` |
| 同 slug 并发创建 | 两个真实子进程同时创建同一 slug | 恰好一个成功、一个 `already exists`；无 staging 残留 |
| 会话自动挂接 | 真实 GUI 轮次（bizsim profile，Lead 预设） | 案件被自动挂接为 `session-<live-1>`，未使用手工 `bsim session` |
| trace 门禁 | `bsim check runs/case-live-e2e --gate trace` | **PASS** |
| 挂接态可见性 | GUI BizSim「案件」页截图 | 同屏可见「会话已挂接」与「会话未挂接」两种状态 |
| 重试生命周期 | 真实案件 `runs/case-pev-live` 上的 CLI 走查 | round 1→2→3 逐次开启；第 3 次失败后重确认与 H2 均被拒；ledger 3 条集合行、0 条 disposition 行 |
| 阻塞态投影 | 真实 dev server `GET /bizsim/projection` | `ask.hitl = {type:"blocked", options:""}`，refusals 点名 terminal block |
| 阻塞态相位轨 | `buildProcessDetail` 真实案件 | `candidates=done`, `validated=blocked` |
| 阻塞态列表标签 | GUI 案件页截图 | 该行显示「已阻塞」，同屏其它案件仍为「待你决定」 |

## 2. 由观察暴露并修掉的缺陷

四处只读面在「重试用尽」时都曾给出**无法兑现的承诺**，根源是它们读 `state.status` 或只看有无待办，而不是读已记录的 PEV-C lane：

1. **投影**：仍返回 `candidate_disposition` 四选项 + `refusals: []`。改为按确认集合派生 `blocked`（无选项）并在 refusals 说明。
2. **compass/status 下一步**：仍写「H2: record candidate_disposition; write FINAL」。改为由 `routeExhausted()` 事实驱动的 terminal-blocked 交接指引。
3. **案件行标签**：阻塞案件仍显示「待你决定」。改为 `cases.blocked`「已阻塞」。
4. **Process 相位轨**：真实耗尽时 CLI 不改 `status`（仍 `human_review_needed`），相位因此显示 `current`。改为注入 `retryExhausted` 事实显示 `blocked`。

另有一处基础设施观察：`session/created` 早于会话日志落盘，只在 created 上挂接会永久 unlinked；改为「首个 `session/event` 补挂一次」后成立（附回归测试）。

## 3. 未观察 / 不作声明

- **真人理解判断未取得**：没有任何真人在场确认「已阻塞」「会话已挂接」等提示是否易懂。这是 `docs/evaluation.md` 的 L4 delivery face，属 program 待办（README §11.2），不是任何单项 change 的落地证据。
- 暗色主题、窄屏/移动端布局未截图验证。
- headless profile 无法完成模型轮次（`deepseek-official` 无 key）；live 轮次走的是 bizsim Web profile 的可用路由。这不代表 headless 不可用，只代表该 profile 的凭据路径不同。
- 未做真实 BP 从 H0 到 published 的完整单会话交付（L4 的更强形态）。

## 4. 复现方式

```sh
source dev/env.sh
node probes/e2e/acceptance-setup.mjs          # 生成阻塞态真实案件并打印走查清单
node probes/e2e/cockpit-shot.mjs --workspace runs/case-acceptance --out runtime/e2e/cases.png
node probes/e2e/session.mjs --dsh-home "$PWD/runtime/harness-home" --prompt "Reply OK"
```

`probes/e2e/cockpit-shot.mjs` 只读页面、不发送消息；`session.mjs` 会真实发送一轮消息并写报告。
