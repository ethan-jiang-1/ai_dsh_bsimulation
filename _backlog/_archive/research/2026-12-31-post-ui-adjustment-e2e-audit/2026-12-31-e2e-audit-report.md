---
topic: post-ui-adjustment-e2e-audit
intent: 本轮 E2E 走查的阶段报告：先给出证据最硬的机制族、已排除的误报和下一步讨论方向
---

# E2E 走查阶段报告（2026-12-31）

> 详细材料与逐页覆盖见 [post-ui-adjustment-e2e-audit.md](post-ui-adjustment-e2e-audit.md)。
> 本轮是 **调研**，不是修 bug；没有改产品源码，只改了隔离 E2E sandbox 的 runtime 数据。

## 一句话结论

最近 UI/UX 调整里确实有可复现的问题；最值得注意的不是单页文案，而是 **展示语义（单位/错误/链接）**、**动作能力（只读/阻塞/适配）** 和 **验证世界（host 代际/E2E 目标）** 三条跨页契约没有单一 owner。现有 `test:client:whole` 与 `test:page` 全绿，没有覆盖这些实页语义。

## 证据最硬的发现

| # | 页面 / 动作 | 实际看到 | 为什么不是文案小修 |
|---|---|---|---|
| A1 | GuidePage 第 2 关 · 敏感性排行 | 良品率 `波动影响 130052000.0%`；月订单量 `1,483,600 unit/month`；月流失率 `32996343.1%` | `runCausalTornado` 把主指标差额配上输入变量单位；同数据第 3 关显示 `130.1 万 CNY` |
| A1b | GuidePage 第 2 关 · 滑块/汇总 | `第24个月MRR` 的 `CNY/month` 显示成 `万 CNY`；`CNY/(customer*month)` 显示成 `CNY` | 同一格式化器用 `split('/')[0]` 丢掉周期/分母；第 1 关又是 `8000000 CNY` / `0.86 ratio` 的原始格式 |
| A2 | `case-story-blocked` · 简报降级提示 | `有内容门禁错误（），显示的是降级视图` | 无路径前缀的 gate error 被 `gateFileNames()` 抽成空串，模板照填空括号 |
| A3 | GuidePage 第 5 关 · “打开一页纸干净简报” | 链接是 `bizsim/final?specimen=...`，打开 raw FINAL（HTML comment、64-hex digest、`no_go` 等）；补 `&format=clean` 才是真的一页纸 | 新 GuidePage 自己拼 URL 漏了 clean 参数；同页“洁净版简报”用对了 |
| A4 | `case-malformed` · 卡片与预览 | 文案说“仍可打开查看其余只读内容”，但 Open 按钮 disabled；点卡片预览也只有 `assessment/DECISION.json: unreadable or invalid JSON` | 提示、按钮、预览对同一个 error 给出三个不一致的事实 |
| A5 | `case-pev-live` 等 5 个旧案 · Brief | `部分工作台数据校验失败：... unit "EUR/seat/year" has multiple slash-separated qualifiers` | 旧案 v11（`legacy:false`）的旧单位语法被新校验拒绝；UI 直接透出英文 parser 文案 |
| B4 | `case-story-blocked` / `case-pev-live` · 只读复盘 | 提示“流程已阻塞 · 待处理”，但只有“打开简报 / 开启全新商业推演” | `block_disposition` 的恢复原因藏在 projection 里，界面没有可见动作 |
| T1 | `probe:ui-sweep --live` | E2E 服务在 3133，探针实际跑到 3132 的默认 dev GUI（报告 `targetOrigin` 也是 3132） | 审计工具没有跟随 `dev:gui --e2e` 的隔离世界，容易把别的 GUI 的绿当成 E2E 的绿 |

**已排除的误报**：旧 host 进程让 `/bizsim/methods`、`/bizsim/specimens` 404，Guide 显示“预置示范暂不可用”，重启 host 即消失；`accept-pack` 看起来“不刷新”，实际是点击后约 10 秒才完成（直接 POST 约 2.4 秒），最终状态正确。两者都已写进详细材料，不能当产品 bug 上报。

## 现有证据在哪

- 截图/DOM：`runtime/reports/ui-sweep/e2e-audit-20261231/`；注意 `live-*` 属于默认 dev GUI，`e2e-*` 才是 E2E。
- 复现：全部用隔离 E2E GUI（`bash tools/dev/gui.sh --e2e --restart --json --verify`，端口 3133）；没有碰 3080 或全局 home。
- 自动基线：`pnpm test:client:whole` 7 文件 59 测试通过；`pnpm test:page` 完成；`pnpm verify:fast` 30 gates 通过；`pnpm probe:ui-sweep -- --matrix` 7 shots、0 overflow/crushed/contrast/page/console/http failure。
- 本次 sandbox 副作用：新增 `case-audit-drift-1..4` 副本；`case-story-decision-reviewed` / `case-story-quick-reviewed` 接受过 pack；绑定过一个非空测试会话；切过中英文 locale。未改产品源码。

## 下一步建议（待拍板，不直接开修）

1. **先定“展示语义契约”**：一个共享的 quantity formatter（保留复合单位/周期/分母），一个 gate-error 展示结构（无文件名也有可读回退），一个 brief-link builder（specimen/session/run + raw/clean 只在这里决定）。用同一组测试覆盖 GuidePage 第 1/2/3/5 关、真实案件 Brief 与 clean link。
2. **再定“状态 → 动作 → 理由”表**：只读态、可编辑态、blocked、compatible_drift、不可读 artifact 各自能做/不能做什么，必须由同一个 owner 提供给按钮、提示和链接；先消灭 A4/B4 这种“文案承诺了不存在的动作”的路径。
3. **把验证世界钉死**：`ui-sweep --live` 显式接受 E2E 目标/工作区；报告打印真实 origin 与 workspace；启动器能看出 host 与当前 client/build 不同代。否则下一轮仍可能看到“错世界的绿”。
4. **把旧单位兼容单独拿出来**：`EUR/seat/year` 这种 v11 数据要决定“支持、迁移还是拒绝”；拒绝也要给用户能懂的说明，不要透出 `multiple slash-separated qualifiers` 给决策者。
5. 不建议现在按 A1/A2/A3/A4/A5 各开一个 bug；这样会把同一个“展示语义 + 动作能力”契约切碎，继续回到逐 bug 修理路径。
